/**
 * Notes Embedded View
 *
 * Stacked collapsible editors for surfaced notes in the SpaceCard.
 * Shows all surfaced notes with collapsible sections and reordering support.
 */

import { useCallback, useEffect, useState } from 'react';
import { Plus, ExternalLink, StickyNote } from 'lucide-react';
import type { SerializedEditorState } from 'lexical';
import { Button } from '@/components/ui/button';
import { CollapsibleWidget } from '@/components/widgets/CollapsibleWidget';
import type { ModuleProps } from '@/lib/module-types';
import { useNotesData, useNotesSettings } from './hooks';
import { SurfacedNoteCard } from './components/SurfacedNoteCard';

interface NotesEmbeddedProps extends ModuleProps {
  /** Callback to open the notes tab */
  onOpenTab?: () => void;
}

export function NotesEmbedded({ spaceId, onOpenTab }: NotesEmbeddedProps) {
  const {
    surfacedNotes,
    updateNote,
    toggleSurface,
    createSurfacedNote,
    ensureDefaultNote,
  } = useNotesData(spaceId);

  const { showEmbedded, isNoteExpanded, toggleNoteExpanded } = useNotesSettings(spaceId);

  // Track if we've ensured the default note
  const [initialized, setInitialized] = useState(false);

  // Ensure default note exists on first render
  useEffect(() => {
    if (!initialized) {
      ensureDefaultNote();
      setInitialized(true);
    }
  }, [initialized, ensureDefaultNote]);

  // Handle content change
  const handleContentChange = useCallback(
    (noteId: string, content: SerializedEditorState) => {
      updateNote(noteId, content);
    },
    [updateNote]
  );

  // Handle unsurface (remove from embedded view)
  const handleUnsurface = useCallback(
    (noteId: string) => {
      toggleSurface(noteId);
    },
    [toggleSurface]
  );

  // Handle create new note
  const handleCreateNote = useCallback(() => {
    const name = `Note ${surfacedNotes.length + 1}`;
    createSurfacedNote(name);
  }, [surfacedNotes.length, createSurfacedNote]);

  // Handle open in tab
  const handleOpenTab = useCallback(() => {
    if (onOpenTab) {
      onOpenTab();
    }
  }, [onOpenTab]);

  // Don't render if display mode doesn't include embedded
  if (!showEmbedded) {
    return null;
  }

  // Empty state - no surfaced notes
  if (surfacedNotes.length === 0) {
    return (
      <CollapsibleWidget label="Notes" icon="FileText">
        <div className="p-4 text-center">
          <StickyNote size={32} className="mx-auto mb-2 text-muted-foreground opacity-50" />
          <p className="text-sm text-muted-foreground mb-3">No notes surfaced</p>
          <div className="flex justify-center gap-2">
            <Button variant="outline" size="sm" onClick={handleCreateNote}>
              <Plus size={14} className="mr-1" />
              Create Note
            </Button>
            {onOpenTab && (
              <Button variant="ghost" size="sm" onClick={handleOpenTab}>
                <ExternalLink size={14} className="mr-1" />
                Open Notes
              </Button>
            )}
          </div>
        </div>
      </CollapsibleWidget>
    );
  }

  return (
    <CollapsibleWidget label="Notes" icon="FileText">
      <div className="flex flex-col gap-2">
        {/* Surfaced Notes */}
        {surfacedNotes.map((note) => (
          <SurfacedNoteCard
            key={note.id}
            note={note}
            isExpanded={isNoteExpanded(note.id)}
            onToggleExpanded={() => toggleNoteExpanded(note.id)}
            onContentChange={handleContentChange}
            onUnsurface={handleUnsurface}
          />
        ))}

        {/* Actions Bar */}
        <div className="flex items-center justify-between pt-1 border-t border-border/50">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCreateNote}
            className="h-7 text-xs text-muted-foreground hover:text-foreground"
          >
            <Plus size={12} className="mr-1" />
            Add Note
          </Button>

          {onOpenTab && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleOpenTab}
              className="h-7 text-xs text-muted-foreground hover:text-foreground"
            >
              <ExternalLink size={12} className="mr-1" />
              Open Notes
            </Button>
          )}
        </div>
      </div>
    </CollapsibleWidget>
  );
}
