// Agent Monitor - Agent Registry
// Central in-memory storage for sessions with persistence backing

import { EventEmitter } from 'events';
import type { AgentSession, AgentType, AgentEndReason, ConnectedRepo } from '../../../shared/types';
import { getAgentSessionPersistence } from './persistence';

interface RegistryEvents {
  'session:created': AgentSession;
  'session:updated': AgentSession;
  'session:ended': AgentSession;
}

export interface AgentRegistry {
  on<K extends keyof RegistryEvents>(event: K, listener: (data: RegistryEvents[K]) => void): this;
  emit<K extends keyof RegistryEvents>(event: K, data: RegistryEvents[K]): boolean;
}

export class AgentRegistry extends EventEmitter {
  private sessions: Map<string, AgentSession> = new Map();
  private repos: Map<string, ConnectedRepo> = new Map(); // absolutePath -> config
  private persistence = getAgentSessionPersistence();

  // ============================================
  // INITIALIZATION
  // ============================================

  async initialize(): Promise<void> {
    await this.persistence.initialize();
    
    // Load persisted sessions into memory
    const persisted = this.persistence.getAllSessions();
    for (const session of persisted) {
      this.sessions.set(session.id, session);
    }
    
    console.debug(`[AgentRegistry] Loaded ${persisted.length} sessions from disk`);
  }

  // ============================================
  // REPO MANAGEMENT
  // ============================================

  connectRepo(repo: ConnectedRepo): void {
    this.repos.set(repo.absolutePath, repo);
    console.debug(`[AgentRegistry] Connected repo: ${repo.absolutePath} -> Space ${repo.spaceId}`);
  }

  disconnectRepo(absolutePath: string): void {
    this.repos.delete(absolutePath);
    console.debug(`[AgentRegistry] Disconnected repo: ${absolutePath}`);
  }

  isRepoConnected(projectPath: string): boolean {
    for (const [repoPath] of this.repos) {
      if (projectPath === repoPath || projectPath.startsWith(repoPath + '/')) {
        return true;
      }
    }
    return false;
  }

  getConnectedRepoForPath(projectPath: string): ConnectedRepo | null {
    for (const [repoPath, config] of this.repos) {
      if (projectPath === repoPath || projectPath.startsWith(repoPath + '/')) {
        return config;
      }
    }
    return null;
  }

  getConnectedRepos(): ConnectedRepo[] {
    return Array.from(this.repos.values());
  }

  // ============================================
  // SESSION MANAGEMENT
  // ============================================

  getOrCreateSession(
    sessionId: string,
    agentType: AgentType,
    projectPath: string,
    filePath: string
  ): AgentSession {
    let session = this.sessions.get(sessionId);

    if (!session) {
      const now = new Date().toISOString();
      session = {
        id: sessionId,
        agentType,
        source: 'external',
        projectPath,
        projectName: projectPath.split('/').pop() || 'Unknown',
        cwd: projectPath,
        createdAt: now,
        startedAt: now,
        lastActivityAt: now,
        status: 'active',
        filePath,
        launchMode: 'external',
        messageCount: 0,
        toolUseCount: 0,
      };

      this.sessions.set(sessionId, session);
      this.persistence.saveSession(session);
      this.emit('session:created', session);
      console.debug(`[AgentRegistry] Created session: ${sessionId} for ${agentType} at ${projectPath}`);
    }

    return session;
  }

  createSession(session: AgentSession): AgentSession {
    // Ensure required fields
    const now = new Date().toISOString();
    const fullSession: AgentSession = {
      ...session,
      createdAt: session.createdAt || now,
      startedAt: session.startedAt || now,
      lastActivityAt: session.lastActivityAt || now,
      projectName: session.projectName || session.projectPath.split('/').pop() || 'Unknown',
      messageCount: session.messageCount || 0,
      toolUseCount: session.toolUseCount || 0,
    };

    this.sessions.set(fullSession.id, fullSession);
    this.persistence.saveSession(fullSession);
    this.emit('session:created', fullSession);
    
    return fullSession;
  }

  updateSession(sessionId: string, updates: Partial<AgentSession>): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      Object.assign(session, updates, { lastActivityAt: new Date().toISOString() });
      this.persistence.saveSession(session);
      this.emit('session:updated', session);
    }
  }

  endSession(sessionId: string, reason: AgentEndReason = 'process_exit'): void {
    const session = this.sessions.get(sessionId);
    if (session && session.status !== 'ended') {
      const now = new Date();
      const startTime = new Date(session.startedAt).getTime();
      
      session.status = 'ended';
      session.endedAt = now.toISOString();
      session.endReason = reason;
      session.lastActivityAt = now.toISOString();
      session.durationMs = now.getTime() - startTime;
      
      this.persistence.saveSession(session);
      this.emit('session:ended', session);
      console.debug(`[AgentRegistry] Session ended: ${sessionId}, reason: ${reason}`);
    }
  }

  markSessionIdle(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session && session.status === 'active') {
      session.status = 'idle';
      session.lastActivityAt = new Date().toISOString();
      this.persistence.saveSession(session);
      this.emit('session:updated', session);
      console.debug(`[AgentRegistry] Session idle: ${sessionId}`);
    }
  }

  markSessionActive(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session && session.status === 'idle') {
      session.status = 'active';
      session.lastActivityAt = new Date().toISOString();
      this.persistence.saveSession(session);
      this.emit('session:updated', session);
    }
  }

  pauseSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session && (session.status === 'active' || session.status === 'needs_input')) {
      session.status = 'paused';
      session.lastActivityAt = new Date().toISOString();
      this.persistence.saveSession(session);
      this.emit('session:updated', session);
      console.debug(`[AgentRegistry] Session paused: ${sessionId}`);
    }
  }

  resumeSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session && session.status === 'paused') {
      session.status = 'active';
      session.lastActivityAt = new Date().toISOString();
      this.persistence.saveSession(session);
      this.emit('session:updated', session);
      console.debug(`[AgentRegistry] Session resumed: ${sessionId}`);
    }
  }

  /**
   * Import a session from the utility process worker
   * Silently creates or updates the session - caller handles events
   */
  importSession(session: AgentSession): void {
    const existing = this.sessions.get(session.id);
    if (existing) {
      Object.assign(existing, session);
      this.persistence.saveSession(existing);
    } else {
      // Ensure new fields have defaults
      const fullSession: AgentSession = {
        ...session,
        createdAt: session.createdAt || session.startedAt,
        projectName: session.projectName || session.projectPath.split('/').pop() || 'Unknown',
        launchMode: session.launchMode || 'external',
      };
      this.sessions.set(session.id, fullSession);
      this.persistence.saveSession(fullSession);
    }
  }

  getSession(sessionId: string): AgentSession | undefined {
    return this.sessions.get(sessionId);
  }

  getSessionsForRepo(absolutePath: string): AgentSession[] {
    return Array.from(this.sessions.values()).filter(
      (s) => s.projectPath === absolutePath || s.projectPath.startsWith(absolutePath + '/')
    );
  }

  getActiveSessions(): AgentSession[] {
    return Array.from(this.sessions.values()).filter((s) => s.status !== 'ended');
  }

  getAllSessions(): AgentSession[] {
    return Array.from(this.sessions.values());
  }

  getEndedSessions(): AgentSession[] {
    return Array.from(this.sessions.values())
      .filter((s) => s.status === 'ended')
      .sort((a, b) => {
        const aTime = a.endedAt ? new Date(a.endedAt).getTime() : 0;
        const bTime = b.endedAt ? new Date(b.endedAt).getTime() : 0;
        return bTime - aTime;
      });
  }

  getSessionsByAgentType(agentType: AgentType): AgentSession[] {
    return Array.from(this.sessions.values()).filter((s) => s.agentType === agentType);
  }

  // ============================================
  // CLEANUP
  // ============================================

  /** Remove session from memory only (persistence handles its own cleanup) */
  pruneOldSessions(maxAgeMs: number): number {
    const now = Date.now();
    let pruned = 0;

    for (const [sessionId, session] of this.sessions) {
      if (session.status === 'ended' && now - new Date(session.lastActivityAt).getTime() > maxAgeMs) {
        this.sessions.delete(sessionId);
        pruned++;
      }
    }

    if (pruned > 0) {
      console.debug(`[AgentRegistry] Pruned ${pruned} old sessions from memory`);
    }

    return pruned;
  }

  deleteSession(sessionId: string): boolean {
    const existed = this.sessions.delete(sessionId);
    if (existed) {
      this.persistence.deleteSession(sessionId);
    }
    return existed;
  }

  clear(): void {
    this.sessions.clear();
    console.debug('[AgentRegistry] Cleared all sessions from memory');
  }

  // ============================================
  // STATS
  // ============================================

  getStats(): {
    totalSessions: number;
    activeSessions: number;
    endedSessions: number;
    repos: number;
  } {
    const allSessions = this.getAllSessions();
    return {
      totalSessions: allSessions.length,
      activeSessions: allSessions.filter(s => s.status !== 'ended').length,
      endedSessions: allSessions.filter(s => s.status === 'ended').length,
      repos: this.repos.size,
    };
  }
}
