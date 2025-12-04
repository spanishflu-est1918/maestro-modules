/**
 * Notes Embedded View
 *
 * Inline rich text editor for the SpaceCard. Uses Lexical for editing
 * and stores content in the Space's notesContent field.
 */

import { useCallback, useEffect, useRef } from 'react';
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
import type { EditorState } from 'lexical';
import { cn } from '@/lib/utils';
import { CollapsibleWidget } from '@/components/widgets/CollapsibleWidget';
import type { ModuleProps } from '@/lib/module-types';

interface NotesEmbeddedProps extends ModuleProps {
  initialContent?: string;
}

const theme = {
  ltr: 'text-left',
  rtl: 'text-right',
  paragraph: 'mb-1 text-sm leading-relaxed',
  heading: {
    h1: 'text-xl font-bold mb-2',
    h2: 'text-lg font-semibold mb-2',
    h3: 'text-base font-semibold mb-1',
  },
  quote: 'border-l-2 border-border pl-3 italic text-muted-foreground',
  list: {
    ul: 'list-disc list-inside ml-2',
    ol: 'list-decimal list-inside ml-2',
    listitem: 'mb-0.5',
  },
  text: {
    bold: 'font-bold',
    italic: 'italic',
    underline: 'underline',
    strikethrough: 'line-through',
    code: 'bg-muted px-1 py-0.5 rounded text-xs font-mono',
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

export function NotesEmbedded({ spaceId }: NotesEmbeddedProps) {
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // const { getSpace, updateSpace } = useMaestroSpaces();

  // Note: notesContent doesn't exist on Space type yet - commenting out for now
  const initialContent = undefined; // space?.notesContent;

  const editorConfig: InitialConfigType = {
    namespace: `space-notes-${spaceId}`,
    theme,
    nodes,
    editorState: initialContent || undefined,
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
        const json = JSON.stringify(editorState.toJSON());
        // Note: notesContent doesn't exist on Space type yet - commenting out for now
        // updateSpace(spaceId, { notesContent: json });
        console.debug('[NotesEmbedded] Content updated (not saved):', json.slice(0, 100));
      }, 500);
    },
    []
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
    <CollapsibleWidget label="Notes" icon="FileText">
      <LexicalComposer initialConfig={editorConfig}>
        <div className="relative flex-1 min-h-0">
          <div className="relative min-h-0">
            <RichTextPlugin
              contentEditable={
                <div className="relative">
                  <ContentEditable
                    className={cn(
                      'flex-1 outline-none overflow-y-auto p-2',
                      'text-sm text-foreground',
                      'focus:outline-none'
                    )}
                  />
                </div>
              }
              placeholder={
                <div className="pointer-events-none absolute top-2 left-2 text-sm text-muted-foreground">
                  Write notes... (use # for headings, - for lists)
                </div>
              }
              ErrorBoundary={LexicalErrorBoundary}
            />
          </div>
          <HistoryPlugin />
          <ListPlugin />
          <MarkdownShortcutPlugin transformers={TRANSFORMERS} />
          <OnChangePlugin onChange={handleChange} ignoreSelectionChange />
        </div>
      </LexicalComposer>
    </CollapsibleWidget>
  );
}
