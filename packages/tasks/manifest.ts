/**
 * Tasks Module Manifest
 */

import type { ModuleManifest } from '@/lib/maestro-sdk/types';

export const manifest: ModuleManifest = {
  id: 'tasks',
  name: 'Tasks',
  version: '2.0.0',
  icon: 'CheckSquare',
  description: 'Task management and tracking with timeline integration',
  category: 'productivity',
  canDisable: true,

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

  storageKey: 'maestro-tasks-unified',
  permissions: ['storage', 'spaces'],
};
