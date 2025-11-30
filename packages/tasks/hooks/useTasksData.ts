/**
 * Tasks Module Data Hook
 *
 * Internal hook that wraps the workspace-tasks store for the embedded view.
 * This provides the module API surface while using the existing store underneath.
 *
 * NOTE: Built-in modules use existing stores for backward compatibility.
 * Future user-created modules should use useMaestroStorage directly.
 */

import { useCallback, useMemo } from 'react';
import {
  useWorkspaceTasksStore,
  workspaceTasksActions,
  workspaceTasksComputed,
  workspaceTasksHistory,
  type WorkspaceTask,
} from '@/stores/workspace-tasks.store';

export interface TasksDataResult {
  /** All tasks for a space (non-archived, sorted by position) */
  tasks: WorkspaceTask[];
  /** Task IDs for drag-and-drop */
  taskIds: string[];
  /** Add a new task */
  addTask: (content: string) => WorkspaceTask;
  /** Toggle task completion */
  toggleTask: (taskId: string) => void;
  /** Update task content */
  updateTaskContent: (taskId: string, content: string) => void;
  /** Archive (soft delete) a task */
  archiveTask: (taskId: string) => void;
  /** Reorder tasks */
  reorderTasks: (orderedIds: string[]) => void;
  /** Toggle favourite status */
  toggleFavourite: (taskId: string) => void;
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
 * Hook for accessing tasks data in the Tasks module.
 *
 * @param spaceId - The space to get tasks for
 */
export function useTasksData(spaceId: string): TasksDataResult {
  const { tasks: allTasks } = useWorkspaceTasksStore();

  // Filter and sort tasks for this space
  const { tasks, taskIds } = useMemo(() => {
    const filtered = allTasks
      .filter((t) => t.spaceId === spaceId && !t.archivedAt)
      .sort((a, b) => a.position - b.position);
    return {
      tasks: filtered,
      taskIds: filtered.map((t) => t.id),
    };
  }, [allTasks, spaceId]);

  // Wrap actions with spaceId bound
  const addTask = useCallback(
    (content: string) => workspaceTasksActions.addTask(spaceId, content),
    [spaceId]
  );

  const toggleTask = useCallback((taskId: string) => {
    workspaceTasksActions.toggleTask(taskId);
  }, []);

  const updateTaskContent = useCallback((taskId: string, content: string) => {
    workspaceTasksActions.updateTaskContent(taskId, content);
  }, []);

  const archiveTask = useCallback((taskId: string) => {
    workspaceTasksActions.archiveTask(taskId);
  }, []);

  const reorderTasks = useCallback(
    (orderedIds: string[]) => {
      workspaceTasksActions.reorderTasks(spaceId, orderedIds);
    },
    [spaceId]
  );

  const toggleFavourite = useCallback((taskId: string) => {
    workspaceTasksActions.toggleFavourite(taskId);
  }, []);

  const undo = useCallback(() => {
    if (workspaceTasksHistory.canUndo()) {
      workspaceTasksHistory.undo();
    }
  }, []);

  const redo = useCallback(() => {
    if (workspaceTasksHistory.canRedo()) {
      workspaceTasksHistory.redo();
    }
  }, []);

  // Check undo/redo availability
  const canUndo = workspaceTasksHistory.canUndo();
  const canRedo = workspaceTasksHistory.canRedo();

  return {
    tasks,
    taskIds,
    addTask,
    toggleTask,
    updateTaskContent,
    archiveTask,
    reorderTasks,
    toggleFavourite,
    undo,
    redo,
    canUndo,
    canRedo,
  };
}

/**
 * Get computed values for tasks
 */
export function useTasksComputed() {
  return workspaceTasksComputed;
}

