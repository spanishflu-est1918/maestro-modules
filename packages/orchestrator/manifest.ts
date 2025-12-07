/**
 * Orchestrator Module Manifest
 */

import type { ModuleManifest } from '@/lib/maestro-sdk/types';

export const manifest: ModuleManifest = {
  id: 'orchestrator',
  name: 'Orchestrator',
  version: '1.0.0',
  icon: 'Play',

  displayModes: {
    // Widget only - no tab view
  },

  // Workflow data is stored on Space.workflow
  storageKey: 'maestro-orchestrator',

  permissions: ['storage', 'spaces'],
};


