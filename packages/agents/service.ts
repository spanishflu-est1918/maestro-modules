/**
 * Agent Service Implementation
 *
 * Wraps the window.agent and window.agentMonitor preload APIs
 * to provide a clean service interface for modules.
 */

import type {
  AgentSession,
  AgentActivity,
  AgentStartOptions,
  AgentStartResult,
} from './shared/types';
import { agentStoreActions } from './store';

/**
 * Agent Service API
 *
 * Provides access to AI agent management functionality.
 * Wraps the window.agent and window.agentMonitor preload APIs.
 */
export interface AgentService {
  // Session Queries
  getSessions(): Promise<AgentSession[]>;
  getActiveSessions(): Promise<AgentSession[]>;
  getSession(sessionId: string): Promise<AgentSession | undefined>;
  getSessionsForSpace(spaceId: string): Promise<AgentSession[]>;
  getStats(): Promise<{ totalSessions: number; activeSessions: number }>;

  // Agent Control (PTY)
  startAgent(options: AgentStartOptions): Promise<AgentStartResult>;
  stopAgent(sessionId: string): Promise<void>;
  isAgentActive(sessionId: string): Promise<boolean>;
  resizePty(sessionId: string, cols: number, rows: number): Promise<void>;
  writeToPty(sessionId: string, data: string): Promise<void>;
  registerPendingTab(tabId: string, spaceId: string, repoPath: string): Promise<void>;

  // Event Subscriptions
  onSessionCreated(callback: (session: AgentSession) => void): () => void;
  onSessionUpdated(callback: (session: AgentSession) => void): () => void;
  onSessionEnded(callback: (session: AgentSession) => void): () => void;
  onAgentStatus(callback: (data: { sessionId: string; status: string; error?: string }) => void): () => void;
  onPtyData(callback: (data: { sessionId: string; data: string }) => void): () => void;
  onAgentActivity(callback: (activity: AgentActivity) => void): () => void;
  getActivities(sessionId: string): Promise<AgentActivity[]>;
  initializeStore(): Promise<void>;
}

/**
 * Create the AgentService implementation
 */
export function createAgentService(): AgentService {
  const ensureAgentMonitor = () => {
    if (typeof window === 'undefined' || !window.agentMonitor) {
      throw new Error('[AgentService] agentMonitor API not available');
    }
    return window.agentMonitor;
  };

  const ensureAgent = () => {
    if (typeof window === 'undefined' || !window.agent) {
      throw new Error('[AgentService] agent API not available');
    }
    return window.agent;
  };

  return {
    // Session Queries
    async getSessions(): Promise<AgentSession[]> {
      return ensureAgentMonitor().getSessions();
    },

    async getActiveSessions(): Promise<AgentSession[]> {
      return ensureAgentMonitor().getActiveSessions();
    },

    async getSession(sessionId: string): Promise<AgentSession | undefined> {
      return ensureAgentMonitor().getSession(sessionId);
    },

    async getSessionsForSpace(spaceId: string): Promise<AgentSession[]> {
      return ensureAgentMonitor().getSessionsForSpace({ spaceId });
    },

    async getStats() {
      const stats = await ensureAgentMonitor().getStats();
      return {
        totalSessions: stats.totalSessions,
        activeSessions: stats.activeSessions,
      };
    },

    // Agent Control (PTY)
    async startAgent(options: AgentStartOptions): Promise<AgentStartResult> {
      return ensureAgent().start(options);
    },

    async stopAgent(sessionId: string): Promise<void> {
      await ensureAgent().stop(sessionId);
    },

    async isAgentActive(sessionId: string): Promise<boolean> {
      return ensureAgent().isActive(sessionId);
    },

    async resizePty(sessionId: string, cols: number, rows: number): Promise<void> {
      await ensureAgent().ptyResize(sessionId, cols, rows);
    },

    async writeToPty(sessionId: string, data: string): Promise<void> {
      await ensureAgent().ptyWrite(sessionId, data);
    },

    async registerPendingTab(tabId: string, spaceId: string, repoPath: string): Promise<void> {
      await ensureAgentMonitor().registerPendingAgentTab({ tabId, spaceId, repoPath });
    },

    // Event Subscriptions
    onSessionCreated(callback: (session: AgentSession) => void): () => void {
      return ensureAgentMonitor().onSessionCreated(callback);
    },

    onSessionUpdated(callback: (session: AgentSession) => void): () => void {
      return ensureAgentMonitor().onSessionUpdated(callback);
    },

    onSessionEnded(callback: (session: AgentSession) => void): () => void {
      return ensureAgentMonitor().onSessionEnded(callback);
    },

    onAgentStatus(
      callback: (data: { sessionId: string; status: string; error?: string }) => void
    ): () => void {
      return ensureAgent().onStatus(callback);
    },

    onPtyData(
      callback: (data: { sessionId: string; data: string }) => void
    ): () => void {
      return ensureAgent().onPtyData(callback);
    },

    onAgentActivity(callback: (activity: AgentActivity) => void): () => void {
      return ensureAgentMonitor().onActivity(callback);
    },

    async getActivities(sessionId: string): Promise<AgentActivity[]> {
      return ensureAgentMonitor().getActivities(sessionId);
    },

    async initializeStore(): Promise<void> {
      await agentStoreActions.initialize();
    },
  };
}
