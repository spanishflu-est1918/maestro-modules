/**
 * Agents Module Store
 *
 * Store for tracking AI agent sessions in the renderer.
 * This is the module-local version of the agent monitor store.
 */

import { useSnapshot } from 'valtio';
import { proxy } from 'valtio';
import { persistWithHistory, type PersistWithHistoryResult } from '@/lib/persist-with-history';
import type { AgentSession } from './shared/types';

// ─────────────────────────────────────────────────────────────────
// STATE
// ─────────────────────────────────────────────────────────────────

interface AgentStoreState {
  sessions: Record<string, AgentSession>;
  connectedRepos: Record<string, string>; // spaceId -> repoPath
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;
}

// Fallback empty store for before initialization
const fallbackStore = proxy<AgentStoreState>({
  sessions: {},
  connectedRepos: {},
  isLoading: false,
  isInitialized: false,
  error: null,
});

// Store will be initialized by the module
let agentStorage: PersistWithHistoryResult<AgentStoreState> | null = null;

// Initialize store
export async function initAgentStore(): Promise<void> {
  agentStorage = await persistWithHistory<AgentStoreState>(
    {
      sessions: {},
      connectedRepos: {},
      isLoading: false,
      isInitialized: false,
      error: null,
    },
    'maestro-agents',
    {
      // Don't persist runtime state
      omit: ['isLoading', 'isInitialized', 'error'],
    }
  );
}

// Getter for store
function getAgentStore(): AgentStoreState {
  if (!agentStorage) {
    // Return safe default state before module initializes
    return fallbackStore;
  }
  // Access .value on the history proxy to get the actual state
  return agentStorage.history.value;
}

// ─────────────────────────────────────────────────────────────────
// HOOKS
// ─────────────────────────────────────────────────────────────────

export function useAgentStore() {
  // Always call useSnapshot unconditionally - hooks must be called in same order every render
  // Use fallbackStore if agentStorage not initialized yet
  const storeToUse = agentStorage?.history || fallbackStore;
  const snapshot = useSnapshot(storeToUse);
  
  // If using history proxy, extract .value from snapshot, otherwise use snapshot directly
  // Type assertion needed because snapshot type includes readonly modifiers
  return agentStorage ? (snapshot as { value: AgentStoreState }).value : (snapshot as AgentStoreState);
}

// ─────────────────────────────────────────────────────────────────
// DERIVED STATE
// ─────────────────────────────────────────────────────────────────

export function getActiveSessions(): AgentSession[] {
  const store = getAgentStore();
  return Object.values(store.sessions)
    .filter((s) => s.status !== 'ended')
    .sort((a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime());
}

export function getSessionsForSpace(spaceId: string): AgentSession[] {
  const store = getAgentStore();
  const repoPath = store.connectedRepos[spaceId];
  if (!repoPath) return [];

  const oneHourAgo = Date.now() - 60 * 60 * 1000;

  return Object.values(store.sessions)
    .filter((s) => {
      if (!s.projectPath || (s.projectPath !== repoPath && !s.projectPath.startsWith(repoPath + '/'))) {
        return false;
      }
      if (s.status === 'active' || s.status === 'needs_input' || s.status === 'paused') {
        return true;
      }
      if (s.status === 'idle') {
        return new Date(s.lastActivityAt).getTime() > oneHourAgo;
      }
      return false;
    })
    .sort((a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime());
}

export function getSessionById(sessionId: string): AgentSession | undefined {
  const store = getAgentStore();
  return store.sessions[sessionId];
}

export function getActiveAgentCount(): number {
  const store = getAgentStore();
  return Object.values(store.sessions).filter((s) => s.status === 'active').length;
}

// ─────────────────────────────────────────────────────────────────
// ACTIONS
// ─────────────────────────────────────────────────────────────────

export const agentStoreActions = {
  /**
   * Initialize the store and set up IPC subscriptions
   */
  async initialize(): Promise<void> {
    const store = getAgentStore();
    if (store.isInitialized) return;
    if (typeof window === 'undefined' || !window.agentMonitor) {
      console.warn('[AgentStore] agentMonitor API not available');
      return;
    }

    // Subscribe to real-time events
    window.agentMonitor.onSessionCreated((session) => {
      const store = getAgentStore();
      store.sessions[session.id] = session;
    });

    window.agentMonitor.onSessionUpdated((session) => {
      const store = getAgentStore();
      store.sessions[session.id] = session;
    });

    window.agentMonitor.onSessionEnded((session) => {
      const store = getAgentStore();
      store.sessions[session.id] = session;
    });

    // Listen for focus-agent events
    window.electron.on('agent-monitor:focus-agent', (data: unknown) => {
      const { tabId, spaceId } = data as { sessionId: string; tabId?: string; spaceId?: string };
      if (tabId && spaceId) {
        void import('@/stores/workspace.store').then(({ navigationActions }) => {
          navigationActions.drillIn(spaceId);
        });
        void import('@/stores/windows.store').then(({ windowsActions }) => {
          windowsActions.openWindow(tabId, 'floating');
        });
      }
    });

    await this.refresh();
    store.isInitialized = true;
  },

  async refresh(): Promise<void> {
    if (!window.agentMonitor) return;

    const store = getAgentStore();
    store.isLoading = true;
    store.error = null;

    try {
      const [sessions, connectedRepos] = await Promise.all([
        window.agentMonitor.getSessions(),
        window.agentMonitor.getConnectedRepos(),
      ]);

      store.sessions = {};
      for (const session of sessions) {
        store.sessions[session.id] = session;
      }

      store.connectedRepos = {};
      for (const repo of connectedRepos) {
        store.connectedRepos[repo.spaceId] = repo.absolutePath;
      }
    } catch (error) {
      store.error = (error as Error).message;
      console.error('[AgentStore] Refresh error:', error);
    } finally {
      store.isLoading = false;
    }
  },

  async connectRepo(spaceId: string, repoPath: string): Promise<void> {
    if (!window.agentMonitor) return;

    const store = getAgentStore();
    try {
      await window.agentMonitor.connectRepo({
        path: repoPath,
        spaceId,
        options: { monitoringEnabled: true },
      });
      store.connectedRepos[spaceId] = repoPath;
    } catch (error) {
      store.error = (error as Error).message;
      console.error('[AgentStore] Connect repo error:', error);
    }
  },

  async disconnectRepo(spaceId: string): Promise<void> {
    if (!window.agentMonitor) return;

    const store = getAgentStore();
    const repoPath = store.connectedRepos[spaceId];
    if (!repoPath) return;

    try {
      await window.agentMonitor.disconnectRepo(repoPath);
      delete store.connectedRepos[spaceId];
    } catch (error) {
      store.error = (error as Error).message;
      console.error('[AgentStore] Disconnect repo error:', error);
    }
  },

  clearError(): void {
    const store = getAgentStore();
    store.error = null;
  },
};

