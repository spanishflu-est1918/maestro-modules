import { useMemo, useCallback, useEffect, useState } from 'react';
import { FolderGit2, Monitor, Smartphone } from 'lucide-react';
import { useAgentSessionsWithLoading } from '../hooks/useAgentSessions';
import { windowsActions } from '@/stores/windows.store';
import { useSpacesStore } from '@/stores/spaces.store';
import type { AgentSession } from '../shared/types';
import type { SpaceWidgetProps } from '@/lib/maestro-sdk';
import { cn } from '@/lib/utils';

// Agent type labels
const AGENT_LABELS: Record<string, string> = {
  'claude-code': 'Claude',
  claude: 'Claude',
  codex: 'Codex',
  gemini: 'Gemini',
  cursor: 'Cursor',
};

// Status indicator colors
const STATUS_COLORS = {
  active: 'bg-emerald-500',
  waiting: 'bg-amber-500',
  idle: 'bg-zinc-500',
  error: 'bg-red-500',
  needs_input: 'bg-amber-500',
} as const;

interface SummaryUpdate {
  sessionId: string;
  summary: string;
  status: 'active' | 'waiting' | 'idle' | 'error';
}

export function AgentStatusRow({ spaceId }: SpaceWidgetProps) {
  const { spaces } = useSpacesStore();
  const space = spaces[spaceId];
  const { sessions, isInitialized } = useAgentSessionsWithLoading(spaceId);

  // Track live summary updates from LLM
  const [summaries, setSummaries] = useState<Record<string, SummaryUpdate>>({});

  // Subscribe to summary updates
  useEffect(() => {
    if (typeof window === 'undefined' || !window.agentMonitor) return;

    const unsubscribe = window.agentMonitor.onSummaryUpdated?.((data: SummaryUpdate) => {
      setSummaries((prev) => ({
        ...prev,
        [data.sessionId]: data,
      }));
    });

    return () => unsubscribe?.();
  }, []);

  const { active, needsInput } = useMemo(() => {
    return {
      active: sessions.filter((s) => s.status === 'active'),
      needsInput: sessions.filter((s) => s.status === 'needs_input'),
    };
  }, [sessions]);

  const handleJumpToTerminal = useCallback((session: AgentSession) => {
    if (session.terminalTabId) {
      windowsActions.openWindow(session.terminalTabId, 'floating');
    }
  }, []);

  if (!isInitialized || !space || !space.repo) {
    return null;
  }

  const folderName = space.repo.path.split('/').pop() || 'repo';
  const hasAgents = sessions.length > 0;

  return (
    <div className="border-t border-white/[0.04]">
      <div className="px-3 py-2">
        {/* Repo header */}
        <div className="flex items-center gap-2">
          <FolderGit2 className="w-3 h-3 text-white/20 flex-shrink-0" />
          <span className="text-[11px] font-medium text-white/40 truncate tracking-tight">
            {folderName}
          </span>

          {/* Status badges */}
          {hasAgents && (
            <div className="flex items-center gap-2 ml-auto">
              {needsInput.length > 0 && (
                <div className="flex items-center gap-1">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-amber-500" />
                  </span>
                  <span className="text-[10px] tabular-nums text-amber-400/90 font-medium">
                    {needsInput.length}
                  </span>
                </div>
              )}
              {active.length > 0 && (
                <div className="flex items-center gap-1">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-pulse absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-50" />
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
                  </span>
                  <span className="text-[10px] tabular-nums text-emerald-400/70">
                    {active.length}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Agent sessions with LLM summaries */}
        {hasAgents && (
          <div className="mt-1.5 space-y-0.5">
            {sessions.map((session) => {
              const liveUpdate = summaries[session.id];
              const summary = liveUpdate?.summary || session.lastSummary;
              const summaryStatus = liveUpdate?.status || session.summaryStatus || 'active';
              const LaunchIcon = session.launchMode === 'mobile' ? Smartphone : Monitor;
              const canJump = Boolean(session.terminalTabId);
              const agentLabel = AGENT_LABELS[session.agentType] || session.agentType;

              // Determine status for styling
              const isWaiting = session.status === 'needs_input' || summaryStatus === 'waiting';
              const isError = summaryStatus === 'error';
              const statusColor = isWaiting
                ? STATUS_COLORS.waiting
                : isError
                  ? STATUS_COLORS.error
                  : STATUS_COLORS.active;

              return (
                <button
                  key={session.id}
                  onClick={() => handleJumpToTerminal(session)}
                  disabled={!canJump}
                  className={cn(
                    'group flex items-center gap-1.5 w-full text-left py-0.5 pl-5 pr-1 -mx-1 rounded',
                    'transition-colors duration-150',
                    canJump && 'hover:bg-white/[0.03] cursor-pointer',
                    !canJump && 'cursor-default'
                  )}
                >
                  {/* Status dot */}
                  <span
                    className={cn(
                      'w-1 h-1 rounded-full flex-shrink-0',
                      statusColor,
                      isWaiting && 'animate-pulse'
                    )}
                  />

                  {/* Agent type badge */}
                  <span
                    className={cn(
                      'text-[9px] font-semibold uppercase tracking-wider px-1 py-px rounded',
                      'bg-white/[0.04] text-white/50'
                    )}
                  >
                    {agentLabel}
                  </span>

                  {/* Launch mode icon */}
                  <LaunchIcon className="w-2.5 h-2.5 text-white/20 flex-shrink-0" />

                  {/* Summary text - the star of the show */}
                  <span
                    className={cn(
                      'flex-1 text-[10px] truncate',
                      isWaiting
                        ? 'text-amber-400/80'
                        : isError
                          ? 'text-red-400/80'
                          : 'text-white/40'
                    )}
                  >
                    {summary || getDefaultSummary(session)}
                  </span>

                  {/* Jump hint */}
                  {canJump && (
                    <span className="text-[9px] text-white/0 group-hover:text-white/20 transition-colors ml-auto">
                      →
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function getDefaultSummary(session: AgentSession): string {
  if (session.status === 'needs_input') {
    return 'Waiting for input...';
  }
  if (session.status === 'idle') {
    return 'Idle';
  }
  if (session.lastAction) {
    return session.lastAction;
  }
  return 'Working...';
}
