import type { BrowserWindow } from 'electron';
import * as pty from 'node-pty';
import stripAnsi from 'strip-ansi';
import os from 'os';
import { terminalBridge } from '@/services/remote-server/terminal/bridge';
import { getAgentMonitorService } from './monitor';
import { terminalBuffer } from './terminal-buffer';
import { summarizeAgentStatus } from './status-summarizer';
import type { AgentType } from '../../shared/types';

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
    'NODE_OPTIONS',
    'GOOGLE_API_KEY',
    'ELECTRON_RENDERER_URL',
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

type AgentStatus =
  | 'idle'
  | 'starting'
  | 'thinking'
  | 'editing'
  | 'running-command'
  | 'waiting'
  | 'completed'
  | 'error'
  | 'stopped';

/**
 * CLI configuration for each supported agent type
 */
const AGENT_CLI_CONFIG: Record<AgentType, { command: string; name: string }> = {
  'claude-code': { command: 'claude', name: 'Claude Code' },
  codex: { command: 'codex', name: 'Codex CLI' },
  gemini: { command: 'gemini', name: 'Gemini CLI' },
  cursor: { command: 'cursor', name: 'Cursor Agent' },
};

interface PtySessionOptions {
  sessionId: string;
  workDir: string;
  prompt: string;
  permissionMode: 'acceptEdits' | 'askUser' | 'planOnly' | 'denyAll';
  window: BrowserWindow;
  /** Agent type to launch (defaults to claude-code) */
  agentType?: AgentType;
  /** Terminal dimensions */
  cols?: number;
  rows?: number;
}

interface ActivePtySession {
  pty: pty.IPty;
  sessionId: string;
}

/**
 * AgentPtyService provides raw terminal mode for Claude Code sessions.
 *
 * This service spawns Claude CLI in a PTY (pseudo-terminal), enabling
 * full xterm.js rendering in the renderer process. Use this when users
 * want the complete terminal experience rather than just status updates.
 */
export class AgentPtyService {
  private sessions = new Map<string, ActivePtySession>();
  private mainWindow: BrowserWindow | null = null;

  constructor() {
    // Set up summarizer callback
    terminalBuffer.setSummaryCallback((sessionId, buffer) => {
      void this.handleSummaryRequest(sessionId, buffer);
    });
  }

  /**
   * Set the main window for sending summary updates
   */
  setMainWindow(window: BrowserWindow): void {
    this.mainWindow = window;
  }

  /**
   * Handle summary request from terminal buffer
   */
  private async handleSummaryRequest(sessionId: string, buffer: string): Promise<void> {
    try {
      const result = await summarizeAgentStatus(buffer);

      // Update session in registry
      getAgentMonitorService().updateSession(sessionId, {
        lastSummary: result.summary,
        lastSummaryAt: new Date().toISOString(),
        summaryStatus: result.status,
      });

      // Send update to renderer
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send('agent:summary-updated', {
          sessionId,
          summary: result.summary,
          status: result.status,
          model: result.model,
        });
      }
    } catch (err) {
      console.debug('[AgentPtyService] Summary failed:', err);
    }
  }

  async startSession({
    sessionId,
    workDir,
    prompt,
    permissionMode,
    window,
    agentType = 'claude-code',
    cols = 80,
    rows = 24,
  }: PtySessionOptions) {
    await Promise.resolve();
    const cliConfig = AGENT_CLI_CONFIG[agentType];

    console.debug('[AgentPtyService] Starting PTY session:', {
      sessionId,
      workDir,
      prompt: prompt.slice(0, 50),
      permissionMode,
      agentType,
      command: cliConfig.command,
    });

    // Build CLI arguments based on agent type
    const args = this.buildCliArgs(agentType, permissionMode, prompt);

    // Spawn agent CLI in PTY with client-specified dimensions
    // Use clean environment to avoid Electron's Node.js version conflicts
    const cleanEnv = getCleanShellEnv();

    const ptyProcess = pty.spawn(cliConfig.command, args, {
      name: 'xterm-256color',
      cols,
      rows,
      cwd: workDir,
      env: {
        ...cleanEnv,
        FORCE_COLOR: '1',
      },
    });

    terminalBridge.register(sessionId, ptyProcess);

    const session: ActivePtySession = {
      pty: ptyProcess,
      sessionId,
    };
    this.sessions.set(sessionId, session);

    // Emit initial status
    this.emitStatus(window, sessionId, 'starting');

    // Track current status for detection
    let currentStatus: AgentStatus = 'thinking';

    // Forward PTY data to renderer
    ptyProcess.onData((data) => {
      // Send raw data for xterm.js rendering
      if (!window.isDestroyed()) {
        window.webContents.send('agent:pty-data', { sessionId, data });
      }

      // Append to terminal buffer for LLM summarization
      terminalBuffer.append(sessionId, data);

      // Also parse for status detection
      const cleanText = stripAnsi(data);
      const detectedStatus = this.detectStatus(cleanText, currentStatus);

      if (detectedStatus !== currentStatus) {
        currentStatus = detectedStatus;
        this.emitStatus(window, sessionId, detectedStatus);
      }
    });

    // Handle exit
    ptyProcess.onExit(({ exitCode }) => {
      console.debug('[AgentPtyService] PTY exited:', exitCode);

      // Clean up terminal buffer
      terminalBuffer.clear(sessionId);

      if (exitCode === 0) {
        this.emitStatus(window, sessionId, 'completed');
        // Mark session as completed in registry
        getAgentMonitorService().endSession(sessionId, 'completed');
      } else if (exitCode === 130) {
        // Exit code 130 = Ctrl+C (SIGINT)
        this.emitStatus(window, sessionId, 'stopped');
        getAgentMonitorService().endSession(sessionId, 'user_stopped');
      } else if (exitCode === 137) {
        // Exit code 137 = SIGKILL
        this.emitStatus(window, sessionId, 'stopped');
        getAgentMonitorService().endSession(sessionId, 'user_killed');
      } else {
        this.emitStatus(window, sessionId, 'error', `Exit code ${exitCode}`);
        getAgentMonitorService().endSession(sessionId, 'crashed');
      }

      this.sessions.delete(sessionId);
    });

    return ptyProcess;
  }

  /**
   * Resize the PTY (call when terminal dimensions change)
   */
  resize(sessionId: string, cols: number, rows: number) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.pty.resize(cols, rows);
    }
  }

  /**
   * Write input to the PTY (for interactive sessions)
   */
  write(sessionId: string, data: string) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.pty.write(data);
    }
  }

  /**
   * Stop the PTY session
   */
  stopSession(sessionId: string) {
    const session = this.sessions.get(sessionId);
    if (session) {
      console.debug('[AgentPtyService] Killing PTY:', sessionId);
      session.pty.kill();
      this.sessions.delete(sessionId);
      terminalBuffer.clear(sessionId);
    }
  }

  isSessionActive(sessionId: string): boolean {
    return this.sessions.has(sessionId);
  }

  private emitStatus(
    window: BrowserWindow,
    sessionId: string,
    status: AgentStatus,
    error?: string
  ) {
    if (!window.isDestroyed()) {
      window.webContents.send('agent:status', { sessionId, status, error });
    }
  }

  /**
   * Build CLI arguments based on agent type
   */
  private buildCliArgs(
    agentType: AgentType,
    permissionMode: 'acceptEdits' | 'askUser' | 'planOnly' | 'denyAll',
    prompt: string
  ): string[] {
    const args: string[] = [];

    switch (agentType) {
      case 'claude-code':
        // Claude Code CLI arguments
        switch (permissionMode) {
          case 'acceptEdits':
            args.push('--dangerously-skip-permissions');
            break;
          case 'planOnly':
            args.push('--permission-mode', 'plan');
            break;
          // 'askUser' and 'denyAll' are default behavior
        }
        // Add prompt as positional argument
        if (prompt && prompt.trim()) {
          args.push(prompt);
        }
        break;

      case 'codex':
        // Codex CLI arguments
        // Codex uses --auto-edit, --full-auto, or interactive mode
        switch (permissionMode) {
          case 'acceptEdits':
            args.push('--full-auto');
            break;
          case 'planOnly':
            // Codex doesn't have a direct equivalent, use suggest-only mode
            args.push('--suggest');
            break;
          // 'askUser' and 'denyAll' are interactive mode (default)
        }
        // Add prompt using -m flag
        if (prompt && prompt.trim()) {
          args.push('-m', prompt);
        }
        break;

      case 'gemini':
        // Gemini CLI arguments
        switch (permissionMode) {
          case 'acceptEdits':
            args.push('--auto-approve');
            break;
          case 'planOnly':
            args.push('--dry-run');
            break;
          // 'askUser' and 'denyAll' are interactive mode (default)
        }
        // Add prompt as positional argument
        if (prompt && prompt.trim()) {
          args.push(prompt);
        }
        break;

      case 'cursor':
        // Cursor Agent CLI: cursor agent [options] [prompt...]
        args.push('agent');
        switch (permissionMode) {
          case 'acceptEdits':
            args.push('--force');
            break;
          // 'askUser', 'planOnly', 'denyAll' are interactive mode (default)
        }
        // Add prompt as positional argument
        if (prompt && prompt.trim()) {
          args.push(prompt);
        }
        break;
    }

    return args;
  }

  /**
   * Detect agent status from terminal output
   */
  private detectStatus(text: string, currentStatus: AgentStatus): AgentStatus {
    const lowerText = text.toLowerCase();

    // Check for completion indicators
    if (lowerText.includes('task completed') || lowerText.includes('done')) {
      return 'completed';
    }

    // Check for error indicators
    if (lowerText.includes('error:') || lowerText.includes('failed')) {
      return 'error';
    }

    // Check for tool use indicators
    if (text.includes('$') || text.includes('>') || lowerText.includes('running')) {
      return 'running-command';
    }

    if (lowerText.includes('editing') || lowerText.includes('writing')) {
      return 'editing';
    }

    if (lowerText.includes('reading') || lowerText.includes('searching')) {
      return 'thinking';
    }

    if (lowerText.includes('thinking') || lowerText.includes('analyzing')) {
      return 'thinking';
    }

    // Default to current status
    return currentStatus;
  }
}

// Singleton instance
export const agentPtyService = new AgentPtyService();
