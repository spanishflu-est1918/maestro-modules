/**
 * Linear Module Store
 * Uses top-level await to ensure store is ready before app renders
 */

import { useSnapshot } from 'valtio';
import { persistWithHistory } from '@/lib/persist-with-history';
import type {
  LinearConnection,
  LinearIssue,
  LinearModuleStore,
  LinearState,
  LinearViewSettings,
} from './types';

// Initial state with default view settings
const defaultViewSettings: LinearViewSettings = {
  groupBy: 'status',
  showCompleted: false,
  myIssuesOnly: false,
  filters: [],
};

const initialState: LinearModuleStore = {
  connections: {},
  issuesBySpace: {},
  statesByTeam: {},
  loading: {},
  syncing: {},
  errors: {},
  expandedIssues: {},
  isConnectionFlowOpen: false,
  connectionFlowSpaceId: null,
};

// Top-level await - store is ready before app renders
const { history: linearHistory } = await persistWithHistory<LinearModuleStore>(
  initialState,
  'maestro-linear',
  {
    debounceTime: 500,
    // Don't persist UI state or temporary states
    omit: ['loading', 'syncing', 'errors', 'expandedIssues', 'isConnectionFlowOpen', 'connectionFlowSpaceId'],
  }
);

export const getLinearStore = () => linearHistory.value;

export function useLinearStore() {
  const { value } = useSnapshot(linearHistory);
  return value;
}

// Actions for mutating the store
export const linearActions = {
  // Connection management
  setConnection(spaceId: string, connection: Partial<LinearConnection>) {
    const store = getLinearStore();
    store.connections[spaceId] = {
      ...store.connections[spaceId],
      ...connection,
      spaceId,
    } as LinearConnection;
  },

  removeConnection(spaceId: string) {
    const store = getLinearStore();
    delete store.connections[spaceId];
    delete store.issuesBySpace[spaceId];
  },

  updateViewSettings(spaceId: string, settings: Partial<LinearViewSettings>) {
    const store = getLinearStore();
    const conn = store.connections[spaceId];
    if (conn) {
      conn.viewSettings = { ...conn.viewSettings, ...settings };
    }
  },

  // Issue management
  setIssues(spaceId: string, issues: LinearIssue[]) {
    const store = getLinearStore();
    store.issuesBySpace[spaceId] = issues;

    const conn = store.connections[spaceId];
    if (conn) {
      conn.lastSyncAt = Date.now();
    }
  },

  updateIssue(spaceId: string, issueId: string, updates: Partial<LinearIssue>) {
    const store = getLinearStore();
    const issues = store.issuesBySpace[spaceId];
    if (!issues) return;

    const index = issues.findIndex(i => i.id === issueId);
    if (index !== -1) {
      issues[index] = { ...issues[index], ...updates };
    }
  },

  addIssue(spaceId: string, issue: LinearIssue) {
    const store = getLinearStore();
    if (!store.issuesBySpace[spaceId]) {
      store.issuesBySpace[spaceId] = [];
    }
    store.issuesBySpace[spaceId].unshift(issue);
  },

  removeIssue(spaceId: string, issueId: string) {
    const store = getLinearStore();
    const issues = store.issuesBySpace[spaceId];
    if (!issues) return;

    const index = issues.findIndex(i => i.id === issueId);
    if (index !== -1) {
      issues.splice(index, 1);
    }
  },

  // Workflow states
  setStates(teamId: string, states: LinearState[]) {
    const store = getLinearStore();
    store.statesByTeam[teamId] = states.sort((a, b) => a.position - b.position);
  },

  // Loading states
  setLoading(spaceId: string, loading: boolean) {
    const store = getLinearStore();
    store.loading[spaceId] = loading;
  },

  setSyncing(spaceId: string, syncing: boolean) {
    const store = getLinearStore();
    store.syncing[spaceId] = syncing;
  },

  setError(spaceId: string, error: string | null) {
    const store = getLinearStore();
    store.errors[spaceId] = error;
  },

  // UI state
  toggleIssueExpanded(issueId: string) {
    const store = getLinearStore();
    store.expandedIssues[issueId] = !store.expandedIssues[issueId];
  },

  setIssueExpanded(issueId: string, expanded: boolean) {
    const store = getLinearStore();
    store.expandedIssues[issueId] = expanded;
  },

  openConnectionFlow(spaceId: string) {
    const store = getLinearStore();
    store.isConnectionFlowOpen = true;
    store.connectionFlowSpaceId = spaceId;
  },

  closeConnectionFlow() {
    const store = getLinearStore();
    store.isConnectionFlowOpen = false;
    store.connectionFlowSpaceId = null;
  },
};

// Helper selectors
export const linearSelectors = {
  getConnection(spaceId: string): LinearConnection | undefined {
    return getLinearStore().connections[spaceId];
  },

  getIssues(spaceId: string): LinearIssue[] {
    return getLinearStore().issuesBySpace[spaceId] || [];
  },

  getStates(teamId: string): LinearState[] {
    return getLinearStore().statesByTeam[teamId] || [];
  },

  isConnected(spaceId: string): boolean {
    return !!getLinearStore().connections[spaceId];
  },

  isLoading(spaceId: string): boolean {
    return !!getLinearStore().loading[spaceId];
  },

  isSyncing(spaceId: string): boolean {
    return !!getLinearStore().syncing[spaceId];
  },

  getError(spaceId: string): string | null {
    return getLinearStore().errors[spaceId] || null;
  },

  getGroupedIssues(spaceId: string): Map<string, LinearIssue[]> {
    const store = getLinearStore();
    const issues = store.issuesBySpace[spaceId] || [];
    const connection = store.connections[spaceId];
    if (!connection) return new Map();

    const groupBy = connection.viewSettings.groupBy;
    const grouped = new Map<string, LinearIssue[]>();

    for (const issue of issues) {
      let key: string;
      switch (groupBy) {
        case 'status':
          key = issue.state.name;
          break;
        case 'priority':
          key = issue.priorityLabel || 'None';
          break;
        case 'assignee':
          key = issue.assignee?.name || 'Unassigned';
          break;
        case 'cycle':
          key = issue.cycle?.name || 'No Cycle';
          break;
        default:
          key = 'Other';
      }

      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      grouped.get(key)!.push(issue);
    }

    return grouped;
  },
};
