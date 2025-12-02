/**
 * Modules Registration (v2)
 *
 * Loads all modules using the v2 MaestroModule class-based system.
 * The v2 system provides imperative registration with more contribution points.
 *
 * Also loads external modules from ~/.maestro/modules/
 */

import { loadModule } from '@/lib/maestro-sdk';
import { initializeExternalModules } from '@/lib/maestro-sdk/init-external-modules';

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
import SpaceNotesModule from './space-notes/SpaceNotesModule';
import PerformanceModule from './performance/PerformanceModule';
import FavouritesModule from './favourites/FavouritesModule';

/**
 * Load all modules at startup
 */
export async function initializeModules(): Promise<void> {
  console.log('[Modules] Initializing v2 modules...');

  // Load built-in Tasks module
  await loadModule(TasksModule, {
    id: 'tasks',
    name: 'Tasks',
    version: '2.0.0',
  });

  // Load built-in Notes module
  await loadModule(NotesModule, {
    id: 'notes',
    name: 'Notes',
    version: '2.0.0',
  });

  // Load Terminal module
  await loadModule(TerminalModule, {
    id: 'terminal',
    name: 'Terminal',
    version: '2.0.0',
  });

  // Load Browser module
  await loadModule(BrowserModule, {
    id: 'browser',
    name: 'Browser',
    version: '2.0.0',
  });

  // Load Copilot module
  await loadModule(CopilotModule, {
    id: 'copilot',
    name: 'Copilot',
    version: '2.0.0',
  });

  // Load Orchestrator module
  await loadModule(OrchestratorModule, {
    id: 'orchestrator',
    name: 'Orchestrator',
    version: '1.0.0',
  });

  // Load What's Next module
  await loadModule(WhatsNextModule, {
    id: 'whats-next',
    name: "What's Next",
    version: '1.0.0',
  });

  // Load Tags module
  await loadModule(TagsModule, {
    id: 'tags',
    name: 'Tags',
    version: '1.0.0',
  });

  // Load Agents module
  await loadModule(AgentsModule, {
    id: 'agents',
    name: 'Agents',
    version: '2.0.0',
    description: 'AI agent integration for Claude Code, Codex CLI, and Gemini CLI',
  });

  // Load Vault module (archived spaces)
  await loadModule(VaultModule, {
    id: 'vault',
    name: 'Vault',
    version: '1.0.0',
    description: 'Manage archived spaces',
  });

  // Load Space Notes module
  await loadModule(SpaceNotesModule, {
    id: 'space-notes',
    name: 'Space Notes',
    version: '1.0.0',
    description: 'Rich text notes for each space',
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

  console.log('[Modules] Built-in modules loaded');

  // Load external modules from ~/.maestro/modules/
  await initializeExternalModules();

  console.log('[Modules] All modules loaded');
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
