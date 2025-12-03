/**
 * Agents Module - Main Process Entry Point
 *
 * This file exports the registration function for the main process.
 * Called by the module loader in main.ts.
 */

import type { BrowserWindow } from 'electron';
import { registerAgentHandlers, cleanupAgentHandlers } from './ipc';

export interface ModuleMainContext {
  getMainWindow: () => BrowserWindow | null;
}

/**
 * Register the agents module in the main process.
 * Sets up IPC handlers, starts services, etc.
 */
export function register(context: ModuleMainContext): void {
  console.debug('[AgentsModule] Registering main process handlers...');
  registerAgentHandlers(context.getMainWindow);
}

/**
 * Cleanup the agents module in the main process.
 * Called when the app is quitting.
 */
export function cleanup(): void {
  console.debug('[AgentsModule] Cleaning up main process handlers...');
  cleanupAgentHandlers();
}

// Re-export for direct imports
export { registerAgentHandlers, cleanupAgentHandlers };
