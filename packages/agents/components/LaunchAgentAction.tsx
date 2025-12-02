/**
 * Launch Agent Action
 *
 * Header action button for launching AI agents in a space.
 * Registered as a space action via registerSpaceAction().
 */

import { useCallback, useMemo } from 'react';
import { Bot, ChevronDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { appActions } from '@/stores/workspace.store';
import { windowsActions } from '@/stores/windows.store';
import { useAgentSessionsForSpace } from '../hooks';
import { getLaunchableAgents, type AgentConfig } from '../constants';
import { cn } from '@/lib/utils';
import type { SpaceActionProps } from '@/lib/maestro-sdk';

// Agent launch commands (CLI names)
const AGENT_COMMANDS: Record<string, string> = {
  'claude-code': 'claude',
  codex: 'codex',
  gemini: 'gemini',
};

const LAUNCHABLE_AGENTS = getLaunchableAgents();

export function LaunchAgentAction({ space }: SpaceActionProps) {
  const sessions = useAgentSessionsForSpace(space.id);

  // Check if there are active agents for this space
  const activeCount = useMemo(
    () => sessions.filter((s) => s.status === 'active' || s.status === 'needs_input').length,
    [sessions]
  );

  const hasRepo = Boolean(space.repo?.path);

  const handleLaunchAgent = useCallback(
    (agent: AgentConfig) => (e: React.MouseEvent) => {
      e.stopPropagation();

      const repoPath = space.repo?.path;
      if (!repoPath) {
        console.warn('[LaunchAgentAction] No connected repo for space:', space.id);
        return;
      }

      const command = AGENT_COMMANDS[agent.type] || agent.type;

      // Create a terminal tab with the agent command
      const newTab = appActions.openTab(
        space.id,
        'terminal',
        `${agent.emoji} ${agent.label}`,
        {
          terminalState: {
            buffer: '',
            workingDir: repoPath,
            scrollPosition: 0,
            theme: 'termius-dark',
            cwd: repoPath,
            initialCommand: command,
            isAgentTerminal: true,
          },
        }
      );

      // Register pending tab for Jump to Terminal feature
      window.agentMonitor.registerPendingAgentTab({
        tabId: newTab.id,
        spaceId: space.id,
        repoPath,
      });

      // Open the window
      windowsActions.openWindow(newTab.id, 'floating');
    },
    [space.repo, space.id]
  );

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <button
              onClick={(e) => e.stopPropagation()}
              className={cn(
                'flex items-center gap-0.5 p-1.5 rounded transition-colors hover:bg-accent',
                !hasRepo && 'opacity-50 cursor-not-allowed'
              )}
              disabled={!hasRepo}
            >
              <Bot className="w-3.5 h-3.5 text-muted-foreground" />
              {activeCount > 0 && (
                <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              )}
              <ChevronDown className="w-2.5 h-2.5 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          <p className="text-xs">
            {hasRepo ? 'Launch AI agent' : 'Connect a repo to launch agents'}
          </p>
        </TooltipContent>
      </Tooltip>

      <DropdownMenuContent align="end" className="w-56">
        {LAUNCHABLE_AGENTS.map((agent) => (
          <DropdownMenuItem key={agent.type} onClick={handleLaunchAgent(agent)} className="gap-3">
            <span className="text-lg">{agent.emoji}</span>
            <div className="flex flex-col gap-0.5">
              <span className="font-medium">{agent.label}</span>
              <span className="text-xs text-muted-foreground">Launch {agent.label} agent</span>
            </div>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

