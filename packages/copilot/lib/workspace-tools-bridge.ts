/**
 * Workspace Tools Bridge (Renderer Side)
 * 
 * Listens for tool execution requests from main process
 * and executes them using client-side store access.
 * 
 * Note: Store imports are lazy to avoid top-level await issues.
 */

// Lazy store accessors - import only when needed
const getWorkspace = async () => {
  try {
    const { getWorkspaceStore } = await import('@/stores/workspace.store');
    return getWorkspaceStore();
  } catch (error) {
    console.error('[workspace-tools-bridge] Failed to import workspace store:', error);
    throw new Error(`Failed to load workspace store: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

const getSpaces = async () => {
  try {
    const { getSpacesStore } = await import('@/stores/spaces.store');
    return getSpacesStore().spaces;
  } catch (error) {
    console.error('[workspace-tools-bridge] Failed to import spaces store:', error);
    throw new Error(`Failed to load spaces store: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

const getNotes = async () => {
  try {
    const { notesStore } = await import('@/stores/notes.store');
    return notesStore;
  } catch (error) {
    console.error('[workspace-tools-bridge] Failed to import notes store:', error);
    throw new Error(`Failed to load notes store: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

// Tool implementations with lazy store access
const toolImplementations: Record<string, (args: Record<string, unknown>) => Promise<unknown>> = {
  get_workspace_summary: async () => {
    const workspace = await getWorkspace();
    const spaces = await getSpaces();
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
    const workspace = await getWorkspace();
    const notesStore = await getNotes();
    const activeTabId = workspace.activeTabId;
    if (!activeTabId) return { error: 'No active tab' };

    const tab = workspace.tabs.find(t => t.id === activeTabId);
    if (!tab) return { error: 'Tab not found' };

    if (tab.type === 'note') {
      const noteId = (tab as { data?: { noteId?: string } }).data?.noteId;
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
        url: (tab as { url?: string }).url,
      };
    }

    return { type: tab.type, title: tab.title };
  },

  search_notes: async (args) => {
    const notesStore = await getNotes();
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
    const workspace = await getWorkspace();
    const spaces = await getSpaces();
    return spaces.map(s => ({
      id: s.id,
      name: s.name,
      isActive: s.isActive,
      tabCount: workspace.tabs.filter(t => t.spaceId === s.id).length,
    }));
  },

  get_note: async (args) => {
    const notesStore = await getNotes();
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

