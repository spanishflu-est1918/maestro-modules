/**
 * Agents Module - API Routes
 *
 * These routes are registered with the RouteRegistry and mounted by the remote server.
 * The module has ZERO knowledge of the remote server implementation.
 */

import { Hono } from 'hono';
import { BrowserWindow } from 'electron';
import path from 'path';
import fs from 'fs/promises';
import crypto from 'crypto';
import { mainServiceRegistry } from '@/lib/main-service-registry';
import type { AgentMonitorService, AgentPtyService } from '../shared/service-types';
import type { SpaceSyncService } from '@/services/remote-server/types';
import type { TerminalBridgeService } from '@/modules/terminal/shared/service-types';

export const agentsRouter = new Hono();

// Service accessors - get from registry at runtime
function getAgentMonitorService(): AgentMonitorService {
  return mainServiceRegistry.get<AgentMonitorService>('agentMonitor');
}

function getAgentPtyService(): AgentPtyService {
  return mainServiceRegistry.get<AgentPtyService>('agentPty');
}

function getTerminalBridge(): TerminalBridgeService {
  return mainServiceRegistry.get<TerminalBridgeService>('terminalBridge');
}

function getSpaceSyncService(): SpaceSyncService {
  return mainServiceRegistry.get<SpaceSyncService>('spaceSync');
}

// Helper to map session to API response
function sessionToAgentInfo(s: ReturnType<AgentMonitorService['getSession']>) {
  if (!s) return null;

  const now = Date.now();
  const startTime = new Date(s.startedAt).getTime();
  const duration = s.durationMs || (s.status !== 'ended' ? now - startTime : 0);

  return {
    id: s.id,
    type: s.agentType,
    status: s.status,
    projectPath: s.projectPath,
    projectName: s.projectName || s.projectPath.split('/').pop(),
    spaceId: s.spaceId,
    terminalId: s.source === 'maestro-pty' ? s.id : s.terminalTabId,
    launchMode: s.launchMode || 'external',
    createdAt: s.createdAt,
    startedAt: s.startedAt,
    lastActivityAt: s.lastActivityAt,
    endedAt: s.endedAt,
    endReason: s.endReason,
    stats: {
      cost: s.costUSD,
      inputTokens: s.tokenUsage?.input,
      outputTokens: s.tokenUsage?.output,
      duration,
    },
    processId: s.processId,
    lastAction: s.lastAction,
  };
}

// ============================================
// LIST & GET AGENTS
// ============================================

// List all agent sessions (active by default, ?all=true for history)
agentsRouter.get('/', (c) => {
  const agentMonitorService = getAgentMonitorService();
  const showAll = c.req.query('all') === 'true';
  const sessions = showAll
    ? agentMonitorService.getSessions()
    : agentMonitorService.getActiveSessions();

  const agents = sessions.map(sessionToAgentInfo).filter(Boolean);

  return c.json({ agents });
});

// Get ended/historical sessions (must be before /:id)
agentsRouter.get('/history', (c) => {
  const agentMonitorService = getAgentMonitorService();
  const sessions = agentMonitorService.getEndedSessions();
  const agents = sessions.map(sessionToAgentInfo).filter(Boolean);
  return c.json({ agents });
});

// Get overall agent stats (must be before /:id)
agentsRouter.get('/stats', (c) => {
  const agentMonitorService = getAgentMonitorService();
  const stats = agentMonitorService.getStats();
  return c.json(stats);
});

// Get single agent with full details
agentsRouter.get('/:id', (c) => {
  const agentMonitorService = getAgentMonitorService();
  const id = c.req.param('id');
  const session = agentMonitorService.getSession(id);

  if (!session) {
    return c.json({ error: 'not_found' }, 404);
  }

  return c.json(sessionToAgentInfo(session));
});

// ============================================
// AGENT INPUT
// ============================================

// Send input to agent terminal
agentsRouter.post('/:id/input', async (c) => {
  const agentMonitorService = getAgentMonitorService();
  const terminalBridge = getTerminalBridge();
  const id = c.req.param('id');
  const { text } = await c.req.json<{ text: string }>();

  const session = agentMonitorService.getSession(id);

  // Try multiple terminal ID sources
  const terminalId = session?.terminalTabId || (session?.source === 'maestro-pty' ? session.id : null);

  if (!terminalId) {
    return c.json({ error: 'no_terminal' }, 400);
  }

  terminalBridge.write(terminalId, text);

  return c.json({ success: true });
});

// ============================================
// AGENT CONTROL (Stop/Kill/Pause/Resume)
// ============================================

// Stop agent gracefully (Ctrl+C)
agentsRouter.post('/:id/stop', (c) => {
  const agentMonitorService = getAgentMonitorService();
  const terminalBridge = getTerminalBridge();
  const id = c.req.param('id');
  const session = agentMonitorService.getSession(id);

  if (!session) {
    return c.json({ error: 'not_found' }, 404);
  }

  // Send Ctrl+C to terminal
  const terminalId = session.terminalTabId || (session.source === 'maestro-pty' ? session.id : null);
  if (terminalId) {
    terminalBridge.write(terminalId, '\x03');
  }

  // Also try to kill the process directly with SIGINT
  if (session.processId) {
    try {
      process.kill(session.processId, 'SIGINT');
    } catch (err) {
      console.warn('[Agents] Could not send SIGINT to process:', err);
    }
  }

  return c.json({ success: true, message: 'Stop signal sent (Ctrl+C)' });
});

// Kill agent forcefully (SIGKILL)
agentsRouter.post('/:id/kill', (c) => {
  const agentMonitorService = getAgentMonitorService();
  const id = c.req.param('id');
  const session = agentMonitorService.getSession(id);

  if (!session) {
    return c.json({ error: 'not_found' }, 404);
  }

  // Kill process forcefully
  if (session.processId) {
    try {
      process.kill(session.processId, 'SIGKILL');
    } catch (err) {
      console.warn('[Agents] Could not send SIGKILL to process:', err);
    }
  }

  // Force end the session in registry
  agentMonitorService.endSession(id, 'user_killed');

  return c.json({ success: true, message: 'Agent killed' });
});

// Pause agent (Ctrl+Z - sends to background)
agentsRouter.post('/:id/pause', (c) => {
  const agentMonitorService = getAgentMonitorService();
  const terminalBridge = getTerminalBridge();
  const id = c.req.param('id');
  const session = agentMonitorService.getSession(id);

  if (!session) {
    return c.json({ error: 'not_found' }, 404);
  }

  const terminalId = session.terminalTabId || (session.source === 'maestro-pty' ? session.id : null);
  if (!terminalId) {
    return c.json({ error: 'no_terminal' }, 400);
  }

  // Send Ctrl+Z
  terminalBridge.write(terminalId, '\x1a');

  // Update session status via proper method
  agentMonitorService.pauseSession(id);

  return c.json({ success: true, message: 'Agent paused (Ctrl+Z)' });
});

// Resume agent (fg command)
agentsRouter.post('/:id/resume', (c) => {
  const agentMonitorService = getAgentMonitorService();
  const terminalBridge = getTerminalBridge();
  const id = c.req.param('id');
  const session = agentMonitorService.getSession(id);

  if (!session) {
    return c.json({ error: 'not_found' }, 404);
  }

  const terminalId = session.terminalTabId || (session.source === 'maestro-pty' ? session.id : null);
  if (!terminalId) {
    return c.json({ error: 'no_terminal' }, 400);
  }

  // Send fg command
  terminalBridge.write(terminalId, 'fg\n');

  // Update session status via proper method
  agentMonitorService.resumeSession(id);

  return c.json({ success: true, message: 'Agent resumed' });
});

// Delete agent from history
agentsRouter.delete('/:id', (c) => {
  const agentMonitorService = getAgentMonitorService();
  const id = c.req.param('id');
  const deleted = agentMonitorService.deleteSession(id);

  if (!deleted) {
    return c.json({ error: 'not_found' }, 404);
  }

  return c.json({ success: true, message: 'Agent deleted from history' });
});

// ============================================
// AGENT LAUNCH
// ============================================

interface LaunchRequest {
  projectPath: string;
  prompt?: string;
  agentType?: 'claude-code' | 'codex' | 'gemini' | 'cursor';
  model?: string;
  permissionMode?: 'auto' | 'ask' | 'deny';
  maxCost?: number;
  // Terminal dimensions - mobile should send these
  cols?: number;
  rows?: number;
}

// Launch new agent with full options
agentsRouter.post('/launch', async (c) => {
  const agentMonitorService = getAgentMonitorService();
  const agentPtyService = getAgentPtyService();
  const spaceSyncService = getSpaceSyncService();

  const body = await c.req.json<LaunchRequest>();
  const {
    projectPath,
    prompt,
    agentType = 'claude-code',
    permissionMode = 'ask',
    maxCost,
    cols = 80, // Default, but mobile should send actual dimensions
    rows = 24,
  } = body;

  // Validate input
  if (!projectPath) {
    return c.json({ error: 'missing_project_path' }, 400);
  }

  // Verify path exists
  try {
    await fs.access(projectPath);
  } catch {
    return c.json({ error: 'path_not_found', message: `Path does not exist: ${projectPath}` }, 404);
  }

  const finalPrompt = prompt || '';

  // Generate session ID
  const sessionId = `agent-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  // Get main window for PTY attachment
  const windows = BrowserWindow.getAllWindows();
  const mainWindow = windows[0];

  if (!mainWindow) {
    return c.json({ error: 'no_window_available', message: 'Maestro desktop must be running' }, 500);
  }

  try {
    // Map permission mode to PTY service format
    const ptyPermissionMode =
      permissionMode === 'auto'
        ? 'acceptEdits'
        : permissionMode === 'deny'
          ? 'denyAll'
          : 'askUser';

    // Find the space that has this project path connected
    const spaces = spaceSyncService.getCachedSpaces() as Array<{
      id: string;
      name: string;
      repo?: { path: string };
    }>;
    const matchingSpace = spaces.find(
      (s) => s.repo?.path === projectPath || projectPath.startsWith((s.repo?.path || '') + '/')
    );
    const spaceId = matchingSpace?.id;

    // Start the session using AgentPtyService with client-specified dimensions
    await agentPtyService.startSession({
      sessionId,
      workDir: projectPath,
      prompt: finalPrompt,
      permissionMode: ptyPermissionMode,
      agentType,
      window: mainWindow,
      cols,
      rows,
    });

    // Create a terminal tab in the desktop workspace (if we found a matching space)
    if (spaceId) {
      const projectName = path.basename(projectPath);
      const agentEmoji =
        agentType === 'codex'
          ? '💻'
          : agentType === 'gemini'
            ? '✨'
            : agentType === 'cursor'
              ? '🖱️'
              : '🤖';
      spaceSyncService.requestCreateTab(spaceId, 'terminal', {
        tabId: sessionId,
        title: `${agentEmoji} ${projectName}`,
        extra: { workingDir: projectPath, isAgentTerminal: true },
      });
    }

    // Create session in the registry for tracking
    agentMonitorService.createSession({
      id: sessionId,
      agentType,
      source: 'maestro-pty',
      projectPath,
      projectName: path.basename(projectPath),
      createdAt: now,
      startedAt: now,
      lastActivityAt: now,
      status: 'active',
      launchMode: 'mobile', // Launched from mobile
      terminalTabId: sessionId, // Terminal ID is same as session ID for PTY
      spaceId, // Associate with space
      messageCount: 0,
      toolUseCount: 0,
    });

    // TODO: Set up cost limit if maxCost is provided
    if (maxCost) {
      console.debug(`[Agents] Cost limit set: $${maxCost} for session ${sessionId}`);
      // Will implement cost control in next phase
    }

    return c.json({
      success: true,
      sessionId,
      terminalId: sessionId, // For mobile to connect to terminal
      projectPath,
      projectName: path.basename(projectPath),
      agentType,
      prompt: finalPrompt ? finalPrompt.slice(0, 100) + '...' : null,
    });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'launch_failed';
    console.error('[RemoteServer] Failed to launch agent:', err);

    return c.json({ error: errorMessage }, 500);
  }
});

