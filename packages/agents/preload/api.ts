/**
 * Agents Module - Preload API
 *
 * Exposes agent-related APIs to the renderer process via contextBridge.
 * This file is imported and executed by the main preload.ts.
 */

import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import {
  AGENT_CHANNELS,
  type AgentSession,
  type AgentActivity,
  type AgentStartOptions,
  type AgentStartResult,
  type AgentStatusEvent,
  type AgentPtyDataEvent,
  type ConnectedRepo,
  type ConnectRepoRequest,
} from '../shared/types';

/**
 * Expose agent control API (for launching agents via PTY)
 */
export function exposeAgentApi(): void {
  contextBridge.exposeInMainWorld('agent', {
    // Session control
    start: (options: AgentStartOptions): Promise<AgentStartResult> =>
      ipcRenderer.invoke(AGENT_CHANNELS.START, options) as Promise<AgentStartResult>,

    stop: (sessionId: string): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(AGENT_CHANNELS.STOP, { sessionId }) as Promise<{ success: boolean }>,

    isActive: (sessionId: string): Promise<boolean> =>
      ipcRenderer.invoke(AGENT_CHANNELS.IS_ACTIVE, { sessionId }) as Promise<boolean>,

    mergeWorktree: (
      sessionId: string,
      commitMessage?: string
    ): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(AGENT_CHANNELS.MERGE_WORKTREE, { sessionId, commitMessage }) as Promise<{ success: boolean }>,

    // Event subscriptions
    onStatus: (callback: (data: AgentStatusEvent) => void) => {
      const handler = (_: IpcRendererEvent, data: AgentStatusEvent) => callback(data);
      ipcRenderer.on(AGENT_CHANNELS.STATUS, handler);
      return () => ipcRenderer.removeListener(AGENT_CHANNELS.STATUS, handler);
    },

    // PTY mode (raw terminal data for xterm.js)
    onPtyData: (callback: (data: AgentPtyDataEvent) => void) => {
      const handler = (_: IpcRendererEvent, data: AgentPtyDataEvent) => callback(data);
      ipcRenderer.on(AGENT_CHANNELS.PTY_DATA, handler);
      return () => ipcRenderer.removeListener(AGENT_CHANNELS.PTY_DATA, handler);
    },

    ptyResize: (sessionId: string, cols: number, rows: number): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(AGENT_CHANNELS.PTY_RESIZE, { sessionId, cols, rows }) as Promise<{ success: boolean }>,

    ptyWrite: (sessionId: string, data: string): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(AGENT_CHANNELS.PTY_WRITE, { sessionId, data }) as Promise<{ success: boolean }>,
  });
}

/**
 * Expose agent monitor API (for detecting external agents)
 */
export function exposeAgentMonitorApi(): void {
  contextBridge.exposeInMainWorld('agentMonitor', {
    // Commands
    connectRepo: (req: ConnectRepoRequest): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(AGENT_CHANNELS.CONNECT_REPO, req) as Promise<{ success: boolean }>,

    disconnectRepo: (path: string): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(AGENT_CHANNELS.DISCONNECT_REPO, path) as Promise<{ success: boolean }>,

    // Queries
    getSessions: (): Promise<AgentSession[]> =>
      ipcRenderer.invoke(AGENT_CHANNELS.GET_SESSIONS) as Promise<AgentSession[]>,

    getActiveSessions: (): Promise<AgentSession[]> =>
      ipcRenderer.invoke(AGENT_CHANNELS.GET_ACTIVE_SESSIONS) as Promise<AgentSession[]>,

    getSessionsForSpace: (req: { spaceId: string }): Promise<AgentSession[]> =>
      ipcRenderer.invoke(AGENT_CHANNELS.GET_SESSIONS_FOR_SPACE, req) as Promise<AgentSession[]>,

    getSession: (sessionId: string): Promise<AgentSession | undefined> =>
      ipcRenderer.invoke(AGENT_CHANNELS.GET_SESSION, { sessionId }) as Promise<AgentSession | undefined>,

    getStats: (): Promise<{
      totalSessions: number;
      activeSessions: number;
      connectedRepos: number;
    }> => ipcRenderer.invoke(AGENT_CHANNELS.GET_STATS) as Promise<{
      totalSessions: number;
      activeSessions: number;
      connectedRepos: number;
    }>,

    getConnectedRepos: (): Promise<ConnectedRepo[]> =>
      ipcRenderer.invoke(AGENT_CHANNELS.GET_CONNECTED_REPOS) as Promise<ConnectedRepo[]>,

    // Register pending agent tab for Jump to Terminal
    registerPendingAgentTab: (req: {
      tabId: string;
      spaceId: string;
      repoPath: string;
    }): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(AGENT_CHANNELS.REGISTER_PENDING_TAB, req) as Promise<{ success: boolean }>,

    // Event subscriptions (return unsubscribe function)
    onSessionCreated: (callback: (session: AgentSession) => void) => {
      const handler = (_: IpcRendererEvent, session: AgentSession) => callback(session);
      ipcRenderer.on(AGENT_CHANNELS.SESSION_CREATED, handler);
      return () => ipcRenderer.removeListener(AGENT_CHANNELS.SESSION_CREATED, handler);
    },

    onSessionUpdated: (callback: (session: AgentSession) => void) => {
      const handler = (_: IpcRendererEvent, session: AgentSession) => callback(session);
      ipcRenderer.on(AGENT_CHANNELS.SESSION_UPDATED, handler);
      return () => ipcRenderer.removeListener(AGENT_CHANNELS.SESSION_UPDATED, handler);
    },

    onSessionEnded: (callback: (session: AgentSession) => void) => {
      const handler = (_: IpcRendererEvent, session: AgentSession) => callback(session);
      ipcRenderer.on(AGENT_CHANNELS.SESSION_ENDED, handler);
      return () => ipcRenderer.removeListener(AGENT_CHANNELS.SESSION_ENDED, handler);
    },

    // LLM-powered status summary updates
    onSummaryUpdated: (
      callback: (data: {
        sessionId: string;
        summary: string;
        status: 'active' | 'waiting' | 'idle' | 'error';
        model?: string;
      }) => void
    ) => {
      const handler = (
        _: IpcRendererEvent,
        data: {
          sessionId: string;
          summary: string;
          status: 'active' | 'waiting' | 'idle' | 'error';
          model?: string;
        }
      ) => callback(data);
      ipcRenderer.on(AGENT_CHANNELS.SUMMARY_UPDATED, handler);
      return () => ipcRenderer.removeListener(AGENT_CHANNELS.SUMMARY_UPDATED, handler);
    },

    // Request a summary refresh for a session
    requestSummary: (sessionId: string): Promise<void> =>
      ipcRenderer.invoke(AGENT_CHANNELS.REQUEST_SUMMARY, { sessionId }) as Promise<void>,

    // Activity streaming (parsed conversation events)
    onActivity: (callback: (activity: AgentActivity) => void) => {
      const handler = (_: IpcRendererEvent, activity: AgentActivity) => callback(activity);
      ipcRenderer.on(AGENT_CHANNELS.ACTIVITY, handler);
      return () => ipcRenderer.removeListener(AGENT_CHANNELS.ACTIVITY, handler);
    },

    getActivities: (sessionId: string): Promise<AgentActivity[]> =>
      ipcRenderer.invoke(AGENT_CHANNELS.GET_ACTIVITIES, { sessionId }) as Promise<AgentActivity[]>,
  });
}

/**
 * Main expose function - called by preload.ts
 */
export function expose(): void {
  exposeAgentApi();
  exposeAgentMonitorApi();
}
