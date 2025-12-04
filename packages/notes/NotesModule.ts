/**
 * Notes Module (v2)
 *
 * Provides note-taking with surfacing support:
 * - Tab: Full Obsidian-like panel with sidebar and editor
 * - SpaceWidget: Stacked collapsible editors for surfaced notes
 * - Surfacing: Any note can be "surfaced" to appear in embedded view
 * - Scratchpad: Default note auto-created per space
 * - Commands: Create new note, toggle surfacing
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { NotesTab } from './NotesTab';
import { NotesEmbedded } from './NotesEmbedded';
import { notesActions } from '@/stores/notes.store';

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

    // Register the space widget (stacked surfaced notes)
    this.registerSpaceWidget({
      id: 'notes-widget',
      component: NotesEmbedded,
      section: 'body',
      order: 20, // After tasks
    });

    // Register new note command
    this.addCommand({
      id: 'new-note',
      name: 'Create New Note',
      shortcut: 'Cmd+Shift+N',
      callback: () => void this.createNote(),
    });

    // Register command to create surfaced note
    this.addCommand({
      id: 'new-surfaced-note',
      name: 'Create New Surfaced Note',
      callback: () => void this.createSurfacedNote(),
    });

    // Register command to open notes tab
    this.addCommand({
      id: 'open-notes',
      name: 'Open Notes',
      callback: () => void this.openNotesTab(),
    });

    // Migrate existing notes on load
    notesActions.migrateNotes();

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

  private createSurfacedNote() {
    const { activeSpace } = this.app.workspace;
    if (activeSpace) {
      const name = `Note ${Date.now()}`;
      notesActions.createNote(activeSpace.id, name, undefined, { isSurfaced: true });
    }
  }

  private openNotesTab() {
    const { activeSpace } = this.app.workspace;
    if (activeSpace) {
      void this.openTab('notes', { spaceId: activeSpace.id });
    }
  }
}

