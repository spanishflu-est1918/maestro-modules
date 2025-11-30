/**
 * Tasks Module Types
 *
 * Re-exports types from the underlying stores for module consumers.
 */

// Re-export from workspace-tasks store (simple tasks for SpaceCard)
export type {
  WorkspaceTask,
} from '@/stores/workspace-tasks.store';

// Re-export from tasks store (full Kanban board)
export type {
  Task,
  TaskStatus,
  TaskPriority,
  TaskSession,
} from '@/stores/tasks.store';

/**
 * Props for the embedded Tasks view (SpaceCard)
 */
export interface TasksEmbeddedProps {
  spaceId: string;
  compact?: boolean;
}

/**
 * Props for the full Tasks tab view (Kanban board)
 */
export interface TasksTabProps {
  spaceId: string;
  tabId?: string;
  boardTabId?: string;
  showStats?: boolean;
}

