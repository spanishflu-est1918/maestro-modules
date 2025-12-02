/**
 * Agent Empty States
 *
 * Display states for when agent tab has no active session:
 * - No repository connected
 * - Ready to launch (idle)
 */

import { Bot } from 'lucide-react';
import type { AgentConfig } from '../constants';

export function NoRepoState() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 text-muted-foreground">
      <Bot className="w-12 h-12 opacity-50" />
      <div className="text-center">
        <p className="font-medium">No Repository Connected</p>
        <p className="text-sm opacity-70">Connect a repository to this space to launch agents</p>
      </div>
    </div>
  );
}

interface IdleStateProps {
  agentInfo: AgentConfig | undefined;
  repoPath: string;
}

export function IdleState({ agentInfo, repoPath }: IdleStateProps) {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 text-muted-foreground">
      <Bot className="w-16 h-16 opacity-30" />
      <div className="text-center">
        <p className="text-sm">Ready to launch {agentInfo?.label || 'agent'}</p>
        <p className="text-xs opacity-70 mt-1">
          Working directory: {repoPath}
        </p>
      </div>
    </div>
  );
}

