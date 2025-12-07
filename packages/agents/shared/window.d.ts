// Window augmentation for Agent module APIs
// This file owns the type declarations for window.agent and window.agentMonitor

import type {
  AgentSession,
  AgentActivity,
  ConnectedRepo,
  ConnectRepoRequest,
  AgentStartOptions,
  AgentStatusEvent,
  AgentPtyDataEvent,
} from './types';

interface AgentAPI {
  // Session control
  start: (
    options: AgentStartOptions
  ) => Promise<{ success: boolean; error?: string; worktreePath?: string }>;
  stop: (sessionId: string) => Promise<{ success: boolean }>;
  isActive: (sessionId: string) => Promise<boolean>;

  // Event subscriptions
  onStatus: (callback: (data: AgentStatusEvent) => void) => () => void;

  // PTY mode
  onPtyData: (callback: (data: AgentPtyDataEvent) => void) => () => void;
  ptyResize: (sessionId: string, cols: number, rows: number) => Promise<{ success: boolean }>;
  ptyWrite: (sessionId: string, data: string) => Promise<{ success: boolean }>;
}

interface AgentMonitorAPI {
  connectRepo: (req: ConnectRepoRequest) => Promise<{ success: boolean }>;
  disconnectRepo: (path: string) => Promise<{ success: boolean }>;
  getSessions: () => Promise<AgentSession[]>;
  getActiveSessions: () => Promise<AgentSession[]>;
  getSessionsForSpace: (req: { spaceId: string }) => Promise<AgentSession[]>;
  getSession: (sessionId: string) => Promise<AgentSession | undefined>;
  getStats: () => Promise<{
    totalSessions: number;
    activeSessions: number;
    repos: number;
  }>;
  getConnectedRepos: () => Promise<ConnectedRepo[]>;
  registerPendingAgentTab: (req: {
    tabId: string;
    spaceId: string;
    repoPath: string;
  }) => Promise<{ success: boolean }>;
  onSessionCreated: (callback: (session: AgentSession) => void) => () => void;
  onSessionUpdated: (callback: (session: AgentSession) => void) => () => void;
  onSessionEnded: (callback: (session: AgentSession) => void) => () => void;
  onActivity: (callback: (activity: AgentActivity) => void) => () => void;
  getActivities: (sessionId: string) => Promise<AgentActivity[]>;

  // LLM-powered status summaries
  onSummaryUpdated?: (
    callback: (data: {
      sessionId: string;
      summary: string;
      status: 'active' | 'waiting' | 'idle' | 'error';
      model?: string;
    }) => void
  ) => () => void;
  requestSummary?: (sessionId: string) => Promise<void>;
}

declare global {
  interface Window {
    agent: AgentAPI;
    agentMonitor: AgentMonitorAPI;
  }
}

export {};
