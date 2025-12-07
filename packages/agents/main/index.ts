/**
 * Agents Module - Main Process Entry Point
 *
 * This file exports the registration function for the main process.
 * Called by the module loader in main.ts.
 */

import type { BrowserWindow } from 'electron';
import { mainServiceRegistry } from '@/lib/main-service-registry';
import { routeRegistry } from '@/lib/route-registry';
import { mobileRegistry } from '@/lib/mobile-registry';
import { registerAgentHandlers, cleanupAgentHandlers } from './ipc';
import { getAgentMonitorService } from './services/monitor';
import { agentPtyService } from './services/pty.service';
import { agentsRouter } from './routes';

export interface ModuleMainContext {
  getMainWindow: () => BrowserWindow | null;
}

/**
 * Register the agents module in the main process.
 * Sets up IPC handlers, starts services, etc.
 */
export function register(context: ModuleMainContext): void {
  console.debug('[AgentsModule] Registering main process handlers...');

  // Register services in the main service registry
  mainServiceRegistry.register('agentMonitor', getAgentMonitorService());
  mainServiceRegistry.register('agentPty', agentPtyService);

  // Register API routes
  routeRegistry.register('/api/agents', agentsRouter, 'agents');

  registerAgentHandlers(context.getMainWindow);

  // Mobile screens
  mobileRegistry.registerScreen('agents', {
    id: 'agent-list',
    path: '/agents',
    nav: { tab: 'primary', icon: '🤖', label: 'Agents', order: 1 },
    component: 'list',
    dataEndpoint: '/api/agents',
    wsChannel: 'agents',
    wsEvents: ['agent:created', 'agent:updated', 'agent:ended'],
    renderHints: {
      itemsKey: 'agents',
      groupBy: 'status',
      groups: ['needs_input', 'active', 'paused', 'idle'],
      fields: {
        title: 'name',
        subtitle: 'status',
        icon: 'icon',
        isActive: 'isActive',
      },
      detailPath: '/agent/:id',
      emptyState: {
        icon: '🤖',
        title: 'No agents',
        subtitle: 'Launch an agent to get started',
      },
    },
  });

  mobileRegistry.registerScreen('agents', {
    id: 'agent-detail',
    path: '/agent/:id',
    component: 'detail',
    dataEndpoint: '/api/agents/:id',
    wsChannel: 'agent',
    wsEvents: ['agent:updated'],
    actions: [
      { id: 'pause', label: 'Pause', icon: '⏸️', endpoint: '/api/agents/:id/pause', method: 'POST' },
      { id: 'resume', label: 'Resume', icon: '▶️', endpoint: '/api/agents/:id/resume', method: 'POST' },
      { id: 'stop', label: 'Stop', icon: '⏹️', endpoint: '/api/agents/:id/stop', method: 'POST', confirmMessage: 'Are you sure you want to stop this agent?' },
    ],
    renderHints: {
      fields: {
        title: 'name',
        subtitle: 'status',
        icon: 'icon',
      },
      hasTerminal: true,
      terminalIdField: 'terminalId',
    },
  });

  mobileRegistry.registerScreen('agents', {
    id: 'agent-files',
    path: '/agent/:id/files',
    component: 'list',
    dataEndpoint: '/api/agents/:id/files',
    renderHints: {
      itemsKey: 'files',
      fields: {
        title: 'name',
        subtitle: 'path',
        icon: 'icon',
      },
      cardStyle: 'file',
    },
  });

  // Agent launch flow screens
  mobileRegistry.registerScreen('agents', {
    id: 'repo-browser',
    path: '/repos',
    component: 'list',
    dataEndpoint: '/api/repos',
    renderHints: {
      itemsKey: 'repos',
      fields: {
        title: 'name',
        subtitle: 'path',
        icon: 'icon',
      },
      detailPath: '/launch?repo=:path',
      emptyState: {
        icon: '📁',
        title: 'No repositories',
        subtitle: 'Add repositories in Maestro desktop',
      },
    },
  });

  mobileRegistry.registerScreen('agents', {
    id: 'agent-launch',
    path: '/launch',
    component: 'form',
    dataEndpoint: '/api/agents/launch-config',
    actions: [
      { id: 'launch', label: 'Launch Agent', icon: '🚀', endpoint: '/api/agents/launch', method: 'POST' },
    ],
    renderHints: {
      formFields: [
        { id: 'repo', label: 'Repository', type: 'readonly' },
        { id: 'prompt', label: 'Instructions', type: 'textarea', placeholder: 'What should the agent do?' },
      ],
    },
  });
}

/**
 * Cleanup the agents module in the main process.
 * Called when the app is quitting.
 */
export function cleanup(): void {
  console.debug('[AgentsModule] Cleaning up main process handlers...');
  cleanupAgentHandlers();

  // Unregister routes
  routeRegistry.unregister('/api/agents');

  // Unregister services
  mainServiceRegistry.unregister('agentMonitor');
  mainServiceRegistry.unregister('agentPty');

  // Unregister mobile screens
  mobileRegistry.unregisterModule('agents');
}
