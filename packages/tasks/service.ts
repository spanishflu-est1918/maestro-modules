/**
 * Tasks Service
 *
 * Provides access to the tasks store for other modules and the main app.
 * Register this service in TasksModule.onload() so consumers
 * can access it without cross-module imports.
 */

import type { TasksService } from './types';
import {
  useTasksStore,
  getTasksStore,
  tasksSelectors,
  tasksActions,
  tasksHistory,
} from './store';
import { subscribe } from 'valtio';

/**
 * Create the tasks service instance
 */
export function createTasksService(): TasksService {
  return {
    useStore: useTasksStore,
    getStore: getTasksStore,
    selectors: {
      getTasksForSpace: tasksSelectors.getTasksForSpace.bind(tasksSelectors),
      getTasksByStatus: tasksSelectors.getTasksByStatus.bind(tasksSelectors),
      getSurfacedTasks: tasksSelectors.getSurfacedTasks.bind(tasksSelectors),
      getTaskCounts: tasksSelectors.getTaskCounts.bind(tasksSelectors),
      getTask: tasksSelectors.getTask.bind(tasksSelectors),
      getArchivedTasks: tasksSelectors.getArchivedTasks.bind(tasksSelectors),
      getFavouritedTasks: tasksSelectors.getFavouritedTasks.bind(tasksSelectors),
      getFavouritedCount: tasksSelectors.getFavouritedCount.bind(tasksSelectors),
    },
    actions: {
      addTask: tasksActions.addTask.bind(tasksActions),
      updateTask: tasksActions.updateTask.bind(tasksActions),
      toggleComplete: tasksActions.toggleComplete.bind(tasksActions),
      toggleFavourite: tasksActions.toggleFavourite.bind(tasksActions),
      unfavouriteTask: tasksActions.unfavouriteTask.bind(tasksActions),
      archiveTask: tasksActions.archiveTask.bind(tasksActions),
      archiveCompleted: tasksActions.archiveCompleted.bind(tasksActions),
      reorderTasks: tasksActions.reorderTasks.bind(tasksActions),
      moveToSpace: tasksActions.moveToSpace.bind(tasksActions),
      moveToStatus: tasksActions.moveToStatus.bind(tasksActions),
    },
    history: {
      undo: () => tasksHistory.undo(),
      redo: () => tasksHistory.redo(),
      canUndo: () => tasksHistory.canUndo(),
      canRedo: () => tasksHistory.canRedo(),
      getIndex: () => tasksHistory.history?.index ?? 0,
      subscribe: (callback: () => void) => subscribe(tasksHistory, callback),
    },
  };
}
