/**
 * Agents Module - Main Process IPC Handlers
 *
 * Consolidated handlers for:
 * - Agent monitoring (session detection, status updates)
 * - Agent PTY control (start/stop, terminal I/O)
 * - Activity streaming (parsed conversation events)
 */

import type { BrowserWindow} from 'electron';
import { ipcMain, app } from 'electron';
import { resolve, normalize } from 'path';
import { getAgentMonitorService } from './services/monitor';
import { agentPtyService } from './services/pty.service';
import { gitWorktreeService } from './services/git-worktree.service';
import { terminalBuffer } from './services/terminal-buffer';
import { summarizeAgentStatus } from './services/status-summarizer';
import { wsManager } from '@/services/remote-server/websocket/handler';
import {
  AGENT_CHANNELS,
  type ConnectRepoRequest,
  type GetSessionsForSpaceRequest,
  type AgentActivity,
  type AgentStartOptions,
} from '../shared/types';

// ============================================
// INPUT VALIDATION
// ============================================

function validatePath(path: string): string {
  if (typeof path !== 'string' || path.length === 0) {
    throw new Error('Invalid path: must be a non-empty string');
  }
  if (path.length > 4096) {
    throw new Error('Invalid path: exceeds maximum length');
  }
  const normalized = normalize(resolve(path));
  if (normalized.includes('\0')) {
    throw new Error('Invalid path: contains null bytes');
  }
  return normalized;
}

function validateSessionId(sessionId: string): string {
  if (typeof sessionId !== 'string' || sessionId.length === 0) {
    throw new Error('Invalid sessionId: must be a non-empty string');
  }
  if (sessionId.length > 128 || !/^[\w-]+$/.test(sessionId)) {
    throw new Error('Invalid sessionId: contains invalid characters');
  }
  return sessionId;
}

function validateSpaceId(spaceId: string): string {
  if (typeof spaceId !== 'string' || spaceId.length === 0) {
    throw new Error('Invalid spaceId: must be a non-empty string');
  }
  if (spaceId.length > 128 || !/^[\w-]+$/.test(spaceId)) {
    throw new Error('Invalid spaceId: contains invalid characters');
  }
  return spaceId;
}

// ============================================
// SERVICE STATE
// ============================================

let serviceStartPromise: Promise<void> | null = null;
let isServiceStarted = false;

async function ensureServiceStarted(): Promise<void> {
  if (isServiceStarted) return;
  if (serviceStartPromise) {
    await serviceStartPromise;
    return;
  }
  throw new Error('Agent service not initialized');
}

// ============================================
// MAIN REGISTRATION
// ============================================

export function registerAgentHandlers(getMainWindow: () => BrowserWindow | null) {
  const service = getAgentMonitorService();

  // Clean up worktrees on app quit
  app.on('before-quit', () => {
    void gitWorktreeService.cleanupAll();
  });

  // Start the monitor service
  const window = getMainWindow();
  if (window) {
    serviceStartPromise = service
      .start(window)
      .then(() => {
        isServiceStarted = true;
        console.debug('[AgentsModule] Monitor service started');
        setupEventBroadcasting(service, getMainWindow);
      })
      .catch((error) => {
        console.error('[AgentsModule] Failed to start monitor service:', error);
        throw error;
      });
  }

  // ──────────────────────────────────────────────────────────────────────────
  // MONITOR HANDLERS
  // ──────────────────────────────────────────────────────────────────────────

  ipcMain.handle(AGENT_CHANNELS.CONNECT_REPO, async (_, req: ConnectRepoRequest) => {
    await ensureServiceStarted();
    const validatedPath = validatePath(req.path);
    const validatedSpaceId = validateSpaceId(req.spaceId);
    service.connectRepo(validatedPath, validatedSpaceId, req.options);
    return { success: true };
  });

  ipcMain.handle(AGENT_CHANNELS.DISCONNECT_REPO, async (_, path: string) => {
    await ensureServiceStarted();
    const validatedPath = validatePath(path);
    service.disconnectRepo(validatedPath);
    return { success: true };
  });

  ipcMain.handle(AGENT_CHANNELS.GET_SESSIONS, async () => {
    await ensureServiceStarted();
    return service.getSessions();
  });

  ipcMain.handle(AGENT_CHANNELS.GET_ACTIVE_SESSIONS, async () => {
    await ensureServiceStarted();
    return service.getActiveSessions();
  });

  ipcMain.handle(
    AGENT_CHANNELS.GET_SESSIONS_FOR_SPACE,
    async (_, req: GetSessionsForSpaceRequest) => {
      await ensureServiceStarted();
      const validatedSpaceId = validateSpaceId(req.spaceId);
      return service.getSessionsForSpace(validatedSpaceId);
    }
  );

  ipcMain.handle(AGENT_CHANNELS.GET_STATS, async () => {
    await ensureServiceStarted();
    return service.getStats();
  });

  ipcMain.handle(AGENT_CHANNELS.GET_CONNECTED_REPOS, async () => {
    await ensureServiceStarted();
    return service.getConnectedRepos();
  });

  ipcMain.handle(AGENT_CHANNELS.GET_SESSION, async (_, { sessionId }: { sessionId: string }) => {
    await ensureServiceStarted();
    const validatedSessionId = validateSessionId(sessionId);
    return service.getSession(validatedSessionId);
  });

  ipcMain.handle(
    AGENT_CHANNELS.REGISTER_PENDING_TAB,
    async (
      _,
      { tabId, spaceId, repoPath }: { tabId: string; spaceId: string; repoPath: string }
    ) => {
      await ensureServiceStarted();
      if (typeof tabId !== 'string' || tabId.length === 0 || tabId.length > 128) {
        throw new Error('Invalid tabId');
      }
      const validatedSpaceId = validateSpaceId(spaceId);
      const validatedRepoPath = validatePath(repoPath);
      service.registerPendingAgentTab(tabId, validatedSpaceId, validatedRepoPath);
      return { success: true };
    }
  );

  // ──────────────────────────────────────────────────────────────────────────
  // PTY HANDLERS
  // ──────────────────────────────────────────────────────────────────────────

  ipcMain.handle(AGENT_CHANNELS.START, async (_, options: AgentStartOptions) => {
    const window = getMainWindow();
    if (!window) {
      return { success: false, error: 'No window available' };
    }

    const {
      sessionId,
      workDir,
      prompt,
      permissionMode,
      agentType = 'claude-code',
      useWorktree = false,
    } = options;

    // Optionally create git worktree for session isolation
    let effectiveWorkDir = workDir;
    let worktreePath: string | undefined;

    if (useWorktree) {
      effectiveWorkDir = await gitWorktreeService.createWorktree(sessionId, workDir);
      if (effectiveWorkDir !== workDir) {
        worktreePath = effectiveWorkDir;
      }
    }

    // Use PTY mode for raw terminal experience
    await agentPtyService.startSession({
      sessionId,
      workDir: effectiveWorkDir,
      prompt,
      permissionMode,
      agentType,
      window,
    });

    return { success: true, worktreePath };
  });

  ipcMain.handle(AGENT_CHANNELS.STOP, async (_, { sessionId }: { sessionId: string }) => {
    agentPtyService.stopSession(sessionId);
    await gitWorktreeService.removeWorktree(sessionId);
    return { success: true };
  });

  ipcMain.handle(AGENT_CHANNELS.IS_ACTIVE, (_, { sessionId }: { sessionId: string }) => {
    return agentPtyService.isSessionActive(sessionId);
  });

  ipcMain.handle(
    AGENT_CHANNELS.MERGE_WORKTREE,
    async (_, { sessionId, commitMessage }: { sessionId: string; commitMessage?: string }) => {
      const success = await gitWorktreeService.mergeWorktree(sessionId, commitMessage);
      return { success };
    }
  );

  ipcMain.handle(
    AGENT_CHANNELS.PTY_RESIZE,
    (_, { sessionId, cols, rows }: { sessionId: string; cols: number; rows: number }) => {
      agentPtyService.resize(sessionId, cols, rows);
      return { success: true };
    }
  );

  ipcMain.handle(
    AGENT_CHANNELS.PTY_WRITE,
    (_, { sessionId, data }: { sessionId: string; data: string }) => {
      agentPtyService.write(sessionId, data);
      return { success: true };
    }
  );

  // ──────────────────────────────────────────────────────────────────────────
  // ACTIVITY HANDLERS
  // ──────────────────────────────────────────────────────────────────────────

  ipcMain.handle(AGENT_CHANNELS.GET_ACTIVITIES, async (_, { sessionId }: { sessionId: string }) => {
    await ensureServiceStarted();
    const validatedSessionId = validateSessionId(sessionId);
    return service.getSessionActivities?.(validatedSessionId) ?? [];
  });

  // ──────────────────────────────────────────────────────────────────────────
  // SUMMARY HANDLERS
  // ──────────────────────────────────────────────────────────────────────────

  ipcMain.handle(AGENT_CHANNELS.REQUEST_SUMMARY, async (_, { sessionId }: { sessionId: string }) => {
    const validatedSessionId = validateSessionId(sessionId);
    const buffer = terminalBuffer.getBuffer(validatedSessionId);

    if (!buffer || buffer.trim().length < 50) {
      return; // Not enough content to summarize
    }

    const result = await summarizeAgentStatus(buffer);

    // Update session
    service.updateSession(validatedSessionId, {
      lastSummary: result.summary,
      lastSummaryAt: new Date().toISOString(),
      summaryStatus: result.status,
    });

    // Send to renderer
    const window = getMainWindow();
    window?.webContents.send(AGENT_CHANNELS.SUMMARY_UPDATED, {
      sessionId: validatedSessionId,
      summary: result.summary,
      status: result.status,
      model: result.model,
    });
  });
}

export function cleanupAgentHandlers(): void {
  // Remove all agent handlers
  for (const channel of Object.values(AGENT_CHANNELS)) {
    try {
      ipcMain.removeHandler(channel);
    } catch {
      // Handler may not exist
    }
  }

  // Reset state
  serviceStartPromise = null;
  isServiceStarted = false;

  // Stop the monitor service
  const service = getAgentMonitorService();
  service.stop();
}

// ============================================
// EVENT BROADCASTING
// ============================================

function setupEventBroadcasting(
  service: ReturnType<typeof getAgentMonitorService>,
  getMainWindow: () => BrowserWindow | null
) {
  // Broadcast session events to renderer and WebSocket clients
  service.on('session:created', (session) => {
    const agentInfo = sessionToAgentInfo(session);

    // Send to renderer
    const window = getMainWindow();
    window?.webContents.send(AGENT_CHANNELS.SESSION_CREATED, session);

    // Send to WebSocket clients
    wsManager.broadcast('agents', 'agent:created', agentInfo);
    wsManager.broadcastToId('agent', session.id, 'agent:created', agentInfo);
  });

  service.on('session:updated', (session) => {
    const agentInfo = sessionToAgentInfo(session);

    const window = getMainWindow();
    window?.webContents.send(AGENT_CHANNELS.SESSION_UPDATED, session);

    wsManager.broadcast('agents', 'agent:updated', agentInfo);
    wsManager.broadcastToId('agent', session.id, 'agent:updated', agentInfo);
  });

  service.on('session:ended', (session) => {
    const agentInfo = sessionToAgentInfo(session);

    const window = getMainWindow();
    window?.webContents.send(AGENT_CHANNELS.SESSION_ENDED, session);

    wsManager.broadcast('agents', 'agent:ended', agentInfo);
    wsManager.broadcastToId('agent', session.id, 'agent:ended', agentInfo);
  });

  // Broadcast activities to renderer
  service.on('session:activity', (activity: AgentActivity) => {
    const window = getMainWindow();
    window?.webContents.send(AGENT_CHANNELS.ACTIVITY, activity);

    // Also send to WebSocket clients
    wsManager.broadcastToId('agent', activity.sessionId, 'agent:activity', activity);
  });
}

function sessionToAgentInfo(
  session: ReturnType<ReturnType<typeof getAgentMonitorService>['getSession']>
) {
  if (!session) return null;

  const now = Date.now();
  const startTime = new Date(session.startedAt).getTime();
  const duration = session.durationMs || (session.status !== 'ended' ? now - startTime : 0);

  return {
    id: session.id,
    type: session.agentType,
    status: session.status,
    projectPath: session.projectPath,
    projectName: session.projectName || session.projectPath.split('/').pop(),
    spaceId: session.spaceId,
    terminalId: session.source === 'maestro-pty' ? session.id : session.terminalTabId,
    launchMode: session.launchMode || 'external',
    createdAt: session.createdAt,
    startedAt: session.startedAt,
    lastActivityAt: session.lastActivityAt,
    endedAt: session.endedAt,
    endReason: session.endReason,
    stats: {
      cost: session.costUSD,
      inputTokens: session.tokenUsage?.input,
      outputTokens: session.tokenUsage?.output,
      duration,
    },
    processId: session.processId,
    lastAction: session.lastAction,
  };
}
