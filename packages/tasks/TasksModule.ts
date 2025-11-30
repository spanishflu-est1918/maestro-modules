/**
 * Tasks Module (v2)
 *
 * Provides task management with:
 * - Tab: Full Kanban board with columns
 * - SpaceWidget: Simple task list in SpaceCard
 * - Command: Quick add task
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { TasksTab } from './TasksTab';
import { TasksEmbedded } from './TasksEmbedded';

export default class TasksModule extends MaestroModule {
  async onload() {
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
      collapsible: true,
      label: 'Tasks',
      icon: 'CheckSquare',
    });

    // Register quick add command
    this.addCommand({
      id: 'add-task',
      name: 'Add Task',
      shortcut: 'Cmd+Shift+A',  // A for Add (T is taken by restore tab)
      callback: () => this.quickAddTask(),
    });

    console.log('[TasksModule] Loaded');
  }

  onunload() {
    console.log('[TasksModule] Unloaded');
  }

  private quickAddTask() {
    // Focus the task input in the active space
    const { activeSpace } = this.app.workspace;
    if (activeSpace) {
      // Find and focus the task input
      const input = document.querySelector(
        `[data-space-task-input="${activeSpace.id}"]`
      ) as HTMLInputElement;
      if (input) {
        input.focus();
      }
    }
  }
}

