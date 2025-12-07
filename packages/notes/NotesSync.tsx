/**
 * NotesSync - IPC sync component for notes module
 *
 * Handles syncing notes to main process for mobile API access.
 * Registered as an overlay by NotesModule.
 */

import { useEffect } from 'react';
import { useSpacesStore } from '@/stores/spaces.store';
import { useNotesStore, notesSelectors } from './store';

// Type for cached note item (simplified for mobile)
interface NoteCacheItem {
  id: string;
  name: string;
  content: string;
  isSurfaced: boolean;
  isDefault: boolean;
}

export function NotesSync() {
  const { spaces } = useSpacesStore();
  const notesStore = useNotesStore();

  // Sync notes to main process
  useEffect(() => {
    const notesBySpace: Record<string, NoteCacheItem[]> = {};

    for (const space of Object.values(spaces)) {
      // Get surfaced notes for the space
      const surfacedNotes = notesSelectors.getSurfacedNotes(space.id);

      notesBySpace[space.id] = surfacedNotes.map(note => ({
        id: note.id,
        name: note.name,
        // Use markdown content if available, otherwise empty string
        content: note.markdown || '',
        isSurfaced: note.isSurfaced,
        isDefault: note.isDefault,
      }));
    }

    window.electron.send('notes:update', notesBySpace);
  }, [notesStore.notes, spaces]);

  return null;
}
