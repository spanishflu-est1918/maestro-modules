// Agent Session Persistence
// Stores agent sessions to disk for history tracking

import { app } from 'electron';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { join, dirname } from 'path';
import type { AgentSession, AgentEndReason } from '../../../shared/types';

const DATA_FILE = 'agent-sessions.json';
const MAX_HISTORY_DAYS = 30; // Keep 30 days of history

interface PersistedData {
  version: 1;
  sessions: Record<string, AgentSession>;
  lastUpdated: string;
}

export class AgentSessionPersistence {
  private dataPath: string;
  private data: PersistedData | null = null;
  private saveTimeout: NodeJS.Timeout | null = null;
  private readonly SAVE_DEBOUNCE_MS = 1000;

  constructor() {
    const userDataPath = app.getPath('userData');
    this.dataPath = join(userDataPath, DATA_FILE);
  }

  async initialize(): Promise<void> {
    try {
      const content = await readFile(this.dataPath, 'utf-8');
      this.data = JSON.parse(content) as PersistedData;
      console.debug(`[AgentPersistence] Loaded ${Object.keys(this.data?.sessions || {}).length} sessions`);
      
      // Prune old sessions on load
      await this.pruneOldSessions();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        console.debug('[AgentPersistence] No existing data, starting fresh');
        this.data = {
          version: 1,
          sessions: {},
          lastUpdated: new Date().toISOString(),
        };
      } else {
        console.error('[AgentPersistence] Failed to load data:', error);
        this.data = {
          version: 1,
          sessions: {},
          lastUpdated: new Date().toISOString(),
        };
      }
    }
  }

  private async save(): Promise<void> {
    if (!this.data) return;

    this.data.lastUpdated = new Date().toISOString();

    try {
      await mkdir(dirname(this.dataPath), { recursive: true });
      await writeFile(this.dataPath, JSON.stringify(this.data, null, 2));
    } catch (error) {
      console.error('[AgentPersistence] Failed to save:', error);
    }
  }

  private scheduleSave(): void {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
    }
    this.saveTimeout = setTimeout(() => void this.save(), this.SAVE_DEBOUNCE_MS);
  }

  // ============================================
  // SESSION CRUD
  // ============================================

  saveSession(session: AgentSession): void {
    if (!this.data) return;

    // Ensure projectName is set
    if (!session.projectName) {
      session.projectName = session.projectPath.split('/').pop() || 'Unknown';
    }

    this.data.sessions[session.id] = { ...session };
    this.scheduleSave();
  }

  getSession(sessionId: string): AgentSession | undefined {
    return this.data?.sessions[sessionId];
  }

  getAllSessions(): AgentSession[] {
    if (!this.data) return [];
    return Object.values(this.data.sessions);
  }

  getActiveSessions(): AgentSession[] {
    return this.getAllSessions().filter(s => s.status !== 'ended');
  }

  getEndedSessions(): AgentSession[] {
    return this.getAllSessions()
      .filter(s => s.status === 'ended')
      .sort((a, b) => {
        const aTime = a.endedAt ? new Date(a.endedAt).getTime() : 0;
        const bTime = b.endedAt ? new Date(b.endedAt).getTime() : 0;
        return bTime - aTime; // Most recent first
      });
  }

  getSessionsForProject(projectPath: string): AgentSession[] {
    return this.getAllSessions().filter(
      s => s.projectPath === projectPath || s.projectPath.startsWith(projectPath + '/')
    );
  }

  getSessionsForSpace(spaceId: string): AgentSession[] {
    return this.getAllSessions().filter(s => s.spaceId === spaceId);
  }

  // ============================================
  // LIFECYCLE UPDATES
  // ============================================

  updateSession(sessionId: string, updates: Partial<AgentSession>): AgentSession | undefined {
    if (!this.data) return undefined;

    const session = this.data.sessions[sessionId];
    if (!session) return undefined;

    Object.assign(session, updates, {
      lastActivityAt: new Date().toISOString(),
    });

    this.scheduleSave();
    return session;
  }

  endSession(sessionId: string, reason: AgentEndReason): AgentSession | undefined {
    if (!this.data) return undefined;

    const session = this.data.sessions[sessionId];
    if (!session) return undefined;

    const now = new Date();
    const startTime = new Date(session.startedAt).getTime();
    const durationMs = now.getTime() - startTime;

    session.status = 'ended';
    session.endedAt = now.toISOString();
    session.endReason = reason;
    session.lastActivityAt = now.toISOString();
    session.durationMs = durationMs;

    this.scheduleSave();
    return session;
  }

  // ============================================
  // CLEANUP
  // ============================================

  private async pruneOldSessions(): Promise<number> {
    if (!this.data) return 0;

    const cutoffTime = Date.now() - (MAX_HISTORY_DAYS * 24 * 60 * 60 * 1000);
    let pruned = 0;

    for (const [sessionId, session] of Object.entries(this.data.sessions)) {
      // Only prune ended sessions older than cutoff
      if (session.status === 'ended' && session.endedAt) {
        const endTime = new Date(session.endedAt).getTime();
        if (endTime < cutoffTime) {
          delete this.data.sessions[sessionId];
          pruned++;
        }
      }
    }

    if (pruned > 0) {
      console.debug(`[AgentPersistence] Pruned ${pruned} sessions older than ${MAX_HISTORY_DAYS} days`);
      await this.save();
    }

    return pruned;
  }

  deleteSession(sessionId: string): boolean {
    if (!this.data) return false;

    if (this.data.sessions[sessionId]) {
      delete this.data.sessions[sessionId];
      this.scheduleSave();
      return true;
    }
    return false;
  }

  // ============================================
  // STATS
  // ============================================

  getStats(): {
    totalSessions: number;
    activeSessions: number;
    endedSessions: number;
    totalDurationMs: number;
    totalCostUSD: number;
  } {
    const sessions = this.getAllSessions();
    const active = sessions.filter(s => s.status !== 'ended');
    const ended = sessions.filter(s => s.status === 'ended');

    const totalDurationMs = ended.reduce((sum, s) => sum + (s.durationMs || 0), 0);
    const totalCostUSD = sessions.reduce((sum, s) => sum + (s.costUSD || 0), 0);

    return {
      totalSessions: sessions.length,
      activeSessions: active.length,
      endedSessions: ended.length,
      totalDurationMs,
      totalCostUSD,
    };
  }
}

// Singleton
let instance: AgentSessionPersistence | null = null;

export function getAgentSessionPersistence(): AgentSessionPersistence {
  if (!instance) {
    instance = new AgentSessionPersistence();
  }
  return instance;
}

