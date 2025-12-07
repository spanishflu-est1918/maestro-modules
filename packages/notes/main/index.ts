/**
 * Notes Module - Main Process
 *
 * Registers HTTP routes and IPC handlers for notes.
 * Called from ipc/module-main-loader.ts during app startup.
 */

import { ipcMain } from 'electron';
import { routeRegistry } from '@/lib/route-registry';
import { mainServiceRegistry } from '@/lib/main-service-registry';
import { notesRouter } from './routes';

import type { BrowserWindow } from 'electron';

export interface ModuleMainContext {
  getMainWindow: () => BrowserWindow | null;
}

// Type for cached note item (simplified for mobile)
interface NoteCacheItem {
  id: string;
  name: string;
  content: string;
  isSurfaced: boolean;
  isDefault: boolean;
}

// In-memory cache of notes (received from renderer)
let notesCache: Record<string, NoteCacheItem[]> = {};

/**
 * Register the notes module in the main process.
 */
export function register(_context: ModuleMainContext): void {
  // Register HTTP routes
  routeRegistry.register('/api/notes', notesRouter, 'notes');

  // Register IPC service for routes to use
  mainServiceRegistry.register('notes-ipc', {
    getCachedNotes: () => notesCache,
  });

  // Listen for notes updates from renderer
  ipcMain.on('notes:update', (_event, notes: Record<string, NoteCacheItem[]>) => {
    notesCache = notes;
  });

  console.debug('[NotesModule] Registered main process handlers');
}

/**
 * Cleanup the notes module in the main process.
 */
export function cleanup(): void {
  // Unregister routes
  routeRegistry.unregister('/api/notes');

  // Unregister services
  mainServiceRegistry.unregister('notes-ipc');

  // Remove IPC listeners
  ipcMain.removeAllListeners('notes:update');

  console.debug('[NotesModule] Cleaned up main process handlers');
}
