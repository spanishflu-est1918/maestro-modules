/**
 * Linear Integration Module Types
 * Based on Linear Integration Module Spec
 */

export interface LinearConnection {
  spaceId: string;

  // Auth
  accessToken: string;
  tokenExpiresAt: number;
  refreshToken?: string;

  // Connected project
  workspaceId: string;
  workspaceName: string;
  teamId: string;
  teamKey: string; // e.g., "MAE"
  projectId: string;
  projectName: string;
  projectSlug: string;

  // View settings
  viewSettings: LinearViewSettings;

  // Metadata
  connectedAt: number;
  lastSyncAt: number;
}

export interface LinearViewSettings {
  groupBy: 'status' | 'priority' | 'assignee' | 'cycle';
  showCompleted: boolean;
  myIssuesOnly: boolean;
  filters: LinearFilter[];
}

export interface LinearFilter {
  field: 'status' | 'priority' | 'assignee' | 'label' | 'cycle';
  operator: 'is' | 'isNot' | 'includes';
  value: string | string[];
}

export interface LinearIssue {
  id: string;
  identifier: string; // "MAE-123"
  title: string;
  description?: string;

  // Status
  state: {
    id: string;
    name: string; // "In Progress"
    type: 'backlog' | 'unstarted' | 'started' | 'completed' | 'canceled';
    color: string;
  };

  // Priority (0 = none, 1 = urgent, 2 = high, 3 = medium, 4 = low)
  priority: number;
  priorityLabel: string;

  // Assignee
  assignee?: {
    id: string;
    name: string;
    avatarUrl?: string;
  };

  // Optional fields
  labels: Array<{ id: string; name: string; color: string }>;
  cycle?: { id: string; name: string; number: number };
  dueDate?: string;
  estimate?: number;
  createdAt: string;
  updatedAt: string;

  // URLs
  url: string; // Web URL
  appUrl: string; // linear:// deep link
}

export interface LinearState {
  id: string;
  name: string;
  type: 'backlog' | 'unstarted' | 'started' | 'completed' | 'canceled';
  color: string;
  position: number; // For ordering
}

export interface LinearWorkspace {
  id: string;
  name: string;
  urlKey: string;
}

export interface LinearTeam {
  id: string;
  key: string; // e.g., "MAE"
  name: string;
}

export interface LinearProject {
  id: string;
  name: string;
  slugId: string;
}

export interface LinearModuleStore {
  // Connections indexed by spaceId
  connections: Record<string, LinearConnection>;

  // Cached issues indexed by spaceId
  issuesBySpace: Record<string, LinearIssue[]>;

  // Workflow states per team (for dropdowns)
  statesByTeam: Record<string, LinearState[]>;

  // Loading states (not persisted)
  loading: Record<string, boolean>;
  syncing: Record<string, boolean>;

  // Errors (not persisted)
  errors: Record<string, string | null>;

  // UI state (not persisted)
  expandedIssues: Record<string, boolean>;
  isConnectionFlowOpen: boolean;
  connectionFlowSpaceId: string | null;
}

// OAuth configuration
export interface LinearOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scopes: string[];
}

// API responses
export interface LinearTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
}

export interface LinearApiError {
  message: string;
  extensions?: {
    code?: string;
    type?: string;
  };
}
