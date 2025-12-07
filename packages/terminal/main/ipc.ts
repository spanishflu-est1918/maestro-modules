import type { BrowserWindow } from 'electron';
import { ipcMain } from 'electron';
import { spawn, type IPty, type IDisposable } from 'node-pty';
import { terminalBridge } from './bridge';
import os from 'os';

interface PtySpawnOptions {
  shell: string;
  args: string[];
  options?: {
    name?: string;
    cols?: number;
    rows?: number;
    cwd?: string;
    env?: Record<string, string>;
    virtualId?: string;
  };
}

interface PtySession {
  process: IPty;
  virtualId?: string;
  dataDisposable?: IDisposable;
}

// Map ptyId -> PTY session
const ptyProcesses = new Map<string, PtySession>();
// Map virtualId (tabId) -> ptyId for reconnection
const virtualIdToPtyId = new Map<string, string>();
let ptyIdCounter = 0;

/**
 * Create a clean environment for spawning shells.
 * Removes Electron-specific variables that can cause issues with native modules.
 */
function getCleanShellEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  
  // Copy process.env but filter out Electron-specific variables
  const electronVars = [
    'ELECTRON_RUN_AS_NODE',
    'ELECTRON_NO_ASAR',
    'ELECTRON_ENABLE_STACK_DUMPING',
    'ELECTRON_ENABLE_LOGGING',
    'NODE_OPTIONS', // Could contain Electron-specific flags
    'GOOGLE_API_KEY',
    'ELECTRON_RENDERER_URL',
    // Electron modifies these, but we want user's originals
    'NODE_PATH',
  ];
  
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && !electronVars.includes(key)) {
      env[key] = value;
    }
  }
  
  // Ensure proper terminal settings
  env.TERM = 'xterm-256color';
  env.COLORTERM = 'truecolor';
  env.LANG = process.env.LANG || 'en_US.UTF-8';
  env.HOME = os.homedir();
  
  return env;
}

export function registerTerminalHandlers(getMainWindow: () => BrowserWindow | null) {
  // Check if a PTY exists for a given virtualId (tabId)
  ipcMain.handle('pty-exists', (_event, { virtualId }: { virtualId: string }) => {
    return virtualIdToPtyId.has(virtualId);
  });

  ipcMain.handle('pty-spawn', (_event, { shell, args, options }: PtySpawnOptions) => {
    // If a virtualId is provided, check if we already have a PTY for it
    if (options?.virtualId) {
      const existingPtyId = virtualIdToPtyId.get(options.virtualId);
      const existingSession = existingPtyId ? ptyProcesses.get(existingPtyId) : undefined;

      if (existingSession) {
        // Dispose old data listener to prevent duplicates
        existingSession.dataDisposable?.dispose();

        // Re-register data listener for the new renderer connection
        existingSession.dataDisposable = existingSession.process.onData((data) => {
          const win = getMainWindow();
          if (win && !win.isDestroyed()) {
            win.webContents.send(`pty-data-${existingPtyId as string}`, data);
          }
        });

        // Return existing ptyId with a flag indicating reconnection
        return { ptyId: existingPtyId, reconnected: true };
      }
    }

    const ptyId = `pty-${ptyIdCounter++}`;
    
    // Use clean environment without Electron-specific variables
    const cleanEnv = getCleanShellEnv();
    
    // Merge any custom env from options
    const finalEnv = options?.env ? { ...cleanEnv, ...options.env } : cleanEnv;
    
    // Spawn as login shell to source user's profile (sets up nvm, fnm, etc.)
    // This ensures the system's Node.js is used, not Electron's bundled version
    const shellArgs = args?.length > 0 ? args : ['-l'];
    
    const ptyProcess = spawn(shell, shellArgs, {
      ...options,
      env: finalEnv,
    });

    const session: PtySession = {
      process: ptyProcess,
      virtualId: options?.virtualId,
    };

    ptyProcesses.set(ptyId, session);
    terminalBridge.register(ptyId, ptyProcess);

    // If a virtual ID (e.g., Tab ID) is provided, register it too
    if (options?.virtualId) {
      terminalBridge.register(options.virtualId, ptyProcess);
      virtualIdToPtyId.set(options.virtualId, ptyId);
    }

    // Forward data to renderer
    session.dataDisposable = ptyProcess.onData((data) => {
      const win = getMainWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send(`pty-data-${ptyId}`, data);
      }
    });

    // Forward exit event
    ptyProcess.onExit((exitCode) => {
      const win = getMainWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send(`pty-exit-${ptyId}`, exitCode);
      }
      ptyProcesses.delete(ptyId);
      // Clean up virtualId mapping
      if (options?.virtualId) {
        virtualIdToPtyId.delete(options.virtualId);
      }
    });

    return { ptyId, reconnected: false };
  });

  ipcMain.on('pty-write', (_event, ptyId: string, data: string) => {
    const session = ptyProcesses.get(ptyId);
    if (session) {
      session.process.write(data);
    }
  });

  ipcMain.on('pty-resize', (_event, ptyId: string, options: { cols: number; rows: number }) => {
    const session = ptyProcesses.get(ptyId);
    if (session) {
      session.process.resize(options.cols, options.rows);
    }
  });

  ipcMain.on('pty-kill', (_event, ptyId: string) => {
    const session = ptyProcesses.get(ptyId);
    if (session) {
      session.process.kill();
      ptyProcesses.delete(ptyId);
      // Clean up virtualId mapping
      if (session.virtualId) {
        virtualIdToPtyId.delete(session.virtualId);
      }
    }
  });
}
