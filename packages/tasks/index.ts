/**
 * Tasks Module
 *
 * Unified task system with two views:
 * - Embedded: Surfaced tasks in Space cards
 * - Tab: Full Kanban board
 */

// v2 module class (main entry point)
export { default as TasksModule } from './TasksModule';

// Components
export { TasksEmbedded } from './TasksEmbedded';
export { TasksTab } from './TasksTab';

// Manifest
export { manifest } from './manifest';

// Types (includes TasksService interface)
export * from './types';

// Service factory (for module registration)
export { createTasksService } from './service';

// Store
export {
  tasksHistory,
  tasksSelectors,
  tasksActions,
  tasksUndoRedo,
  useTasksStore,
  getTasksStore,
} from './store';

// Hooks
export {
  useEmbeddedTasks,
  useKanbanTasks,
  useTaskDetail,
} from './hooks';
