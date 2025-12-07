/**
 * Terminal Module Types
 */

import type { Tab } from '@/types';

// Re-export from terminal utils
export type { TerminalState } from './components/terminal.utils';
export type { TerminalTheme } from './components/XTermWrapper';
import type { TerminalState } from './components/terminal.utils';

/**
 * Props for the Terminal tab view.
 * Component gets terminalState from workspace store via tabId.
 */
export interface TerminalTabProps {
  spaceId: string;
  tabId?: string;
}

/**
 * Helper to get typed terminal state from a tab's moduleState
 */
export function getTerminalState(tab: Tab): TerminalState | undefined {
  return tab.moduleState as TerminalState | undefined;
}

/**
 * Helper to set terminal state on a tab
 */
export function setTerminalState(tab: Tab, state: TerminalState): void {
  tab.moduleState = state as unknown as Record<string, unknown>;
}

