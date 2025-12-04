/**
 * Tasks Module Manifest
 */

import type { ModuleManifest } from '@/lib/module-types';

export const manifest: ModuleManifest = {
  id: 'tasks',
  name: 'Tasks',
  version: '2.0.0', // Unified task system
  icon: 'CheckSquare',

  displayModes: {
    embedded: {
      component: 'TasksEmbedded',
      defaultProps: { compact: true },
    },
    tab: {
      component: 'TasksTab',
      defaultProps: { showStats: true },
    },
  },

  // Unified storage key (migrated from old stores)
  storageKey: 'maestro-tasks-unified',

  permissions: ['storage', 'spaces'],
};
