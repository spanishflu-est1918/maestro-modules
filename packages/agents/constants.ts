/**
 * Agent Constants
 *
 * Shared definitions for agent types, names, and UI config.
 */

import type { AgentType } from './shared/types';

/**
 * Agent display configuration
 */
export interface AgentConfig {
  type: AgentType;
  label: string;
  emoji: string;
  /** Can be launched by user (vs only detected) */
  launchable: boolean;
}

/**
 * All known agent types with their display info
 */
export const AGENTS: Record<AgentType, AgentConfig> = {
  'claude-code': {
    type: 'claude-code',
    label: 'Claude Code',
    emoji: '🤖',
    launchable: true,
  },
  codex: {
    type: 'codex',
    label: 'Codex CLI',
    emoji: '💻',
    launchable: true,
  },
  gemini: {
    type: 'gemini',
    label: 'Gemini CLI',
    emoji: '✨',
    launchable: true,
  },
  cursor: {
    type: 'cursor',
    label: 'Cursor',
    emoji: '📝',
    launchable: false, // Detected only, not launched
  },
};

/**
 * Get agent display name
 */
export function getAgentLabel(agentType: string): string {
  return AGENTS[agentType as AgentType]?.label || agentType;
}

/**
 * Get agent emoji
 */
export function getAgentEmoji(agentType: string): string {
  return AGENTS[agentType as AgentType]?.emoji || '🤖';
}

/**
 * Get launchable agents (for dropdowns)
 */
export function getLaunchableAgents(): AgentConfig[] {
  return Object.values(AGENTS).filter((a) => a.launchable);
}


