/**
 * Agent WebSocket Protocol Types
 *
 * Types for agent-related WebSocket messages sent via wsManager.broadcast()
 */

export interface AgentInfo {
  id: string;
  type: 'claude-code' | 'codex' | 'gemini' | 'cursor';
  status: 'active' | 'idle' | 'needs_input' | 'ended';
  projectPath: string;
  projectName: string;
  spaceId?: string;
  spaceName?: string;
  terminalId?: string;
  launchMode: 'local' | 'mobile';
  startedAt: string;
  lastActivityAt: string;
}

export interface AgentActivity {
  sessionId: string;
  type: 'assistant' | 'user' | 'tool_use' | 'tool_result' | 'error';
  timestamp: string;
  content?: string;
  toolName?: string;
}

// Agent WebSocket message types
export type AgentServerMessage =
  | { type: 'agent:created'; payload: AgentInfo }
  | { type: 'agent:updated'; payload: AgentInfo }
  | { type: 'agent:ended'; payload: { id: string } }
  | { type: 'agent:activity'; payload: AgentActivity };
