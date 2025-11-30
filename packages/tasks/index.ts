/**
 * Tasks Module
 *
 * Provides task management with two display modes:
 * - Embedded: Simple task list for SpaceCard
 * - Tab: Full Kanban board with columns
 */

import { moduleRegistry } from '@/lib/module-registry';
import { manifest } from './manifest';
import { TasksEmbedded } from './TasksEmbedded';
import { TasksTab } from './TasksTab';

// Register the module
moduleRegistry.register(manifest, {
  embedded: TasksEmbedded,
  tab: TasksTab,
});

// Export for direct imports if needed
export { manifest } from './manifest';
export { TasksEmbedded } from './TasksEmbedded';
export { TasksTab } from './TasksTab';
export * from './types';

