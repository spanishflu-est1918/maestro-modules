/**
 * Notes Service
 *
 * Provides access to the notes store for other modules and the main app.
 * Register this service in NotesModule.onload() so consumers
 * can access it without cross-module imports.
 */

import type { NotesService } from './types';
import {
  useNotesStore,
  getNotesStore,
  notesSelectors,
  notesActions,
  notesHistory,
} from './store';
import { subscribe } from 'valtio';

/**
 * Create the notes service instance
 */
export function createNotesService(): NotesService {
  return {
    useStore: useNotesStore,
    getStore: getNotesStore,
    selectors: {
      getNotesBySpace: notesSelectors.getNotesBySpace.bind(notesSelectors),
      getNoteById: notesSelectors.getNoteById.bind(notesSelectors),
      getSurfacedNotes: notesSelectors.getSurfacedNotes.bind(notesSelectors),
      getDefaultNote: notesSelectors.getDefaultNote.bind(notesSelectors),
      searchNotes: notesSelectors.searchNotes.bind(notesSelectors),
      getAllTags: notesSelectors.getAllTags.bind(notesSelectors),
      buildTree: notesSelectors.buildTree.bind(notesSelectors),
      getFoldersBySpace: notesSelectors.getFoldersBySpace.bind(notesSelectors),
    },
    actions: {
      createNote: notesActions.createNote.bind(notesActions),
      updateNote: notesActions.updateNote.bind(notesActions),
      renameNote: notesActions.renameNote.bind(notesActions),
      deleteNote: notesActions.deleteNote.bind(notesActions),
      setActiveNote: notesActions.setActiveNote.bind(notesActions),
      togglePin: notesActions.togglePin.bind(notesActions),
      toggleSurface: notesActions.toggleSurface.bind(notesActions),
      addTag: notesActions.addTag.bind(notesActions),
      removeTag: notesActions.removeTag.bind(notesActions),
    },
    history: {
      undo: () => notesHistory.undo(),
      redo: () => notesHistory.redo(),
      canUndo: () => notesHistory.canUndo(),
      canRedo: () => notesHistory.canRedo(),
      getIndex: () => notesHistory.history?.index ?? 0,
      subscribe: (callback: () => void) => subscribe(notesHistory, callback),
    },
  };
}
