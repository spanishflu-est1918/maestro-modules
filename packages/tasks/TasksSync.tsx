/**
 * TasksSync - IPC sync component for tasks module
 *
 * Handles syncing tasks to main process and listening for task commands.
 * Registered as an overlay by TasksModule.
 */

import { useEffect } from 'react';
import { useSpacesStore } from '@/stores/spaces.store';
import { useTasksStore, tasksSelectors, tasksActions } from './store';
import type { TaskItem } from '@/shared/types';

export function TasksSync() {
  const { spaces } = useSpacesStore();
  const tasksStore = useTasksStore();

  // Sync tasks to main process
  useEffect(() => {
    const tasksBySpace: Record<string, TaskItem[]> = {};

    for (const space of Object.values(spaces)) {
      const spaceTasks = tasksSelectors.getTasksForSpace(space.id);
      tasksBySpace[space.id] = spaceTasks.map(t => ({
        id: t.id,
        text: t.title,
        completed: t.status === 'done',
        createdAt: new Date(t.createdAt).toISOString(),
      }));
    }

    window.electron.send('tasks:update', tasksBySpace);
  }, [tasksStore.tasks, spaces]);

  // Listen for task IPC commands from main process
  useEffect(() => {
    const cleanupFns: Array<() => void> = [];

    cleanupFns.push(window.electron.on('tasks:toggle', (data) => {
      const { taskId } = data as { taskId: string };
      tasksActions.toggleComplete(taskId);
    }));

    cleanupFns.push(window.electron.on('tasks:create', (data) => {
      const { spaceId, content } = data as { spaceId: string; content: string };
      tasksActions.addTask(spaceId, content);
    }));

    cleanupFns.push(window.electron.on('tasks:delete', (data) => {
      const { taskId } = data as { taskId: string };
      tasksActions.archiveTask(taskId);
    }));

    cleanupFns.push(window.electron.on('tasks:update-content', (data) => {
      const { taskId, content } = data as { taskId: string; content: string };
      tasksActions.updateTask(taskId, { title: content });
    }));

    return () => {
      cleanupFns.forEach(fn => fn());
    };
  }, []);

  return null;
}
