/**
 * Orchestrator Module - Main Process Entry Point
 *
 * This file exports the registration function for the main process.
 * Called by the module loader in main.ts.
 */

import type { BrowserWindow } from 'electron';
import { registerOrchestratorHandlers, cleanupOrchestratorHandlers } from './ipc';

export interface ModuleMainContext {
  getMainWindow: () => BrowserWindow | null;
}

/**
 * Register the orchestrator module in the main process.
 * Sets up IPC handlers for Docker operations and terminal spawning.
 */
export function register(context: ModuleMainContext): void {
  console.debug('[OrchestratorModule] Registering main process handlers...');
  registerOrchestratorHandlers(context.getMainWindow);
}

/**
 * Cleanup the orchestrator module in the main process.
 * Called when the app is quitting.
 */
export function cleanup(): void {
  console.debug('[OrchestratorModule] Cleaning up main process handlers...');
  cleanupOrchestratorHandlers();
}
