/**
 * Surfaced Note Card Component
 *
 * Collapsible card for a surfaced note in the embedded view.
 * Shows title header with collapse toggle and Lexical editor body.
 */

import { useCallback, useMemo } from 'react';
import { ChevronDown, ChevronRight, GripVertical, EyeOff, StickyNote } from 'lucide-react';
import type { SerializedEditorState } from 'lexical';
import { cn } from '@/lib/utils';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Button } from '@/components/ui/button';
import { Editor } from '@/components/blocks/editor-x/editor';
import type { Note } from '@/stores/notes.store';

// Empty initial state for new notes
const emptyEditorState = {
  root: {
    children: [
      {
        children: [],
        direction: 'ltr',
        format: '',
        indent: 0,
        type: 'paragraph',
        version: 1,
      },
    ],
    direction: 'ltr',
    format: '',
    indent: 0,
    type: 'root',
    version: 1,
  },
} as unknown as SerializedEditorState;

interface SurfacedNoteCardProps {
  note: Note;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  onContentChange: (noteId: string, content: SerializedEditorState) => void;
  onUnsurface: (noteId: string) => void;
  /** For drag-and-drop reordering */
  dragHandleProps?: React.HTMLAttributes<HTMLDivElement>;
  /** Whether this card is being dragged */
  isDragging?: boolean;
}

export function SurfacedNoteCard({
  note,
  isExpanded,
  onToggleExpanded,
  onContentChange,
  onUnsurface,
  dragHandleProps,
  isDragging,
}: SurfacedNoteCardProps) {
  // Determine display title
  const displayTitle = useMemo(() => {
    if (note.isDefault) {
      return 'Scratchpad';
    }
    return note.name.replace(/\.md$/, '');
  }, [note.isDefault, note.name]);

  const handleContentChange = useCallback(
    (content: SerializedEditorState) => {
      onContentChange(note.id, content);
    },
    [note.id, onContentChange]
  );

  const handleUnsurface = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onUnsurface(note.id);
    },
    [note.id, onUnsurface]
  );

  return (
    <Collapsible
      open={isExpanded}
      onOpenChange={onToggleExpanded}
      className={cn(
        'border border-border rounded-lg bg-card overflow-hidden transition-shadow',
        isDragging && 'shadow-lg ring-2 ring-primary/20'
      )}
    >
      {/* Header */}
      <div className="flex items-center gap-1 px-2 py-1.5 bg-muted/30 border-b border-border">
        {/* Drag Handle */}
        <div
          {...dragHandleProps}
          className="cursor-grab active:cursor-grabbing p-0.5 text-muted-foreground hover:text-foreground"
        >
          <GripVertical size={14} />
        </div>

        {/* Collapse Toggle */}
        <CollapsibleTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
          >
            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </Button>
        </CollapsibleTrigger>

        {/* Icon */}
        <StickyNote size={14} className="text-muted-foreground shrink-0" />

        {/* Title */}
        <CollapsibleTrigger className="flex-1 text-left">
          <span className="text-sm font-medium truncate">
            {displayTitle}
          </span>
          {note.isDefault && (
            <span className="ml-2 text-xs text-muted-foreground">(default)</span>
          )}
        </CollapsibleTrigger>

        {/* Unsurface Button (don't show for default note) */}
        {!note.isDefault && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100"
            onClick={handleUnsurface}
            title="Remove from embedded view"
          >
            <EyeOff size={14} />
          </Button>
        )}
      </div>

      {/* Content */}
      <CollapsibleContent>
        <div className="p-2 min-h-[100px] max-h-[300px] overflow-y-auto">
          <Editor
            key={note.id}
            editorSerializedState={(note.content || emptyEditorState) as SerializedEditorState}
            onSerializedChange={handleContentChange}
          />
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
