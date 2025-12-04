/**
 * Agent Space Widget
 *
 * Shows agent sessions in the SpaceCard sidebar.
 * Only renders when the space has a connected repository.
 */

import { useMemo, useCallback } from 'react';
import { Bot, ExternalLink, AlertCircle } from 'lucide-react';
import { useAgentSessionsForSpace, formatTimeAgo } from '../hooks';
import { getAgentLabel } from '../constants';
import { windowsActions } from '@/stores/windows.store';
import { useSpacesStore } from '@/stores/spaces.store';
import { CollapsibleWidget } from '@/components/widgets/CollapsibleWidget';
import type { AgentSession } from '../shared/types';
import { cn } from '@/lib/utils';

interface AgentSpaceWidgetProps {
  spaceId: string;
}

export function AgentSpaceWidget({ spaceId }: AgentSpaceWidgetProps) {
  const { spaces } = useSpacesStore();
  const space = spaces[spaceId];
  const hasRepo = Boolean(space?.repo?.path);

  const sessions = useAgentSessionsForSpace(spaceId);

  const handleJumpToTerminal = useCallback((session: AgentSession) => {
    if (session.terminalTabId) {
      windowsActions.openWindow(session.terminalTabId, 'floating');
    }
  }, []);

  // Don't render widget if no repo is connected
  if (!hasRepo) {
    return null;
  }

  // Don't show section if no sessions
  if (sessions.length === 0) {
    return null;
  }

  return (
    <CollapsibleWidget label="Agents" icon="Bot">
      <div className="space-y-1.5">
        {sessions.map((session) => (
          <AgentSessionRow
            key={session.id}
            session={session}
            onClick={() => handleJumpToTerminal(session)}
          />
        ))}
      </div>
    </CollapsibleWidget>
  );
}

interface AgentSessionRowProps {
  session: AgentSession;
  onClick?: () => void;
}

function AgentSessionRow({ session, onClick }: AgentSessionRowProps) {
  // Check if session ended with an error
  const isError = session.endReason === 'crashed' || session.endReason === 'timeout';
  
  const statusStyles = useMemo(
    () => ({
      active: {
        dot: 'bg-green-500',
        dotAnim: 'animate-pulse',
        border: 'border-green-500/30',
        bg: 'bg-green-500/5',
        text: 'text-green-400',
      },
      idle: {
        dot: 'bg-yellow-500',
        dotAnim: '',
        border: 'border-yellow-500/30',
        bg: 'bg-yellow-500/5',
        text: 'text-yellow-400',
      },
      needs_input: {
        dot: 'bg-orange-500',
        dotAnim: 'animate-pulse',
        border: 'border-orange-500/30',
        bg: 'bg-orange-500/5',
        text: 'text-orange-400',
      },
      paused: {
        dot: 'bg-blue-500',
        dotAnim: '',
        border: 'border-blue-500/30',
        bg: 'bg-blue-500/5',
        text: 'text-blue-400',
      },
      ended: {
        dot: 'bg-gray-500',
        dotAnim: '',
        border: 'border-gray-500/30',
        bg: 'bg-gray-500/5',
        text: 'text-gray-400',
      },
      error: {
        dot: 'bg-red-500',
        dotAnim: '',
        border: 'border-red-500/30',
        bg: 'bg-red-500/5',
        text: 'text-red-400',
      },
    }),
    []
  );

  const style = isError ? statusStyles.error : (statusStyles[session.status] || statusStyles.ended);
  const timeAgo = formatTimeAgo(session.lastActivityAt);
  const agentName = getAgentLabel(session.agentType);
  const canJump = Boolean(session.terminalTabId);

  const summary = useMemo(() => {
    if (isError) {
      return session.endReason === 'crashed' ? 'Crashed' : 'Timed out';
    }
    if (session.status === 'needs_input') return 'Waiting for input...';
    if (session.status === 'active') {
      return session.lastAction || (session.toolUseCount > 0 ? `${session.toolUseCount} tools used` : 'Working...');
    }
    if (session.status === 'paused') return 'Paused';
    if (session.status === 'ended') {
      if (session.endReason === 'completed') return 'Completed';
      if (session.endReason === 'user_stopped') return 'Stopped';
      return `Ended ${timeAgo}`;
    }
    return `Idle ${timeAgo}`;
  }, [session.status, session.toolUseCount, session.lastAction, session.endReason, timeAgo, isError]);

  return (
    <button
      onClick={onClick}
      disabled={!canJump}
      className={cn(
        'w-full p-2 rounded-lg border transition-colors text-left',
        style.border,
        style.bg,
        canJump && 'hover:bg-white/5 cursor-pointer',
        !canJump && 'cursor-default opacity-70'
      )}
    >
      <div className="flex items-center gap-2 mb-1">
        {isError ? (
          <AlertCircle className="w-3.5 h-3.5 text-red-400" />
        ) : (
          <Bot className="w-3.5 h-3.5 text-muted-foreground" />
        )}
        <div className={cn('w-2 h-2 rounded-full', style.dot, style.dotAnim)} />
        <span className="text-xs text-muted-foreground">{agentName}</span>
        {canJump && <ExternalLink className="w-3 h-3 text-white/20 ml-auto" />}
      </div>

      <p
        className={cn(
          'text-xs truncate pl-5',
          session.status === 'active' || session.status === 'needs_input' || isError
            ? style.text
            : 'text-muted-foreground/60'
        )}
      >
        {summary}
      </p>
    </button>
  );
}

