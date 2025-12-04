/**
 * Unified Tasks Store
 *
 * One store for all tasks. Same data, two presentations:
 * - Embedded: Surfaced tasks in Space cards
 * - Tab: Full Kanban board
 */

import { persistWithHistory } from '@/lib/persist-with-history';
import type { Task, TaskStatus, TaskPriority } from './types';
import { PRIORITY_CONFIG } from './types';

interface TasksState {
  tasks: Task[];
  /** Migration version to track data upgrades */
  _migrationVersion: number;
}

// Create proxy with history (undo/redo) and IndexedDB persistence
const {
  history: tasksHistory,
  useStore: useTasksStoreInternal,
} = await persistWithHistory<TasksState>(
  {
    tasks: [],
    _migrationVersion: 0,
  },
  'maestro-tasks-unified',
  {
    debounceTime: 500,
  }
);

export { tasksHistory };

// Getter for current store value
export const getTasksStore = () => tasksHistory.value;

/**
 * Hook for reactive tasks state - use this in components
 */
export const useTasksStore = useTasksStoreInternal;

// ============================================================================
// Computed Values & Selectors
// ============================================================================

export const tasksSelectors = {
  /**
   * Get all tasks for a space (excluding archived)
   */
  getTasksForSpace(spaceId: string): Task[] {
    return getTasksStore().tasks.filter(
      (t) => t.spaceId === spaceId && t.status !== 'archived'
    );
  },

  /**
   * Get tasks by status for a space
   */
  getTasksByStatus(spaceId: string, status: TaskStatus): Task[] {
    return getTasksStore()
      .tasks.filter((t) => t.spaceId === spaceId && t.status === status)
      .sort((a, b) => a.position - b.position);
  },

  /**
   * Get tasks grouped by status for Kanban board
   */
  getTasksByColumn(spaceId: string): Record<TaskStatus, Task[]> {
    const tasks = this.getTasksForSpace(spaceId);
    const grouped: Record<TaskStatus, Task[]> = {
      inbox: [],
      todo: [],
      'in-progress': [],
      done: [],
      archived: [],
    };

    tasks.forEach((task) => {
      grouped[task.status].push(task);
    });

    // Sort each column by position
    Object.keys(grouped).forEach((status) => {
      grouped[status as TaskStatus].sort((a, b) => a.position - b.position);
    });

    return grouped;
  },

  /**
   * Get surfaced tasks for embedded view.
   * Shows what needs attention NOW (max 5 tasks).
   *
   * Surfacing order:
   * 1. in-progress (you're working on these)
   * 2. todo with priority urgent or high
   * 3. todo by position
   * 4. inbox (unsorted, needs triage)
   */
  getSurfacedTasks(spaceId: string, limit?: number): Task[] {
    const tasks = this.getTasksForSpace(spaceId);

    // Never show done or archived in surfaced view
    const activeTasks = tasks.filter(
      (t) => t.status !== 'done' && t.status !== 'archived'
    );

    // Sort by surfacing priority
    const sorted = activeTasks.sort((a, b) => {
      // 1. in-progress first
      if (a.status === 'in-progress' && b.status !== 'in-progress') return -1;
      if (b.status === 'in-progress' && a.status !== 'in-progress') return 1;

      // 2. todo with high priority
      const aIsHighPriority = a.status === 'todo' && (a.priority === 'urgent' || a.priority === 'high');
      const bIsHighPriority = b.status === 'todo' && (b.priority === 'urgent' || b.priority === 'high');
      if (aIsHighPriority && !bIsHighPriority) return -1;
      if (bIsHighPriority && !aIsHighPriority) return 1;

      // Within high priority, sort by priority level
      if (aIsHighPriority && bIsHighPriority) {
        return PRIORITY_CONFIG[a.priority].order - PRIORITY_CONFIG[b.priority].order;
      }

      // 3. todo by position
      if (a.status === 'todo' && b.status === 'todo') {
        return a.position - b.position;
      }
      if (a.status === 'todo' && b.status !== 'todo') return -1;
      if (b.status === 'todo' && a.status !== 'todo') return 1;

      // 4. inbox last (among active tasks)
      return a.position - b.position;
    });

    return limit ? sorted.slice(0, limit) : sorted;
  },

  /**
   * Get task counts for a space
   */
  getTaskCounts(spaceId: string): { total: number; completed: number; active: number } {
    const tasks = getTasksStore().tasks.filter(
      (t) => t.spaceId === spaceId && t.status !== 'archived'
    );
    const completed = tasks.filter((t) => t.status === 'done').length;
    return {
      total: tasks.length,
      completed,
      active: tasks.length - completed,
    };
  },

  /**
   * Get a single task by ID
   */
  getTask(id: string): Task | undefined {
    return getTasksStore().tasks.find((t) => t.id === id);
  },

  /**
   * Get archived tasks for a space
   */
  getArchivedTasks(spaceId: string): Task[] {
    return getTasksStore()
      .tasks.filter((t) => t.spaceId === spaceId && t.status === 'archived')
      .sort((a, b) => {
        const aTime = a.archivedAt ? new Date(a.archivedAt).getTime() : 0;
        const bTime = b.archivedAt ? new Date(b.archivedAt).getTime() : 0;
        return bTime - aTime;
      });
  },

  /**
   * Get the next position for a new task in a status column
   */
  getNextPosition(spaceId: string, status: TaskStatus): number {
    const tasks = this.getTasksByStatus(spaceId, status);
    if (tasks.length === 0) return 0;
    return Math.max(...tasks.map((t) => t.position)) + 1;
  },

  /**
   * Get all favourited tasks across all spaces (non-archived)
   */
  getFavouritedTasks(): Task[] {
    return getTasksStore()
      .tasks.filter((t) => t.isFavourited && t.status !== 'archived')
      .sort((a, b) => {
        // Sort by favouritedAt (most recently favourited first)
        const aTime = a.favouritedAt ? new Date(a.favouritedAt).getTime() : 0;
        const bTime = b.favouritedAt ? new Date(b.favouritedAt).getTime() : 0;
        return bTime - aTime;
      });
  },

  /**
   * Get count of favourited tasks
   */
  getFavouritedCount(): number {
    return getTasksStore().tasks.filter((t) => t.isFavourited && t.status !== 'archived').length;
  },

  /**
   * Get favourited tasks grouped by spaceId
   */
  getFavouritedTasksBySpace(): Map<string, Task[]> {
    const tasks = this.getFavouritedTasks();
    const grouped = new Map<string, Task[]>();
    tasks.forEach((task) => {
      const existing = grouped.get(task.spaceId) || [];
      existing.push(task);
      grouped.set(task.spaceId, existing);
    });
    return grouped;
  },
};

// ============================================================================
// Actions
// ============================================================================

export const tasksActions = {
  /**
   * Add a new task
   */
  addTask(
    spaceId: string,
    title: string,
    options?: {
      status?: TaskStatus;
      priority?: TaskPriority;
      description?: string;
      labels?: string[];
    }
  ): Task {
    const store = getTasksStore();
    const status = options?.status ?? 'inbox';
    const position = tasksSelectors.getNextPosition(spaceId, status);

    const task: Task = {
      id: crypto.randomUUID(),
      spaceId,
      title,
      description: options?.description,
      status,
      priority: options?.priority ?? 'none',
      labels: options?.labels ?? [],
      position,
      createdAt: new Date(),
    };

    store.tasks.push(task);
    return task;
  },

  /**
   * Update a task's properties
   */
  updateTask(id: string, updates: Partial<Omit<Task, 'id' | 'spaceId' | 'createdAt'>>): void {
    const store = getTasksStore();
    const task = store.tasks.find((t) => t.id === id);
    if (!task) return;

    Object.assign(task, updates, { updatedAt: new Date() });
  },

  /**
   * Move a task to a different status (column)
   */
  moveToStatus(id: string, newStatus: TaskStatus): void {
    const store = getTasksStore();
    const task = store.tasks.find((t) => t.id === id);
    if (!task) return;

    const oldStatus = task.status;
    if (oldStatus === newStatus) return;

    // Get new position at end of target column
    const position = tasksSelectors.getNextPosition(task.spaceId, newStatus);

    task.status = newStatus;
    task.position = position;
    task.updatedAt = new Date();

    // Handle completion
    if (newStatus === 'done' && !task.completedAt) {
      task.completedAt = new Date();
    } else if (newStatus !== 'done' && oldStatus === 'done') {
      task.completedAt = undefined;
    }

    // Handle archival
    if (newStatus === 'archived') {
      task.archivedAt = new Date();
    } else if (oldStatus === 'archived') {
      task.archivedAt = undefined;
    }
  },

  /**
   * Reorder tasks within a status column
   */
  reorderInColumn(spaceId: string, status: TaskStatus, orderedIds: string[]): void {
    const store = getTasksStore();
    orderedIds.forEach((id, index) => {
      const task = store.tasks.find((t) => t.id === id);
      if (task && task.spaceId === spaceId && task.status === status) {
        task.position = index;
        task.updatedAt = new Date();
      }
    });
  },

  /**
   * Move a task to a specific position in a column
   */
  moveToPosition(id: string, targetStatus: TaskStatus, targetIndex: number): void {
    const store = getTasksStore();
    const task = store.tasks.find((t) => t.id === id);
    if (!task) return;

    const oldStatus = task.status;
    const spaceId = task.spaceId;

    // Get current tasks in target column (excluding the moving task)
    const columnTasks = store.tasks
      .filter((t) => t.spaceId === spaceId && t.status === targetStatus && t.id !== id)
      .sort((a, b) => a.position - b.position);

    // Insert at target position
    columnTasks.splice(targetIndex, 0, task);

    // Update all positions
    columnTasks.forEach((t, index) => {
      t.position = index;
      if (t.id !== id) t.updatedAt = new Date();
    });

    // Update task status
    task.status = targetStatus;
    task.updatedAt = new Date();

    // Handle completion/archival status changes
    if (targetStatus === 'done' && oldStatus !== 'done' && !task.completedAt) {
      task.completedAt = new Date();
    } else if (targetStatus !== 'done' && oldStatus === 'done') {
      task.completedAt = undefined;
    }

    if (targetStatus === 'archived' && oldStatus !== 'archived') {
      task.archivedAt = new Date();
    } else if (targetStatus !== 'archived' && oldStatus === 'archived') {
      task.archivedAt = undefined;
    }
  },

  /**
   * Toggle task completion (for embedded view checkbox)
   * Moves between current status and done
   */
  toggleComplete(id: string): void {
    const store = getTasksStore();
    const task = store.tasks.find((t) => t.id === id);
    if (!task) return;

    if (task.status === 'done') {
      // Move back to todo
      task.status = 'todo';
      task.completedAt = undefined;
      task.position = tasksSelectors.getNextPosition(task.spaceId, 'todo');
    } else {
      // Mark as done
      task.status = 'done';
      task.completedAt = new Date();
      task.position = tasksSelectors.getNextPosition(task.spaceId, 'done');
    }
    task.updatedAt = new Date();
  },

  /**
   * Set task priority
   */
  setPriority(id: string, priority: TaskPriority): void {
    const store = getTasksStore();
    const task = store.tasks.find((t) => t.id === id);
    if (task) {
      task.priority = priority;
      task.updatedAt = new Date();
    }
  },

  /**
   * Add a label to a task
   */
  addLabel(id: string, label: string): void {
    const store = getTasksStore();
    const task = store.tasks.find((t) => t.id === id);
    if (task && !task.labels.includes(label)) {
      task.labels.push(label);
      task.updatedAt = new Date();
    }
  },

  /**
   * Remove a label from a task
   */
  removeLabel(id: string, label: string): void {
    const store = getTasksStore();
    const task = store.tasks.find((t) => t.id === id);
    if (task) {
      task.labels = task.labels.filter((l) => l !== label);
      task.updatedAt = new Date();
    }
  },

  /**
   * Archive a task
   */
  archiveTask(id: string): void {
    this.moveToStatus(id, 'archived');
  },

  /**
   * Unarchive a task (move to inbox)
   */
  unarchiveTask(id: string): void {
    this.moveToStatus(id, 'inbox');
  },

  /**
   * Archive all completed tasks in a space
   */
  archiveCompleted(spaceId: string): void {
    const store = getTasksStore();
    const now = new Date();
    store.tasks.forEach((task) => {
      if (task.spaceId === spaceId && task.status === 'done') {
        task.status = 'archived';
        task.archivedAt = now;
        task.updatedAt = now;
      }
    });
  },

  /**
   * Delete a task permanently
   */
  deleteTask(id: string): void {
    const store = getTasksStore();
    const index = store.tasks.findIndex((t) => t.id === id);
    if (index >= 0) {
      store.tasks.splice(index, 1);
    }
  },

  /**
   * Delete all archived tasks for a space
   */
  deleteArchivedTasks(spaceId: string): void {
    const store = getTasksStore();
    store.tasks = store.tasks.filter(
      (t) => !(t.spaceId === spaceId && t.status === 'archived')
    );
  },

  /**
   * Toggle favourite status of a task
   */
  toggleFavourite(id: string): void {
    const store = getTasksStore();
    const task = store.tasks.find((t) => t.id === id);
    if (task) {
      if (task.isFavourited) {
        task.isFavourited = false;
        task.favouritedAt = undefined;
      } else {
        task.isFavourited = true;
        task.favouritedAt = new Date();
      }
      task.updatedAt = new Date();
    }
  },

  /**
   * Unfavourite a task
   */
  unfavouriteTask(id: string): void {
    const store = getTasksStore();
    const task = store.tasks.find((t) => t.id === id);
    if (task && task.isFavourited) {
      task.isFavourited = false;
      task.favouritedAt = undefined;
      task.updatedAt = new Date();
    }
  },

  /**
   * Reorder tasks in embedded view (drag-drop)
   */
  reorderTasks(spaceId: string, orderedIds: string[]): void {
    const store = getTasksStore();
    orderedIds.forEach((id, index) => {
      const task = store.tasks.find((t) => t.id === id && t.spaceId === spaceId);
      if (task) {
        task.position = index;
        task.updatedAt = new Date();
      }
    });
  },

  /**
   * Move a task to a different space
   */
  moveToSpace(id: string, newSpaceId: string): void {
    const store = getTasksStore();
    const task = store.tasks.find((t) => t.id === id);
    if (task && task.spaceId !== newSpaceId) {
      task.spaceId = newSpaceId;
      task.position = tasksSelectors.getNextPosition(newSpaceId, task.status);
      task.updatedAt = new Date();
    }
  },
};

// ============================================================================
// Undo/Redo
// ============================================================================

export const tasksUndoRedo = {
  undo: () => tasksHistory.undo(),
  redo: () => tasksHistory.redo(),
  canUndo: () => tasksHistory.canUndo(),
  canRedo: () => tasksHistory.canRedo(),
};
