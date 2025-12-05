/**
 * Unified Tasks Hook
 *
 * Single hook for both embedded and tab views.
 * Uses the unified tasks store.
 */

import { useCallback, useMemo } from 'react';
import {
  useTasksStore,
  tasksSelectors,
  tasksActions,
  tasksUndoRedo,
} from '../store';
import type { Task, TaskStatus, TaskPriority } from '../types';

// ============================================================================
// Hook for Embedded View (Surfaced Tasks)
// ============================================================================

export interface UseEmbeddedTasksResult {
  /** Surfaced tasks (what needs attention NOW, max 5) */
  surfacedTasks: Task[];
  /** All task IDs for drag-drop */
  taskIds: string[];
  /** Task counts */
  counts: { total: number; completed: number; active: number };
  /** Add a new task (goes to inbox) */
  addTask: (title: string) => Task;
  /** Toggle task completion (checkbox) */
  toggleComplete: (taskId: string) => void;
  /** Update task title */
  updateTitle: (taskId: string, title: string) => void;
  /** Archive a task */
  archiveTask: (taskId: string) => void;
  /** Set task priority */
  setPriority: (taskId: string, priority: TaskPriority) => void;
  /** Undo/redo */
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

/**
 * Hook for embedded tasks view in Space cards.
 * Shows surfaced tasks (what needs attention NOW).
 */
export function useEmbeddedTasks(spaceId: string): UseEmbeddedTasksResult {
  // Subscribe to store changes
  const state = useTasksStore();

  // Get surfaced tasks, counts, and undo/redo state
  const { surfacedTasks, taskIds, counts, canUndo, canRedo } = useMemo(() => {
    const surfaced = tasksSelectors.getSurfacedTasks(spaceId);
    return {
      surfacedTasks: surfaced,
      taskIds: surfaced.map((t) => t.id),
      counts: tasksSelectors.getTaskCounts(spaceId),
      // Computed here so they update when store changes
      canUndo: tasksUndoRedo.canUndo(),
      canRedo: tasksUndoRedo.canRedo(),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- state.tasks triggers reactivity
  }, [state.tasks, spaceId]);

  // Actions
  const addTask = useCallback(
    (title: string) => tasksActions.addTask(spaceId, title),
    [spaceId]
  );

  const toggleComplete = useCallback((taskId: string) => {
    tasksActions.toggleComplete(taskId);
  }, []);

  const updateTitle = useCallback((taskId: string, title: string) => {
    tasksActions.updateTask(taskId, { title });
  }, []);

  const archiveTask = useCallback((taskId: string) => {
    tasksActions.archiveTask(taskId);
  }, []);

  const setPriority = useCallback((taskId: string, priority: TaskPriority) => {
    tasksActions.setPriority(taskId, priority);
  }, []);

  return {
    surfacedTasks,
    taskIds,
    counts,
    addTask,
    toggleComplete,
    updateTitle,
    archiveTask,
    setPriority,
    undo: tasksUndoRedo.undo,
    redo: tasksUndoRedo.redo,
    canUndo,
    canRedo,
  };
}

// ============================================================================
// Hook for Tab View (Full Kanban Board)
// ============================================================================

export interface UseKanbanTasksResult {
  /** All tasks for the space */
  tasks: Task[];
  /** Tasks grouped by status column */
  tasksByColumn: Record<TaskStatus, Task[]>;
  /** Task counts */
  counts: { total: number; completed: number; active: number };
  /** Add a new task to a specific column */
  addTask: (title: string, status?: TaskStatus) => Task;
  /** Move task to a different status column */
  moveToStatus: (taskId: string, status: TaskStatus) => void;
  /** Move task to a specific position in a column */
  moveToPosition: (taskId: string, status: TaskStatus, index: number) => void;
  /** Reorder tasks within a column */
  reorderInColumn: (status: TaskStatus, orderedIds: string[]) => void;
  /** Update task properties */
  updateTask: (taskId: string, updates: Partial<Omit<Task, 'id' | 'spaceId' | 'createdAt'>>) => void;
  /** Delete a task */
  deleteTask: (taskId: string) => void;
  /** Archive all completed tasks */
  archiveCompleted: () => void;
  /** Undo/redo */
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

/**
 * Hook for Kanban board view.
 * Provides full task management with columns.
 */
export function useKanbanTasks(spaceId: string): UseKanbanTasksResult {
  // Subscribe to store changes
  const state = useTasksStore();

  // Get tasks grouped by column and undo/redo state
  const { tasks, tasksByColumn, counts, canUndo, canRedo } = useMemo(() => {
    const allTasks = tasksSelectors.getTasksForSpace(spaceId);
    const byColumn = tasksSelectors.getTasksByColumn(spaceId);
    const taskCounts = tasksSelectors.getTaskCounts(spaceId);
    return {
      tasks: allTasks,
      tasksByColumn: byColumn,
      counts: taskCounts,
      // Computed here so they update when store changes
      canUndo: tasksUndoRedo.canUndo(),
      canRedo: tasksUndoRedo.canRedo(),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- state.tasks triggers reactivity
  }, [state.tasks, spaceId]);

  // Actions
  const addTask = useCallback(
    (title: string, status: TaskStatus = 'inbox') =>
      tasksActions.addTask(spaceId, title, { status }),
    [spaceId]
  );

  const moveToStatus = useCallback((taskId: string, status: TaskStatus) => {
    tasksActions.moveToStatus(taskId, status);
  }, []);

  const moveToPosition = useCallback(
    (taskId: string, status: TaskStatus, index: number) => {
      tasksActions.moveToPosition(taskId, status, index);
    },
    []
  );

  const reorderInColumn = useCallback(
    (status: TaskStatus, orderedIds: string[]) => {
      tasksActions.reorderInColumn(spaceId, status, orderedIds);
    },
    [spaceId]
  );

  const updateTask = useCallback(
    (taskId: string, updates: Partial<Omit<Task, 'id' | 'spaceId' | 'createdAt'>>) => {
      tasksActions.updateTask(taskId, updates);
    },
    []
  );

  const deleteTask = useCallback((taskId: string) => {
    tasksActions.deleteTask(taskId);
  }, []);

  const archiveCompleted = useCallback(() => {
    tasksActions.archiveCompleted(spaceId);
  }, [spaceId]);

  return {
    tasks,
    tasksByColumn,
    counts,
    addTask,
    moveToStatus,
    moveToPosition,
    reorderInColumn,
    updateTask,
    deleteTask,
    archiveCompleted,
    undo: tasksUndoRedo.undo,
    redo: tasksUndoRedo.redo,
    canUndo,
    canRedo,
  };
}

// ============================================================================
// Hook for Task Detail Panel
// ============================================================================

export interface UseTaskDetailResult {
  task: Task | undefined;
  updateTask: (updates: Partial<Omit<Task, 'id' | 'spaceId' | 'createdAt'>>) => void;
  setStatus: (status: TaskStatus) => void;
  setPriority: (priority: TaskPriority) => void;
  addLabel: (label: string) => void;
  removeLabel: (label: string) => void;
  archiveTask: () => void;
  deleteTask: () => void;
  toggleFavourite: () => void;
}

/**
 * Hook for task detail panel.
 * Provides focused operations on a single task.
 */
export function useTaskDetail(taskId: string | null): UseTaskDetailResult {
  // Subscribe to store changes
  const state = useTasksStore();

  // Get the task
  const task = useMemo(() => {
    if (!taskId) return undefined;
    return tasksSelectors.getTask(taskId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- state.tasks triggers reactivity
  }, [state.tasks, taskId]);

  // Actions
  const updateTask = useCallback(
    (updates: Partial<Omit<Task, 'id' | 'spaceId' | 'createdAt'>>) => {
      if (taskId) tasksActions.updateTask(taskId, updates);
    },
    [taskId]
  );

  const setStatus = useCallback(
    (status: TaskStatus) => {
      if (taskId) tasksActions.moveToStatus(taskId, status);
    },
    [taskId]
  );

  const setPriority = useCallback(
    (priority: TaskPriority) => {
      if (taskId) tasksActions.setPriority(taskId, priority);
    },
    [taskId]
  );

  const addLabel = useCallback(
    (label: string) => {
      if (taskId) tasksActions.addLabel(taskId, label);
    },
    [taskId]
  );

  const removeLabel = useCallback(
    (label: string) => {
      if (taskId) tasksActions.removeLabel(taskId, label);
    },
    [taskId]
  );

  const archiveTask = useCallback(() => {
    if (taskId) tasksActions.archiveTask(taskId);
  }, [taskId]);

  const deleteTask = useCallback(() => {
    if (taskId) tasksActions.deleteTask(taskId);
  }, [taskId]);

  const toggleFavourite = useCallback(() => {
    if (taskId) tasksActions.toggleFavourite(taskId);
  }, [taskId]);

  return {
    task,
    updateTask,
    setStatus,
    setPriority,
    addLabel,
    removeLabel,
    archiveTask,
    deleteTask,
    toggleFavourite,
  };
}
