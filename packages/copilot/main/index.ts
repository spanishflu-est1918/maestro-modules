/**
 * Copilot Module - Main Process Entry
 *
 * Registers API routes for the copilot chat functionality.
 */

import { routeRegistry } from '@/lib/route-registry';
import { copilotRouter } from './routes';
import type { ModuleMainContext } from '@/ipc/module-main-loader';

export function register(_context: ModuleMainContext): void {
  routeRegistry.register('/api/copilot', copilotRouter, 'copilot');
  console.debug('[CopilotModule] Main process registered');
}

export function cleanup(): void {
  // No cleanup needed for routes - they're static
  console.debug('[CopilotModule] Main process cleaned up');
}
