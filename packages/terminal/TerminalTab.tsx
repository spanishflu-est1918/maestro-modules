/**
 * Terminal Tab View
 *
 * Full terminal panel that can be opened in floating windows.
 * Supports both regular terminals (spawns new shell) and agent terminals
 * (connects to existing PTY session).
 */

import { useCallback } from 'react';
import { TerminalPanel } from '@/components/Terminal/TerminalPanel';
import { AgentTerminal } from '@/components/Terminal/AgentTerminal';
import { useWorkspaceStore, workspaceActions } from '@/stores/workspace.store';
import { useSpacesStore } from '@/stores/spaces.store';
import type { TerminalState } from '@/components/Terminal/terminal.utils';
import type { TerminalTabProps } from './types';

export function TerminalTab({ spaceId, tabId }: TerminalTabProps) {
  // Get the tab from workspace store to access terminalState
  const { tabs } = useWorkspaceStore();
  const { spaces } = useSpacesStore();
  const tab = tabs.find((t) => t.id === tabId);

  // Get the space's connected repo path for default cwd
  const space = spaces.find((s) => s.id === spaceId);
  const repoPath = space?.connectedRepo?.path;

  // Save terminal state changes back to workspace store
  const handleStateChange = useCallback(
    (state: TerminalState) => {
      if (tabId) {
        workspaceActions.updateTabTerminalState(tabId, state);
      }
    },
    [tabId]
  );

  if (!tab) {
    return (
      <div className="h-full w-full flex items-center justify-center text-muted-foreground">
        <p>Terminal not found</p>
      </div>
    );
  }

  const terminalState = tab.terminalState;

  // Agent terminals connect to an existing PTY session
  if (terminalState?.isAgentTerminal) {
    return (
      <div className="h-full w-full">
        <AgentTerminal sessionId={tab.id} />
      </div>
    );
  }

  // Regular terminals spawn a new shell
  // Priority: saved workingDir > space's connected repo > default
  const cwd = terminalState?.workingDir || repoPath || undefined;

  return (
    <div className="h-full w-full">
      <TerminalPanel
        segmentId={tab.id}
        cwd={cwd}
        initialCommand={terminalState?.initialCommand}
        initialState={terminalState}
        onStateChange={handleStateChange}
      />
    </div>
  );
}
