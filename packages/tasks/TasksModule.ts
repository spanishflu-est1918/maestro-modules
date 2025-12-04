/**
 * Tasks Module (v2 - Unified)
 *
 * One unified task system with two views:
 * - Embedded: Surfaced tasks in Space cards (quick glance, fast capture)
 * - Tab: Full Kanban board (deep work, organization)
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { TasksTab } from './TasksTab';
import { TasksEmbedded } from './TasksEmbedded';
import { runTasksMigration } from './migration';

export default class TasksModule extends MaestroModule {
  async onload() {
    // Run migration from old stores if needed
    await runTasksMigration();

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
      shortcut: 'Cmd+Shift+A',
      callback: () => this.quickAddTask(),
    });

    console.debug('[TasksModule] Loaded (v2 unified)');
  }

  onunload() {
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
}
