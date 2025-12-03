/**
 * Notes Module (v2)
 *
 * Provides note-taking with:
 * - Tab: Full Obsidian-like panel with sidebar and editor
 * - SpaceWidget: Inline Lexical editor in SpaceCard
 * - Command: Create new note
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { NotesTab } from './NotesTab';
import { NotesEmbedded } from './NotesEmbedded';

export default class NotesModule extends MaestroModule {
  onload() {
    // Register the tab view (full notes panel)
    this.registerTab({
      id: 'notes',
      name: 'Notes',
      icon: 'FileText',
      component: NotesTab,
      defaultProps: { viewMode: 'panel' },
    });

    // Register the space widget (inline editor)
    this.registerSpaceWidget({
      id: 'notes-widget',
      component: NotesEmbedded,
      section: 'body',
      order: 20, // After tasks
      collapsible: true,
      label: 'Notes',
      icon: 'FileText',
    });

    // Register new note command
    this.addCommand({
      id: 'new-note',
      name: 'Create New Note',
      shortcut: 'Cmd+Shift+N',
      callback: () => void this.createNote(),
    });

    console.debug('[NotesModule] Loaded');
  }

  onunload() {
    console.debug('[NotesModule] Unloaded');
  }

  private createNote() {
    const { activeSpace } = this.app.workspace;
    if (activeSpace) {
      // Open notes tab and create a new note
      void this.openTab('notes', { createNew: true });
    }
  }
}

