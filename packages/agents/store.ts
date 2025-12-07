/**
 * Agents Module Store
 *
 * Store for tracking AI agent sessions in the renderer.
 * Uses top-level await so store is ready before app renders.
 */

import { persistWithHistory } from '@/lib/persist-with-history';
import { getSpacesStore } from '@/stores/spaces.store';
import type { AgentSession } from './shared/types';

// ─────────────────────────────────────────────────────────────────
// STATE
// ─────────────────────────────────────────────────────────────────

interface AgentStoreState {
  sessions: Record<string, AgentSession>;
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;
}

// Top-level await - store is ready before app renders
const {
  history: agentHistory,
  useStore: useAgentStoreInternal,
} = await persistWithHistory<AgentStoreState>(
  {
    sessions: {},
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

// Getter for store
function getAgentStore(): AgentStoreState {
  return agentHistory.value;
}

// ─────────────────────────────────────────────────────────────────
// HOOKS
// ─────────────────────────────────────────────────────────────────

export const useAgentStore = useAgentStoreInternal;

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
  const spacesStore = getSpacesStore();
  const space = spacesStore.spaces[spaceId];
  const repoPath = space?.repo?.path;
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
      const sessions = await window.agentMonitor.getSessions();

      store.sessions = {};
      for (const session of sessions) {
        store.sessions[session.id] = session;
      }
    } catch (error) {
      store.error = (error as Error).message;
      console.error('[AgentStore] Refresh error:', error);
    } finally {
      store.isLoading = false;
    }
  },

  clearError(): void {
    const store = getAgentStore();
    store.error = null;
  },
};

