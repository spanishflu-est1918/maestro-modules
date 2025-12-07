/**
 * Tasks Module Routes
 *
 * HTTP API for task operations, used by mobile app.
 * Registered via RouteRegistry - no hardcoded imports needed.
 */

import { Hono } from 'hono';
import { mainServiceRegistry } from '@/lib/main-service-registry';

export const tasksRouter = new Hono();

// Type for tasks IPC handlers
interface TasksIpc {
  getCachedTasks: () => Record<string, Array<{ id: string; text: string; completed: boolean; createdAt: string }>>;
  requestToggleTask: (taskId: string) => void;
  requestCreateTask: (spaceId: string, content: string) => void;
  requestDeleteTask: (taskId: string) => void;
  requestUpdateTask: (taskId: string, content: string) => void;
}

// Helper to get tasks IPC handlers from main service registry
function getTasksIpc(): TasksIpc | null {
  return mainServiceRegistry.tryGet<TasksIpc>('tasks-ipc');
}

// Get all tasks for a space
tasksRouter.get('/spaces/:spaceId', (c) => {
  const spaceId = c.req.param('spaceId');
  const ipc = getTasksIpc();

  if (!ipc) {
    return c.json({ error: 'tasks_service_unavailable' }, 503);
  }

  const allTasks = ipc.getCachedTasks();
  const spaceTasks = allTasks[spaceId] || [];

  return c.json({ tasks: spaceTasks });
});

// Create a new task
tasksRouter.post('/spaces/:spaceId', async (c) => {
  const spaceId = c.req.param('spaceId');
  const { content } = await c.req.json<{ content?: string }>();
  const ipc = getTasksIpc();

  if (!ipc) {
    return c.json({ error: 'tasks_service_unavailable' }, 503);
  }

  if (!content?.trim()) {
    return c.json({ error: 'content_required' }, 400);
  }

  ipc.requestCreateTask(spaceId, content.trim());
  return c.json({ success: true });
});

// Toggle task completion
tasksRouter.post('/:taskId/toggle', (c) => {
  const taskId = c.req.param('taskId');
  const ipc = getTasksIpc();

  if (!ipc) {
    return c.json({ error: 'tasks_service_unavailable' }, 503);
  }

  ipc.requestToggleTask(taskId);
  return c.json({ success: true });
});

// Update task content
tasksRouter.patch('/:taskId', async (c) => {
  const taskId = c.req.param('taskId');
  const { content } = await c.req.json<{ content?: string }>();
  const ipc = getTasksIpc();

  if (!ipc) {
    return c.json({ error: 'tasks_service_unavailable' }, 503);
  }

  if (!content?.trim()) {
    return c.json({ error: 'content_required' }, 400);
  }

  ipc.requestUpdateTask(taskId, content.trim());
  return c.json({ success: true });
});

// Delete a task
tasksRouter.delete('/:taskId', (c) => {
  const taskId = c.req.param('taskId');
  const ipc = getTasksIpc();

  if (!ipc) {
    return c.json({ error: 'tasks_service_unavailable' }, 503);
  }

  ipc.requestDeleteTask(taskId);
  return c.json({ success: true });
});
