/**
 * Tasks Module Types (Unified)
 *
 * One task system, two views:
 * - Embedded: Quick glance in Space cards
 * - Tab: Full Kanban board
 */

import type { SyncMeta } from '@/types';

// Status flow: inbox → todo → in-progress → done → archived
export type TaskStatus = 'inbox' | 'todo' | 'in-progress' | 'done' | 'archived';

// Priority levels
export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low' | 'none';

/**
 * The unified Task type.
 * Tasks belong to Spaces (via spaceId).
 */
export interface Task {
  id: string;
  spaceId: string;
  title: string;
  description?: string;

  // Status & priority
  status: TaskStatus;
  priority: TaskPriority;

  // Organization
  labels: string[];
  position: number; // For ordering within status column

  // Favourites (cross-space collection)
  isFavourited?: boolean;
  favouritedAt?: Date;

  // Timestamps
  createdAt: Date;
  updatedAt?: Date;
  completedAt?: Date;
  archivedAt?: Date;

  // Sync metadata for cross-device persistence
  _sync?: SyncMeta;
}

/**
 * Props for the embedded Tasks view (SpaceCard widget)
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
  showStats?: boolean;
}

/**
 * Column configuration for Kanban board
 */
export interface TaskColumn {
  id: TaskStatus;
  title: string;
  showInBoard: boolean;
}

/**
 * Default columns for the Kanban board
 * (archived is hidden by default)
 */
export const TASK_COLUMNS: TaskColumn[] = [
  { id: 'inbox', title: 'Inbox', showInBoard: true },
  { id: 'todo', title: 'Todo', showInBoard: true },
  { id: 'in-progress', title: 'In Progress', showInBoard: true },
  { id: 'done', title: 'Done', showInBoard: true },
  { id: 'archived', title: 'Archived', showInBoard: false },
];

/**
 * Priority display configuration
 */
export const PRIORITY_CONFIG: Record<TaskPriority, { label: string; emoji: string; order: number }> = {
  urgent: { label: 'Urgent', emoji: '🔴', order: 0 },
  high: { label: 'High', emoji: '🟠', order: 1 },
  medium: { label: 'Medium', emoji: '🟡', order: 2 },
  low: { label: 'Low', emoji: '🔵', order: 3 },
  none: { label: 'None', emoji: '', order: 4 },
};

/**
 * Status display configuration
 */
export const STATUS_CONFIG: Record<TaskStatus, { label: string; order: number }> = {
  inbox: { label: 'Inbox', order: 0 },
  todo: { label: 'Todo', order: 1 },
  'in-progress': { label: 'In Progress', order: 2 },
  done: { label: 'Done', order: 3 },
  archived: { label: 'Archived', order: 4 },
};
