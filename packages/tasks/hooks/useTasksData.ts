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
  type TaskWithDepth,
} from '@/stores/workspace-tasks.store';

export interface TasksDataResult {
  /** All tasks for a space (non-archived, sorted by position) */
  tasks: WorkspaceTask[];
  /** Tasks with depth info, flattened in display order */
  tasksWithDepth: TaskWithDepth[];
  /** Task IDs for drag-and-drop (in display order) */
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
  /** Move a task to a position, optionally nesting under a parent */
  moveTask: (taskId: string, targetIndex: number, parentId?: string) => void;
  /** Move a task to a different space */
  moveToSpace: (taskId: string, targetSpaceId: string) => void;
  /** Set a task's parent (for nesting) */
  setTaskParent: (taskId: string, parentId: string | undefined) => void;
  /** Get the depth of a task */
  getTaskDepth: (taskId: string) => number;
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

  // Get hierarchical tasks and flatten for display
  const { tasks, tasksWithDepth, taskIds } = useMemo(() => {
    // Get flat list for backward compatibility
    const filtered = allTasks
      .filter((t) => t.spaceId === spaceId && !t.archivedAt)
      .sort((a, b) => a.position - b.position);

    // Build hierarchical structure from the reactive allTasks (not from store directly)
    // This ensures reactivity when tasks change
    const spaceTasks = allTasks.filter((t) => t.spaceId === spaceId && !t.archivedAt);
    const maxDepth = 3;

    const buildTree = (parentId: string | undefined, depth: number): TaskWithDepth[] => {
      if (depth > maxDepth) return [];
      return spaceTasks
        .filter((t) => t.parentId === parentId)
        .sort((a, b) => a.position - b.position)
        .map((task) => ({
          ...task,
          depth,
          children: buildTree(task.id, depth + 1),
        }));
    };

    const tree = buildTree(undefined, 0);

    // Flatten tree into display order
    const flatten = (items: TaskWithDepth[]): TaskWithDepth[] => {
      const result: TaskWithDepth[] = [];
      for (const item of items) {
        result.push(item);
        if (item.children.length > 0) {
          result.push(...flatten(item.children));
        }
      }
      return result;
    };

    const withDepth = flatten(tree);

    return {
      tasks: filtered,
      tasksWithDepth: withDepth,
      taskIds: withDepth.map((t) => t.id),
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

  const moveTask = useCallback((taskId: string, targetIndex: number, parentId?: string) => {
    workspaceTasksActions.moveTask(taskId, targetIndex, parentId);
  }, []);

  const moveToSpace = useCallback((taskId: string, targetSpaceId: string) => {
    workspaceTasksActions.moveToSpace(taskId, targetSpaceId);
  }, []);

  const setTaskParent = useCallback((taskId: string, parentId: string | undefined) => {
    workspaceTasksActions.setTaskParent(taskId, parentId);
  }, []);

  const getTaskDepth = useCallback((taskId: string) => {
    return workspaceTasksComputed.getTaskDepth(taskId);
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
    tasksWithDepth,
    taskIds,
    addTask,
    toggleTask,
    updateTaskContent,
    archiveTask,
    reorderTasks,
    toggleFavourite,
    moveTask,
    moveToSpace,
    setTaskParent,
    getTaskDepth,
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

