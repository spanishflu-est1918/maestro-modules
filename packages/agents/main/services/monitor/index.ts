// Agent Monitor Service
// Coordinates with utility process for file watching and manages process detection

import { EventEmitter } from 'events';
import { resolve, join } from 'path';
import type { BrowserWindow, UtilityProcess} from 'electron';
import { app, utilityProcess, Notification } from 'electron';
import { ProcessScanner } from './process-scanner';
import { AgentRegistry } from './registry';
import { CursorWatcher } from './cursor-watcher';
import {
  notifyNeedsInput,
  notifyAgentComplete,
  notifyAgentError,
} from '../../notifications';

// Agent type display names for notifications
const AGENT_TYPE_NAMES: Record<string, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex CLI',
  gemini: 'Gemini CLI',
  cursor: 'Cursor Agent',
};

import type {
  AgentSession,
  AgentType,
  AgentEndReason,
  DetectedProcess,
  AgentActivity,
} from '../../../shared/types';
import { getCachedSpaces } from '@/ipc/space-sync';

// Re-export types and channels
export * from '../../../shared/types';

interface AgentMonitorServiceEvents {
  'session:created': AgentSession;
  'session:updated': AgentSession;
  'session:ended': AgentSession;
  'session:activity': AgentActivity;
  'process:detected': DetectedProcess;
  'process:exited': { pid: number; agentType: AgentType };
  error: { error: Error; context: string };
}

export interface AgentMonitorService {
  on<K extends keyof AgentMonitorServiceEvents>(
    event: K,
    listener: (data: AgentMonitorServiceEvents[K]) => void
  ): this;
  emit<K extends keyof AgentMonitorServiceEvents>(event: K, data: AgentMonitorServiceEvents[K]): boolean;
}

export class AgentMonitorService extends EventEmitter {
  private worker: UtilityProcess | null = null;
  private processScanner: ProcessScanner;
  private registry: AgentRegistry;
  private cursorWatcher: CursorWatcher;
  private mainWindow: BrowserWindow | null = null;

  private processSessionMap: Map<number, string> = new Map(); // pid -> sessionId
  private lastProcesses: DetectedProcess[] = [];
  private workerReady = false;
  private pendingMessages: Array<{ type: string; payload?: unknown }> = [];

  // Activity storage - keep recent activities per session
  private sessionActivities: Map<string, AgentActivity[]> = new Map();
  private pendingActivityRequests: Map<string, (activities: AgentActivity[]) => void> = new Map();

  // Track previous session status to detect transitions to needs_input
  private previousSessionStatus: Map<string, string> = new Map();

  private pruneInterval: NodeJS.Timeout | null = null;
  private readonly PROCESS_SCAN_INTERVAL_MS = 5000; // 5 seconds
  private readonly PRUNE_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
  private readonly SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours

  constructor() {
    super();
    this.processScanner = new ProcessScanner();
    this.registry = new AgentRegistry();
    this.cursorWatcher = new CursorWatcher();

    this.setupRegistryEventForwarding();
    this.setupCursorWatcherEventForwarding();
  }

  private setupRegistryEventForwarding(): void {
    this.registry.on('session:created', (session) => {
      this.handleSessionCreated(session);
    });

    this.registry.on('session:updated', (session) => {
      this.handleSessionUpdated(session);
    });

    this.registry.on('session:ended', (session) => {
      this.handleSessionEnded(session);

      // Clean up processSessionMap to prevent memory leak
      for (const [pid, sessionId] of this.processSessionMap.entries()) {
        if (sessionId === session.id) {
          this.processSessionMap.delete(pid);
          break;
        }
      }
    });
  }

  /**
   * Forward events from CursorWatcher (GUI Composer sessions)
   */
  private setupCursorWatcherEventForwarding(): void {
    this.cursorWatcher.on('session:created', (session) => {
      this.registry.importSession(session);
      this.handleSessionCreated(session);
    });

    this.cursorWatcher.on('session:updated', (session) => {
      this.registry.importSession(session);
      this.handleSessionUpdated(session);
    });

    this.cursorWatcher.on('session:ended', (session) => {
      this.registry.importSession(session);
      this.handleSessionEnded(session);
    });

    this.cursorWatcher.on('error', ({ error, context }) => {
      console.error(`[CursorWatcher] Error in ${context}:`, error);
      this.emit('error', { error, context });
    });
  }

  // --- Common session event handlers ---

  private handleSessionCreated(session: AgentSession): void {
    this.emit('session:created', session);
    this.sendToRenderer('agent-monitor:session-created', session);
  }

  private handleSessionUpdated(session: AgentSession): void {
    const previousStatus = this.previousSessionStatus.get(session.id);

    // Check if status changed to needs_input
    if (session.status === 'needs_input' && previousStatus !== 'needs_input') {
      this.showNeedsInputNotification(session);
      const projectName = session.projectPath?.split('/').pop() || 'Unknown Project';
      void notifyNeedsInput(
        AGENT_TYPE_NAMES[session.agentType] || session.agentType || 'Unknown',
        projectName,
        session.id
      );
    }

    this.previousSessionStatus.set(session.id, session.status);
    this.emit('session:updated', session);
    this.sendToRenderer('agent-monitor:session-updated', session);
  }

  private handleSessionEnded(session: AgentSession): void {
    this.emit('session:ended', session);
    this.sendToRenderer('agent-monitor:session-ended', session);
    this.sendSessionEndNotification(session);
    this.previousSessionStatus.delete(session.id);
  }

  private sendToRenderer(channel: string, data: unknown): void {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(channel, data);
    }
  }

  /**
   * Send push notification when session ends (completion or error)
   */
  private sendSessionEndNotification(session: AgentSession): void {
    const agentName = AGENT_TYPE_NAMES[session.agentType] || session.agentType || 'Agent';
    const projectName = session.projectPath?.split('/').pop() || 'Unknown Project';

    if (session.endReason === 'completed') {
      void notifyAgentComplete(agentName, projectName, session.id);
    } else if (session.endReason === 'crashed' || session.endReason === 'timeout') {
      void notifyAgentError(agentName, `Session ${session.endReason}`, session.id);
    }
  }

  private sendToWorker(type: string, payload?: unknown): void {
    const message = { type, payload };

    if (!this.workerReady) {
      this.pendingMessages.push(message);
      return;
    }

    this.worker?.postMessage(message);
  }

  /**
   * Show a system notification when an agent needs user input
   */
  private showNeedsInputNotification(session: AgentSession): void {
    // Don't notify if window is focused
    if (this.mainWindow && this.mainWindow.isFocused()) {
      return;
    }

    const agentName = AGENT_TYPE_NAMES[session.agentType] || session.agentType;
    const projectName = session.projectPath.split('/').pop() || 'Unknown';

    const notification = new Notification({
      title: `${agentName} needs input`,
      body: `Agent in ${projectName} is waiting for your response`,
      silent: false, // Play system sound
    });

    // Click notification to focus window and open vault to this agent
    notification.on('click', () => {
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        if (this.mainWindow.isMinimized()) {
          this.mainWindow.restore();
        }
        this.mainWindow.focus();

        // Send message to renderer to open vault to this agent
        this.sendToRenderer('agent-monitor:focus-agent', {
          sessionId: session.id,
          tabId: session.terminalTabId,
          spaceId: session.spaceId,
        });
      }
    });

    notification.show();
  }

  private handleWorkerMessage(message: { type: string; payload?: unknown }): void {
    switch (message.type) {
      case 'ready':
        console.debug('[AgentMonitorService] Worker ready, sending start command');
        this.workerReady = true;
        // Send any pending messages
        for (const msg of this.pendingMessages) {
          this.worker?.postMessage(msg);
        }
        this.pendingMessages = [];
        break;

      case 'started':
        console.debug('[AgentMonitorService] Worker started watching files');
        break;

      case 'stopped':
        console.debug('[AgentMonitorService] Worker stopped');
        this.workerReady = false;
        break;

      case 'session:created': {
        const session = message.payload as AgentSession;
        this.registry.importSession(session);
        this.emit('session:created', session);
        this.sendToRenderer('agent-monitor:session-created', session);
        break;
      }

      case 'session:updated': {
        const session = message.payload as AgentSession;
        const previousStatus = this.previousSessionStatus.get(session.id);

        // Check if status changed to needs_input
        if (session.status === 'needs_input' && previousStatus !== 'needs_input') {
          this.showNeedsInputNotification(session);
          // Ntfy notification
          const projectName = session.projectPath.split('/').pop() || 'Unknown Project';
          void notifyNeedsInput(
            AGENT_TYPE_NAMES[session.agentType] || session.agentType,
            projectName
          );
        }

        // Update previous status
        this.previousSessionStatus.set(session.id, session.status);

        this.registry.importSession(session);
        this.emit('session:updated', session);
        this.sendToRenderer('agent-monitor:session-updated', session);
        break;
      }

      case 'session:ended': {
        const session = message.payload as AgentSession;
        this.registry.importSession(session);
        this.emit('session:ended', session);
        this.sendToRenderer('agent-monitor:session-ended', session);
        break;
      }

      case 'sessions':
        // Response to get-sessions query - handled by caller
        break;

      case 'session:activity': {
        const activity = message.payload as AgentActivity;
        
        // Store the activity
        const activities = this.sessionActivities.get(activity.sessionId) || [];
        activities.push(activity);
        // Keep last 500 activities per session
        if (activities.length > 500) {
          activities.shift();
        }
        this.sessionActivities.set(activity.sessionId, activities);
        
        // Emit and forward to renderer
        this.emit('session:activity', activity);
        this.sendToRenderer('agent:activity', activity);
        break;
      }

      case 'activities': {
        // Response to get-activities query
        const { sessionId, activities } = message.payload as { sessionId: string; activities: AgentActivity[] };
        const resolver = this.pendingActivityRequests.get(sessionId);
        if (resolver) {
          resolver(activities);
          this.pendingActivityRequests.delete(sessionId);
        }
        break;
      }

      case 'repo-connected':
        console.debug('[AgentMonitorService] Repo connected:', message.payload);
        break;

      case 'repo-disconnected':
        console.debug('[AgentMonitorService] Repo disconnected:', message.payload);
        break;

      default:
        console.warn(`[AgentMonitorService] Unknown worker message: ${message.type}`);
    }
  }

  // ============================================
  // LIFECYCLE
  // ============================================

  async start(mainWindow?: BrowserWindow): Promise<void> {
    console.debug('[AgentMonitorService] Starting...');

    if (mainWindow) {
      this.mainWindow = mainWindow;
    }

    // Initialize registry (loads persisted sessions)
    await this.registry.initialize();

    // Start utility process for file watching (Claude, Codex, Gemini)
    this.startWorker();

    // Start Cursor watcher for GUI Composer sessions
    this.cursorWatcher.start();

    // Start process scanning (lightweight, stays on main)
    this.processScanner.startPolling(this.PROCESS_SCAN_INTERVAL_MS, this.handleProcessScan.bind(this));

    // Start periodic pruning (only clears from memory, persistence handles its own cleanup)
    this.pruneInterval = setInterval(() => {
      this.registry.pruneOldSessions(this.SESSION_MAX_AGE_MS);
    }, this.PRUNE_INTERVAL_MS);

    console.debug('[AgentMonitorService] Started');
  }

  private startWorker(): void {
    // Get the path to the worker script
    // In development, it's in .vite/build, in production it's in resources
    const workerPath = app.isPackaged
      ? join(process.resourcesPath, 'app.asar', '.vite', 'build', 'worker.js')
      : join(app.getAppPath(), '.vite', 'build', 'worker.js');

    console.debug('[AgentMonitorService] Starting worker from:', workerPath);

    try {
      this.worker = utilityProcess.fork(workerPath);

      this.worker.on('message', (message) => {
        this.handleWorkerMessage(message as { type: string; payload?: unknown });
      });

      this.worker.on('exit', (code) => {
        console.debug(`[AgentMonitorService] Worker exited with code ${code}`);
        this.workerReady = false;
        this.worker = null;

        // Restart worker if it crashed unexpectedly
        if (code !== 0) {
          console.debug('[AgentMonitorService] Restarting worker after crash...');
          setTimeout(() => this.startWorker(), 1000);
        }
      });

      // Tell worker to start watching
      this.sendToWorker('start');

      // Tell worker to watch repos from spaces
      this.syncReposFromSpaces();
    } catch (error) {
      console.error('[AgentMonitorService] Failed to start worker:', error);
      // Fall back to no file watching - process scanning still works
    }
  }

  stop(): void {
    console.debug('[AgentMonitorService] Stopping...');

    // Stop worker
    if (this.worker) {
      this.sendToWorker('stop');
      this.worker.kill();
      this.worker = null;
    }

    // Stop Cursor watcher
    this.cursorWatcher.stop();

    this.processScanner.stopPolling();

    if (this.pruneInterval) {
      clearInterval(this.pruneInterval);
      this.pruneInterval = null;
    }

    // Clear maps to prevent memory leaks
    this.processSessionMap.clear();
    this.lastProcesses = [];
    this.pendingMessages = [];
    this.workerReady = false;

    console.debug('[AgentMonitorService] Stopped');
  }

  setMainWindow(mainWindow: BrowserWindow): void {
    this.mainWindow = mainWindow;
  }

  // ============================================
  // REPO SYNC (from spaces)
  // ============================================

  /**
   * Sync repos to watch from the spaces cache.
   * Called on startup and can be called periodically to pick up changes.
   */
  syncReposFromSpaces(): void {
    const spaces = getCachedSpaces() as Array<{ id: string; repo?: { path: string } }>;

    for (const space of spaces) {
      if (space.repo?.path) {
        const absolutePath = resolve(space.repo.path);
        this.sendToWorker('connect-repo', {
          path: space.repo.path,
          absolutePath,
          spaceId: space.id,
        });
      }
    }
  }

  /**
   * Get the spaceId for a given repo path by checking spaces cache
   */
  private getSpaceIdForPath(projectPath: string): string | undefined {
    const spaces = getCachedSpaces() as Array<{ id: string; repo?: { path: string } }>;

    for (const space of spaces) {
      if (space.repo?.path) {
        const repoPath = resolve(space.repo.path);
        if (projectPath === repoPath || projectPath.startsWith(repoPath + '/')) {
          return space.id;
        }
      }
    }
    return undefined;
  }

  // ============================================
  // DATA ACCESS (Public API)
  // ============================================

  getSessions(): AgentSession[] {
    return this.registry.getAllSessions();
  }

  getActiveSessions(): AgentSession[] {
    return this.registry.getActiveSessions();
  }

  getSession(sessionId: string): AgentSession | undefined {
    return this.registry.getSession(sessionId);
  }

  getSessionsForSpace(spaceId: string): AgentSession[] {
    const sessions: AgentSession[] = [];

    for (const session of this.registry.getAllSessions()) {
      const sessionSpaceId = this.getSpaceIdForPath(session.projectPath);
      if (sessionSpaceId === spaceId) {
        sessions.push(session);
      }
    }

    return sessions;
  }

  getStats() {
    return this.registry.getStats();
  }

  /**
   * Update a session's properties
   */
  updateSession(sessionId: string, updates: Partial<AgentSession>): void {
    this.registry.updateSession(sessionId, updates);
  }

  /**
   * End a session
   */
  endSession(sessionId: string, reason: AgentEndReason = 'process_exit'): void {
    this.registry.endSession(sessionId, reason);
  }

  /**
   * Get ended/historical sessions
   */
  getEndedSessions(): AgentSession[] {
    return this.registry.getEndedSessions();
  }

  /**
   * Delete a session from history
   */
  deleteSession(sessionId: string): boolean {
    return this.registry.deleteSession(sessionId);
  }

  /**
   * Pause a session
   */
  pauseSession(sessionId: string): void {
    this.registry.pauseSession(sessionId);
  }

  /**
   * Resume a paused session
   */
  resumeSession(sessionId: string): void {
    this.registry.resumeSession(sessionId);
  }

  /**
   * Create a new session (for PTY-launched agents)
   */
  createSession(session: AgentSession): AgentSession {
    return this.registry.createSession(session);
  }

  // ============================================
  // ACTIVITY ACCESS
  // ============================================

  /**
   * Get activities for a session
   */
  async getSessionActivities(sessionId: string): Promise<AgentActivity[]> {
    // First check local cache
    const cached = this.sessionActivities.get(sessionId);
    if (cached && cached.length > 0) {
      return cached;
    }

    // Ask worker for activities
    return new Promise((resolve) => {
      this.pendingActivityRequests.set(sessionId, resolve);
      this.sendToWorker('get-activities', { sessionId });
      
      // Timeout after 5 seconds
      setTimeout(() => {
        if (this.pendingActivityRequests.has(sessionId)) {
          this.pendingActivityRequests.delete(sessionId);
          resolve([]);
        }
      }, 5000);
    });
  }

  // ============================================
  // PENDING TAB REGISTRATION (for Jump to Terminal)
  // ============================================

  /**
   * Register a pending agent tab. Called when launching an agent from the UI.
   * The worker will match this to a session when the agent starts.
   */
  registerPendingAgentTab(tabId: string, spaceId: string, repoPath: string): void {
    this.sendToWorker('register-pending-tab', {
      tabId,
      spaceId,
      repoPath,
      launchedAt: Date.now(),
    });
  }

  // ============================================
  // PROCESS EVENT HANDLERS
  // ============================================

  private handleProcessScan(processes: DetectedProcess[]): void {
    const currentPids = new Set(processes.map((p) => p.pid));
    const previousPids = new Set(this.lastProcesses.map((p) => p.pid));

    // Check for new processes
    for (const proc of processes) {
      if (!previousPids.has(proc.pid)) {
        console.debug(`[AgentMonitorService] New ${proc.agentType || 'unknown'} process: PID ${proc.pid}`);
        this.emit('process:detected', proc);

        // Try to match with existing session by CWD
        if (proc.cwd && proc.agentType) {
          for (const session of this.registry.getSessionsForRepo(proc.cwd)) {
            if (session.agentType === proc.agentType && !session.processId) {
              this.registry.updateSession(session.id, { processId: proc.pid });
              this.processSessionMap.set(proc.pid, session.id);
              break;
            }
          }
        }
      }
    }

    // Check for exited processes
    for (const proc of this.lastProcesses) {
      if (!currentPids.has(proc.pid)) {
        console.debug(`[AgentMonitorService] ${proc.agentType || 'unknown'} process exited: PID ${proc.pid}`);
        const agentType = proc.agentType ?? 'claude-code';
        this.emit('process:exited', { pid: proc.pid, agentType });

        // Update associated session
        const sessionId = this.processSessionMap.get(proc.pid);
        if (sessionId) {
          this.registry.endSession(sessionId, 'process_exit');
          this.processSessionMap.delete(proc.pid);
        }
      }
    }

    this.lastProcesses = processes;
  }
}

// Singleton for main process
let serviceInstance: AgentMonitorService | null = null;

export function getAgentMonitorService(): AgentMonitorService {
  if (!serviceInstance) {
    serviceInstance = new AgentMonitorService();
  }
  return serviceInstance;
}

// Export singleton for convenience
export const agentMonitorService = getAgentMonitorService();
