/**
 * Notes Module (v2)
 *
 * Provides note-taking with surfacing support:
 * - Tab: Full Obsidian-like panel with sidebar and editor
 * - SpaceWidget: Stacked collapsible editors for surfaced notes
 * - Surfacing: Any note can be "surfaced" to appear in embedded view
 * - Scratchpad: Default note auto-created per space
 * - Commands: Create new note, toggle surfacing
 * - MCP Tools: list_notes, get_note, search_notes, create_note
 */

import { z } from 'zod';
import { MaestroModule } from '@/lib/maestro-sdk';
import { NotesTab } from './NotesTab';
import { NotesEmbedded } from './NotesEmbedded';
import { NotesSync } from './NotesSync';
import { notesActions, getNotesStore, notesSelectors } from '@/modules/notes/store';
import { createNotesService } from './service';
import { mcpSuccess } from '@/lib/mcp/types';

export default class NotesModule extends MaestroModule {
  onload() {
    // Register the notes service for other modules to access
    this.app.services.register('notes', createNotesService());

    // Register context provider for AI/copilot access to notes data
    this.registerContextProvider({
      id: 'notes-context',
      name: 'Notes Context',
      priority: 10,
      getContext: () => this.buildNotesContext(),
    });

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

    // Register sync overlay (handles IPC with main process for mobile API)
    this.registerOverlay({
      id: 'notes-sync',
      component: NotesSync,
      order: 1000, // Load after other overlays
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

    // Register MCP tools for AI access to notes
    this.registerNotesMcpTools();

    console.debug('[NotesModule] Loaded');
  }

  /**
   * Register MCP tools for notes management
   */
  private registerNotesMcpTools() {
    this.registerMcpTool({
      name: 'list_notes',
      description: 'List all notes in a space.',
      inputSchema: z.object({
        spaceId: z.string().describe('Space ID to get notes for'),
      }),
      annotations: { readOnlyHint: true },
      handler: (args) => {
        const notes = notesSelectors.getNotesBySpace(args.spaceId);
        const result = notes.map((n) => ({
          id: n.id,
          title: n.name,
          spaceId: n.spaceId,
          path: n.path,
          isPinned: n.isPinned,
          updatedAt: n.modifiedAt instanceof Date ? n.modifiedAt.getTime() : undefined,
        }));
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'get_note',
      description: 'Get the full content of a note by ID.',
      inputSchema: z.object({
        noteId: z.string().describe('The ID of the note to retrieve'),
      }),
      annotations: { readOnlyHint: true },
      handler: (args) => {
        const note = notesSelectors.getNoteById(args.noteId);
        if (!note) {
          return {
            content: [{ type: 'text' as const, text: JSON.stringify({ error: `Note not found: ${args.noteId}` }) }],
            isError: true,
          };
        }
        const result = {
          id: note.id,
          title: note.name,
          spaceId: note.spaceId,
          content: note.markdown || (typeof note.content === 'string' ? note.content : JSON.stringify(note.content)),
          path: note.path,
          isPinned: note.isPinned,
          createdAt: note.createdAt instanceof Date ? note.createdAt.getTime() : undefined,
          updatedAt: note.modifiedAt instanceof Date ? note.modifiedAt.getTime() : undefined,
        };
        return mcpSuccess(result);
      },
    });

    this.registerMcpTool({
      name: 'search_notes',
      description: 'Search notes by title or content.',
      inputSchema: z.object({
        query: z.string().describe('Search query'),
        spaceId: z.string().optional().describe('Limit search to a specific space'),
      }),
      annotations: { readOnlyHint: true },
      handler: (args) => {
        const notes = notesSelectors.searchNotes(args.query, args.spaceId);
        const result = notes.map((n) => ({
          id: n.id,
          title: n.name,
          spaceId: n.spaceId,
          snippet: (n.markdown || (typeof n.content === 'string' ? n.content : JSON.stringify(n.content))).slice(0, 200),
        }));
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'create_note',
      description: 'Create a new note in a space.',
      inputSchema: z.object({
        spaceId: z.string().describe('Space ID to create the note in'),
        title: z.string().describe('Title for the note'),
      }),
      handler: (args) => {
        const note = notesActions.createNote(args.spaceId, args.title);
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({ success: true, noteId: note.id, title: note.name }),
            },
          ],
        };
      },
    });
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

  /**
   * Build context data for AI/copilot tools.
   * Returns notes data for the active space.
   */
  private buildNotesContext(): Record<string, unknown> {
    const { activeSpace } = this.app.workspace;
    if (!activeSpace) {
      return { notes: [], activeNote: null, totalNotes: 0 };
    }

    const notesState = getNotesStore();
    const spaceNotes = notesSelectors.getNotesBySpace(activeSpace.id);

    const activeNoteData = notesState.activeNoteId
      ? notesSelectors.getNoteById(notesState.activeNoteId)
      : null;

    return {
      notes: spaceNotes.slice(0, 20).map((n) => ({
        id: n.id,
        name: n.name,
        path: n.path,
        isPinned: n.isPinned,
        tags: [...n.tags],
        snippet: (n.markdown || '').slice(0, 200),
      })),
      activeNote: activeNoteData
        ? {
            id: activeNoteData.id,
            name: activeNoteData.name,
            path: activeNoteData.path,
            tags: [...activeNoteData.tags],
            content: activeNoteData.markdown || '',
          }
        : null,
      totalNotes: notesState.notes.length,
    };
  }
}

