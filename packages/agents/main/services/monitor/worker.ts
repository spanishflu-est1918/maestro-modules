// Agent Monitor Utility Process Worker (Simplified)
// Detects agent sessions by watching JSONL files, associates with repos/spaces
// Does NOT parse individual activities - just tracks session existence and status

import * as fs from 'fs';
import { readFile, readdir, stat } from 'fs/promises';
import { join, basename, normalize } from 'path';
import { homedir } from 'os';
import type { AgentType, AgentSession, AgentActivity } from '../../../shared/types';
import {
  extractClaudeCodeSessionMeta,
  extractCodexSessionMeta,
  extractGeminiSessionMeta,
  parseActivities,
} from './parsers';

interface LogEntry {
  type: string;
  message?: {
    content?: string | Array<{
      type: string;
      name?: string;
      input?: Record<string, unknown>;
      text?: string;
    }>;
    stop_reason?: string;
  };
}

// ============================================
// TYPES
// ============================================

interface WorkerMessage {
  type: string;
  payload?: unknown;
}

interface ConnectRepoMessage extends WorkerMessage {
  type: 'connect-repo';
  payload: {
    path: string;
    absolutePath: string;
    spaceId: string;
  };
}

interface DisconnectRepoMessage extends WorkerMessage {
  type: 'disconnect-repo';
  payload: { absolutePath: string };
}

interface RegisterPendingTabMessage extends WorkerMessage {
  type: 'register-pending-tab';
  payload: {
    tabId: string;
    spaceId: string;
    repoPath: string;
    launchedAt: number;
  };
}

type IncomingMessage =
  | ConnectRepoMessage
  | DisconnectRepoMessage
  | RegisterPendingTabMessage
  | { type: 'get-sessions' }
  | { type: 'get-activities'; payload: { sessionId: string } }
  | { type: 'start' }
  | { type: 'stop' };

// ============================================
// WATCH CONFIGS
// ============================================

interface AgentWatchConfig {
  name: string;
  basePath: string;
  pattern: string;
}

const AGENT_WATCH_CONFIGS: Record<AgentType, AgentWatchConfig> = {
  'claude-code': {
    name: 'Claude Code',
    basePath: join(homedir(), '.claude', 'projects'),
    pattern: '**/*.jsonl',
  },
  codex: {
    name: 'Codex CLI',
    basePath: join(homedir(), '.codex', 'sessions'),
    pattern: '**/*.jsonl',
  },
  gemini: {
    name: 'Gemini CLI',
    basePath: join(homedir(), '.gemini', 'tmp'),
    pattern: '**/checkpoints/*.json',
  },
  cursor: {
    name: 'Cursor Agent',
    // Cursor uses SQLite database, watched by cursor-watcher.ts separately
    basePath: join(homedir(), 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage'),
    pattern: 'state.vscdb',
  },
};

// ============================================
// STATE
// ============================================

const sessions: Map<string, AgentSession> = new Map();
const repos: Map<string, { path: string; spaceId: string }> = new Map();

// File tracking
const knownFiles: Map<string, AgentType> = new Map();
const fileSessionMap: Map<string, string> = new Map();
const fileLastModified: Map<string, number> = new Map();
const filePositions: Map<string, number> = new Map(); // Track read position for incremental parsing

// Activity tracking
const sessionActivities: Map<string, AgentActivity[]> = new Map();

// Directory watchers
const dirWatchers: Map<string, fs.FSWatcher> = new Map();
let scanInterval: NodeJS.Timeout | null = null;
let statusCheckInterval: NodeJS.Timeout | null = null;

// Pending agent tabs (launched from Maestro, waiting to match with session)
interface PendingAgentTab {
  tabId: string;
  spaceId: string;
  repoPath: string;
  launchedAt: number;
}
const pendingAgentTabs: Map<string, PendingAgentTab> = new Map();

// Constants
const SCAN_INTERVAL_MS = 5000;
const STATUS_CHECK_INTERVAL_MS = 3000;
const IDLE_THRESHOLD_MS = 30000; // 30 seconds without file change = idle
const ENDED_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes without activity = ended
const ONE_HOUR_MS = 60 * 60 * 1000;
const TAB_MATCH_WINDOW_MS = 60000;
const MAX_SCAN_DEPTH = 10;

// ============================================
// HELPERS
// ============================================

function sendToMain(type: string, payload?: unknown): void {
  process.parentPort?.postMessage({ type, payload });
}

function matchesPattern(filePath: string, pattern: string): boolean {
  const filename = basename(filePath);
  if (pattern.includes('*.jsonl')) return filename.endsWith('.jsonl');
  if (pattern.includes('*.json')) return filename.endsWith('.json');
  if (pattern.includes('checkpoints')) {
    return filePath.includes('checkpoints') && filename.endsWith('.json');
  }
  return false;
}

function extractSessionMeta(
  agentType: AgentType,
  lines: string[],
  filePath: string
): { sessionId: string; projectPath: string } | null {
  switch (agentType) {
    case 'claude-code': {
      const meta = extractClaudeCodeSessionMeta(lines, filePath);
      if (meta) return { sessionId: meta.sessionId, projectPath: meta.projectPath };
      return null;
    }
    case 'codex': {
      const meta = extractCodexSessionMeta(lines[0]);
      if (meta) return { sessionId: meta.sessionId, projectPath: meta.cwd };
      return null;
    }
    case 'gemini': {
      const meta = extractGeminiSessionMeta(lines.join('\n'));
      if (meta?.sessionId) return { sessionId: meta.sessionId, projectPath: meta.cwd };
      return null;
    }
    default:
      return null;
  }
}

function isRepoConnected(projectPath: string | undefined | null): boolean {
  if (repos.size === 0) return true; // Accept all if no repos configured
  if (!projectPath) return false;

  const normalizedPath = normalize(projectPath);
  for (const [repoPath] of repos) {
    const normalizedRepo = normalize(repoPath);
    if (normalizedPath === normalizedRepo || normalizedPath.startsWith(normalizedRepo + '/')) {
      return true;
    }
  }
  return false;
}

function getSpaceForRepo(projectPath: string): string | undefined {
  const normalizedPath = normalize(projectPath);
  for (const [repoPath, { spaceId }] of repos) {
    const normalizedRepo = normalize(repoPath);
    if (normalizedPath === normalizedRepo || normalizedPath.startsWith(normalizedRepo + '/')) {
      return spaceId;
    }
  }
  return undefined;
}

function matchSessionToTab(projectPath: string, sessionStartedAt: string): PendingAgentTab | null {
  const sessionTime = new Date(sessionStartedAt).getTime();

  for (const [tabId, pending] of pendingAgentTabs) {
    const timeDiff = sessionTime - pending.launchedAt;
    const pathMatches =
      projectPath === pending.repoPath ||
      projectPath.startsWith(pending.repoPath + '/');

    if (pathMatches && timeDiff >= -5000 && timeDiff < TAB_MATCH_WINDOW_MS) {
      pendingAgentTabs.delete(tabId);
      return pending;
    }
  }

  return null;
}

function getOrCreateSession(
  sessionId: string,
  agentType: AgentType,
  projectPath: string,
  filePath: string,
  timestamp?: string
): AgentSession {
  let session = sessions.get(sessionId);
  if (!session) {
    const activityTime = timestamp ? new Date(timestamp) : new Date();
    const isOld = Date.now() - activityTime.getTime() > ONE_HOUR_MS;

    // Try to match to a pending tab launched from Maestro
    const matchedTab = matchSessionToTab(projectPath, activityTime.toISOString());
    
    // Try to find space by repo path
    const spaceId = matchedTab?.spaceId || getSpaceForRepo(projectPath);

    session = {
      id: sessionId,
      agentType,
      source: matchedTab ? 'maestro-pty' : 'external',
      projectPath,
      projectName: projectPath.split('/').pop() || 'Unknown',
      cwd: projectPath,
      filePath,
      status: isOld ? 'ended' : 'active',
      createdAt: activityTime.toISOString(),
      startedAt: activityTime.toISOString(),
      lastActivityAt: activityTime.toISOString(),
      launchMode: matchedTab ? 'desktop' : 'external',
      terminalTabId: matchedTab?.tabId,
      spaceId,
      messageCount: 0,
      toolUseCount: 0,
    };
    sessions.set(sessionId, session);

    if (!isOld) {
      sendToMain('session:created', session);
    }
  }
  return session;
}

// ============================================
// FILE HANDLING (Simplified)
// ============================================

/**
 * Extract the last action from JSONL content for quick display
 */
function extractLastAction(content: string): string | undefined {
  try {
    // Get last few lines (reverse order to find most recent)
    const lines = content.split('\n').filter(l => l.trim());
    
    // Look through last 10 lines for actionable content
    for (let i = lines.length - 1; i >= Math.max(0, lines.length - 10); i--) {
      try {
        const entry = JSON.parse(lines[i]) as LogEntry;
        
        // Claude Code format
        if (entry.type === 'assistant' && entry.message?.content) {
          const contents = Array.isArray(entry.message.content) 
            ? entry.message.content 
            : [entry.message.content];
          
          for (const c of contents) {
            if (typeof c === 'string') {
              if (c.length > 0) {
                return c.slice(0, 50) + (c.length > 50 ? '...' : '');
              }
              continue;
            }

            if (c.type === 'tool_use') {
              const toolName = c.name || 'tool';
              const input = c.input || {};
              
              // Create human-readable summary
              if (toolName === 'Read' || toolName === 'read_file') {
                const file = (input.file_path as string) || (input.path as string) || '';
                return `Reading ${basename(file)}`;
              }
              if (toolName === 'Write' || toolName === 'write_file' || toolName === 'Edit' || toolName === 'edit_file') {
                const file = (input.file_path as string) || (input.path as string) || '';
                return `Editing ${basename(file)}`;
              }
              if (toolName === 'Bash' || toolName === 'bash' || toolName === 'execute_command') {
                const cmd = (input.command as string) || '';
                const shortCmd = cmd.split(' ')[0];
                return `Running ${shortCmd}`;
              }
              if (toolName === 'Search' || toolName === 'Grep' || toolName === 'search') {
                return `Searching codebase`;
              }
              if (toolName === 'ListDir' || toolName === 'list_directory') {
                return `Listing directory`;
              }
              return `Using ${toolName}`;
            }
            
            if (c.type === 'text' && c.text) {
              return c.text.slice(0, 50) + (c.text.length > 50 ? '...' : '');
            }
          }
        }
        
        // Check for needs_input state
        if (entry.type === 'assistant' && entry.message?.stop_reason === 'end_turn') {
          // Likely waiting for user input
          return 'Waiting for input...';
        }
      } catch {
        // Skip malformed lines
      }
    }
  } catch {
    // Parsing failed
  }
  return undefined;
}

async function processFile(
  agentType: AgentType,
  filePath: string,
  isNew: boolean
): Promise<void> {
  try {
    const fileStats = await stat(filePath);
    const fileModTime = fileStats.mtime.getTime();

    // Skip files older than 1 hour on initial scan
    if (isNew && Date.now() - fileModTime > ONE_HOUR_MS) {
      return;
    }

    // Check if file was modified since last check
    const lastMod = fileLastModified.get(filePath) || 0;
    if (!isNew && fileModTime <= lastMod) {
      return; // No changes
    }
    fileLastModified.set(filePath, fileModTime);

    // Read file content
    const content = await readFile(filePath, 'utf8');
    const lines = content.split('\n').filter(l => l.trim());
    
    if (lines.length === 0) return;

    // Get or create session
    let sessionId = fileSessionMap.get(filePath);

    if (!sessionId) {
      const meta = extractSessionMeta(agentType, lines.slice(0, 20), filePath);
      if (meta) {
        if (!isRepoConnected(meta.projectPath)) return;

        sessionId = meta.sessionId;
        const session = getOrCreateSession(
          sessionId,
          agentType,
          meta.projectPath,
          filePath,
          fileStats.mtime.toISOString()
        );
        fileSessionMap.set(filePath, sessionId);

        // Initialize activity list for new session
        if (!sessionActivities.has(sessionId)) {
          sessionActivities.set(sessionId, []);
        }

        if (session.status === 'ended') {
          return;
        }
      } else {
        return;
      }
    }

    // Parse new activities incrementally
    const lastPosition = filePositions.get(filePath) || 0;
    const newContent = content.slice(lastPosition);
    filePositions.set(filePath, content.length);

    if (newContent.trim() && sessionId) {
      const newActivities = parseActivities(agentType, newContent, sessionId);
      
      if (newActivities.length > 0) {
        // Store activities
        const activities = sessionActivities.get(sessionId) || [];
        activities.push(...newActivities);
        sessionActivities.set(sessionId, activities);

        // Emit each new activity
        for (const activity of newActivities) {
          sendToMain('session:activity', activity);
        }
      }
    }

    // Update session activity time and extract last action
    const session = sessions.get(sessionId);
    if (session && session.status !== 'ended') {
      const wasIdle = session.status === 'idle';
      const oldAction = session.lastAction;
      
      session.lastActivityAt = new Date().toISOString();
      session.status = 'active';
      session.lastAction = extractLastAction(content);
      
      // Send update if status changed or action changed
      if (wasIdle || oldAction !== session.lastAction) {
        sendToMain('session:updated', session);
      }
    }
  } catch (error) {
    // File might have been deleted or inaccessible
  }
}

// ============================================
// STATUS CHECKING
// ============================================

function checkSessionStatuses(): void {
  const now = Date.now();

  for (const session of sessions.values()) {
    if (session.status === 'ended') continue;

    const lastActivity = new Date(session.lastActivityAt).getTime();
    const timeSinceActivity = now - lastActivity;

    let newStatus = session.status;

    if (timeSinceActivity > ENDED_THRESHOLD_MS) {
      newStatus = 'idle'; // Mark as idle instead of ended - ended requires explicit endedAt timestamp
    } else if (timeSinceActivity > IDLE_THRESHOLD_MS) {
      newStatus = 'idle';
    }

    if (newStatus !== session.status) {
      session.status = newStatus;
      
      if (newStatus === 'idle' && timeSinceActivity > ENDED_THRESHOLD_MS) {
        // Set end metadata for sessions that timed out
        const nowIso = new Date().toISOString();
        const startTime = new Date(session.startedAt).getTime();
        session.endedAt = nowIso;
        session.endReason = 'timeout'; // Ended due to inactivity
        session.durationMs = now - startTime;
        session.lastActivityAt = nowIso;
        
        sendToMain('session:ended', session);
      } else {
        sendToMain('session:updated', session);
      }
    }
  }
}

// ============================================
// DIRECTORY SCANNING
// ============================================

async function scanDirectory(
  agentType: AgentType,
  dirPath: string,
  pattern: string,
  depth = 0
): Promise<void> {
  if (depth > MAX_SCAN_DEPTH) return;

  try {
    const entries = await readdir(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = join(dirPath, entry.name);

      if (entry.isDirectory()) {
        // Skip node_modules and hidden directories
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        await scanDirectory(agentType, fullPath, pattern, depth + 1);
      } else if (entry.isFile() && matchesPattern(fullPath, pattern)) {
        if (!knownFiles.has(fullPath)) {
          knownFiles.set(fullPath, agentType);
          await processFile(agentType, fullPath, true);
        } else {
          await processFile(agentType, fullPath, false);
        }
      }
    }
  } catch {
    // Directory might not exist
  }
}

function watchDirectory(agentType: AgentType, dirPath: string, pattern: string): void {
  if (dirWatchers.has(dirPath)) return;

  try {
    const watcher = fs.watch(dirPath, { recursive: true }, (eventType, filename) => {
      void (async () => {
      if (!filename) return;

      const fullPath = join(dirPath, filename);
      if (!matchesPattern(fullPath, pattern)) return;

      const isNew = !knownFiles.has(fullPath);
      if (isNew) {
        knownFiles.set(fullPath, agentType);
      }

      await processFile(agentType, fullPath, isNew);
      })();
    });

    dirWatchers.set(dirPath, watcher);
  } catch {
    // Directory might not exist
  }
}

async function startWatching(): Promise<void> {
  // Initial scan of all agent directories
  for (const [agentType, config] of Object.entries(AGENT_WATCH_CONFIGS)) {
    await scanDirectory(agentType as AgentType, config.basePath, config.pattern);
    watchDirectory(agentType as AgentType, config.basePath, config.pattern);
  }

  // Periodic rescan for new files
  scanInterval = setInterval(() => {
    void (async () => {
    for (const [agentType, config] of Object.entries(AGENT_WATCH_CONFIGS)) {
      await scanDirectory(agentType as AgentType, config.basePath, config.pattern);
    }
    })();
  }, SCAN_INTERVAL_MS);

  // Periodic status check
  statusCheckInterval = setInterval(() => {
    checkSessionStatuses();
  }, STATUS_CHECK_INTERVAL_MS);
}

function stopWatching(): void {
  if (scanInterval) {
    clearInterval(scanInterval);
    scanInterval = null;
  }

  if (statusCheckInterval) {
    clearInterval(statusCheckInterval);
    statusCheckInterval = null;
  }

  for (const watcher of dirWatchers.values()) {
    watcher.close();
  }
  dirWatchers.clear();
}

// ============================================
// MESSAGE HANDLING
// ============================================

function handleMessage(message: IncomingMessage): void {
  switch (message.type) {
    case 'start':
      void startWatching();
      break;

    case 'stop':
      stopWatching();
      break;

    case 'connect-repo': {
      const { absolutePath, spaceId } = message.payload;
      repos.set(absolutePath, { path: absolutePath, spaceId });
      
      // Update existing sessions that match this repo
      for (const session of sessions.values()) {
        if (!session.spaceId && isRepoConnected(session.projectPath)) {
          session.spaceId = getSpaceForRepo(session.projectPath);
          if (session.spaceId) {
            sendToMain('session:updated', session);
          }
        }
      }
      break;
    }

    case 'disconnect-repo': {
      const { absolutePath } = message.payload;
      repos.delete(absolutePath);
      break;
    }

    case 'register-pending-tab': {
      const { tabId, spaceId, repoPath, launchedAt } = message.payload;
      pendingAgentTabs.set(tabId, { tabId, spaceId, repoPath, launchedAt });
      
      // Clean up old pending tabs (older than 2 minutes)
      const now = Date.now();
      for (const [id, pending] of pendingAgentTabs) {
        if (now - pending.launchedAt > 120000) {
          pendingAgentTabs.delete(id);
        }
      }
      break;
    }

    case 'get-sessions': {
      const allSessions = Array.from(sessions.values());
      sendToMain('sessions', allSessions);
      break;
    }

    case 'get-activities': {
      const { sessionId } = (message as { type: 'get-activities'; payload: { sessionId: string } }).payload;
      const activities = sessionActivities.get(sessionId) || [];
      sendToMain('activities', { sessionId, activities });
      break;
    }
  }
}

// ============================================
// WORKER ENTRY POINT
// ============================================

process.parentPort?.on('message', (event) => {
  handleMessage(event.data as IncomingMessage);
});

// Signal ready
sendToMain('ready');
