/**
 * Modules Registration (v2)
 *
 * Loads all modules using the v2 MaestroModule class-based system.
 * Uses Vite's import.meta.glob for zero-knowledge module discovery.
 *
 * NO HARDCODED MODULE NAMES - modules are discovered at build time.
 *
 * DEPENDENCY SYSTEM:
 * Modules can declare dependencies via static `dependencies` property.
 * The loader performs topological sort and filters out modules whose
 * dependencies are missing or disabled.
 */

import { loadModule } from '@/lib/maestro-sdk';
import { initializeExternalModules } from '@/lib/maestro-sdk/init-external-modules';
import { initMcpBridge } from '@/lib/mcp/bridge';
import { getSettingsStore } from '@/stores/settings.store';
import { AVAILABLE_MODULES } from '@/lib/module-registry';
import type { LoadingProgress, ModuleProgress } from '@/components/LoadingScreen';

import type { ModuleManifestV2 } from '@/lib/maestro-sdk/types';
import type { MaestroModule } from '@/lib/maestro-sdk/MaestroModule';
import type { getMaestroApp } from '@/lib/maestro-sdk';

// MCP bridge cleanup function
let mcpBridgeCleanup: (() => void) | null = null;

// Module class type (local definition to avoid circular import issues)
type ModuleConstructor = new (
  manifest: ModuleManifestV2,
  app: ReturnType<typeof getMaestroApp>
) => MaestroModule;

// Module info for dependency resolution (local definition)
interface LocalModuleInfo {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  ModuleClass: ModuleConstructor;
  dependencies: string[];
}

/**
 * Topologically sort modules by dependencies and filter out those with missing deps.
 * Returns modules in load order (dependencies first).
 */
function resolveLoadOrder(
  modules: LocalModuleInfo[],
  alreadyLoaded: Set<string> = new Set()
): { toLoad: LocalModuleInfo[]; skipped: Array<{ id: string; missingDeps: string[] }> } {
  const skipped: Array<{ id: string; missingDeps: string[] }> = [];
  const toLoad: LocalModuleInfo[] = [];
  const loaded = new Set(alreadyLoaded);
  const visiting = new Set<string>();

  const moduleMap = new Map(modules.map(m => [m.id, m]));

  function visit(id: string): boolean {
    if (loaded.has(id)) return true;
    if (visiting.has(id)) {
      console.error(`[Modules] Circular dependency detected involving: ${id}`);
      return false;
    }

    const mod = moduleMap.get(id);
    if (!mod) return false;

    visiting.add(id);

    const missingDeps: string[] = [];
    for (const depId of mod.dependencies) {
      if (!loaded.has(depId) && !moduleMap.has(depId)) {
        missingDeps.push(depId);
      } else if (moduleMap.has(depId) && !loaded.has(depId)) {
        if (!visit(depId)) {
          missingDeps.push(depId);
        }
      }
    }

    visiting.delete(id);

    if (missingDeps.length > 0) {
      skipped.push({ id, missingDeps });
      return false;
    }

    loaded.add(id);
    toLoad.push(mod);
    return true;
  }

  for (const mod of modules) {
    visit(mod.id);
  }

  return { toLoad, skipped };
}

// Vite discovers all *Module.ts files at build time - NO HARDCODED IMPORTS
const moduleGlob = import.meta.glob<{ default: ModuleConstructor }>(
  './*/**/*Module.ts',
  { eager: false }
);

// Build module ID to import function map from discovered paths
function buildModuleImports(): Record<string, () => Promise<ModuleConstructor>> {
  const imports: Record<string, () => Promise<ModuleConstructor>> = {};

  for (const [path, importFn] of Object.entries(moduleGlob)) {
    // Extract module ID from path like ./tasks/TasksModule.ts
    const match = path.match(/^\.\/([^/]+)\//);
    if (match) {
      const moduleId = match[1];
      imports[moduleId] = async () => {
        const mod = await importFn();
        return mod.default;
      };
    }
  }

  return imports;
}

const MODULE_IMPORTS = buildModuleImports();

// Core modules are discovered via manifest.ts files with core: true
// For now, we identify them by checking if they're NOT in AVAILABLE_MODULES
function getCoreModuleIds(): string[] {
  const availableIds = new Set(AVAILABLE_MODULES.map(m => m.id));
  return Object.keys(MODULE_IMPORTS).filter(id => !availableIds.has(id));
}

// Progress callback type
export type ProgressCallback = (progress: LoadingProgress) => void;

/**
 * Load all modules at startup with progress tracking
 */
export async function initializeModules(onProgress?: ProgressCallback): Promise<void> {
  console.debug('[Modules] Initializing v2 modules...');

  const settings = getSettingsStore();

  // Build the list of enabled modules
  const enabledModules = AVAILABLE_MODULES.filter(
    (m) => settings.enabledModules[m.id] ?? true
  );

  // Get core module IDs (modules with *Module.ts but not in AVAILABLE_MODULES)
  const coreModuleIds = getCoreModuleIds();

  // Phase 1: Initialize MCP bridge
  onProgress?.({ phase: 'mcp-bridge', modules: [], currentModule: null });
  mcpBridgeCleanup = initMcpBridge();
  console.debug('[Modules] MCP bridge initialized');

  // Phase 2: Import all module classes to get their dependencies
  onProgress?.({ phase: 'modules', modules: [], currentModule: 'Resolving dependencies...' });

  const allModuleInfos: LocalModuleInfo[] = [];

  // Import enabled user modules
  for (const moduleInfo of enabledModules) {
    const importModule = MODULE_IMPORTS[moduleInfo.id];
    if (!importModule) {
      console.warn(`[Modules] No class found for module: ${moduleInfo.id}`);
      continue;
    }
    try {
      const ModuleClass = await importModule();
      const deps = (ModuleClass as unknown as { dependencies?: string[] }).dependencies ?? [];
      allModuleInfos.push({
        id: moduleInfo.id,
        name: moduleInfo.name,
        description: moduleInfo.description,
        icon: moduleInfo.icon,
        ModuleClass,
        dependencies: deps,
      });
    } catch (err) {
      console.error(`[Modules] Failed to import ${moduleInfo.id}:`, err);
    }
  }

  // Import core modules
  for (const coreId of coreModuleIds) {
    const importModule = MODULE_IMPORTS[coreId];
    if (!importModule) continue;
    try {
      const ModuleClass = await importModule();
      const deps = (ModuleClass as unknown as { dependencies?: string[] }).dependencies ?? [];
      allModuleInfos.push({
        id: coreId,
        name: coreId,
        icon: 'Package',
        ModuleClass,
        dependencies: deps,
      });
    } catch (err) {
      console.error(`[Modules] Failed to import core ${coreId}:`, err);
    }
  }

  // Resolve load order - filter out modules with missing/disabled dependencies
  const { toLoad, skipped } = resolveLoadOrder(allModuleInfos, new Set());

  // Log skipped modules
  for (const { id, missingDeps } of skipped) {
    console.warn(`[Modules] Skipping "${id}" - missing dependencies: ${missingDeps.join(', ')}`);
  }

  // Create progress state for modules that will actually load
  const moduleProgress: ModuleProgress[] = toLoad.map((m) => ({
    id: m.id,
    name: m.name,
    status: 'pending' as const,
    icon: m.icon ?? 'Package',
  }));

  const updateProgress = (moduleId: string, status: ModuleProgress['status']) => {
    const mod = moduleProgress.find((m) => m.id === moduleId);
    if (mod) mod.status = status;
    onProgress?.({
      phase: 'modules',
      modules: [...moduleProgress],
      currentModule: mod?.name ?? null,
    });
  };

  // Load modules in dependency order
  for (const modInfo of toLoad) {
    updateProgress(modInfo.id, 'loading');

    try {
      await loadModule(modInfo.ModuleClass, {
        id: modInfo.id,
        name: modInfo.name,
        version: '2.0.0',
        description: modInfo.description,
      });
      updateProgress(modInfo.id, 'complete');
      console.debug(`[Modules] Loaded: ${modInfo.id}`);
    } catch (err) {
      console.error(`[Modules] Failed to load ${modInfo.id}:`, err);
      updateProgress(modInfo.id, 'error');
    }
  }

  console.debug('[Modules] Built-in modules loaded');

  // Phase 3: Load external modules
  onProgress?.({ phase: 'external', modules: moduleProgress, currentModule: null });
  await initializeExternalModules();

  // Phase 4: Complete
  onProgress?.({ phase: 'complete', modules: moduleProgress, currentModule: null });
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
} from '@/lib/maestro-sdk/types';
export { ModuleRenderer, useModule, useModulesByDisplayMode } from '@/lib/module-runtime';
