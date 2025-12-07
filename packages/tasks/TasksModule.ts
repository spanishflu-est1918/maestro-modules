/**
 * Tasks Module (v2 - Unified)
 *
 * One unified task system with two views:
 * - Embedded: Surfaced tasks in Space cards (quick glance, fast capture)
 * - Tab: Full Kanban board (deep work, organization)
 * - MCP Tools: list_tasks, create_task, toggle_task, archive_completed_tasks
 */

import { z } from 'zod';
import { MaestroModule } from '@/lib/maestro-sdk';
import { TasksTab } from './TasksTab';
import { TasksEmbedded } from './TasksEmbedded';
import { TasksSync } from './TasksSync';
import { FavouritesOverlay, FavouritesStatusBarItem } from './components/favourites';
import { createTasksService } from './service';
import { registerModuleHistory, unregisterModuleHistory } from '@/stores/history.store';
import { tasksHistory, tasksSelectors, tasksActions } from './store';

export default class TasksModule extends MaestroModule {
  onload() {
    // Register the tasks service for other modules to consume
    this.app.services.register('tasks', createTasksService());

    // Register history for global undo/redo support
    registerModuleHistory('tasks', () => ({
      undo: () => tasksHistory.undo(),
      redo: () => tasksHistory.redo(),
      canUndo: () => tasksHistory.canUndo(),
      canRedo: () => tasksHistory.canRedo(),
      getIndex: () => tasksHistory.history?.index ?? 0,
    }));

    // Register the tab view (Kanban board)
    this.registerTab({
      id: 'tasks',
      name: 'Tasks',
      icon: 'CheckSquare',
      component: TasksTab,
      defaultProps: { showStats: true },
    });

    // Register the space widget (embedded task list)
    this.registerSpaceWidget({
      id: 'tasks-widget',
      component: TasksEmbedded,
      section: 'body',
      order: 10,
    });

    // Register quick add command
    this.addCommand({
      id: 'add-task',
      name: 'Add Task',
      shortcut: 'Cmd+Shift+A',
      callback: () => this.quickAddTask(),
    });

    // Register sync overlay (handles IPC with main process)
    this.registerOverlay({
      id: 'tasks-sync',
      component: TasksSync,
      order: 1000, // Load after other overlays
    });

    // Register the favourites overlay (modal)
    this.registerOverlay({
      id: 'favourites-modal',
      component: FavouritesOverlay,
      order: 10,
    });

    // Register favourites button in status bar
    this.addStatusBarItem({
      id: 'favourites-button',
      component: FavouritesStatusBarItem,
      position: 'right',
      order: 80,
    });

    // Register favourites toggle command
    this.addCommand({
      id: 'toggle-favourites',
      name: 'Toggle Favourites',
      shortcut: 'Cmd+Shift+F',
      callback: () => this.toggleFavourites(),
    });

    // Register MCP tools for AI access to tasks
    this.registerTasksMcpTools();

    console.debug('[TasksModule] Loaded (v2 unified)');
  }

  /**
   * Register MCP tools for task management
   */
  private registerTasksMcpTools() {
    this.registerMcpTool({
      name: 'list_tasks',
      description: 'List tasks for a space. Returns both active and optionally archived tasks.',
      inputSchema: z.object({
        spaceId: z.string().describe('Space ID to get tasks for'),
        includeArchived: z.boolean().optional().describe('Include archived tasks'),
      }),
      annotations: { readOnlyHint: true },
      handler: (args) => {
        const tasks = tasksSelectors.getTasksForSpace(args.spaceId);
        const archivedTasks = args.includeArchived ? tasksSelectors.getArchivedTasks(args.spaceId) : [];
        const counts = tasksSelectors.getTaskCounts(args.spaceId);

        const result = {
          active: tasks.map((t) => ({
            id: t.id,
            content: t.title,
            completed: t.status === 'done',
            favourite: t.isFavourited === true,
          })),
          archived: archivedTasks.map((t) => ({
            id: t.id,
            content: t.title,
            completed: t.status === 'done',
          })),
          incompleteCount: counts.active,
        };
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'create_task',
      description: 'Create a new task in a space.',
      inputSchema: z.object({
        spaceId: z.string().describe('Space ID to create the task in'),
        content: z.string().describe('Task content/description'),
      }),
      handler: (args) => {
        const task = tasksActions.addTask(args.spaceId, args.content);
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({ success: true, taskId: task.id, content: task.title }),
            },
          ],
        };
      },
    });

    this.registerMcpTool({
      name: 'toggle_task',
      description: 'Toggle a task between completed and incomplete.',
      inputSchema: z.object({
        taskId: z.string().describe('The ID of the task to toggle'),
      }),
      annotations: { idempotentHint: true },
      handler: (args) => {
        tasksActions.toggleComplete(args.taskId);
        const task = tasksSelectors.getTask(args.taskId);
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                success: true,
                taskId: args.taskId,
                completed: task?.status === 'done',
              }),
            },
          ],
        };
      },
    });

    this.registerMcpTool({
      name: 'archive_completed_tasks',
      description: 'Archive all completed tasks in a space.',
      inputSchema: z.object({
        spaceId: z.string().describe('Space ID to archive completed tasks in'),
      }),
      annotations: { destructiveHint: true },
      handler: (args) => {
        tasksActions.archiveCompleted(args.spaceId);
        return {
          content: [{ type: 'text' as const, text: `Archived completed tasks in space: ${args.spaceId}` }],
        };
      },
    });
  }

  onunload() {
    // Unregister from global history
    unregisterModuleHistory('tasks');
    console.debug('[TasksModule] Unloaded');
  }

  private quickAddTask() {
    // Focus the task input in the active space
    const { activeSpace } = this.app.workspace;
    if (activeSpace) {
      const input = document.querySelector(
        `[data-space-task-input="${activeSpace.id}"]`
      ) as HTMLInputElement;
      if (input) {
        input.focus();
      }
    }
  }

  private toggleFavourites() {
    // Emit event that FavouritesOverlay listens to
    window.dispatchEvent(new CustomEvent('favourites:toggle'));
  }
}
