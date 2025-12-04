/**
 * Tasks Module Hooks
 *
 * Unified hooks for both embedded and tab views.
 */

// Unified hooks
export {
  useEmbeddedTasks,
  useKanbanTasks,
  useTaskDetail,
} from './useTasks';

export type {
  UseEmbeddedTasksResult,
  UseKanbanTasksResult,
  UseTaskDetailResult,
} from './useTasks';
