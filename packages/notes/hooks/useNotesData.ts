/**
 * Notes Module Data Hook
 *
 * Internal hook that wraps the notes store for the Notes module.
 * Provides reactive access to notes and all necessary actions.
 *
 * NOTE: Built-in modules use existing stores for backward compatibility.
 * Future user-created modules should use useMaestroStorage directly.
 */

import { useCallback, useMemo } from 'react';
import { useSnapshot } from 'valtio';
import {
  notesStore,
  notesActions,
  notesComputed,
  type Note,
  type Folder,
  type TreeNode,
} from '@/stores/notes.store';
import type { SerializedEditorState } from 'lexical';

export interface NotesDataResult {
  /** All notes for a space */
  notes: Note[];
  /** All folders for a space */
  folders: Folder[];
  /** Active note ID */
  activeNoteId: string | null;
  /** Active note */
  activeNote: Note | undefined;
  /** Pinned notes */
  pinnedNotes: Note[];
  /** File tree structure */
  tree: TreeNode[];
  /** All tags */
  allTags: string[];
  /** UI state */
  sidebarCollapsed: boolean;
  /** Create a new note */
  createNote: (name: string, parentId?: string) => Note;
  /** Create a new folder */
  createFolder: (name: string, parentId?: string) => Folder;
  /** Update note content */
  updateNote: (noteId: string, content: SerializedEditorState) => void;
  /** Rename a note */
  renameNote: (noteId: string, name: string) => void;
  /** Rename a folder */
  renameFolder: (folderId: string, name: string) => void;
  /** Delete a note */
  deleteNote: (noteId: string) => void;
  /** Delete a folder */
  deleteFolder: (folderId: string) => void;
  /** Set active note */
  setActiveNote: (noteId: string | null) => void;
  /** Toggle folder expanded state */
  toggleFolder: (folderId: string) => void;
  /** Toggle note pinned state */
  togglePin: (noteId: string) => void;
  /** Add a tag to a note */
  addTag: (noteId: string, tag: string) => void;
  /** Remove a tag from a note */
  removeTag: (noteId: string, tag: string) => void;
}

/**
 * Hook for accessing notes data in the Notes module.
 *
 * @param spaceId - The space to get notes for
 */
export function useNotesData(spaceId: string): NotesDataResult {
  const snap = useSnapshot(notesStore);

  // Filter notes and folders for this space
  const notes = useMemo(
    () => snap.notes.filter((n) => n.spaceId === spaceId) as Note[],
    [snap.notes, spaceId]
  );

  const folders = useMemo(
    () => snap.folders.filter((f) => f.spaceId === spaceId) as Folder[],
    [snap.folders, spaceId]
  );

  const pinnedNotes = useMemo(
    () => notes.filter((n) => n.isPinned),
    [notes]
  );

  // Build tree - memoized based on notes and folders
  const tree = useMemo(
    () => notesComputed.buildTree(spaceId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spaceId, snap.notes, snap.folders]
  );

  // All tags
  const allTags = useMemo(
    () => notesComputed.getAllTags(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snap.notes]
  );

  // Active note
  const activeNoteId = snap.activeNoteId;
  const activeNote = activeNoteId
    ? (snap.notes.find((n) => n.id === activeNoteId) as Note | undefined)
    : undefined;

  // Actions bound to spaceId
  const createNote = useCallback(
    (name: string, parentId?: string) => notesActions.createNote(spaceId, name, parentId),
    [spaceId]
  );

  const createFolder = useCallback(
    (name: string, parentId?: string) => notesActions.createFolder(spaceId, name, parentId),
    [spaceId]
  );

  const updateNote = useCallback((noteId: string, content: SerializedEditorState) => {
    notesActions.updateNote(noteId, content);
  }, []);

  const renameNote = useCallback((noteId: string, name: string) => {
    notesActions.renameNote(noteId, name);
  }, []);

  const renameFolder = useCallback((folderId: string, name: string) => {
    notesActions.renameFolder(folderId, name);
  }, []);

  const deleteNote = useCallback((noteId: string) => {
    notesActions.deleteNote(noteId);
  }, []);

  const deleteFolder = useCallback((folderId: string) => {
    notesActions.deleteFolder(folderId);
  }, []);

  const setActiveNote = useCallback((noteId: string | null) => {
    notesActions.setActiveNote(noteId);
  }, []);

  const toggleFolder = useCallback((folderId: string) => {
    notesActions.toggleFolder(folderId);
  }, []);

  const togglePin = useCallback((noteId: string) => {
    notesActions.togglePin(noteId);
  }, []);

  const addTag = useCallback((noteId: string, tag: string) => {
    notesActions.addTag(noteId, tag);
  }, []);

  const removeTag = useCallback((noteId: string, tag: string) => {
    notesActions.removeTag(noteId, tag);
  }, []);

  return {
    notes,
    folders,
    activeNoteId,
    activeNote,
    pinnedNotes,
    tree,
    allTags,
    sidebarCollapsed: snap.sidebarCollapsed,
    createNote,
    createFolder,
    updateNote,
    renameNote,
    renameFolder,
    deleteNote,
    deleteFolder,
    setActiveNote,
    toggleFolder,
    togglePin,
    addTag,
    removeTag,
  };
}

