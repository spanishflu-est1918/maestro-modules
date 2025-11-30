/**
 * Tasks Module Manifest
 */

import type { ModuleManifest } from '@/lib/module-types';

export const manifest: ModuleManifest = {
  id: 'tasks',
  name: 'Tasks',
  version: '1.0.0',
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

  // Uses two storage keys:
  // - maestro-workspace-tasks: Simple tasks for SpaceCard
  // - maestro-tasks: Full Kanban board tasks
  storageKey: 'maestro-workspace-tasks',

  permissions: ['storage', 'spaces'],
};

