// Cursor Watcher - SQLite poller for GUI Composer sessions
// Monitors Cursor's state.vscdb database for agentic sessions

import { EventEmitter } from 'events';
import { homedir } from 'os';
import { join } from 'path';
import { existsSync } from 'fs';
import Database from 'better-sqlite3';
import type { AgentSession, AgentSessionStatus } from '../../../shared/types';
import {
  parseCursorComposer,
  parseCursorBubble,
  detectCursorNeedsInput,
  extractCursorLastAction,
  hasCursorActiveBubbles,
  extractCursorProjectPath,
  type CursorComposerData,
  type CursorBubbleData,
} from './parsers';

// ============================================
// TYPES
// ============================================

interface CursorWatcherEvents {
  'session:created': AgentSession;
  'session:updated': AgentSession;
  'session:ended': AgentSession;
  error: { error: Error; context: string };
}

export interface CursorWatcher {
  on<K extends keyof CursorWatcherEvents>(
    event: K,
    listener: (data: CursorWatcherEvents[K]) => void
  ): this;
  emit<K extends keyof CursorWatcherEvents>(event: K, data: CursorWatcherEvents[K]): boolean;
}

interface TrackedSession {
  session: AgentSession;
  lastUpdatedAt: number;
  bubbleCount: number;
}

// ============================================
// CONSTANTS
// ============================================

const CURSOR_DB_PATH = join(
  homedir(),
  'Library',
  'Application Support',
  'Cursor',
  'User',
  'globalStorage',
  'state.vscdb'
);

const POLL_INTERVAL_MS = 3000; // 3 seconds
const ONE_HOUR_MS = 60 * 60 * 1000;
const IDLE_THRESHOLD_MS = 30000; // 30 seconds without activity = idle
const ENDED_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes without activity = ended

// ============================================
// CURSOR WATCHER CLASS
// ============================================

export class CursorWatcher extends EventEmitter {
  private db: Database.Database | null = null;
  private pollInterval: NodeJS.Timeout | null = null;
  private trackedSessions: Map<string, TrackedSession> = new Map();
  private isRunning = false;

  constructor() {
    super();
  }

  /**
   * Start watching Cursor's database
   */
  start(): void {
    if (this.isRunning) {
      console.debug('[CursorWatcher] Already running');
      return;
    }

    console.debug('[CursorWatcher] Starting...');

    // Check if database exists
    if (!existsSync(CURSOR_DB_PATH)) {
      console.debug('[CursorWatcher] Cursor database not found at:', CURSOR_DB_PATH);
      console.debug('[CursorWatcher] Cursor may not be installed or has not been run yet');
      return;
    }

    try {
      // Open database in read-only mode to avoid conflicts with Cursor
      // @ts-expect-error - better-sqlite3 types don't expose readonly option properly
      this.db = new Database(CURSOR_DB_PATH, { readonly: true });

      // Keep reads patient to reduce SQLITE_BUSY noise when Cursor is writing
      this.db.exec('PRAGMA busy_timeout = 1000');
      
      // Enable WAL mode for better concurrency (if not already enabled)
      // Note: This is read-only, so we can't change pragmas, but Cursor likely uses WAL
      
      this.isRunning = true;
      
      // Do initial scan
      this.poll();
      
      // Start polling interval
      this.pollInterval = setInterval(() => {
        this.poll();
      }, POLL_INTERVAL_MS);

      console.debug('[CursorWatcher] Started successfully');
    } catch (error) {
      console.error('[CursorWatcher] Failed to open database:', error);
      this.emit('error', {
        error: error instanceof Error ? error : new Error(String(error)),
        context: 'Failed to open Cursor database',
      });
    }
  }

  /**
   * Stop watching
   */
  stop(): void {
    console.debug('[CursorWatcher] Stopping...');

    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }

    if (this.db) {
      try {
        this.db.close();
      } catch {
        // Ignore close errors
      }
      this.db = null;
    }

    this.trackedSessions.clear();
    this.isRunning = false;

    console.debug('[CursorWatcher] Stopped');
  }

  /**
   * Check if watcher is running
   */
  isActive(): boolean {
    return this.isRunning;
  }

  /**
   * Get currently tracked sessions
   */
  getTrackedSessions(): AgentSession[] {
    return Array.from(this.trackedSessions.values()).map((t) => t.session);
  }

  // ============================================
  // PRIVATE METHODS
  // ============================================

  /**
   * Poll the database for changes
   */
  private poll(): void {
    if (!this.db) return;

    try {
      // Query for agentic composer sessions
      const composers = this.queryComposers();
      const currentIds = new Set<string>();

      for (const composer of composers) {
        currentIds.add(composer.composerId);
        this.processComposer(composer);
      }

      // Check for sessions that are no longer in the database
      for (const [sessionId, tracked] of this.trackedSessions) {
        if (!currentIds.has(sessionId)) {
          // Session was deleted from Cursor
          this.endSession(tracked.session, 'deleted');
        }
      }

      // Check for stale sessions (no updates for a while)
      this.checkStaleSession();
    } catch (error) {
      // Database might be locked by Cursor, handle gracefully
      const code = (error as { code?: string } | undefined)?.code;
      if (code === 'SQLITE_BUSY' || (error instanceof Error && error.message.includes('SQLITE_BUSY'))) {
        // Silently skip this poll, Cursor is writing
        return;
      }
      console.error('[CursorWatcher] Poll error:', error);
    }
  }

  /**
   * Query agentic composers from the database
   */
  private queryComposers(): CursorComposerData[] {
    if (!this.db) return [];

    try {
      const stmt = this.db.prepare(`
        SELECT value FROM cursorDiskKV 
        WHERE key LIKE 'composerData:%' 
        AND json_extract(value, '$.isAgentic') = 1
      `);

      const rows = stmt.all() as Array<{ value: string }>;
      const composers: CursorComposerData[] = [];

      for (const row of rows) {
        try {
          const data = JSON.parse(row.value) as CursorComposerData;
          composers.push(data);
        } catch {
          // Skip malformed entries
        }
      }

      return composers;
    } catch (error) {
      const code = (error as { code?: string } | undefined)?.code;
      if (code !== 'SQLITE_BUSY' && !(error instanceof Error && error.message.includes('SQLITE_BUSY'))) {
        console.error('[CursorWatcher] Query error:', error);
      }
      return [];
    }
  }

  /**
   * Query bubbles for a specific composer
   */
  private queryBubbles(composerId: string): CursorBubbleData[] {
    if (!this.db) return [];

    try {
      const stmt = this.db.prepare(`
        SELECT value FROM cursorDiskKV 
        WHERE key LIKE ?
      `);

      const rows = stmt.all(`bubbleId:${composerId}:%`) as Array<{ value: string }>;
      const bubbles: CursorBubbleData[] = [];

      for (const row of rows) {
        try {
          const data = JSON.parse(row.value) as CursorBubbleData;
          bubbles.push(data);
        } catch {
          // Skip malformed entries
        }
      }

      return bubbles;
    } catch {
      return [];
    }
  }

  /**
   * Process a composer entry
   */
  private processComposer(composer: CursorComposerData): void {
    const meta = parseCursorComposer(composer);
    if (!meta) return;

    // Skip very old sessions on initial scan
    const ageMs = Date.now() - composer.lastUpdatedAt;
    if (ageMs > ONE_HOUR_MS && !this.trackedSessions.has(meta.sessionId)) {
      return;
    }

    const existing = this.trackedSessions.get(meta.sessionId);

    if (!existing) {
      // New session
      this.createSession(composer, meta);
    } else {
      // Check if session was updated
      if (composer.lastUpdatedAt > existing.lastUpdatedAt) {
        this.updateSession(existing, composer, meta);
      }
    }
  }

  /**
   * Create a new session
   */
  private createSession(
    composer: CursorComposerData,
    meta: ReturnType<typeof parseCursorComposer>
  ): void {
    if (!meta) return;

    // Get bubbles to check for tool calls and needs_input
    const bubbles = this.queryBubbles(meta.sessionId);
    const needsInput = detectCursorNeedsInput(bubbles);
    const lastAction = extractCursorLastAction(bubbles);
    const hasActiveTool = hasCursorActiveBubbles(bubbles);

    // Extract project path - try context first, then tool call args
    const projectPath = meta.projectPath || extractCursorProjectPath(composer.context, bubbles);

    // Count tool uses
    let toolUseCount = 0;
    for (const bubble of bubbles) {
      const toolCall = parseCursorBubble(bubble);
      if (toolCall) toolUseCount++;
    }

    // Determine status based on activity
    const timeSinceUpdate = Date.now() - composer.lastUpdatedAt;
    let status: AgentSessionStatus;
    
    if (meta.status === 'ended') {
      status = 'ended';
    } else if (needsInput) {
      status = 'needs_input';
    } else if (hasActiveTool || timeSinceUpdate < IDLE_THRESHOLD_MS) {
      // Active if running tools OR updated within last 30 seconds
      status = 'active';
    } else {
      // No activity for a while = idle
      status = 'idle';
    }

    const session: AgentSession = {
      id: meta.sessionId,
      agentType: 'cursor',
      source: 'external', // GUI sessions are always external
      projectPath,
      projectName: projectPath.split('/').pop() || 'Cursor Agent',
      cwd: projectPath,
      filePath: CURSOR_DB_PATH, // Reference to the database
      createdAt: meta.createdAt,
      startedAt: meta.createdAt,
      lastActivityAt: meta.lastUpdatedAt,
      status,
      launchMode: 'external',
      messageCount: meta.bubbleCount,
      toolUseCount,
      lastAction,
    };

    // Track the session
    this.trackedSessions.set(meta.sessionId, {
      session,
      lastUpdatedAt: composer.lastUpdatedAt,
      bubbleCount: meta.bubbleCount,
    });

    // Emit creation event (unless it's already ended)
    if (session.status !== 'ended') {
      console.debug('[CursorWatcher] New session:', meta.sessionId, 'status:', session.status);
      this.emit('session:created', session);
    }
  }

  /**
   * Update an existing session
   */
  private updateSession(
    existing: TrackedSession,
    composer: CursorComposerData,
    meta: ReturnType<typeof parseCursorComposer>
  ): void {
    if (!meta) return;

    const session = existing.session;
    const previousStatus = session.status;

    // Get bubbles for updated info
    const bubbles = this.queryBubbles(meta.sessionId);
    const needsInput = detectCursorNeedsInput(bubbles);
    const lastAction = extractCursorLastAction(bubbles);
    const hasActiveTool = hasCursorActiveBubbles(bubbles);

    // Count tool uses
    let toolUseCount = 0;
    for (const bubble of bubbles) {
      const toolCall = parseCursorBubble(bubble);
      if (toolCall) toolUseCount++;
    }

    // Determine status based on activity
    const timeSinceUpdate = Date.now() - composer.lastUpdatedAt;
    let newStatus: AgentSessionStatus;
    
    if (meta.status === 'ended') {
      newStatus = 'ended';
    } else if (needsInput) {
      newStatus = 'needs_input';
    } else if (hasActiveTool || timeSinceUpdate < IDLE_THRESHOLD_MS) {
      // Active if running tools OR updated within last 30 seconds
      newStatus = 'active';
    } else {
      // No activity for a while = idle
      newStatus = 'idle';
    }

    // Update session
    session.lastActivityAt = meta.lastUpdatedAt;
    session.status = newStatus;
    session.messageCount = meta.bubbleCount;
    session.toolUseCount = toolUseCount;
    session.lastAction = lastAction;

    // Update project path if we now have a better one
    if (!session.projectPath || session.projectPath === '') {
      const projectPath = meta.projectPath || extractCursorProjectPath(composer.context, bubbles);
      if (projectPath) {
        session.projectPath = projectPath;
        session.projectName = projectPath.split('/').pop() || 'Cursor Agent';
        session.cwd = projectPath;
      }
    }

    // Update tracking info
    existing.lastUpdatedAt = composer.lastUpdatedAt;
    existing.bubbleCount = meta.bubbleCount;

    // Check if session ended (only if no active tools)
    if (meta.status === 'ended' && !hasActiveTool && previousStatus !== 'ended') {
      session.status = 'ended';
      session.endedAt = meta.lastUpdatedAt;
      session.endReason = composer.status === 'aborted' ? 'user_stopped' : 'completed';
      session.durationMs = new Date(session.endedAt).getTime() - new Date(session.startedAt).getTime();
      
      console.debug('[CursorWatcher] Session ended:', meta.sessionId);
      this.emit('session:ended', session);
    } else if (previousStatus !== session.status || existing.bubbleCount !== meta.bubbleCount) {
      // Status changed or new messages
      console.debug('[CursorWatcher] Session updated:', meta.sessionId, session.status);
      this.emit('session:updated', session);
    }
  }

  /**
   * Mark a session as ended
   */
  private endSession(session: AgentSession, reason: string): void {
    if (session.status === 'ended') return;

    session.status = 'ended';
    session.endedAt = new Date().toISOString();
    session.endReason = reason === 'deleted' ? 'disconnected' : 'timeout';
    session.durationMs = Date.now() - new Date(session.startedAt).getTime();

    console.debug('[CursorWatcher] Session ended:', session.id, reason);
    this.emit('session:ended', session);
    this.trackedSessions.delete(session.id);
  }

  /**
   * Check for sessions that have gone stale (no updates)
   */
  private checkStaleSession(): void {
    const now = Date.now();

    for (const [, tracked] of this.trackedSessions) {
      const session = tracked.session;
      if (session.status === 'ended') continue;

      const timeSinceUpdate = now - tracked.lastUpdatedAt;

      // Check if session should be marked as ended due to inactivity
      if (timeSinceUpdate > ENDED_THRESHOLD_MS) {
        this.endSession(session, 'timeout');
        continue;
      }

      // Check if session should be marked as idle
      if (timeSinceUpdate > IDLE_THRESHOLD_MS && session.status === 'active') {
        session.status = 'idle';
        session.lastActivityAt = new Date().toISOString();
        this.emit('session:updated', session);
      }
    }
  }
}

// Singleton instance
let watcherInstance: CursorWatcher | null = null;

export function getCursorWatcher(): CursorWatcher {
  if (!watcherInstance) {
    watcherInstance = new CursorWatcher();
  }
  return watcherInstance;
}
