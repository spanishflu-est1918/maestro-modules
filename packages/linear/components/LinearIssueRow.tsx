/**
 * Linear Issue Row - Individual issue display with inline editing
 */

import { useState, useCallback } from 'react';
import { ExternalLink, ChevronDown, ChevronRight } from 'lucide-react';
import { useLinearStore, linearActions } from '../store';
import type { LinearIssue } from '../types';
import type LinearModule from '../LinearModule';
import { getModule } from '@/lib/maestro-sdk';
import { cn } from '@/lib/utils';
import { LinearIssueDetail } from './LinearIssueDetail';

function getLinearModule(): LinearModule | undefined {
  return getModule<LinearModule>('linear');
}

interface LinearIssueRowProps {
  issue: LinearIssue;
  spaceId: string;
}

const PRIORITY_ICONS: Record<number, string> = {
  0: '⚪', // None
  1: '🔴', // Urgent
  2: '🟠', // High
  3: '🟡', // Medium
  4: '🔵', // Low
};

const PRIORITY_LABELS: Record<number, string> = {
  0: 'None',
  1: 'Urgent',
  2: 'High',
  3: 'Medium',
  4: 'Low',
};

export function LinearIssueRow({ issue, spaceId }: LinearIssueRowProps) {
  const store = useLinearStore();
  const isExpanded = store.expandedIssues[issue.id] || false;

  const [isEditing, setIsEditing] = useState(false);
  const [editedTitle, setEditedTitle] = useState(issue.title);

  const toggleExpanded = useCallback(() => {
    linearActions.toggleIssueExpanded(issue.id);
  }, [issue.id]);

  const handleOpenInLinear = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    void window.electron?.shell?.openExternal(issue.url);
  }, [issue.url]);

  const handleTitleEdit = useCallback(() => {
    if (editedTitle === issue.title) {
      setIsEditing(false);
      return;
    }

    getLinearModule()?.updateIssue(spaceId, issue.id, { title: editedTitle })
      .then(() => {
        setIsEditing(false);
      })
      .catch((error: unknown) => {
        console.error('[LinearIssueRow] Failed to update title:', error);
        setEditedTitle(issue.title);
      });
  }, [spaceId, issue.id, issue.title, editedTitle]);

  const priorityIcon = PRIORITY_ICONS[issue.priority] || PRIORITY_ICONS[0];
  const priorityLabel = PRIORITY_LABELS[issue.priority] || PRIORITY_LABELS[0];

  return (
    <div className="space-y-2">
      {/* Issue row */}
      <div
        className={cn(
          'flex items-center gap-2 p-2 rounded-md hover:bg-accent/50 transition-colors cursor-pointer group',
          isExpanded && 'bg-accent/30'
        )}
        onClick={toggleExpanded}
      >
        {/* Expand/collapse icon */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleExpanded();
          }}
          className="flex-shrink-0 text-muted-foreground hover:text-foreground"
        >
          {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>

        {/* Priority icon */}
        <span
          className="flex-shrink-0 text-base"
          title={priorityLabel}
        >
          {priorityIcon}
        </span>

        {/* Identifier */}
        <button
          onClick={handleOpenInLinear}
          className="flex-shrink-0 text-xs font-mono text-muted-foreground hover:text-foreground hover:underline"
        >
          {issue.identifier}
        </button>

        {/* Title */}
        {isEditing ? (
          <input
            type="text"
            value={editedTitle}
            onChange={(e) => setEditedTitle(e.target.value)}
            onBlur={handleTitleEdit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleTitleEdit();
              } else if (e.key === 'Escape') {
                setEditedTitle(issue.title);
                setIsEditing(false);
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="flex-1 px-2 py-1 text-sm border rounded focus:outline-none focus:ring-2 focus:ring-primary"
            autoFocus
          />
        ) : (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setIsEditing(true);
            }}
            className="flex-1 text-left text-sm truncate hover:text-foreground"
          >
            {issue.title}
          </button>
        )}

        {/* Assignee avatar */}
        {issue.assignee && (
          <div
            className="flex-shrink-0 flex items-center gap-1.5"
            title={issue.assignee.name}
          >
            {issue.assignee.avatarUrl ? (
              <img
                src={issue.assignee.avatarUrl}
                alt={issue.assignee.name}
                className="w-5 h-5 rounded-full"
              />
            ) : (
              <div className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center text-xs font-medium">
                {issue.assignee.name.charAt(0).toUpperCase()}
              </div>
            )}
            <span className="text-xs text-muted-foreground hidden group-hover:inline">
              {issue.assignee.name}
            </span>
          </div>
        )}

        {/* Open in Linear button */}
        <button
          onClick={handleOpenInLinear}
          className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
          title="Open in Linear"
        >
          <ExternalLink className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
        </button>
      </div>

      {/* Expanded detail view */}
      {isExpanded && (
        <div className="ml-6 pl-4 border-l-2 border-border">
          <LinearIssueDetail issue={issue} spaceId={spaceId} />
        </div>
      )}
    </div>
  );
}
