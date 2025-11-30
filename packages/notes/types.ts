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
} from '@/stores/notes.store';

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

