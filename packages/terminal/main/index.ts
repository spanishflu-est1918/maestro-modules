/**
 * Terminal Module - Main Process
 *
 * Registers terminal services for use by other modules and core infrastructure.
 * Discovered by module-main-loader.ts via import.meta.glob.
 */

import type { ModuleMainContext } from '@/ipc/module-main-loader';
import { mainServiceRegistry } from '@/lib/main-service-registry';
import { mobileRegistry } from '@/lib/mobile-registry';
import { channelRegistry } from '@/services/remote-server/websocket/channel-registry';
import { terminalBridge } from './bridge';
import { registerTerminalHandlers } from './ipc';

/**
 * Register terminal module services in main process.
 * Called by module-main-loader during startup.
 */
export function register(context: ModuleMainContext): void {
  // Register the terminal bridge as a service (for cross-module use)
  mainServiceRegistry.register('terminalBridge', terminalBridge);

  // Register IPC handlers for PTY operations
  registerTerminalHandlers(context.getMainWindow);

  // Register websocket channel handlers
  channelRegistry.registerSubscribeHandler('terminal', {
    onSubscribe(clientId: string, terminalId: string) {
      terminalBridge.sendBacklog(clientId, terminalId);
    },
  });

  channelRegistry.registerMessageHandler('terminal', 'term:input', {
    handle(payload: unknown) {
      const { id, data, seq } = payload as { id: string; data: string; seq?: number };
      terminalBridge.write(id, data, seq);
    },
  });

  channelRegistry.registerMessageHandler('terminal', 'term:resize', {
    handle(payload: unknown) {
      const { id, cols, rows } = payload as { id: string; cols: number; rows: number };
      terminalBridge.resize(id, cols, rows);
    },
  });

  // Mobile screens
  mobileRegistry.registerScreen('terminal', {
    id: 'terminal-view',
    path: '/terminal/:id',
    component: 'terminal',
    dataEndpoint: '/api/terminal/:id',
    wsChannel: 'terminal',
    wsEvents: ['term:output', 'term:error'],
    renderHints: {
      terminalIdField: 'id',
      inputEvents: ['term:input', 'term:resize'],
    },
  });

  console.debug('[TerminalModule] Main process services registered');
}

/**
 * Cleanup terminal module services.
 */
export function cleanup(): void {
  mobileRegistry.unregisterModule('terminal');
  channelRegistry.unregisterChannel('terminal');
  terminalBridge.dispose();
  mainServiceRegistry.unregister('terminalBridge');

  console.debug('[TerminalModule] Main process services disposed');
}
