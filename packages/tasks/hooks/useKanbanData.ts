/**
 * Kanban Board Data Hook
 *
 * Internal hook that wraps the tasks store for the Kanban board (tab view).
 * Provides grouped tasks by status and all necessary actions.
 *
 * NOTE: Built-in modules use existing stores for backward compatibility.
 * Future user-created modules should use useMaestroStorage directly.
 */

import { useCallback, useMemo } from 'react';
import {
  useTasksStore,
  tasksActions,
  tasksComputed,
  tasksHistory,
  type Task,
  type TaskStatus,
} from '@/stores/tasks.store';

export interface KanbanDataResult {
  /** All tasks for a board */
  tasks: Task[];
  /** Tasks grouped by status */
  tasksByColumn: Record<TaskStatus, Task[]>;
  /** Stats for the board */
  stats: {
    active: number;
    completedToday: number;
    timeToday: number;
  };
  /** Add a new task */
  addTask: (title: string, status?: TaskStatus) => Task;
  /** Move task to a new status */
  moveTask: (taskId: string, status: TaskStatus) => void;
  /** Start a task (sets to active) */
  startTask: (taskId: string) => void;
  /** Pause a task */
  pauseTask: (taskId: string) => void;
  /** Complete a task */
  completeTask: (taskId: string) => void;
  /** Delete a task */
  deleteTask: (taskId: string) => void;
  /** Update task details */
  updateTask: (taskId: string, updates: Partial<Task>) => void;
  /** Archive completed tasks */
  archiveCompleted: () => void;
  /** Undo last change */
  undo: () => void;
  /** Redo last undone change */
  redo: () => void;
  /** Whether undo is available */
  canUndo: boolean;
  /** Whether redo is available */
  canRedo: boolean;
}

/**
 * Convert a readonly task from valtio snapshot to a mutable Task object.
 * Required because valtio snapshots are deeply readonly.
 */
const toMutableTask = (t: DeepReadonly<Task>): Task => ({
  ...t,
  sessions: t.sessions.map(s => ({ ...s })),
  linkedTabIds: [...t.linkedTabIds],
  linkedAppIds: [...t.linkedAppIds],
  linkedNoteIds: [...t.linkedNoteIds],
  labels: [...t.labels],
} as Task);

// Helper type for deeply readonly objects from valtio
type DeepReadonly<T> = {
  readonly [P in keyof T]: T[P] extends (infer U)[]
    ? readonly U[]
    : T[P] extends object
    ? DeepReadonly<T[P]>
    : T[P];
};

/**
 * Hook for accessing Kanban board data in the Tasks module.
 *
 * @param boardTabId - The tab/board ID to get tasks for
 */
export function useKanbanData(boardTabId: string): KanbanDataResult {
  const snap = useTasksStore();

  // Get tasks for this board, grouped by status
  const { tasks, tasksByColumn } = useMemo(() => {
    const boardTasks = snap.tasks
      .filter((t) => t.boardTabId === boardTabId)
      .map(toMutableTask);
    
    const grouped: Record<TaskStatus, Task[]> = {
      inbox: boardTasks.filter((t) => t.status === 'inbox'),
      next: boardTasks.filter((t) => t.status === 'next'),
      active: boardTasks.filter((t) => t.status === 'active'),
      done: boardTasks.filter((t) => t.status === 'done'),
      archived: boardTasks.filter((t) => t.status === 'archived'),
    };
    return { tasks: boardTasks, tasksByColumn: grouped };
  }, [snap.tasks, boardTabId]);

  // Stats
  const stats = tasksComputed.stats;

  // Actions bound to boardTabId
  const addTask = useCallback(
    (title: string, status: TaskStatus = 'inbox') => {
      return tasksActions.addTask(boardTabId, title, status);
    },
    [boardTabId]
  );

  const moveTask = useCallback((taskId: string, status: TaskStatus) => {
    tasksActions.moveTask(taskId, status);
  }, []);

  const startTask = useCallback((taskId: string) => {
    tasksActions.startTask(taskId);
  }, []);

  const pauseTask = useCallback((taskId: string) => {
    tasksActions.pauseTask(taskId);
  }, []);

  const completeTask = useCallback((taskId: string) => {
    tasksActions.completeTask(taskId);
  }, []);

  const deleteTask = useCallback((taskId: string) => {
    tasksActions.deleteTask(taskId);
  }, []);

  const updateTask = useCallback((taskId: string, updates: Partial<Task>) => {
    tasksActions.updateTask(taskId, updates);
  }, []);

  const archiveCompleted = useCallback(() => {
    tasksActions.archiveCompleted(boardTabId);
  }, [boardTabId]);

  const undo = useCallback(() => {
    if (tasksHistory.canUndo()) {
      tasksHistory.undo();
    }
  }, []);

  const redo = useCallback(() => {
    if (tasksHistory.canRedo()) {
      tasksHistory.redo();
    }
  }, []);

  const canUndo = tasksHistory.canUndo();
  const canRedo = tasksHistory.canRedo();

  return {
    tasks,
    tasksByColumn,
    stats,
    addTask,
    moveTask,
    startTask,
    pauseTask,
    completeTask,
    deleteTask,
    updateTask,
    archiveCompleted,
    undo,
    redo,
    canUndo,
    canRedo,
  };
}

