/**
 * Browser Module Types
 */

/**
 * Props for the Browser tab view.
 * Component gets tab from workspace store via tabId.
 */
export interface BrowserTabProps {
  spaceId: string;
  tabId?: string;
}

