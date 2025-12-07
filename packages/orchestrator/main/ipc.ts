/**
 * Orchestrator IPC Handlers
 *
 * Handles Docker operations and terminal spawning for workflows.
 * This is the main-process side of the orchestrator module.
 */

import type { BrowserWindow } from 'electron';
import { ipcMain } from 'electron';
import { exec } from 'child_process';
import { promisify } from 'util';
import os from 'os';
import { v4 as uuidv4 } from 'uuid';

const execAsync = promisify(exec);

let getMainWindowFn: (() => BrowserWindow | null) | null = null;

export function registerOrchestratorHandlers(getMainWindow: () => BrowserWindow | null) {
  getMainWindowFn = getMainWindow;

  // Check if Docker daemon is running
  ipcMain.handle('orchestrator:check-docker-daemon', async () => {
    try {
      await execAsync('docker info', { timeout: 5000 });
      return true;
    } catch {
      return false;
    }
  });

  // Wait for Docker daemon to be ready
  ipcMain.handle('orchestrator:wait-for-docker-daemon', async (_event, timeoutMs: number) => {
    const startTime = Date.now();
    const pollInterval = 1000;

    while (Date.now() - startTime < timeoutMs) {
      try {
        await execAsync('docker info', { timeout: 5000 });
        return true;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, pollInterval));
      }
    }

    return false;
  });

  // Open a macOS application
  ipcMain.handle('orchestrator:open-app', async (_event, appName: string) => {
    try {
      await execAsync(`open -a "${appName}"`);
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, error: message };
    }
  });

  // Start a Docker container
  ipcMain.handle('orchestrator:docker-start', async (_event, containerName: string) => {
    try {
      await execAsync(`docker start ${containerName}`);
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      console.error(`[Orchestrator] Failed to start container ${containerName}:`, message);
      return { success: false, error: message };
    }
  });

  // Stop a Docker container
  ipcMain.handle('orchestrator:docker-stop', async (_event, containerName: string) => {
    try {
      await execAsync(`docker stop ${containerName}`);
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, error: message };
    }
  });

  // Check Docker container status
  ipcMain.handle(
    'orchestrator:check-docker-container-status',
    async (_event, containerName: string) => {
      try {
        const { stdout } = await execAsync(
          `docker inspect --format '{{.State.Status}}' ${containerName}`
        );
        return stdout.trim();
      } catch {
        // If container doesn't exist or docker command fails
        return 'unknown';
      }
    }
  );

  // Run a Docker container
  ipcMain.handle(
    'orchestrator:docker-run',
    async (
      _event,
      containerName: string,
      options: {
        image: string;
        ports?: string[];
        env?: string[];
        volumes?: string[];
        remove?: boolean;
      }
    ) => {
      const { image, ports, env, volumes, remove } = options;
      if (!image) {
        return { success: false, error: 'Image is required for docker run' };
      }

      let command = `docker run --name ${containerName}`;
      if (remove) {
        command += ' --rm';
      }
      if (ports && ports.length > 0) {
        command += ` ${ports.map((p) => `-p ${p}`).join(' ')}`;
      }
      if (env && env.length > 0) {
        command += ` ${env.map((e) => `-e ${e}`).join(' ')}`;
      }
      if (volumes && volumes.length > 0) {
        command += ` ${volumes.map((v) => `-v ${v}`).join(' ')}`;
      }
      command += ` ${image}`;

      console.debug(`[Orchestrator] Executing docker run command: ${command}`);

      try {
        await execAsync(command);
        return { success: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        console.error(`[Orchestrator] Failed to run container ${containerName}:`, message);
        return { success: false, error: message };
      }
    }
  );

  // List all Docker container names
  ipcMain.handle('orchestrator:list-docker-containers', async () => {
    try {
      const { stdout } = await execAsync(`docker ps -a --format '{{.Names}}'`);
      return stdout
        .trim()
        .split('\n')
        .filter(Boolean);
    } catch (error) {
      console.error('[Orchestrator] Failed to list docker containers:', error);
      return [];
    }
  });

  // List all Docker image names (repository:tag)
  ipcMain.handle('orchestrator:list-docker-images', async () => {
    try {
      const { stdout } = await execAsync(`docker images --format '{{.Repository}}:{{.Tag}}'`);
      // Filter out dangling images (<none>:<none>) and ensure unique entries
      return stdout
        .trim()
        .split('\n')
        .filter(Boolean)
        .filter((image) => !image.includes('<none>'));
    } catch (error) {
      console.error('[Orchestrator] Failed to list docker images:', error);
      return [];
    }
  });

  // Expand path (handle ~ and environment variables)
  ipcMain.handle('orchestrator:expand-path', (_event, path: string) => {
    let expanded = path;

    // Handle tilde
    if (expanded.startsWith('~')) {
      expanded = expanded.replace('~', os.homedir());
    }

    // Handle $HOME and other env vars
    expanded = expanded.replace(/\$([A-Z_][A-Z0-9_]*)/gi, (_, varName: string) => {
      return (process.env as Record<string, string | undefined>)[varName] || '';
    });

    return expanded;
  });

  // Open a terminal with a command
  // This creates a new terminal tab in the specified space
  ipcMain.handle(
    'orchestrator:open-terminal',
    (
      _event,
      options: {
        spaceId: string;
        command: string;
        cwd?: string;
        name?: string;
      }
    ) => {
      const { spaceId, command, cwd, name } = options;

      // Generate a unique ID for this terminal segment
      const segmentId = uuidv4();

      // Send message to renderer to create terminal tab
      const mainWindow = getMainWindowFn?.();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('orchestrator:create-terminal', {
          spaceId,
          segmentId,
          command,
          cwd,
          name,
        });
      }

      return segmentId;
    }
  );
}

export function cleanupOrchestratorHandlers(): void {
  ipcMain.removeHandler('orchestrator:check-docker-daemon');
  ipcMain.removeHandler('orchestrator:wait-for-docker-daemon');
  ipcMain.removeHandler('orchestrator:open-app');
  ipcMain.removeHandler('orchestrator:docker-start');
  ipcMain.removeHandler('orchestrator:docker-stop');
  ipcMain.removeHandler('orchestrator:check-docker-container-status');
  ipcMain.removeHandler('orchestrator:docker-run');
  ipcMain.removeHandler('orchestrator:list-docker-containers');
  ipcMain.removeHandler('orchestrator:list-docker-images');
  ipcMain.removeHandler('orchestrator:expand-path');
  ipcMain.removeHandler('orchestrator:open-terminal');
  getMainWindowFn = null;
}
