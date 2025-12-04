/**
 * Modules Registration (v2)
 *
 * Loads all modules using the v2 MaestroModule class-based system.
 * The v2 system provides imperative registration with more contribution points.
 *
 * Also loads external modules from ~/.maestro/modules/
 */

import type { getMaestroApp } from '@/lib/maestro-sdk';
import { loadModule } from '@/lib/maestro-sdk';
import { initializeExternalModules } from '@/lib/maestro-sdk/init-external-modules';
import { initMcpBridge } from '@/lib/mcp/bridge';
import { getSettingsStore } from '@/stores/settings.store';
import { AVAILABLE_MODULES } from '@/lib/module-registry-v2';
import type { LoadingProgress, ModuleProgress, LoadPhase } from '@/components/LoadingScreen';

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
import QuickCaptureModule from './quick-capture/QuickCaptureModule';
import InboxModule from './inbox/InboxModule';
import LinearModule from './linear/LinearModule';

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
  linear: LinearModule,
};

// Core modules that are always loaded (not in settings UI)
const CORE_MODULES = [
  { id: 'inbox', name: 'Inbox', icon: 'Inbox', class: InboxModule, description: 'Universal landing zone and transfer system' },
  { id: 'vault', name: 'Vault', icon: 'Archive', class: VaultModule, description: 'Manage archived spaces' },
  { id: 'performance', name: 'Performance', icon: 'Gauge', class: PerformanceModule, description: 'Real-time performance metrics' },
  { id: 'favourites', name: 'Favourites', icon: 'Star', class: FavouritesModule, description: 'Cross-space starred tasks' },
  { id: 'workspace-mcp', name: 'Workspace MCP', icon: 'Plug', class: WorkspaceMcpModule, description: 'Exposes workspace actions as MCP tools' },
  { id: 'quick-capture', name: 'Quick Capture', icon: 'Zap', class: QuickCaptureModule, description: 'Global task capture overlay' },
];

// Progress callback type
export type ProgressCallback = (progress: LoadingProgress) => void;

/**
 * Load all modules at startup with progress tracking
 */
export async function initializeModules(onProgress?: ProgressCallback): Promise<void> {
  console.debug('[Modules] Initializing v2 modules...');

  const settings = getSettingsStore();

  // Build the list of modules to load
  const enabledModules = AVAILABLE_MODULES.filter(
    (m) => settings.enabledModules[m.id] ?? true
  );

  // Create initial progress state
  const moduleProgress: ModuleProgress[] = [
    ...enabledModules.map((m) => ({
      id: m.id,
      name: m.name,
      status: 'pending' as const,
      icon: m.icon,
    })),
    ...CORE_MODULES.map((m) => ({
      id: m.id,
      name: m.name,
      status: 'pending' as const,
      icon: m.icon,
    })),
  ];

  const updateProgress = (phase: LoadPhase, moduleId?: string, status?: ModuleProgress['status']) => {
    if (moduleId && status) {
      const mod = moduleProgress.find((m) => m.id === moduleId);
      if (mod) mod.status = status;
    }
    onProgress?.({
      phase,
      modules: [...moduleProgress],
      currentModule: moduleId ? moduleProgress.find((m) => m.id === moduleId)?.name ?? null : null,
    });
  };

  // Phase 1: Initialize MCP bridge (non-blocking for modules, runs in background)
  updateProgress('mcp-bridge');
  mcpBridgeCleanup = initMcpBridge();
  console.debug('[Modules] MCP bridge initialized');

  // Phase 2: Load enabled user-configurable modules
  updateProgress('modules');

  for (const moduleInfo of enabledModules) {
    const ModuleClass = MODULE_CLASSES[moduleInfo.id];
    if (!ModuleClass) {
      console.warn(`[Modules] No class found for module: ${moduleInfo.id}`);
      updateProgress('modules', moduleInfo.id, 'error');
      continue;
    }

    updateProgress('modules', moduleInfo.id, 'loading');

    try {
      await loadModule(ModuleClass, {
        id: moduleInfo.id,
        name: moduleInfo.name,
        version: '2.0.0',
        description: moduleInfo.description,
      });
      updateProgress('modules', moduleInfo.id, 'complete');
      console.debug(`[Modules] Loaded: ${moduleInfo.id}`);
    } catch (err) {
      console.error(`[Modules] Failed to load ${moduleInfo.id}:`, err);
      updateProgress('modules', moduleInfo.id, 'error');
    }
  }

  // Load core modules
  for (const coreModule of CORE_MODULES) {
    updateProgress('modules', coreModule.id, 'loading');

    try {
      await loadModule(coreModule.class, {
        id: coreModule.id,
        name: coreModule.name,
        version: '1.0.0',
        description: coreModule.description,
      });
      updateProgress('modules', coreModule.id, 'complete');
      console.debug(`[Modules] Loaded core: ${coreModule.id}`);
    } catch (err) {
      console.error(`[Modules] Failed to load core module ${coreModule.id}:`, err);
      updateProgress('modules', coreModule.id, 'error');
    }
  }

  console.debug('[Modules] Built-in modules loaded');

  // Phase 3: Load external modules (non-blocking, can run in parallel)
  updateProgress('external');
  await initializeExternalModules();

  // Phase 4: Complete
  updateProgress('complete');
  console.debug('[Modules] All modules loaded');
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
