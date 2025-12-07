/**
 * Notes Store
 * Uses top-level await to ensure store is ready before app renders
 */

import { persistWithHistory } from '@/lib/persist-with-history';
import type { SerializedEditorState } from 'lexical';
import type { SyncMeta } from '@/types';

// Types
export interface Note {
  id: string;
  spaceId: string;

  // File system
  path: string; // e.g., "/projects/roadie/api-design.md"
  name: string; // e.g., "api-design.md"
  parentId?: string; // Folder reference

  // Content
  content: SerializedEditorState | null; // Lexical JSON format
  markdown?: string; // Cached markdown version for search

  // Metadata
  createdAt: Date;
  modifiedAt: Date;
  accessedAt: Date;

  // Organization
  tags: string[];
  linkedNoteIds: string[]; // Note IDs
  linkedTaskIds: string[]; // Task IDs from tasks system
  linkedTabIds: string[]; // Tab IDs that reference this

  // Features
  isPinned: boolean;
  isTemplate: boolean;

  // Surfacing (embedded view)
  /** Whether this note appears in the embedded widget */
  isSurfaced: boolean;
  /** Whether this is the default note (scratchpad) for the space - one per space, cannot be deleted */
  isDefault: boolean;
  /** Order position when surfaced (lower = higher in list) */
  surfacedPosition: number;

  /** Sync metadata for cross-device persistence */
  _sync?: SyncMeta;
}

export interface Folder {
  id: string;
  spaceId: string;
  path: string;
  name: string;
  parentId?: string;
  expanded: boolean;
  createdAt: Date;
  /** Sync metadata for cross-device persistence */
  _sync?: SyncMeta;
}

export interface TreeNode {
  id: string;
  name: string;
  type: 'folder' | 'note';
  path: string;
  children?: TreeNode[];
  isPinned?: boolean;
  isExpanded?: boolean;
  isSurfaced?: boolean;
  isDefault?: boolean;
}

/** Display mode for notes in a space */
export type NotesDisplayMode = 'both' | 'embedded' | 'tab' | 'none';

/** Global settings for the notes module */
export interface NotesGlobalSettings {
  /** Default display mode for new spaces */
  defaultDisplayMode: NotesDisplayMode;
  /** Default expanded state for embedded notes */
  defaultExpandedState: boolean;
  /** Auto-create scratchpad for new spaces */
  autoCreateScratchpad: boolean;
}

/** Per-space settings for notes */
export interface NotesSpaceSettings {
  /** Display mode: both, embedded, tab, or none */
  displayMode: NotesDisplayMode;
  /** Whether embedded notes are expanded by default */
  embeddedExpanded: boolean;
  /** Expanded state of individual surfaced notes (by note ID) */
  expandedNotes: Record<string, boolean>;
}

/** All notes settings */
export interface NotesSettings {
  global: NotesGlobalSettings;
  perSpace: Record<string, NotesSpaceSettings>;
}

export interface NotesState {
  notes: Note[];
  folders: Folder[];
  activeNoteId: string | null;

  // Settings
  settings: NotesSettings;

  // View state (not persisted)
  sidebarCollapsed: boolean;
  searchQuery: string;
  sortBy: 'name' | 'modified' | 'created';
}

// Default settings
const defaultGlobalSettings: NotesGlobalSettings = {
  defaultDisplayMode: 'both',
  defaultExpandedState: true,
  autoCreateScratchpad: true,
};

const defaultSpaceSettings: NotesSpaceSettings = {
  displayMode: 'both',
  embeddedExpanded: true,
  expandedNotes: {},
};

// Top-level await - store is ready before app renders
const {
  history: notesHistory,
  useStore: useNotesStoreInternal,
} = await persistWithHistory<NotesState>(
  {
    notes: [],
    folders: [],
    activeNoteId: null,
    settings: {
      global: defaultGlobalSettings,
      perSpace: {},
    },
    sidebarCollapsed: false,
    searchQuery: '',
    sortBy: 'modified',
  },
  'maestro-notes',
  {
    debounceTime: 1000,
    omit: ['sidebarCollapsed', 'searchQuery'], // Don't persist UI-only state
  }
);

export { notesHistory };

// Getter that always returns current value (important after undo/redo which replaces .value)
export const getNotesStore = () => notesHistory.value;

// React hook - export the built-in hook from persistWithHistory
export const useNotesStore = useNotesStoreInternal;

// Selectors (read-only queries)
export const notesSelectors = {
  get notesBySpace(): Record<string, Note[]> {
    return getNotesStore().notes.reduce(
      (acc, note) => {
        if (!acc[note.spaceId]) acc[note.spaceId] = [];
        acc[note.spaceId].push(note);
        return acc;
      },
      {} as Record<string, Note[]>
    );
  },

  get recentNotes(): Note[] {
    return [...getNotesStore().notes]
      .sort((a, b) => new Date(b.accessedAt).getTime() - new Date(a.accessedAt).getTime())
      .slice(0, 10);
  },

  get pinnedNotes(): Note[] {
    return getNotesStore().notes.filter((n) => n.isPinned);
  },

  getNotesBySpace(spaceId: string): Note[] {
    return getNotesStore().notes.filter((n) => n.spaceId === spaceId);
  },

  getNoteById(id: string): Note | undefined {
    return getNotesStore().notes.find((n) => n.id === id);
  },

  getFoldersBySpace(spaceId: string): Folder[] {
    return getNotesStore().folders.filter((f) => f.spaceId === spaceId);
  },

  // Build hierarchical tree structure
  buildTree(spaceId: string): TreeNode[] {
    const notes = notesSelectors.getNotesBySpace(spaceId);
    const folders = notesSelectors.getFoldersBySpace(spaceId);

    // Create a map for quick lookup
    const nodeMap = new Map<string, TreeNode>();
    const rootNodes: TreeNode[] = [];

    // First, create folder nodes
    folders.forEach((folder) => {
      const node: TreeNode = {
        id: folder.id,
        name: folder.name,
        type: 'folder',
        path: folder.path,
        children: [],
        isExpanded: folder.expanded,
      };
      nodeMap.set(folder.id, node);
    });

    // Then create note nodes
    notes.forEach((note) => {
      const node: TreeNode = {
        id: note.id,
        name: note.name,
        type: 'note',
        path: note.path,
        isPinned: note.isPinned,
        isSurfaced: note.isSurfaced,
        isDefault: note.isDefault,
      };
      nodeMap.set(note.id, node);
    });

    // Build hierarchy
    nodeMap.forEach((node) => {
      const item =
        node.type === 'folder'
          ? folders.find((f) => f.id === node.id)
          : notes.find((n) => n.id === node.id);

      if (item?.parentId) {
        const parent = nodeMap.get(item.parentId);
        if (parent && parent.children) {
          parent.children.push(node);
        }
      } else {
        rootNodes.push(node);
      }
    });

    // Sort: folders first, then by name
    const sortNodes = (nodes: TreeNode[]) => {
      nodes.sort((a, b) => {
        if (a.type !== b.type) {
          return a.type === 'folder' ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });
      nodes.forEach((node) => {
        if (node.children) {
          sortNodes(node.children);
        }
      });
    };

    sortNodes(rootNodes);
    return rootNodes;
  },

  // Get all unique tags across all notes
  getAllTags(): string[] {
    const tags = new Set<string>();
    getNotesStore().notes.forEach((note) => {
      note.tags.forEach((tag) => tags.add(tag));
    });
    return Array.from(tags).sort();
  },

  // Search notes by query
  searchNotes(query: string, spaceId?: string): Note[] {
    if (!query) return [];

    const lowerQuery = query.toLowerCase();
    const notes = spaceId ? notesSelectors.getNotesBySpace(spaceId) : getNotesStore().notes;

    return notes.filter((note) => {
      return (
        note.name.toLowerCase().includes(lowerQuery) ||
        note.markdown?.toLowerCase().includes(lowerQuery) ||
        note.tags.some((tag) => tag.toLowerCase().includes(lowerQuery))
      );
    });
  },

  // Get active note
  get activeNote(): Note | undefined {
    const activeNoteId = getNotesStore().activeNoteId;
    if (!activeNoteId) return undefined;
    return notesSelectors.getNoteById(activeNoteId);
  },

  // Get linked tasks for a note
  getLinkedTasks(noteId: string): string[] {
    const note = notesSelectors.getNoteById(noteId);
    return note?.linkedTaskIds || [];
  },

  // Surfaced notes for a space (sorted by position)
  getSurfacedNotes(spaceId: string): Note[] {
    return getNotesStore()
      .notes.filter((n) => n.spaceId === spaceId && n.isSurfaced)
      .sort((a, b) => a.surfacedPosition - b.surfacedPosition);
  },

  // Get the default note (scratchpad) for a space
  getDefaultNote(spaceId: string): Note | undefined {
    return getNotesStore().notes.find((n) => n.spaceId === spaceId && n.isDefault);
  },

  // Get settings for a space (with defaults)
  getSpaceSettings(spaceId: string): NotesSpaceSettings {
    const perSpace = getNotesStore().settings.perSpace[spaceId];
    if (perSpace) return perSpace;

    const global = getNotesStore().settings.global;
    return {
      displayMode: global.defaultDisplayMode,
      embeddedExpanded: global.defaultExpandedState,
      expandedNotes: {},
    };
  },

  // Get global settings
  get globalSettings(): NotesGlobalSettings {
    return getNotesStore().settings.global;
  },
};

// Actions
export const notesActions = {
  // Note CRUD
  createNote(spaceId: string, name: string, parentId?: string, options?: { isSurfaced?: boolean; isDefault?: boolean }): Note {
    // Generate path based on parent
    let path: string;
    if (parentId) {
      const parent = getNotesStore().folders.find((f) => f.id === parentId);
      path = parent ? `${parent.path}/${name}` : `/${name}`;
    } else {
      path = `/${name}`;
    }

    // Calculate surfaced position if surfacing
    let surfacedPosition = 0;
    if (options?.isSurfaced) {
      const surfacedNotes = getNotesStore().notes.filter(
        (n) => n.spaceId === spaceId && n.isSurfaced
      );
      surfacedPosition = surfacedNotes.length > 0
        ? Math.max(...surfacedNotes.map((n) => n.surfacedPosition)) + 1
        : 0;
    }

    const note: Note = {
      id: crypto.randomUUID(),
      spaceId,
      path,
      name,
      parentId,
      content: null,
      createdAt: new Date(),
      modifiedAt: new Date(),
      accessedAt: new Date(),
      tags: [],
      linkedNoteIds: [],
      linkedTaskIds: [],
      linkedTabIds: [],
      isPinned: false,
      isTemplate: false,
      isSurfaced: options?.isSurfaced ?? false,
      isDefault: options?.isDefault ?? false,
      surfacedPosition,
    };

    getNotesStore().notes.push(note);
    getNotesStore().activeNoteId = note.id;
    return note;
  },

  updateNote(id: string, content: SerializedEditorState) {
    const note = getNotesStore().notes.find((n) => n.id === id);
    if (note) {
      note.content = content;
      note.modifiedAt = new Date();
      note.accessedAt = new Date();

      // TODO: Extract markdown for search when we implement markdown conversion
      // note.markdown = extractMarkdown(content);
    }
  },

  renameNote(id: string, newName: string) {
    const note = getNotesStore().notes.find((n) => n.id === id);
    if (note) {
      const oldPath = note.path;
      note.name = newName;
      note.path = oldPath.replace(/[^/]+$/, newName);
      note.modifiedAt = new Date();
    }
  },

  moveNote(id: string, newParentId?: string) {
    const note = getNotesStore().notes.find((n) => n.id === id);
    if (!note) return;

    note.parentId = newParentId;

    // Update path
    if (newParentId) {
      const parent = getNotesStore().folders.find((f) => f.id === newParentId);
      if (parent) {
        note.path = `${parent.path}/${note.name}`;
      }
    } else {
      note.path = `/${note.name}`;
    }

    note.modifiedAt = new Date();
  },

  deleteNote(id: string) {
    const index = getNotesStore().notes.findIndex((n) => n.id === id);
    if (index >= 0) {
      getNotesStore().notes.splice(index, 1);
      if (getNotesStore().activeNoteId === id) {
        getNotesStore().activeNoteId = null;
      }
    }
  },

  setActiveNote(id: string | null) {
    getNotesStore().activeNoteId = id;
    if (id) {
      const note = getNotesStore().notes.find((n) => n.id === id);
      if (note) {
        note.accessedAt = new Date();
      }
    }
  },

  // Folder management
  createFolder(spaceId: string, name: string, parentId?: string): Folder {
    let path: string;
    if (parentId) {
      const parent = getNotesStore().folders.find((f) => f.id === parentId);
      path = parent ? `${parent.path}/${name}` : `/${name}`;
    } else {
      path = `/${name}`;
    }

    const folder: Folder = {
      id: crypto.randomUUID(),
      spaceId,
      path,
      name,
      parentId,
      expanded: false,
      createdAt: new Date(),
    };

    getNotesStore().folders.push(folder);
    return folder;
  },

  deleteFolder(id: string) {
    const folder = getNotesStore().folders.find((f) => f.id === id);
    if (!folder) return;

    const folderPath = folder.path;

    // Delete all notes in folder
    getNotesStore().notes = getNotesStore().notes.filter((n) => !n.path.startsWith(folderPath));

    // Delete folder and subfolders
    getNotesStore().folders = getNotesStore().folders.filter((f) => !f.path.startsWith(folderPath));
  },

  toggleFolder(id: string) {
    const folder = getNotesStore().folders.find((f) => f.id === id);
    if (folder) {
      folder.expanded = !folder.expanded;
    }
  },

  renameFolder(id: string, newName: string) {
    const folder = getNotesStore().folders.find((f) => f.id === id);
    if (!folder) return;

    const oldPath = folder.path;
    const newPath = oldPath.replace(/[^/]+$/, newName);

    folder.name = newName;
    folder.path = newPath;

    // Update paths of all children
    getNotesStore().folders.forEach((f) => {
      if (f.path.startsWith(oldPath + '/')) {
        f.path = f.path.replace(oldPath, newPath);
      }
    });

    getNotesStore().notes.forEach((n) => {
      if (n.path.startsWith(oldPath + '/')) {
        n.path = n.path.replace(oldPath, newPath);
      }
    });
  },

  // Tags
  addTag(noteId: string, tag: string) {
    const note = getNotesStore().notes.find((n) => n.id === noteId);
    if (note && !note.tags.includes(tag)) {
      note.tags.push(tag);
      note.modifiedAt = new Date();
    }
  },

  removeTag(noteId: string, tag: string) {
    const note = getNotesStore().notes.find((n) => n.id === noteId);
    if (note) {
      note.tags = note.tags.filter((t) => t !== tag);
      note.modifiedAt = new Date();
    }
  },

  // Linking
  linkToTask(noteId: string, taskId: string) {
    const note = getNotesStore().notes.find((n) => n.id === noteId);
    if (note && !note.linkedTaskIds.includes(taskId)) {
      note.linkedTaskIds.push(taskId);
      note.modifiedAt = new Date();
    }
  },

  unlinkFromTask(noteId: string, taskId: string) {
    const note = getNotesStore().notes.find((n) => n.id === noteId);
    if (note) {
      note.linkedTaskIds = note.linkedTaskIds.filter((id) => id !== taskId);
      note.modifiedAt = new Date();
    }
  },

  linkToTab(noteId: string, tabId: string) {
    const note = getNotesStore().notes.find((n) => n.id === noteId);
    if (note && !note.linkedTabIds.includes(tabId)) {
      note.linkedTabIds.push(tabId);
      note.modifiedAt = new Date();
    }
  },

  unlinkFromTab(noteId: string, tabId: string) {
    const note = getNotesStore().notes.find((n) => n.id === noteId);
    if (note) {
      note.linkedTabIds = note.linkedTabIds.filter((id) => id !== tabId);
      note.modifiedAt = new Date();
    }
  },

  linkToNote(noteId: string, linkedNoteId: string) {
    const note = getNotesStore().notes.find((n) => n.id === noteId);
    if (note && !note.linkedNoteIds.includes(linkedNoteId)) {
      note.linkedNoteIds.push(linkedNoteId);
      note.modifiedAt = new Date();
    }
  },

  unlinkFromNote(noteId: string, linkedNoteId: string) {
    const note = getNotesStore().notes.find((n) => n.id === noteId);
    if (note) {
      note.linkedNoteIds = note.linkedNoteIds.filter((id) => id !== linkedNoteId);
      note.modifiedAt = new Date();
    }
  },

  // Pin/unpin
  togglePin(noteId: string) {
    const note = getNotesStore().notes.find((n) => n.id === noteId);
    if (note) {
      note.isPinned = !note.isPinned;
    }
  },

  // Surfacing
  toggleSurface(noteId: string) {
    const note = getNotesStore().notes.find((n) => n.id === noteId);
    if (!note) return;

    if (note.isSurfaced) {
      // Unsurfacing
      note.isSurfaced = false;
      note.surfacedPosition = 0;
    } else {
      // Surfacing - add to end
      const surfacedNotes = getNotesStore().notes.filter(
        (n) => n.spaceId === note.spaceId && n.isSurfaced
      );
      note.isSurfaced = true;
      note.surfacedPosition = surfacedNotes.length > 0
        ? Math.max(...surfacedNotes.map((n) => n.surfacedPosition)) + 1
        : 0;
    }
    note.modifiedAt = new Date();
  },

  reorderSurfacedNotes(spaceId: string, orderedNoteIds: string[]) {
    orderedNoteIds.forEach((noteId, index) => {
      const note = getNotesStore().notes.find((n) => n.id === noteId && n.spaceId === spaceId);
      if (note) {
        note.surfacedPosition = index;
      }
    });
  },

  // Default note (scratchpad)
  createDefaultNote(spaceId: string, spaceName?: string): Note {
    // Check if a default note already exists for this space
    const existingDefault = getNotesStore().notes.find(
      (n) => n.spaceId === spaceId && n.isDefault
    );
    if (existingDefault) {
      return existingDefault;
    }

    const name = spaceName ? `${spaceName} Scratchpad` : 'Scratchpad';
    return notesActions.createNote(spaceId, name, undefined, {
      isSurfaced: true,
      isDefault: true,
    });
  },

  ensureDefaultNote(spaceId: string, spaceName?: string): Note {
    const existingDefault = getNotesStore().notes.find(
      (n) => n.spaceId === spaceId && n.isDefault
    );
    if (existingDefault) {
      return existingDefault;
    }

    const settings = getNotesStore().settings;
    if (!settings.global.autoCreateScratchpad) {
      // Return a placeholder - no auto-create
      return null as unknown as Note;
    }

    return notesActions.createDefaultNote(spaceId, spaceName);
  },

  // Settings
  updateGlobalSettings(updates: Partial<NotesGlobalSettings>) {
    Object.assign(getNotesStore().settings.global, updates);
  },

  updateSpaceSettings(spaceId: string, updates: Partial<NotesSpaceSettings>) {
    if (!getNotesStore().settings.perSpace[spaceId]) {
      getNotesStore().settings.perSpace[spaceId] = { ...defaultSpaceSettings };
    }
    Object.assign(getNotesStore().settings.perSpace[spaceId], updates);
  },

  getSpaceSettings(spaceId: string): NotesSpaceSettings {
    const perSpace = getNotesStore().settings.perSpace[spaceId];
    if (perSpace) return perSpace;

    // Return defaults based on global settings
    const global = getNotesStore().settings.global;
    return {
      displayMode: global.defaultDisplayMode,
      embeddedExpanded: global.defaultExpandedState,
      expandedNotes: {},
    };
  },

  toggleNoteExpanded(spaceId: string, noteId: string) {
    const spaceSettings = notesActions.getSpaceSettings(spaceId);
    const isExpanded = spaceSettings.expandedNotes[noteId] ?? spaceSettings.embeddedExpanded;
    notesActions.updateSpaceSettings(spaceId, {
      expandedNotes: {
        ...spaceSettings.expandedNotes,
        [noteId]: !isExpanded,
      },
    });
  },

  isNoteExpanded(spaceId: string, noteId: string): boolean {
    const spaceSettings = notesActions.getSpaceSettings(spaceId);
    return spaceSettings.expandedNotes[noteId] ?? spaceSettings.embeddedExpanded;
  },
};
