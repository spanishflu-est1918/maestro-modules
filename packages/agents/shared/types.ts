// Agent Module Shared Types
// Types shared between main process, preload, and renderer

// ============================================
// COMMON TYPES
// ============================================

export type AgentType = 'claude-code' | 'codex' | 'gemini' | 'cursor';

export type AgentSource =
  | 'external' // Detected agent not launched by Maestro
  | 'maestro-pty'; // Launched via Maestro's PTY

export type AgentSessionStatus = 'active' | 'idle' | 'ended' | 'needs_input' | 'paused';

/** Launch mode for agent sessions */
export type AgentLaunchMode = 'desktop' | 'mobile' | 'external';

/** How a session ended */
export type AgentEndReason =
  | 'user_stopped' // User sent Ctrl+C / stop command
  | 'user_killed' // User force killed the process
  | 'completed' // Agent finished naturally
  | 'crashed' // Process crashed/errored
  | 'timeout' // Session timed out
  | 'process_exit' // Process exited (unknown reason)
  | 'disconnected'; // Lost connection

export interface AgentSession {
  id: string;
  agentType: AgentType;
  source: AgentSource;
  projectPath: string; // Absolute path to repo
  projectName?: string; // Friendly name (last folder segment)
  cwd: string; // Current working directory (may differ from projectPath)
  filePath: string; // Path to the JSONL file (if applicable)

  // Lifecycle timestamps
  createdAt: string; // ISO timestamp - when session was created
  startedAt: string; // ISO timestamp - when agent actually started
  lastActivityAt: string; // ISO timestamp - last activity
  endedAt?: string; // ISO timestamp - when session ended
  endReason?: AgentEndReason; // Why session ended

  status: AgentSessionStatus;
  processId?: number; // If we can detect it

  /** How this session was launched */
  launchMode: AgentLaunchMode;

  /** Terminal tab ID if launched from Maestro */
  terminalTabId?: string;
  /** Space ID this session belongs to */
  spaceId?: string;

  // Stats
  messageCount: number;
  toolUseCount: number;
  durationMs?: number; // Computed when session ends

  // Cost tracking (if available)
  costUSD?: number;
  tokenUsage?: {
    input: number;
    output: number;
  };

  // Last action summary (for quick display without full parsing)
  lastAction?: string; // e.g., "Reading file.ts", "Editing config.json", "Running npm test"

  // LLM-powered status summary
  lastSummary?: string; // e.g., "Running pytest after fixing auth bug"
  lastSummaryAt?: string; // ISO timestamp of when summary was generated
  summaryStatus?: 'active' | 'waiting' | 'idle' | 'error'; // Inferred from summary
}

// ============================================
// IPC REQUEST/RESPONSE TYPES
// ============================================

export interface GetSessionsForSpaceRequest {
  spaceId: string;
}

// ============================================
// PROCESS DETECTION TYPES
// ============================================

export interface DetectedProcess {
  pid: number;
  name: string;
  cmd: string;
  cwd?: string;
  agentType: AgentType | null;
}

// ============================================
// ACTIVITY TYPES (for AgentConversation display)
// ============================================

/** Base activity with common fields */
interface BaseActivity {
  id: string;
  sessionId: string;
  timestamp: string; // ISO timestamp
}

/** User sent a prompt to the agent */
export interface UserPromptActivity extends BaseActivity {
  type: 'user_prompt';
  content: string;
}

/** Agent's text response */
export interface AssistantMessageActivity extends BaseActivity {
  type: 'assistant_message';
  content: string;
}

/** Agent's thinking/reasoning (extended thinking) */
export interface AssistantThinkingActivity extends BaseActivity {
  type: 'assistant_thinking';
  content: string;
}

/** Agent invoked a tool */
export interface ToolUseActivity extends BaseActivity {
  type: 'tool_use';
  toolName: string;
  toolInput: Record<string, unknown>;
  summary?: string; // Human-readable summary like "Reading file.ts"
}

/** Result from a tool invocation */
export interface ToolResultActivity extends BaseActivity {
  type: 'tool_result';
  toolName: string;
  output: unknown;
  success: boolean;
  error?: string;
}

/** Error occurred during agent execution */
export interface ErrorActivity extends BaseActivity {
  type: 'error';
  errorType: string; // e.g., 'api_error', 'tool_error', 'timeout'
  message: string;
}

/** Session started marker */
export interface SessionStartActivity extends BaseActivity {
  type: 'session_start';
  projectPath: string;
  agentType: AgentType;
}

/** Session ended marker */
export interface SessionEndActivity extends BaseActivity {
  type: 'session_end';
  reason: AgentEndReason;
  duration: number; // Duration in milliseconds
}

/** Union of all activity types */
export type AgentActivity =
  | UserPromptActivity
  | AssistantMessageActivity
  | AssistantThinkingActivity
  | ToolUseActivity
  | ToolResultActivity
  | ErrorActivity
  | SessionStartActivity
  | SessionEndActivity;

// ============================================
// IPC CHANNEL NAMES
// ============================================

export const AGENT_CHANNELS = {
  // Main -> Renderer (events)
  SESSION_CREATED: 'agent:session-created',
  SESSION_UPDATED: 'agent:session-updated',
  SESSION_ENDED: 'agent:session-ended',
  ACTIVITY: 'agent:activity',
  STATUS: 'agent:status',
  PTY_DATA: 'agent:pty-data',

  // Renderer -> Main (requests)
  GET_SESSIONS: 'agent:get-sessions',
  GET_ACTIVE_SESSIONS: 'agent:get-active-sessions',
  GET_SESSIONS_FOR_SPACE: 'agent:get-sessions-for-space',
  GET_SESSION: 'agent:get-session',
  GET_STATS: 'agent:get-stats',
  REGISTER_PENDING_TAB: 'agent:register-pending-tab',
  GET_ACTIVITIES: 'agent:get-activities',

  // PTY control
  START: 'agent:start',
  STOP: 'agent:stop',
  IS_ACTIVE: 'agent:is-active',
  PTY_RESIZE: 'agent:pty-resize',
  PTY_WRITE: 'agent:pty-write',
  MERGE_WORKTREE: 'agent:merge-worktree',

  // Status summary
  SUMMARY_UPDATED: 'agent:summary-updated',
  REQUEST_SUMMARY: 'agent:request-summary',
} as const;

// ============================================
// PTY/START OPTIONS
// ============================================

export type PermissionMode = 'acceptEdits' | 'askUser' | 'planOnly';

export interface AgentStartOptions {
  sessionId: string;
  workDir: string;
  prompt: string;
  permissionMode: PermissionMode;
  agentType?: AgentType;
  useWorktree?: boolean;
}

export interface AgentStartResult {
  success: boolean;
  error?: string;
  worktreePath?: string;
}

export interface AgentStatusEvent {
  sessionId: string;
  status: string;
  error?: string;
}

export interface AgentPtyDataEvent {
  sessionId: string;
  data: string;
}

// ============================================
// API RESPONSE TYPES
// Types returned by the agents API routes
// ============================================

/** Agent info returned by API routes */
export interface AgentInfo {
  id: string;
  type: AgentType;
  status: AgentSessionStatus;
  projectPath: string;
  projectName: string;
  spaceId?: string;
  terminalId?: string;
  launchMode: AgentLaunchMode;
  createdAt: string;
  startedAt: string;
  lastActivityAt: string;
  endedAt?: string;
  endReason?: AgentEndReason;
  stats?: {
    cost?: number;
    inputTokens?: number;
    outputTokens?: number;
    duration?: number;
  };
  processId?: number;
  lastAction?: string;
}
