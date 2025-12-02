/**
 * Modules Registration (v2)
 *
 * Loads all modules using the v2 MaestroModule class-based system.
 * The v2 system provides imperative registration with more contribution points.
 *
 * Also loads external modules from ~/.maestro/modules/
 */

import { loadModule, getMaestroApp } from '@/lib/maestro-sdk';
import { initializeExternalModules } from '@/lib/maestro-sdk/init-external-modules';
import { initMcpBridge } from '@/lib/mcp/bridge';
import { getSettingsStore } from '@/stores/settings.store';
import { AVAILABLE_MODULES } from '@/lib/module-registry-v2';

// v2 Module Classes
import TasksModule from './tasks/TasksModule';
import NotesModule from './notes/NotesModule';
import TerminalModule from './terminal/TerminalModule';
import BrowserModule from './browser/BrowserModule';
import OrchestratorModule from './orchestrator/OrchestratorModule';
import CopilotModule from './copilot/CopilotModule';
import WhatsNextModule from './whats-next/WhatsNextModule';
import TagsModule from './tags/TagsModule';
import AgentsModule from './agents/AgentsModule';
import VaultModule from './vault/VaultModule';
import PerformanceModule from './performance/PerformanceModule';
import FavouritesModule from './favourites/FavouritesModule';
import WorkspaceMcpModule from './workspace-mcp/WorkspaceMcpModule';

// MCP bridge cleanup function
let mcpBridgeCleanup: (() => void) | null = null;

import type { ModuleManifestV2 } from '@/lib/maestro-sdk/types';
import type { MaestroModule } from '@/lib/maestro-sdk/MaestroModule';

// Module class map
type ModuleConstructor = new (
  manifest: ModuleManifestV2,
  app: ReturnType<typeof getMaestroApp>
) => MaestroModule;

const MODULE_CLASSES: Record<string, ModuleConstructor> = {
  tasks: TasksModule,
  notes: NotesModule,
  terminal: TerminalModule,
  browser: BrowserModule,
  copilot: CopilotModule,
  orchestrator: OrchestratorModule,
  'whats-next': WhatsNextModule,
  tags: TagsModule,
  agents: AgentsModule,
};

/**
 * Load all modules at startup
 */
export async function initializeModules(): Promise<void> {
  console.log('[Modules] Initializing v2 modules...');

  // Initialize MCP bridge before loading modules (so modules can register MCP tools)
  mcpBridgeCleanup = initMcpBridge();

  const settings = getSettingsStore();

  // Load only enabled modules
  for (const moduleInfo of AVAILABLE_MODULES) {
    const isEnabled = settings.enabledModules[moduleInfo.id] ?? true;

    if (isEnabled) {
      const ModuleClass = MODULE_CLASSES[moduleInfo.id];
      if (!ModuleClass) {
        console.warn(`[Modules] No class found for module: ${moduleInfo.id}`);
        continue;
      }

      await loadModule(ModuleClass, {
        id: moduleInfo.id,
        name: moduleInfo.name,
        version: '2.0.0',
        description: moduleInfo.description,
      });

      console.log(`[Modules] Loaded: ${moduleInfo.id}`);
    } else {
      console.log(`[Modules] Skipped (disabled): ${moduleInfo.id}`);
    }
  }

  // Load Vault module (archived spaces)
  await loadModule(VaultModule, {
    id: 'vault',
    name: 'Vault',
    version: '1.0.0',
    description: 'Manage archived spaces',
  });

  // Load Performance module
  await loadModule(PerformanceModule, {
    id: 'performance',
    name: 'Performance',
    version: '1.0.0',
    description: 'Real-time performance metrics',
  });

  // Load Favourites module
  await loadModule(FavouritesModule, {
    id: 'favourites',
    name: 'Favourites',
    version: '1.0.0',
    description: 'Cross-space starred tasks',
  });

  // Load Workspace MCP module (exposes workspace actions as MCP tools)
  await loadModule(WorkspaceMcpModule, {
    id: 'workspace-mcp',
    name: 'Workspace MCP',
    version: '1.0.0',
    description: 'Exposes workspace actions as MCP tools for AI assistants',
  });

  console.log('[Modules] Built-in modules loaded');

  // Load external modules from ~/.maestro/modules/
  await initializeExternalModules();

  console.log('[Modules] All modules loaded');
}

/**
 * Cleanup MCP bridge (called on app shutdown)
 */
export function cleanupMcpBridge(): void {
  if (mcpBridgeCleanup) {
    mcpBridgeCleanup();
    mcpBridgeCleanup = null;
  }
}

// Re-export v2 SDK for convenience
export {
  MaestroModule,
  contributionRegistry,
  getMaestroApp,
  loadModule,
  getModule,
  getAllModules,
} from '@/lib/maestro-sdk';

// Re-export v1 registry for backward compatibility
export { moduleRegistry } from '@/lib/module-registry';
export type {
  ModuleManifest,
  ModuleComponents,
  LoadedModule,
  ModuleProps,
  ModuleRendererProps,
} from '@/lib/module-types';
export { ModuleRenderer, useModule, useModulesByDisplayMode } from '@/lib/module-runtime';
