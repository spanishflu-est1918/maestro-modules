/**
 * Linear Issue Detail - Expanded view with editable fields
 */

import { useCallback, useMemo } from 'react';
import { ExternalLink, Calendar, Target, Tag, RotateCcw } from 'lucide-react';
import { useLinearStore, linearSelectors } from '../store';
import type { LinearIssue } from '../types';
import type LinearModule from '../LinearModule';
import { getModule } from '@/lib/maestro-sdk';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

function getLinearModule(): LinearModule | undefined {
  return getModule<LinearModule>('linear');
}

interface LinearIssueDetailProps {
  issue: LinearIssue;
  spaceId: string;
}

const PRIORITY_OPTIONS = [
  { value: 0, label: 'None', icon: '⚪' },
  { value: 1, label: 'Urgent', icon: '🔴' },
  { value: 2, label: 'High', icon: '🟠' },
  { value: 3, label: 'Medium', icon: '🟡' },
  { value: 4, label: 'Low', icon: '🔵' },
];

export function LinearIssueDetail({ issue, spaceId }: LinearIssueDetailProps) {
  const store = useLinearStore();
  const connection = store.connections[spaceId];
  const teamId = connection?.teamId;
  const teamStates = useMemo(() => teamId ? linearSelectors.getStates(teamId) : [], [teamId]);

  const handleUpdateState = useCallback((stateId: string) => {
    const state = teamStates.find(s => s.id === stateId);
    if (!state) return;

    getLinearModule()?.updateIssue(spaceId, issue.id, { state }).catch((error: unknown) => {
      console.error('[LinearIssueDetail] Failed to update state:', error);
    });
  }, [spaceId, issue.id, teamStates]);

  const handleUpdatePriority = useCallback((priority: string) => {
    getLinearModule()?.updateIssue(spaceId, issue.id, { priority: parseInt(priority, 10) }).catch((error: unknown) => {
      console.error('[LinearIssueDetail] Failed to update priority:', error);
    });
  }, [spaceId, issue.id]);

  const handleOpenInLinear = useCallback(() => {
    void window.electron?.shell?.openExternal(issue.url);
  }, [issue.url]);

  return (
    <div className="py-3 space-y-4">
      {/* Editable fields */}
      <div className="space-y-3">
        {/* Status */}
        <div className="flex items-center gap-3">
          <label className="text-xs font-medium text-muted-foreground w-20">Status</label>
          <Select value={issue.state.id} onValueChange={handleUpdateState}>
            <SelectTrigger className="w-[200px] h-8 text-sm">
              <SelectValue>
                <div className="flex items-center gap-2">
                  <div
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: issue.state.color }}
                  />
                  {issue.state.name}
                </div>
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {teamStates.map(state => (
                <SelectItem key={state.id} value={state.id}>
                  <div className="flex items-center gap-2">
                    <div
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: state.color }}
                    />
                    {state.name}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Priority */}
        <div className="flex items-center gap-3">
          <label className="text-xs font-medium text-muted-foreground w-20">Priority</label>
          <Select value={issue.priority.toString()} onValueChange={handleUpdatePriority}>
            <SelectTrigger className="w-[200px] h-8 text-sm">
              <SelectValue>
                <div className="flex items-center gap-2">
                  <span>{PRIORITY_OPTIONS.find(p => p.value === issue.priority)?.icon}</span>
                  <span>{issue.priorityLabel}</span>
                </div>
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {PRIORITY_OPTIONS.map(option => (
                <SelectItem key={option.value} value={option.value.toString()}>
                  <div className="flex items-center gap-2">
                    <span>{option.icon}</span>
                    <span>{option.label}</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Assignee */}
        <div className="flex items-center gap-3">
          <label className="text-xs font-medium text-muted-foreground w-20">Assignee</label>
          <div className="flex items-center gap-2">
            {issue.assignee ? (
              <>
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
                <span className="text-sm">{issue.assignee.name}</span>
              </>
            ) : (
              <span className="text-sm text-muted-foreground">Unassigned</span>
            )}
          </div>
        </div>
      </div>

      {/* Read-only metadata */}
      <div className="space-y-2 pt-2 border-t">
        {/* Cycle */}
        {issue.cycle && (
          <div className="flex items-center gap-3">
            <RotateCcw className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-xs text-muted-foreground">Cycle</span>
            <span className="text-xs">{issue.cycle.name}</span>
          </div>
        )}

        {/* Due date */}
        {issue.dueDate && (
          <div className="flex items-center gap-3">
            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-xs text-muted-foreground">Due</span>
            <span className="text-xs">{new Date(issue.dueDate).toLocaleDateString()}</span>
          </div>
        )}

        {/* Estimate */}
        {issue.estimate !== undefined && (
          <div className="flex items-center gap-3">
            <Target className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-xs text-muted-foreground">Estimate</span>
            <span className="text-xs">{issue.estimate} points</span>
          </div>
        )}

        {/* Labels */}
        {issue.labels.length > 0 && (
          <div className="flex items-start gap-3">
            <Tag className="h-3.5 w-3.5 text-muted-foreground mt-0.5" />
            <span className="text-xs text-muted-foreground">Labels</span>
            <div className="flex flex-wrap gap-1">
              {issue.labels.map(label => (
                <span
                  key={label.id}
                  className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium"
                  style={{
                    backgroundColor: `${label.color}20`,
                    color: label.color,
                  }}
                >
                  {label.name}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Description */}
      {issue.description && (
        <div className="pt-2 border-t">
          <label className="text-xs font-medium text-muted-foreground block mb-2">Description</label>
          <div className="text-sm text-muted-foreground prose prose-sm max-w-none">
            {issue.description}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="pt-3 border-t">
        <Button
          onClick={handleOpenInLinear}
          variant="outline"
          size="sm"
          className="w-full"
        >
          <ExternalLink className="h-4 w-4 mr-2" />
          Open in Linear
        </Button>
      </div>

      {/* Timestamps */}
      <div className="flex items-center justify-between text-xs text-muted-foreground pt-2">
        <span>Created {new Date(issue.createdAt).toLocaleDateString()}</span>
        <span>Updated {new Date(issue.updatedAt).toLocaleDateString()}</span>
      </div>
    </div>
  );
}
