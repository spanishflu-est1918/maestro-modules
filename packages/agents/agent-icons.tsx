// Agent Type Icons and Colors

import type { AgentType } from './shared/types';

// Colors for each agent type (Cursor uses teal/cyan brand color)
export const AGENT_TYPE_COLORS: Record<AgentType, string> = {
  'claude-code': 'text-orange-400',
  codex: 'text-blue-400',
  gemini: 'text-purple-400',
  cursor: 'text-teal-400',
};

// Simple icon component for agent types
interface AgentTypeIconProps {
  agentType: AgentType;
  className?: string;
}

export function AgentTypeIcon({ agentType, className = '' }: AgentTypeIconProps) {
  // Simple emoji-based icons for now
  const icons: Record<AgentType, string> = {
    'claude-code': '🤖',
    codex: '💻',
    gemini: '✨',
    cursor: '🖱️',
  };

  return <span className={className}>{icons[agentType]}</span>;
}

