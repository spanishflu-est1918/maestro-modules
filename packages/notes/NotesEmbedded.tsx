/**
 * Notes Embedded View
 *
 * Simple inline rich text editor for the SpaceCard.
 * Uses Lexical with markdown shortcuts (no toolbar).
 * Shows surfaced notes as collapsible sections.
 */

import { useCallback, useState, useEffect, useRef } from 'react';
import type { InitialConfigType } from '@lexical/react/LexicalComposer';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { MarkdownShortcutPlugin } from '@lexical/react/LexicalMarkdownShortcutPlugin';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { HeadingNode, QuoteNode } from '@lexical/rich-text';
import { ListNode, ListItemNode } from '@lexical/list';
import { CodeNode } from '@lexical/code';
import { LinkNode } from '@lexical/link';
import { HorizontalRuleNode } from '@lexical/react/LexicalHorizontalRuleNode';
import { ListPlugin } from '@lexical/react/LexicalListPlugin';
import { TRANSFORMERS } from '@lexical/markdown';
import type { EditorState, SerializedEditorState } from 'lexical';
import { cn } from '@/lib/utils';
import { CollapsibleWidget } from '@/components/widgets/CollapsibleWidget';
import type { ModuleProps } from '@/lib/maestro-sdk/types';
import { useNotesData, useNotesSettings } from './hooks';

// Minimal theme for embedded view
const theme = {
  ltr: 'text-left',
  rtl: 'text-right',
  paragraph: 'mb-0.5 text-xs leading-relaxed',
  heading: {
    h1: 'text-sm font-bold mb-1',
    h2: 'text-xs font-semibold mb-1',
    h3: 'text-xs font-semibold mb-0.5',
  },
  quote: 'border-l-2 border-border pl-2 italic text-muted-foreground text-xs',
  list: {
    ul: 'list-disc list-inside ml-1 text-xs',
    ol: 'list-decimal list-inside ml-1 text-xs',
    listitem: 'mb-0',
  },
  text: {
    bold: 'font-bold',
    italic: 'italic',
    underline: 'underline',
    strikethrough: 'line-through',
    code: 'bg-muted px-0.5 py-0 rounded text-[10px] font-mono',
  },
};

const nodes = [
  HeadingNode,
  QuoteNode,
  ListNode,
  ListItemNode,
  CodeNode,
  LinkNode,
  HorizontalRuleNode,
];

interface NotesEmbeddedProps extends ModuleProps {
  onOpenTab?: () => void;
}

export function NotesEmbedded({ spaceId }: NotesEmbeddedProps) {
  const { surfacedNotes, updateNote, ensureDefaultNote } = useNotesData(spaceId);
  const { showEmbedded } = useNotesSettings(spaceId);

  // Track which space we've initialized (React pattern: adjust state during render)
  const [initializedSpaceId, setInitializedSpaceId] = useState<string | null>(null);
  if (spaceId !== initializedSpaceId) {
    setInitializedSpaceId(spaceId);
    ensureDefaultNote();
  }

  // Don't render if display mode doesn't include embedded
  if (!showEmbedded) {
    return null;
  }

  // Get the default/scratchpad note (first surfaced note, usually the default)
  const scratchpad = surfacedNotes[0];

  if (!scratchpad) {
    return null;
  }

  return (
    <CollapsibleWidget label="Notes" icon="FileText">
      <ScratchpadEditor
        key={scratchpad.id}
        noteId={scratchpad.id}
        spaceId={spaceId}
        initialContent={scratchpad.content}
        onContentChange={(content) => updateNote(scratchpad.id, content)}
      />
    </CollapsibleWidget>
  );
}

interface ScratchpadEditorProps {
  noteId: string;
  spaceId: string;
  initialContent: SerializedEditorState | null;
  onContentChange: (content: SerializedEditorState) => void;
}

function ScratchpadEditor({ noteId, spaceId, initialContent, onContentChange }: ScratchpadEditorProps) {
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const editorConfig: InitialConfigType = {
    namespace: `space-notes-${spaceId}-${noteId}`,
    theme,
    nodes,
    editorState: initialContent ? JSON.stringify(initialContent) : undefined,
    onError: (error: Error) => {
      console.error('Lexical error:', error);
    },
  };

  // Debounced save
  const handleChange = useCallback(
    (editorState: EditorState) => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
      saveTimeoutRef.current = setTimeout(() => {
        onContentChange(editorState.toJSON());
      }, 500);
    },
    [onContentChange]
  );

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, []);

  return (
    <LexicalComposer initialConfig={editorConfig}>
      <div className="relative min-h-[60px]">
        <RichTextPlugin
          contentEditable={
            <ContentEditable
              className={cn(
                'outline-none overflow-y-auto',
                'text-xs text-foreground',
                'focus:outline-none',
                'min-h-[60px] max-h-[150px]'
              )}
            />
          }
          placeholder={
            <div className="pointer-events-none absolute top-0 left-0 text-xs text-muted-foreground">
              Write notes... (# heading, - list)
            </div>
          }
          ErrorBoundary={LexicalErrorBoundary}
        />
        <HistoryPlugin />
        <ListPlugin />
        <MarkdownShortcutPlugin transformers={TRANSFORMERS} />
        <OnChangePlugin onChange={handleChange} ignoreSelectionChange />
      </div>
    </LexicalComposer>
  );
}
