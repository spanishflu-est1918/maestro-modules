/**
 * Agent Tab Header
 *
 * Header controls for the agent tab including:
 * - Agent type selector
 * - View mode toggle (terminal/conversation)
 * - Status indicator
 * - Start/Stop controls
 */

import { Play, Square, RefreshCw, Terminal, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { AgentType } from '../shared/types';
import { getLaunchableAgents, getAgentEmoji } from '../constants';

export type AgentStatus = 'idle' | 'starting' | 'thinking' | 'editing' | 'running-command' | 'waiting' | 'completed' | 'error' | 'stopped';
export type ViewMode = 'terminal' | 'conversation';

const LAUNCHABLE_AGENTS = getLaunchableAgents();

interface AgentTabHeaderProps {
  selectedAgent: AgentType;
  onAgentChange: (agent: AgentType) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  status: AgentStatus;
  hasActiveSession: boolean;
  isStarting: boolean;
  onStart: () => void;
  onStop: () => void;
}

export function AgentTabHeader({
  selectedAgent,
  onAgentChange,
  viewMode,
  onViewModeChange,
  status,
  hasActiveSession,
  isStarting,
  onStart,
  onStop,
}: AgentTabHeaderProps) {
  const isActive = hasActiveSession && !['idle', 'stopped', 'completed', 'error'].includes(status);
  const isTerminated = ['stopped', 'completed', 'error'].includes(status);

  return (
    <div className="flex items-center gap-3 px-4 py-3 border-b border-border/50 bg-background/50">
      {/* Agent selector */}
      <div className="flex items-center gap-2">
        <span className="text-lg">{getAgentEmoji(selectedAgent)}</span>
        <Select
          value={selectedAgent}
          onValueChange={(v) => onAgentChange(v as AgentType)}
          disabled={isActive || isTerminated}
        >
          <SelectTrigger className="w-[160px] h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LAUNCHABLE_AGENTS.map((agent) => (
              <SelectItem key={agent.type} value={agent.type}>
                <span className="flex items-center gap-2">
                  <span>{agent.emoji}</span>
                  <span>{agent.label}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex-1" />

      {/* View mode toggle */}
      {hasActiveSession && (
        <div className="flex items-center border border-border/50 rounded-md overflow-hidden">
          <button
            onClick={() => onViewModeChange('conversation')}
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1.5 text-xs transition-colors',
              viewMode === 'conversation' 
                ? 'bg-accent text-accent-foreground' 
                : 'hover:bg-accent/50 text-muted-foreground'
            )}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Chat
          </button>
          <button
            onClick={() => onViewModeChange('terminal')}
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1.5 text-xs transition-colors',
              viewMode === 'terminal' 
                ? 'bg-accent text-accent-foreground' 
                : 'hover:bg-accent/50 text-muted-foreground'
            )}
          >
            <Terminal className="w-3.5 h-3.5" />
            Terminal
          </button>
        </div>
      )}

      {/* Status indicator */}
      {(isActive || isTerminated) && (
        <StatusIndicator status={status} />
      )}

      {/* Control buttons */}
      {status === 'idle' && (
        <Button
          size="sm"
          onClick={onStart}
          disabled={isStarting}
          className="gap-2"
        >
          {isStarting ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <Play className="w-4 h-4" />
          )}
          Start
        </Button>
      )}
      
      {isActive && (
        <Button
          size="sm"
          variant="destructive"
          onClick={onStop}
          className="gap-2"
        >
          <Square className="w-4 h-4" />
          Stop
        </Button>
      )}
    </div>
  );
}

function StatusIndicator({ status }: { status: AgentStatus }) {
  return (
    <div className={cn(
      'flex items-center gap-2 text-xs',
      status === 'error' ? 'text-red-400' : 
      status === 'completed' ? 'text-green-400' : 
      'text-muted-foreground'
    )}>
      <div
        className={cn(
          'w-2 h-2 rounded-full',
          status === 'thinking' && 'bg-blue-500 animate-pulse',
          status === 'editing' && 'bg-yellow-500 animate-pulse',
          status === 'running-command' && 'bg-green-500 animate-pulse',
          status === 'waiting' && 'bg-orange-500 animate-pulse',
          status === 'starting' && 'bg-gray-500 animate-pulse',
          status === 'completed' && 'bg-green-500',
          status === 'stopped' && 'bg-gray-500',
          status === 'error' && 'bg-red-500'
        )}
      />
      <span className="capitalize">{status}</span>
    </div>
  );
}

