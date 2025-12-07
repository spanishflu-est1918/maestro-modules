/**
 * Notes Tab View
 *
 * Full notes panel with sidebar and editor, similar to Obsidian.
 *
 * NOTE: This component uses the useNotesData hook for data access.
 * Child components (NotesSidebar, NotesEditor) may still import from stores
 * directly as they are internal to this module.
 */

import { FileText, Plus } from 'lucide-react';
import { useNotesData } from './hooks';
import { NotesEditor } from './components/NotesEditor';
import { NotesSidebar } from './components/NotesSidebar';
import { Button } from '@/components/ui/button';
import type { ModuleProps } from '@/lib/maestro-sdk/types';

interface NotesTabProps extends ModuleProps {
  noteId?: string;
  viewMode?: 'tab' | 'panel';
}

export function NotesTab({ spaceId, noteId, viewMode = 'panel' }: NotesTabProps) {
  // Use module hook for data access
  const { activeNoteId: storeActiveNoteId, sidebarCollapsed, createNote } = useNotesData(spaceId);

  // Determine which note to show
  const activeNoteId = noteId || storeActiveNoteId;

  // In tab mode with specific noteId, show just the editor
  if (viewMode === 'tab' && noteId) {
    return (
      <div className="h-full w-full">
        <NotesEditor noteId={noteId} />
      </div>
    );
  }

  // In panel mode, show sidebar + editor (Obsidian-like)
  return (
    <div className="h-full w-full flex">
      {/* Sidebar */}
      {!sidebarCollapsed && (
        <div className="w-64 shrink-0">
          <NotesSidebar spaceId={spaceId} />
        </div>
      )}

      {/* Main Editor Area */}
      <div className="flex-1">
        {activeNoteId ? (
          <NotesEditor key={activeNoteId} noteId={activeNoteId} />
        ) : (
          <EmptyState spaceId={spaceId} onCreateNote={() => createNote('untitled.md')} />
        )}
      </div>
    </div>
  );
}

interface EmptyStateProps {
  spaceId: string;
  onCreateNote: () => void;
}

function EmptyState({ onCreateNote }: EmptyStateProps) {
  const handleCreateNote = () => {
    onCreateNote();
  };

  return (
    <div className="h-full flex items-center justify-center">
      <div className="text-center max-w-md">
        <FileText size={64} className="mx-auto mb-6 text-muted-foreground opacity-50" />
        <h2 className="text-2xl font-semibold mb-2">No note selected</h2>
        <p className="text-muted-foreground mb-6">
          Select a note from the sidebar or create a new one to get started
        </p>
        <Button onClick={handleCreateNote} size="lg">
          <Plus className="mr-2 h-5 w-5" />
          Create New Note
        </Button>
        <div className="mt-8 text-sm text-muted-foreground">
          <p className="mb-2 font-medium">Quick tips:</p>
          <ul className="space-y-1 text-left mx-auto inline-block">
            <li>• Use Markdown shortcuts for formatting</li>
            <li>• Link notes to tasks for context</li>
            <li>• Organize with folders and tags</li>
            <li>• Pin important notes for quick access</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

