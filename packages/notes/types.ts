/**
 * Notes Module Types
 *
 * Re-exports types from the underlying store for module consumers.
 */

// Re-export from notes store
export type {
  Note,
  Folder,
  TreeNode,
} from '@/modules/notes/store';

/**
 * Props for the embedded Notes view (SpaceCard)
 */
export interface NotesEmbeddedProps {
  spaceId: string;
  initialContent?: string;
}

/**
 * Props for the full Notes tab view
 */
export interface NotesTabProps {
  spaceId: string;
  tabId?: string;
  noteId?: string;
  viewMode?: 'tab' | 'panel';
}

import type { Note, Folder, TreeNode, NotesState } from './store';
import type { SerializedEditorState } from 'lexical';

/**
 * Notes Service API
 *
 * Exposes notes functionality to other modules via the service registry.
 */
export interface NotesService {
  useStore: () => NotesState;
  getStore: () => NotesState;

  selectors: {
    getNotesBySpace: (spaceId: string) => Note[];
    getNoteById: (noteId: string) => Note | undefined;
    getSurfacedNotes: (spaceId: string) => Note[];
    getDefaultNote: (spaceId: string) => Note | undefined;
    searchNotes: (query: string, spaceId?: string) => Note[];
    getAllTags: () => string[];
    buildTree: (spaceId: string) => TreeNode[];
    getFoldersBySpace: (spaceId: string) => Folder[];
  };

  actions: {
    createNote: (spaceId: string, name: string, parentId?: string, options?: { isSurfaced?: boolean; isDefault?: boolean }) => Note;
    updateNote: (id: string, content: SerializedEditorState) => void;
    renameNote: (noteId: string, newName: string) => void;
    deleteNote: (noteId: string) => void;
    setActiveNote: (noteId: string | null) => void;
    togglePin: (noteId: string) => void;
    toggleSurface: (noteId: string) => void;
    addTag: (noteId: string, tag: string) => void;
    removeTag: (noteId: string, tag: string) => void;
  };

  history: {
    undo: () => void;
    redo: () => void;
    canUndo: () => boolean;
    canRedo: () => boolean;
    getIndex: () => number;
    subscribe: (callback: () => void) => () => void;
  };
}

