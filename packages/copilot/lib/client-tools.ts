import { z } from 'zod';
import { workspaceStore } from '@/stores/workspace.store';
import { spacesStore } from '@/stores/spaces.store';
import { notesStore } from '@/stores/notes.store';

export const clientTools = {
  get_workspace_summary: {
    description: 'Get a summary of all spaces and their active tabs',
    parameters: z.object({}),
    execute: async () => {
      const spaces = spacesStore.map(s => ({
        id: s.id,
        name: s.name,
        isActive: s.isActive,
        tabs: workspaceStore.tabs
          .filter(t => t.spaceId === s.id)
          .map(t => ({ id: t.id, title: t.title, type: t.type, url: t.url }))
      }));
      return spaces;
    },
  },

  read_active_file: {
    description: 'Read the content of the currently focused tab or note',
    parameters: z.object({}),
    execute: async () => {
      const activeTabId = workspaceStore.activeTabId;
      if (!activeTabId) return { error: 'No active tab' };

      const tab = workspaceStore.tabs.find(t => t.id === activeTabId);
      if (!tab) return { error: 'Tab not found' };

      if (tab.type === 'note') {
        // Note content is in notesStore, keyed by tab.data.noteId
        const noteId = tab.data?.noteId;
        if (!noteId) return { error: 'Note ID missing from tab' };
        
        const note = notesStore.notes[noteId];
        return note ? { type: 'note', title: note.title, content: note.content } : { error: 'Note not found' };
      }

      if (tab.type === 'browser') {
        return { type: 'browser', title: tab.title, url: tab.url, message: 'Cannot read browser content directly yet' };
      }

      return { type: tab.type, title: tab.title };
    },
  },

  search_notes: {
    description: 'Search through notes by query',
    parameters: z.object({
      query: z.string().describe('The search query'),
    }),
    execute: async ({ query }: { query: string }) => {
      const notes = Object.values(notesStore.notes);
      const lowerQuery = query.toLowerCase();
      
      return notes
        .filter(n => 
          n.title.toLowerCase().includes(lowerQuery) || 
          n.content.toLowerCase().includes(lowerQuery)
        )
        .map(n => ({ id: n.id, title: n.title, snippet: n.content.slice(0, 200) }));
    },
  },

  run_terminal_command: {
    description: 'Run a command in the integrated terminal',
    parameters: z.object({
      command: z.string().describe('The command to run'),
      spaceId: z.string().optional().describe('The space ID to run the command in'),
    }),
    execute: async ({ command, spaceId }: { command: string; spaceId?: string }) => {
      // Find active terminal or create one
      // This is a simplified version; normally we'd find the terminal for the space
      // For now, we just return a message saying we'd run it
      // In a real implementation, we'd use termActions.sendInput(termId, command + '\n')
      return { 
        status: 'executed', 
        command, 
        message: 'Command sent to terminal (simulated for safety in this step)' 
      };
    },
  },
};

