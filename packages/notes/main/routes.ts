/**
 * Notes Module Routes
 *
 * HTTP API for note operations, used by mobile app.
 * Registered via RouteRegistry - no hardcoded imports needed.
 */

import { Hono } from 'hono';
import { mainServiceRegistry } from '@/lib/main-service-registry';

export const notesRouter = new Hono();

// Type for cached note item (simplified for mobile)
interface NoteCacheItem {
  id: string;
  name: string;
  content: string;
  isSurfaced: boolean;
  isDefault: boolean;
}

// Type for notes IPC handlers
interface NotesIpc {
  getCachedNotes: () => Record<string, NoteCacheItem[]>;
}

// Helper to get notes IPC handlers from main service registry
function getNotesIpc(): NotesIpc | null {
  return mainServiceRegistry.tryGet<NotesIpc>('notes-ipc');
}

// Get all notes for a space
notesRouter.get('/spaces/:spaceId', (c) => {
  const spaceId = c.req.param('spaceId');
  const ipc = getNotesIpc();

  if (!ipc) {
    return c.json({ error: 'notes_service_unavailable' }, 503);
  }

  const allNotes = ipc.getCachedNotes();
  const spaceNotes = allNotes[spaceId] || [];

  // Return surfaced notes (those shown in embedded view)
  const surfacedNotes = spaceNotes.filter(n => n.isSurfaced);

  return c.json({
    notes: surfacedNotes,
    // Also include the content of the first surfaced note as preview
    notesContent: surfacedNotes.length > 0 ? surfacedNotes[0].content : undefined,
  });
});

// Get a specific note
notesRouter.get('/:noteId', (c) => {
  const noteId = c.req.param('noteId');
  const ipc = getNotesIpc();

  if (!ipc) {
    return c.json({ error: 'notes_service_unavailable' }, 503);
  }

  const allNotes = ipc.getCachedNotes();

  // Find the note across all spaces
  for (const spaceNotes of Object.values(allNotes)) {
    const note = spaceNotes.find(n => n.id === noteId);
    if (note) {
      return c.json({ note });
    }
  }

  return c.json({ error: 'note_not_found' }, 404);
});
