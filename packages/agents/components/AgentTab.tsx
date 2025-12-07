/**
 * Agent Tab
 *
 * Main view for AI agent sessions. Provides:
 * - Terminal view for PTY-based agent interaction
 * - Conversation view for parsed activity stream
 * - Session controls (start/stop)
 */

import { useState, useEffect, useCallback } from 'react';
import { AgentTerminal } from './AgentTerminal';
import { AgentConversation } from './conversation';
import { getMaestroApp } from '@/lib/maestro-sdk';
import type { TabProps } from '@/lib/maestro-sdk';
import type { AgentType, AgentActivity, AgentStatusEvent } from '../shared/types';
import type { AgentService } from '../service';
import { getLaunchableAgents } from '../constants';
import { AgentTabHeader, type AgentStatus, type ViewMode } from './AgentTabHeader';
import { AgentSessionOverlay } from './AgentSessionOverlay';
import { NoRepoState, IdleState } from './AgentEmptyState';

interface AgentTabProps extends TabProps {
  agentType?: AgentType;
  repoPath?: string;
  sessionId?: string;
}

const LAUNCHABLE_AGENTS = getLaunchableAgents();

export function AgentTab({ spaceId, tabId, agentType, repoPath, sessionId }: AgentTabProps) {
  const app = getMaestroApp();
  const agentService = app.services.get<AgentService>('agents');
  
  const [selectedAgent, setSelectedAgent] = useState<AgentType>(agentType || 'claude-code');
  const [isStarting, setIsStarting] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(sessionId || null);
  const [status, setStatus] = useState<AgentStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('conversation');
  const [activities, setActivities] = useState<AgentActivity[]>([]);

  // Subscribe to agent status and activity events
  useEffect(() => {
    if (!activeSessionId) return;

    const unsubStatus = agentService.onAgentStatus((data: AgentStatusEvent) => {
      if (data.sessionId === activeSessionId) {
        setStatus(data.status as AgentStatus);
        if (data.error) {
          setErrorMessage(data.error);
        }
      }
    });

    const unsubActivity = agentService.onAgentActivity((activity: AgentActivity) => {
      if (activity.sessionId === activeSessionId) {
        setActivities((prev) => [...prev, activity]);
      }
    });

    return () => {
      unsubStatus();
      unsubActivity();
    };
  }, [activeSessionId, agentService]);

  const handleStart = useCallback(async () => {
    if (!repoPath) return;

    setIsStarting(true);
    setErrorMessage(null);
    
    try {
      const newSessionId = `agent-${Date.now()}`;
      const result = await agentService.startAgent({
        sessionId: newSessionId,
        workDir: repoPath,
        prompt: '', // Interactive mode
        permissionMode: 'askUser',
        agentType: selectedAgent,
      });

      if (result.success) {
        setActiveSessionId(newSessionId);
        setStatus('starting');
        await agentService.registerPendingTab(tabId, spaceId, repoPath);
      } else {
        setErrorMessage(result.error || 'Failed to start agent');
        setStatus('error');
      }
    } catch (error) {
      console.error('[AgentTab] Failed to start agent:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Unknown error');
      setStatus('error');
    } finally {
      setIsStarting(false);
    }
  }, [repoPath, selectedAgent, tabId, spaceId, agentService]);

  const handleStop = useCallback(async () => {
    if (!activeSessionId) return;

    try {
      await agentService.stopAgent(activeSessionId);
      setStatus('stopped');
    } catch (error) {
      console.error('[AgentTab] Failed to stop agent:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to stop');
    }
  }, [activeSessionId, agentService]);

  const handleReset = useCallback(() => {
    setActiveSessionId(null);
    setStatus('idle');
    setErrorMessage(null);
    setActivities([]);
  }, []);

  const isTerminated = ['stopped', 'completed', 'error'].includes(status);
  const selectedAgentInfo = LAUNCHABLE_AGENTS.find((a) => a.type === selectedAgent);

  // No repo connected
  if (!repoPath) {
    return <NoRepoState />;
  }

  return (
    <div className="flex flex-col h-full">
      <AgentTabHeader
        selectedAgent={selectedAgent}
        onAgentChange={setSelectedAgent}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        status={status}
        hasActiveSession={activeSessionId !== null}
        isStarting={isStarting}
        onStart={() => void handleStart()}
        onStop={() => void handleStop()}
      />

      {/* Content area */}
      <div className="flex-1 bg-[#0f0f0f] overflow-hidden relative">
        {status === 'idle' && (
          <IdleState agentInfo={selectedAgentInfo} repoPath={repoPath} />
        )}
        
        {activeSessionId && viewMode === 'terminal' && (
          <AgentTerminal sessionId={activeSessionId} className="h-full" />
        )}

        {activeSessionId && viewMode === 'conversation' && (
          <AgentConversation
            activities={activities}
            className="h-full bg-background"
            emptyMessage="Waiting for agent activity..."
          />
        )}

        {isTerminated && (
          <AgentSessionOverlay
            status={status}
            errorMessage={errorMessage}
            onReset={handleReset}
          />
        )}
      </div>
    </div>
  );
}
