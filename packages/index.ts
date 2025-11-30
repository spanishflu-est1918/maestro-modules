/**
 * Modules Registration
 *
 * This file imports all modules, which triggers their self-registration
 * with the module registry.
 */

// Import modules to trigger their registration
import './tasks';
import './notes';

// Future modules will be imported here:
// import './agents';

// Re-export module registry and types for convenience
export { moduleRegistry } from '@/lib/module-registry';
export type {
  ModuleManifest,
  ModuleComponents,
  LoadedModule,
  ModuleProps,
  ModuleRendererProps,
} from '@/lib/module-types';
export { ModuleRenderer, useModule, useModulesByDisplayMode } from '@/lib/module-runtime';

