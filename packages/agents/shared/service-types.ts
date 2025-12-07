/**
 * Agent Module Service Types
 *
 * Service interfaces for agent functionality.
 * These are consumed by routes.ts and registered with mainServiceRegistry.
 */

export interface AgentSession {
  id: string;
  agentType: string;
  source: string;
  projectPath: string;
  projectName?: string;
  spaceId?: string;
  terminalTabId?: string;
  status: string;
  createdAt: string;
  startedAt: string;
  lastActivityAt: string;
  endedAt?: string;
  endReason?: string;
  launchMode?: string;
  processId?: number;
  lastAction?: string;
  costUSD?: number;
  tokenUsage?: { input: number; output: number };
  durationMs?: number;
  messageCount?: number;
  toolUseCount?: number;
}

export interface AgentStats {
  totalSessions: number;
  activeSessions: number;
  totalCost: number;
}

export interface AgentPtyStartOptions {
  sessionId: string;
  workDir: string;
  prompt?: string;
  permissionMode?: string;
  agentType?: string;
  window: unknown;
  cols?: number;
  rows?: number;
}

/**
 * Agent monitor service interface
 */
export interface AgentMonitorService {
  getSessions: () => AgentSession[];
  getActiveSessions: () => AgentSession[];
  getEndedSessions: () => AgentSession[];
  getSession: (id: string) => AgentSession | null;
  getStats: () => AgentStats;
  createSession: (session: Partial<AgentSession>) => void;
  endSession: (id: string, reason: string) => void;
  pauseSession: (id: string) => void;
  resumeSession: (id: string) => void;
  deleteSession: (id: string) => boolean;
}

/**
 * Agent PTY service interface
 */
export interface AgentPtyService {
  startSession: (options: AgentPtyStartOptions) => Promise<void>;
  stopSession: (sessionId: string) => void;
  isSessionActive: (sessionId: string) => boolean;
  resize: (sessionId: string, cols: number, rows: number) => void;
  write: (sessionId: string, data: string) => void;
}
