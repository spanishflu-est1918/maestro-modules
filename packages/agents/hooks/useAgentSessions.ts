/**
 * Agent Sessions Hooks
 *
 * Reactive hooks for accessing agent session data.
 */

import { useMemo } from 'react';
import { useAgentStore, getSessionsForSpace } from '../store';
import { useSpacesStore } from '@/stores/spaces.store';
import type { AgentSession } from '../shared/types';

/**
 * Get all agent sessions for a space (reactive)
 */
export function useAgentSessionsForSpace(spaceId: string): AgentSession[] {
  const store = useAgentStore();
  const spacesStore = useSpacesStore();

  return useMemo(() => {
    // Trigger reactivity on sessions and space repo
    void store.sessions;
    void spacesStore.spaces[spaceId]?.repo;
    return getSessionsForSpace(spaceId);
  }, [spaceId, store.sessions, spacesStore.spaces]);
}

/**
 * Get agent sessions for a space with loading state (reactive)
 */
export function useAgentSessionsWithLoading(spaceId: string): {
  sessions: AgentSession[];
  isLoading: boolean;
  isInitialized: boolean;
} {
  const store = useAgentStore();
  const spacesStore = useSpacesStore();

  const sessions = useMemo(() => {
    // Trigger reactivity on sessions and space repo
    void store.sessions;
    void spacesStore.spaces[spaceId]?.repo;
    return getSessionsForSpace(spaceId);
  }, [spaceId, store.sessions, spacesStore.spaces]);

  return {
    sessions,
    isLoading: store.isLoading,
    isInitialized: store.isInitialized,
  };
}

/**
 * Get count of active agents for a space (reactive)
 */
export function useActiveAgentCount(spaceId: string): number {
  const sessions = useAgentSessionsForSpace(spaceId);
  return useMemo(() => sessions.filter((s) => s.status === 'active').length, [sessions]);
}

/**
 * Get global agent counts (reactive)
 * Returns both active and needs_input counts
 */
export function useGlobalAgentCounts(): { active: number; needsInput: number; total: number } {
  const store = useAgentStore();
  return useMemo(() => {
    const sessions = Object.values(store.sessions) ;
    const active = sessions.filter(s => s.status === 'active').length;
    const needsInput = sessions.filter(s => s.status === 'needs_input').length;
    return { active, needsInput, total: active + needsInput };
  }, [store.sessions]);
}

/**
 * Get global count of active agents (reactive)
 * Includes agents that are 'active' or 'needs_input'
 */
export function useGlobalActiveAgentCount(): number {
  const { total } = useGlobalAgentCounts();
  return total;
}

/**
 * Format time ago for display
 */
export function formatTimeAgo(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const seconds = Math.floor((Date.now() - d.getTime()) / 1000);

  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

