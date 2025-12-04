/**
 * Linear Integration Module
 * Connects Linear projects to Maestro Spaces
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { z } from 'zod';
import { linearActions, linearSelectors, getLinearStore } from './store';
import { LinearApiClient } from './api/client';
import { initiateAuth, handleAuthCallback, refreshTokenIfNeeded, disconnectSpace } from './api/oauth';
import type { LinearIssue } from './types';

export default class LinearModule extends MaestroModule {
  private authCallbackHandler?: (event: CustomEvent) => void;

  async onload() {
    console.debug('[LinearModule] Loading...');

    // Hydrate tokens from secure store on startup
    await this.hydrateTokens();

    // Register deep link handler for OAuth callback
    this.registerAuthCallback();

    // Register space widget (embedded issue list)
    this.registerSpaceWidget({
      id: 'linear-issues',
      label: 'Linear',
      icon: 'ListTodo', // Will use Linear icon if available
      component: () => import('./components/LinearWidget').then(m => m.LinearWidget),
      section: 'body',
      collapsible: true,
      order: 15,

      // Only show if space has Linear connection
      shouldRender: (spaceId: string) => linearSelectors.isConnected(spaceId),
    });

    // Register commands
    this.addCommand({
      id: 'linear-connect',
      name: 'Linear: Connect Project',
      callback: async () => {
        const activeSpace = this.app.workspace.activeSpace;
        if (!activeSpace) {
          this.app.notify.toast('No active space', 'error');
          return;
        }
        await this.connectSpace(activeSpace.id);
      },
    });

    this.addCommand({
      id: 'linear-disconnect',
      name: 'Linear: Disconnect Project',
      callback: async () => {
        const activeSpace = this.app.workspace.activeSpace;
        if (!activeSpace) return;
        await this.disconnectSpace(activeSpace.id);
      },
    });

    this.addCommand({
      id: 'linear-refresh',
      name: 'Linear: Refresh Issues',
      callback: async () => {
        const activeSpace = this.app.workspace.activeSpace;
        if (!activeSpace) return;
        await this.refreshIssues(activeSpace.id);
      },
    });

    this.addCommand({
      id: 'linear-create-issue',
      name: 'Linear: Create Issue',
      callback: async () => {
        const activeSpace = this.app.workspace.activeSpace;
        if (!activeSpace) return;
        await this.quickCreateIssue(activeSpace.id);
      },
    });

    // Register MCP tools
    this.registerMcpTools();

    console.debug('[LinearModule] Loaded');
  }

  onunload() {
    // Clean up auth callback handler
    if (this.authCallbackHandler) {
      window.removeEventListener('linear-auth-callback', this.authCallbackHandler as EventListener);
    }

    console.debug('[LinearModule] Unloaded');
  }

  /**
   * Hydrate OAuth tokens from secure store on startup
   */
  private async hydrateTokens() {
    if (!window.secureStore?.getLinearToken) return;

    const store = getLinearStore();
    const spaceIds = Object.keys(store.connections);

    for (const spaceId of spaceIds) {
      try {
        const refreshToken = await window.secureStore.getLinearToken(spaceId);
        if (refreshToken) {
          const connection = store.connections[spaceId];
          if (connection) {
            connection.refreshToken = refreshToken;
          }
        }
      } catch (error) {
        console.error(`[LinearModule] Failed to hydrate token for space ${spaceId}:`, error);
      }
    }
  }

  /**
   * Register deep link handler for OAuth callback
   */
  private registerAuthCallback() {
    this.authCallbackHandler = async (event: CustomEvent) => {
      const { code, state } = event.detail;
      try {
        const spaceId = await handleAuthCallback(code, state);
        if (spaceId) {
          this.app.notify.toast('Linear connected! Please select a project.', 'success');
          // Open project selection flow
          linearActions.openConnectionFlow(spaceId);
        }
      } catch (error) {
        console.error('[LinearModule] Auth callback failed:', error);
        this.app.notify.toast('Failed to connect Linear', 'error');
      }
    };

    window.addEventListener('linear-auth-callback', this.authCallbackHandler as EventListener);
  }

  /**
   * Connect a space to Linear (initiate OAuth flow)
   */
  async connectSpace(spaceId: string): Promise<void> {
    try {
      await initiateAuth(spaceId);
    } catch (error) {
      console.error('[LinearModule] Failed to initiate auth:', error);
      this.app.notify.toast('Failed to start Linear connection', 'error');
    }
  }

  /**
   * Disconnect a space from Linear
   */
  async disconnectSpace(spaceId: string): Promise<void> {
    try {
      await disconnectSpace(spaceId);
      this.app.notify.toast('Linear disconnected', 'success');
    } catch (error) {
      console.error('[LinearModule] Failed to disconnect:', error);
      this.app.notify.toast('Failed to disconnect Linear', 'error');
    }
  }

  /**
   * Refresh issues for a space
   */
  async refreshIssues(spaceId: string): Promise<void> {
    const connection = linearSelectors.getConnection(spaceId);
    if (!connection) {
      this.app.notify.toast('No Linear connection for this space', 'error');
      return;
    }

    linearActions.setSyncing(spaceId, true);
    linearActions.setError(spaceId, null);

    try {
      // Refresh token if needed
      await refreshTokenIfNeeded(spaceId);

      // Fetch issues
      const client = new LinearApiClient(connection.accessToken);
      const issues = await client.getAllProjectIssues(connection.projectId);

      // Fetch workflow states if not cached
      const teamStates = linearSelectors.getStates(connection.teamId);
      if (teamStates.length === 0) {
        const states = await client.getTeamStates(connection.teamId);
        linearActions.setStates(connection.teamId, states);
      }

      // Update store
      linearActions.setIssues(spaceId, issues);

      this.app.notify.toast(`Synced ${issues.length} issues`, 'success');
    } catch (error) {
      console.error('[LinearModule] Failed to refresh issues:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      linearActions.setError(spaceId, message);
      this.app.notify.toast('Failed to sync Linear issues', 'error');
    } finally {
      linearActions.setSyncing(spaceId, false);
    }
  }

  /**
   * Quick create an issue
   */
  async quickCreateIssue(spaceId: string, title?: string): Promise<LinearIssue | null> {
    const connection = linearSelectors.getConnection(spaceId);
    if (!connection) {
      this.app.notify.toast('No Linear connection for this space', 'error');
      return null;
    }

    if (!title) {
      // This would trigger a UI prompt - for now just return
      // The UI component will handle the input
      return null;
    }

    try {
      await refreshTokenIfNeeded(spaceId);

      const client = new LinearApiClient(connection.accessToken);
      const issue = await client.createIssue(connection.teamId, connection.projectId, title);

      // Add to store (optimistic)
      linearActions.addIssue(spaceId, issue);

      this.app.notify.toast(`Created issue ${issue.identifier}`, 'success');
      return issue;
    } catch (error) {
      console.error('[LinearModule] Failed to create issue:', error);
      this.app.notify.toast('Failed to create issue', 'error');
      return null;
    }
  }

  /**
   * Update an issue (optimistic with rollback on error)
   */
  async updateIssue(spaceId: string, issueId: string, updates: Partial<LinearIssue>): Promise<boolean> {
    const connection = linearSelectors.getConnection(spaceId);
    if (!connection) return false;

    // Get original issue for rollback
    const issues = linearSelectors.getIssues(spaceId);
    const originalIssue = issues.find(i => i.id === issueId);
    if (!originalIssue) return false;

    // Optimistic update
    linearActions.updateIssue(spaceId, issueId, updates);

    try {
      await refreshTokenIfNeeded(spaceId);
      const client = new LinearApiClient(connection.accessToken);

      // Apply updates to API
      if (updates.state) {
        await client.updateIssueState(issueId, updates.state.id);
      }
      if (updates.title) {
        await client.updateIssueTitle(issueId, updates.title);
      }
      if (updates.priority !== undefined) {
        await client.updateIssuePriority(issueId, updates.priority);
      }
      if (updates.assignee !== undefined) {
        await client.updateIssueAssignee(issueId, updates.assignee?.id || null);
      }

      return true;
    } catch (error) {
      console.error('[LinearModule] Failed to update issue:', error);

      // Rollback optimistic update
      linearActions.updateIssue(spaceId, issueId, originalIssue);

      this.app.notify.toast('Failed to update issue', 'error');
      return false;
    }
  }

  /**
   * Register MCP tools for AI interaction
   */
  private registerMcpTools() {
    // List issues
    this.registerMcpTool({
      name: 'maestro_linear_list_issues',
      description: 'List Linear issues for a space',
      inputSchema: z.object({
        spaceId: z.string().describe('The space ID'),
        filter: z.object({
          status: z.array(z.string()).optional().describe('Filter by status names'),
          priority: z.array(z.number()).optional().describe('Filter by priority (0-4)'),
          assignee: z.string().optional().describe('Filter by assignee name'),
        }).optional(),
      }),
      handler: async (args) => {
        const issues = linearSelectors.getIssues(args.spaceId);

        let filtered = issues;
        if (args.filter) {
          if (args.filter.status) {
            filtered = filtered.filter(i => args.filter!.status!.includes(i.state.name));
          }
          if (args.filter.priority) {
            filtered = filtered.filter(i => args.filter!.priority!.includes(i.priority));
          }
          if (args.filter.assignee) {
            filtered = filtered.filter(i => i.assignee?.name === args.filter!.assignee);
          }
        }

        return {
          content: [{
            type: 'text',
            text: JSON.stringify(filtered, null, 2),
          }],
        };
      },
    });

    // Get issue details
    this.registerMcpTool({
      name: 'maestro_linear_get_issue',
      description: 'Get details of a specific Linear issue',
      inputSchema: z.object({
        spaceId: z.string().describe('The space ID'),
        issueId: z.string().describe('The issue ID or identifier (e.g., MAE-123)'),
      }),
      handler: async (args) => {
        const issues = linearSelectors.getIssues(args.spaceId);
        const issue = issues.find(i => i.id === args.issueId || i.identifier === args.issueId);

        if (!issue) {
          return {
            content: [{
              type: 'text',
              text: `Issue not found: ${args.issueId}`,
            }],
            isError: true,
          };
        }

        return {
          content: [{
            type: 'text',
            text: JSON.stringify(issue, null, 2),
          }],
        };
      },
    });

    // Create issue
    this.registerMcpTool({
      name: 'maestro_linear_create_issue',
      description: 'Create a new Linear issue in the connected project',
      inputSchema: z.object({
        spaceId: z.string().describe('The space ID'),
        title: z.string().describe('The issue title'),
      }),
      handler: async (args) => {
        const issue = await this.quickCreateIssue(args.spaceId, args.title);

        if (!issue) {
          return {
            content: [{
              type: 'text',
              text: 'Failed to create issue',
            }],
            isError: true,
          };
        }

        return {
          content: [{
            type: 'text',
            text: `Created issue ${issue.identifier}: ${issue.title}`,
          }],
        };
      },
    });

    // Update issue
    this.registerMcpTool({
      name: 'maestro_linear_update_issue',
      description: 'Update a Linear issue',
      inputSchema: z.object({
        spaceId: z.string().describe('The space ID'),
        issueId: z.string().describe('The issue ID'),
        updates: z.object({
          title: z.string().optional().describe('New title'),
          stateId: z.string().optional().describe('New state ID'),
          priority: z.number().min(0).max(4).optional().describe('New priority (0-4)'),
          assigneeId: z.string().optional().describe('New assignee ID'),
        }),
      }),
      handler: async (args) => {
        const issues = linearSelectors.getIssues(args.spaceId);
        const issue = issues.find(i => i.id === args.issueId);

        if (!issue) {
          return {
            content: [{
              type: 'text',
              text: `Issue not found: ${args.issueId}`,
            }],
            isError: true,
          };
        }

        const updates: Partial<LinearIssue> = {};
        if (args.updates.title) updates.title = args.updates.title;
        if (args.updates.priority !== undefined) updates.priority = args.updates.priority;
        if (args.updates.stateId) {
          // Get state details from cached states
          const connection = linearSelectors.getConnection(args.spaceId);
          const states = connection ? linearSelectors.getStates(connection.teamId) : [];
          const state = states.find(s => s.id === args.updates.stateId);
          if (state) {
            updates.state = state;
          }
        }
        if (args.updates.assigneeId !== undefined) {
          // Set assignee by ID (null to unassign)
          updates.assignee = args.updates.assigneeId ? { id: args.updates.assigneeId, name: '' } : undefined;
        }

        const success = await this.updateIssue(args.spaceId, args.issueId, updates);

        if (!success) {
          return {
            content: [{
              type: 'text',
              text: 'Failed to update issue',
            }],
            isError: true,
          };
        }

        return {
          content: [{
            type: 'text',
            text: `Updated issue ${issue.identifier}`,
          }],
        };
      },
    });

    // Refresh issues
    this.registerMcpTool({
      name: 'maestro_linear_refresh',
      description: 'Refresh Linear issues from API',
      inputSchema: z.object({
        spaceId: z.string().describe('The space ID'),
      }),
      handler: async (args) => {
        await this.refreshIssues(args.spaceId);

        return {
          content: [{
            type: 'text',
            text: 'Issues refreshed',
          }],
        };
      },
    });

    // Get connection status
    this.registerMcpTool({
      name: 'maestro_linear_status',
      description: 'Get Linear connection status for a space',
      inputSchema: z.object({
        spaceId: z.string().describe('The space ID'),
      }),
      handler: async (args) => {
        const connection = linearSelectors.getConnection(args.spaceId);
        const isConnected = linearSelectors.isConnected(args.spaceId);

        if (!isConnected) {
          return {
            content: [{
              type: 'text',
              text: 'No Linear connection for this space',
            }],
          };
        }

        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              connected: true,
              workspace: connection!.workspaceName,
              team: connection!.teamKey,
              project: connection!.projectName,
              lastSync: new Date(connection!.lastSyncAt).toISOString(),
            }, null, 2),
          }],
        };
      },
    });
  }
}
