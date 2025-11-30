/**
 * Terminal Module Types
 */

// Re-export from terminal utils
export type { TerminalState } from '@/components/Terminal/terminal.utils';
export type { TerminalTheme } from '@/components/Terminal/XTermWrapper';

/**
 * Props for the Terminal tab view.
 * Component gets terminalState from workspace store via tabId.
 */
export interface TerminalTabProps {
  spaceId: string;
  tabId?: string;
}

