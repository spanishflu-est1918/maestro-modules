/**
 * Tasks Module - Main Process
 *
 * Registers HTTP routes and IPC handlers for tasks.
 * Called from ipc/module-main-loader.ts during app startup.
 */

import { ipcMain, type BrowserWindow } from 'electron';
import { routeRegistry } from '@/lib/route-registry';
import { mainServiceRegistry } from '@/lib/main-service-registry';
import { tasksRouter } from './routes';
import type { TaskItem } from '@/shared/types';

export interface ModuleMainContext {
  getMainWindow: () => BrowserWindow | null;
}

// In-memory cache of tasks (received from renderer)
let tasksCache: Record<string, TaskItem[]> = {};
let getMainWindow: (() => BrowserWindow | null) | null = null;

/**
 * Register the tasks module in the main process.
 */
export function register(context: ModuleMainContext): void {
  getMainWindow = context.getMainWindow;

  // Register HTTP routes
  routeRegistry.register('/api/tasks', tasksRouter, 'tasks');

  // Register IPC service for routes to use
  mainServiceRegistry.register('tasks-ipc', {
    getCachedTasks: () => tasksCache,
    requestToggleTask,
    requestCreateTask,
    requestDeleteTask,
    requestUpdateTask,
  });

  // Listen for tasks updates from renderer
  ipcMain.on('tasks:update', (_event, tasks: Record<string, TaskItem[]>) => {
    tasksCache = tasks;
  });

  console.debug('[TasksModule] Registered main process handlers');
}

/**
 * Cleanup the tasks module in the main process.
 */
export function cleanup(): void {
  // Unregister routes
  routeRegistry.unregister('/api/tasks');

  // Unregister services
  mainServiceRegistry.unregister('tasks-ipc');

  // Remove IPC listeners
  ipcMain.removeAllListeners('tasks:update');

  console.debug('[TasksModule] Cleaned up main process handlers');
}

// IPC request functions - send to renderer for action
function requestToggleTask(taskId: string): void {
  const window = getMainWindow?.();
  if (window) {
    window.webContents.send('tasks:toggle', { taskId });
  }
}

function requestCreateTask(spaceId: string, content: string): void {
  const window = getMainWindow?.();
  if (window) {
    window.webContents.send('tasks:create', { spaceId, content });
  }
}

function requestDeleteTask(taskId: string): void {
  const window = getMainWindow?.();
  if (window) {
    window.webContents.send('tasks:delete', { taskId });
  }
}

function requestUpdateTask(taskId: string, content: string): void {
  const window = getMainWindow?.();
  if (window) {
    window.webContents.send('tasks:update-content', { taskId, content });
  }
}
