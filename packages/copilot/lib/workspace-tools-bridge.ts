/**
 * Workspace Tools Bridge (Renderer Side)
 * 
 * Listens for tool execution requests from main process
 * and executes them using client-side store access.
 */

import { getWorkspaceStore } from '@/stores/workspace.store';
import { getSpacesStore } from '@/stores/spaces.store';
import { notesStore } from '@/stores/notes.store';

// Helper to get current store values
const getWorkspace = () => getWorkspaceStore();
const getSpaces = () => getSpacesStore().spaces; // .spaces is the array

// Tool implementations with direct store access
const toolImplementations: Record<string, (args: Record<string, unknown>) => Promise<unknown>> = {
  get_workspace_summary: async () => {
    const workspace = getWorkspace();
    const spaces = getSpaces();
    return spaces.map(s => ({
      id: s.id,
      name: s.name,
      isActive: s.isActive,
      tabs: workspace.tabs
        .filter(t => t.spaceId === s.id)
        .map(t => ({ id: t.id, title: t.title, type: t.type, url: t.url }))
    }));
  },

  get_active_tab: async () => {
    const workspace = getWorkspace();
    const activeTabId = workspace.activeTabId;
    if (!activeTabId) return { error: 'No active tab' };

    const tab = workspace.tabs.find(t => t.id === activeTabId);
    if (!tab) return { error: 'Tab not found' };

    if (tab.type === 'note') {
      const noteId = tab.data?.noteId;
      if (!noteId) return { error: 'Note ID missing from tab' };
      
      const note = notesStore.notes[noteId];
      return note 
        ? { type: 'note', title: note.title, content: note.content } 
        : { error: 'Note not found' };
    }

    if (tab.type === 'browser') {
      return { 
        type: 'browser', 
        title: tab.title, 
        url: tab.url,
      };
    }

    return { type: tab.type, title: tab.title };
  },

  search_notes: async (args) => {
    const query = (args.query as string) || '';
    const notes = Object.values(notesStore.notes);
    const lowerQuery = query.toLowerCase();
    
    return notes
      .filter(n => 
        n.title.toLowerCase().includes(lowerQuery) || 
        n.content.toLowerCase().includes(lowerQuery)
      )
      .map(n => ({ 
        id: n.id, 
        title: n.title, 
        snippet: n.content.slice(0, 200) 
      }));
  },

  list_spaces: async () => {
    const workspace = getWorkspace();
    const spaces = getSpaces();
    return spaces.map(s => ({
      id: s.id,
      name: s.name,
      isActive: s.isActive,
      tabCount: workspace.tabs.filter(t => t.spaceId === s.id).length,
    }));
  },

  get_note: async (args) => {
    const noteId = args.noteId as string;
    if (!noteId) return { error: 'noteId required' };
    
    const note = notesStore.notes[noteId];
    return note 
      ? { id: note.id, title: note.title, content: note.content }
      : { error: 'Note not found' };
  },
};

/**
 * Initialize the workspace tools bridge
 * Call this once when the app starts
 */
export function initWorkspaceToolsBridge() {
  // Listen for tool execution requests from main process
  const cleanup = window.electron.on('workspace-tools:request', async (request: unknown) => {
    const { requestId, toolName, args } = request as {
      requestId: string;
      toolName: string;
      args: Record<string, unknown>;
    };

    try {
      const implementation = toolImplementations[toolName];
      if (!implementation) {
        throw new Error(`Unknown tool: ${toolName}`);
      }

      const result = await implementation(args);
      
      // Send response back to main
      window.electron.send('workspace-tools:response', {
        requestId,
        success: true,
        result,
      });
    } catch (error) {
      window.electron.send('workspace-tools:response', {
        requestId,
        success: false,
        error: error instanceof Error ? error.message : 'Tool execution failed',
      });
    }
  });

  return cleanup;
}

// Export tool names for documentation
export const availableTools = Object.keys(toolImplementations);

