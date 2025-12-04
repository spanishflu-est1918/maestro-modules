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
// import { useSpacesStore } from '@/stores/spaces.store';
import type { SpaceWidgetProps } from '@/lib/maestro-sdk/types';
import { cn } from '@/lib/utils';
import { CollapsibleWidget } from '@/components/widgets/CollapsibleWidget';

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

export function SpaceNotesWidget({ spaceId }: SpaceWidgetProps) {
  // const { spaces } = useSpacesStore();
  // TODO: Fix notesContent property - removed in v2
  // const initialContent = space?.notesContent;
  const initialContent = undefined;
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastEditorStateRef = useRef<EditorState | null>(null);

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
      lastEditorStateRef.current = editorState;
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
      saveTimeoutRef.current = setTimeout(() => {
        const json = JSON.stringify(editorState.toJSON());
        // TODO: Fix setSpaceNotesContent - notesContent property removed in v2
        // spacesActions.setSpaceNotesContent(spaceId, json);
        console.debug('[SpaceNotesWidget] Content updated (not saved):', json.slice(0, 100));
        lastEditorStateRef.current = null;
      }, 500);
    },
    []
  );

  // Cleanup timeout on unmount and save pending changes
  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
      // TODO: Fix setSpaceNotesContent - notesContent property removed in v2
      // Save pending changes on unmount
      // if (lastEditorStateRef.current) {
      //   const json = JSON.stringify(lastEditorStateRef.current.toJSON());
      //   spacesActions.setSpaceNotesContent(spaceId, json);
      // }
    };
  }, []);

  return (
    <CollapsibleWidget label="Notes" icon="FileText">
      <LexicalComposer initialConfig={editorConfig}>
        {/* Outer container uses flex for layout */}
        <div className="relative flex-1 flex flex-col min-h-0">
          {/* Inner wrapper is NOT flex - fixes Chrome contenteditable focus bug */}
          <div className="flex-1 min-h-0 overflow-y-auto">
            <RichTextPlugin
              contentEditable={
                <ContentEditable
                  data-space-notes={spaceId}
                  className={cn(
                    'outline-none p-2 min-h-full',
                    'text-sm text-foreground',
                    'focus:outline-none'
                  )}
                />
              }
              placeholder={
                <div className="absolute top-2 left-2 text-sm text-muted-foreground pointer-events-none">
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
