/**
 * Space Notes Module (v2)
 *
 * Provides space-scoped note editing functionality:
 * - SpaceWidget: Lexical rich text editor for space notes
 * - Commands: Quick access to notes
 *
 * Notes are stored on the space itself (space.notesContent) as serialized
 * Lexical EditorState JSON. Supports markdown shortcuts.
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { SpaceNotesWidget } from './components/SpaceNotesWidget';

export default class SpaceNotesModule extends MaestroModule {
  async onload() {
    // Register the space notes widget (collapsible in body)
    this.registerSpaceWidget({
      id: 'space-notes',
      component: SpaceNotesWidget,
      section: 'body',
      collapsible: true,
      label: 'Notes',
      icon: 'FileText',
      order: 20,
    });

    // Register focus command
    this.addCommand({
      id: 'focus-notes',
      name: 'Focus Space Notes',
      shortcut: 'Cmd+Shift+O',
      callback: () => this.focusNotes(),
    });

    console.log('[SpaceNotesModule] Loaded');
  }

  onunload() {
    console.log('[SpaceNotesModule] Unloaded');
  }

  private focusNotes() {
    // Focus the notes editor in the active space
    const { activeSpace } = this.app.workspace;
    if (activeSpace) {
      const editor = document.querySelector(
        `[data-space-notes="${activeSpace.id}"]`
      ) as HTMLElement;
      if (editor) {
        editor.focus();
      }
    }
  }
}
