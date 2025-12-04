/**
 * Linear Widget - Main space widget showing issue list
 */

import { useState, useCallback } from 'react';
import { RefreshCw, Plus, ExternalLink } from 'lucide-react';
import { useLinearStore, linearSelectors } from '../store';
import { LinearIssueRow } from './LinearIssueRow';
import type { LinearIssue } from '../types';
import type LinearModule from '../LinearModule';
import { getModule } from '@/lib/maestro-sdk';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';

function getLinearModule(): LinearModule | undefined {
  return getModule<LinearModule>('linear');
}

interface LinearWidgetProps {
  spaceId: string;
}

export function LinearWidget({ spaceId }: LinearWidgetProps) {
  const store = useLinearStore();
  const connection = store.connections[spaceId];
  const issues = store.issuesBySpace[spaceId] || [];
  const isLoading = store.loading[spaceId];
  const isSyncing = store.syncing[spaceId];
  const error = store.errors[spaceId];

  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set(['Done', 'Canceled']));
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [quickCreateTitle, setQuickCreateTitle] = useState('');

  // Group issues
  const groupedIssues = linearSelectors.getGroupedIssues(spaceId);

  const handleRefresh = useCallback(() => {
    void getLinearModule()?.refreshIssues(spaceId);
  }, [spaceId]);

  const toggleGroup = useCallback((groupName: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupName)) {
        next.delete(groupName);
      } else {
        next.add(groupName);
      }
      return next;
    });
  }, []);

  const handleQuickCreate = useCallback(() => {
    if (!quickCreateTitle.trim()) return;

    getLinearModule()?.quickCreateIssue(spaceId, quickCreateTitle)
      .then(() => {
        setQuickCreateTitle('');
        setQuickCreateOpen(false);
      })
      .catch((error: unknown) => {
        console.error('[LinearWidget] Failed to create issue:', error);
      });
  }, [spaceId, quickCreateTitle]);

  const handleOpenInLinear = useCallback(() => {
    if (!connection) return;

    const url = `https://linear.app/${connection.workspaceName}/project/${connection.projectSlug}`;
    void window.electron?.shell?.openExternal(url);
  }, [connection]);

  // Don't render anything if not connected - user must connect via launcher
  if (!connection) {
    return null;
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center p-8 space-y-4">
        <div className="text-destructive text-sm">{error}</div>
        <Button onClick={handleRefresh} variant="outline" size="sm">
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-medium">Linear</h3>
          <span className="text-xs text-muted-foreground">·</span>
          <span className="text-xs text-muted-foreground">{connection.projectName}</span>
        </div>

        <div className="flex items-center gap-1">
          <Button
            onClick={handleRefresh}
            disabled={isSyncing}
            variant="ghost"
            size="icon"
            title="Refresh issues"
          >
            <RefreshCw className={cn('h-4 w-4', isSyncing && 'animate-spin')} />
          </Button>

          <Button
            onClick={handleOpenInLinear}
            variant="ghost"
            size="icon"
            title="Open in Linear"
          >
            <ExternalLink className="h-4 w-4" />
          </Button>

          <Button
            onClick={() => setQuickCreateOpen(!quickCreateOpen)}
            variant="ghost"
            size="icon"
            title="Create issue"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Quick create */}
      {quickCreateOpen && (
        <div className="px-4 py-3 border-b">
          <div className="flex gap-2">
            <input
              type="text"
              value={quickCreateTitle}
              onChange={(e) => setQuickCreateTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleQuickCreate();
                } else if (e.key === 'Escape') {
                  setQuickCreateOpen(false);
                  setQuickCreateTitle('');
                }
              }}
              placeholder="Issue title..."
              className="flex-1 px-3 py-1.5 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
              autoFocus
            />
            <Button onClick={handleQuickCreate} size="sm" disabled={!quickCreateTitle.trim()}>
              Create
            </Button>
          </div>
        </div>
      )}

      {/* Issue list */}
      <ScrollArea className="flex-1">
        <div className="p-4 space-y-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : issues.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
              <p className="text-sm">No issues found</p>
              <Button
                onClick={() => setQuickCreateOpen(true)}
                variant="outline"
                size="sm"
                className="mt-4"
              >
                <Plus className="h-4 w-4 mr-2" />
                Create First Issue
              </Button>
            </div>
          ) : (
            <IssueGroups
              groupedIssues={groupedIssues}
              collapsedGroups={collapsedGroups}
              onToggleGroup={toggleGroup}
              spaceId={spaceId}
            />
          )}
        </div>
      </ScrollArea>

      {/* Footer info */}
      {connection.lastSyncAt > 0 && (
        <div className="px-4 py-2 border-t">
          <p className="text-xs text-muted-foreground">
            Last synced {new Date(connection.lastSyncAt).toLocaleTimeString()}
          </p>
        </div>
      )}
    </div>
  );
}

interface IssueGroupsProps {
  groupedIssues: Map<string, LinearIssue[]>;
  collapsedGroups: Set<string>;
  onToggleGroup: (groupName: string) => void;
  spaceId: string;
}

function IssueGroups({ groupedIssues, collapsedGroups, onToggleGroup, spaceId }: IssueGroupsProps) {
  const sortedGroups = Array.from(groupedIssues.entries()).sort((a, b) => {
    // Sort groups by type priority: started > unstarted > backlog > completed > canceled
    const priority: Record<string, number> = {
      started: 1,
      unstarted: 2,
      backlog: 3,
      completed: 4,
      canceled: 5,
    };

    const aType = a[1][0]?.state?.type || 'other';
    const bType = b[1][0]?.state?.type || 'other';

    return (priority[aType] || 99) - (priority[bType] || 99);
  });

  return (
    <>
      {sortedGroups.map(([groupName, groupIssues]) => {
        const isCollapsed = collapsedGroups.has(groupName);

        return (
          <div key={groupName} className="space-y-2">
            {/* Group header */}
            <button
              onClick={() => onToggleGroup(groupName)}
              className="flex items-center gap-2 w-full text-left hover:bg-accent/50 rounded px-2 py-1 transition-colors"
            >
              <span className="text-sm font-medium">
                {isCollapsed ? '▶' : '▼'}
              </span>
              <span className="text-sm font-medium">{groupName}</span>
              <span className="text-xs text-muted-foreground">({groupIssues.length})</span>
            </button>

            {/* Group issues */}
            {!isCollapsed && (
              <div className="space-y-1 pl-4">
                {groupIssues.map(issue => (
                  <LinearIssueRow key={issue.id} issue={issue} spaceId={spaceId} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
