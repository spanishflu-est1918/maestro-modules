import { useMemo, useCallback } from 'react';
import { FolderGit2, Loader2, Monitor, Smartphone } from 'lucide-react';
import { useAgentSessionsWithLoading } from '../hooks/useAgentSessions';
import { windowsActions } from '@/stores/windows.store';
import { useSpacesStore } from '@/stores/spaces.store';
import { AgentTypeIcon, AGENT_TYPE_COLORS } from '../agent-icons';
import type { AgentSession } from '../shared/types';
import type { SpaceWidgetProps } from '@/lib/maestro-sdk';
import { cn } from '@/lib/utils';

export function AgentStatusRow({ spaceId }: SpaceWidgetProps) {
  const { spaces } = useSpacesStore();
  const space = spaces.find(s => s.id === spaceId);
  const { sessions, isLoading, isInitialized } = useAgentSessionsWithLoading(spaceId);

  // Calculate session stats - must be before any early returns
  const { active, idle, needsInput } = useMemo(() => {
    return {
      active: sessions.filter((s) => s.status === 'active'),
      idle: sessions.filter((s) => s.status === 'idle'),
      needsInput: sessions.filter((s) => s.status === 'needs_input'),
    };
  }, [sessions]);

  // Jump to terminal tab for this agent - must be before any early returns
  const handleJumpToTerminal = useCallback((session: AgentSession) => {
    if (session.terminalTabId) {
      windowsActions.openWindow(session.terminalTabId, 'floating');
    }
  }, []);

  // Don't render if module not loaded yet (prevents hook violations during init)
  if (!isInitialized) {
    return null;
  }

  // Don't render if no space or no connected repo
  if (!space || !space.repo) {
    return null;
  }

  // Extract folder name from path
  const folderName = space.repo.path.split('/').pop() || 'repo';

  // Show loading state
  const showLoading = isLoading;

  const hasAgents = sessions.length > 0;

  return (
    <div className="border-t border-white/6">
      <div className="px-3 py-2">
        {/* Connected repo row */}
        <div className="flex items-center gap-2">
          {/* Repo icon - muted */}
          <FolderGit2 className="w-3 h-3 text-white/30 flex-shrink-0" />

          {/* Repo name - typography forward */}
          <span className="text-[11px] font-medium text-white/50 truncate">{folderName}</span>

          {/* Agent status indicators - right aligned */}
          <div className="flex items-center gap-1.5 ml-auto">
            {showLoading ? (
              /* Loading spinner while scanning for agents */
              <div className="flex items-center gap-1">
                <Loader2 className="w-3 h-3 text-white/30 animate-spin" />
                <span className="text-[10px] text-white/30">Scanning...</span>
              </div>
            ) : hasAgents ? (
              /* Agent counts */
              <div className="flex items-center gap-1.5">
                {/* Needs input - pulsing red/orange */}
                {needsInput.length > 0 && (
                  <div className="flex items-center gap-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-orange-500 flex-shrink-0 animate-pulse" />
                    <span className="text-[10px] tabular-nums text-orange-400 font-medium">
                      {needsInput.length}!
                    </span>
                  </div>
                )}
                {active.length > 0 && (
                  <div className="flex items-center gap-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-green-500 flex-shrink-0 animate-pulse-slow" />
                    <span className="text-[10px] tabular-nums text-green-400/80">{active.length}</span>
                  </div>
                )}
                {idle.length > 0 && (
                  <div className="flex items-center gap-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-yellow-500 flex-shrink-0" />
                    <span className="text-[10px] tabular-nums text-yellow-400/60">{idle.length}</span>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>

        {/* Agent sessions - clickable to jump to terminal */}
        {hasAgents && (
          <div className="mt-1 pl-5 space-y-0.5">
            {sessions.map((s) => {
              const LaunchIcon = s.launchMode === 'mobile' ? Smartphone : Monitor;
              const canJump = Boolean(s.terminalTabId);

              return (
                <button
                  key={s.id}
                  onClick={() => handleJumpToTerminal(s)}
                  disabled={!canJump}
                  className={cn(
                    'flex items-center gap-1 text-[10px] truncate w-full text-left',
                    canJump && 'hover:text-white/60 transition-colors cursor-pointer',
                    !canJump && 'cursor-default',
                    s.status === 'needs_input'
                      ? 'text-orange-400'
                      : s.status === 'active'
                        ? 'text-white/40'
                        : 'text-white/25'
                  )}
                >
                  {s.status === 'needs_input' ? '❗' : s.status === 'active' ? '● ' : '○ '}
                  <AgentTypeIcon
                    agentType={s.agentType}
                    className={`w-2.5 h-2.5 flex-shrink-0 ${AGENT_TYPE_COLORS[s.agentType]}`}
                  />
                  <LaunchIcon className="w-2.5 h-2.5 flex-shrink-0 opacity-50" />
                  <span className="truncate">{getToolSummary(s)}</span>
                  {canJump && (
                    <span className="text-[9px] text-white/20 ml-auto">→ terminal</span>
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

/**
 * Get a human-readable summary of what the agent is doing
 */
function getToolSummary(session: AgentSession): string {
  // Show last action if available
  if (session.lastAction) {
    return session.lastAction;
  }
  // Fall back to tool count
  if (session.toolUseCount > 0) {
    return `${session.toolUseCount} tools used`;
  }
  // Status-based fallback
  if (session.status === 'needs_input') {
    return 'Waiting for input...';
  }
  if (session.status === 'idle') {
    return 'Idle';
  }
  return 'Working...';
}
