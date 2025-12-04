/**
 * Linear GraphQL API Client
 * Handles queries and mutations to Linear's GraphQL API
 */

import type {
  LinearIssue,
  LinearState,
  LinearWorkspace,
  LinearTeam,
  LinearProject,
  LinearApiError,
} from '../types';

const LINEAR_API_URL = 'https://api.linear.app/graphql';

export class LinearApiClient {
  constructor(private accessToken: string) {}

  private async query<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const response = await fetch(LINEAR_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({ query, variables }),
    });

    const data = await response.json() as { data?: T; errors?: LinearApiError[] };

    if (data.errors) {
      const error = data.errors[0];
      throw new Error(error.message);
    }

    return data.data as T;
  }

  // Fetch viewer (current user)
  async getViewer() {
    const query = `
      query Viewer {
        viewer {
          id
          name
          email
          avatarUrl
        }
      }
    `;

    const result = await this.query<{ viewer: { id: string; name: string; email: string; avatarUrl?: string } }>(query);
    return result.viewer;
  }

  // Fetch available workspaces (organizations)
  async getWorkspaces(): Promise<LinearWorkspace[]> {
    const query = `
      query Workspaces {
        viewer {
          organization {
            id
            name
            urlKey
          }
        }
      }
    `;

    const result = await this.query<{
      viewer: { organization: { id: string; name: string; urlKey: string } }
    }>(query);

    // Linear has single org per user, so we wrap it in an array
    return [
      {
        id: result.viewer.organization.id,
        name: result.viewer.organization.name,
        urlKey: result.viewer.organization.urlKey,
      },
    ];
  }

  // Fetch teams
  async getTeams(): Promise<LinearTeam[]> {
    const query = `
      query Teams {
        teams {
          nodes {
            id
            key
            name
          }
        }
      }
    `;

    const result = await this.query<{ teams: { nodes: Array<{ id: string; key: string; name: string }> } }>(query);
    return result.teams.nodes;
  }

  // Fetch projects for a team
  async getProjects(teamId: string): Promise<LinearProject[]> {
    const query = `
      query TeamProjects($teamId: String!) {
        team(id: $teamId) {
          projects {
            nodes {
              id
              name
              slugId
            }
          }
        }
      }
    `;

    const result = await this.query<{
      team: { projects: { nodes: Array<{ id: string; name: string; slugId: string }> } }
    }>(query, { teamId });

    return result.team.projects.nodes;
  }

  // Fetch workflow states for a team
  async getTeamStates(teamId: string): Promise<LinearState[]> {
    const query = `
      query TeamStates($teamId: String!) {
        team(id: $teamId) {
          states {
            nodes {
              id
              name
              type
              color
              position
            }
          }
        }
      }
    `;

    const result = await this.query<{
      team: {
        states: {
          nodes: Array<{ id: string; name: string; type: string; color: string; position: number }>
        }
      }
    }>(query, { teamId });

    return result.team.states.nodes.map(state => ({
      ...state,
      type: state.type as LinearState['type'],
    }));
  }

  // Fetch issues for a project
  async getProjectIssues(projectId: string, after?: string): Promise<{ issues: LinearIssue[]; hasNextPage: boolean; endCursor?: string }> {
    const query = `
      query ProjectIssues($projectId: String!, $first: Int, $after: String) {
        project(id: $projectId) {
          issues(first: $first, after: $after, orderBy: updatedAt) {
            nodes {
              id
              identifier
              title
              description
              priority
              priorityLabel
              url
              createdAt
              updatedAt
              dueDate
              estimate
              state {
                id
                name
                type
                color
              }
              assignee {
                id
                name
                avatarUrl
              }
              labels {
                nodes {
                  id
                  name
                  color
                }
              }
              cycle {
                id
                name
                number
              }
            }
            pageInfo {
              hasNextPage
              endCursor
            }
          }
        }
      }
    `;

    const result = await this.query<{
      project: {
        issues: {
          nodes: Array<{
            id: string;
            identifier: string;
            title: string;
            description?: string;
            priority: number;
            priorityLabel: string;
            url: string;
            createdAt: string;
            updatedAt: string;
            dueDate?: string;
            estimate?: number;
            state: { id: string; name: string; type: string; color: string };
            assignee?: { id: string; name: string; avatarUrl?: string };
            labels: { nodes: Array<{ id: string; name: string; color: string }> };
            cycle?: { id: string; name: string; number: number };
          }>;
          pageInfo: { hasNextPage: boolean; endCursor?: string };
        }
      }
    }>(query, { projectId, first: 100, after });

    const issues = result.project.issues.nodes.map(issue => ({
      ...issue,
      labels: issue.labels.nodes,
      state: {
        ...issue.state,
        type: issue.state.type as LinearState['type'],
      },
      appUrl: `linear://issue/${issue.identifier}`,
    }));

    return {
      issues,
      hasNextPage: result.project.issues.pageInfo.hasNextPage,
      endCursor: result.project.issues.pageInfo.endCursor,
    };
  }

  // Fetch all issues for a project (handles pagination)
  async getAllProjectIssues(projectId: string): Promise<LinearIssue[]> {
    const allIssues: LinearIssue[] = [];
    let hasNextPage = true;
    let after: string | undefined;

    while (hasNextPage) {
      const result = await this.getProjectIssues(projectId, after);
      allIssues.push(...result.issues);
      hasNextPage = result.hasNextPage;
      after = result.endCursor;
    }

    return allIssues;
  }

  // Create issue
  async createIssue(teamId: string, projectId: string, title: string): Promise<LinearIssue> {
    const mutation = `
      mutation CreateIssue($teamId: String!, $projectId: String!, $title: String!) {
        issueCreate(input: { teamId: $teamId, projectId: $projectId, title: $title }) {
          success
          issue {
            id
            identifier
            title
            description
            priority
            priorityLabel
            url
            createdAt
            updatedAt
            state {
              id
              name
              type
              color
            }
            assignee {
              id
              name
              avatarUrl
            }
            labels {
              nodes {
                id
                name
                color
              }
            }
          }
        }
      }
    `;

    const result = await this.query<{
      issueCreate: {
        success: boolean;
        issue: {
          id: string;
          identifier: string;
          title: string;
          description?: string;
          priority: number;
          priorityLabel: string;
          url: string;
          createdAt: string;
          updatedAt: string;
          state: { id: string; name: string; type: string; color: string };
          assignee?: { id: string; name: string; avatarUrl?: string };
          labels: { nodes: Array<{ id: string; name: string; color: string }> };
        };
      }
    }>(mutation, { teamId, projectId, title });

    if (!result.issueCreate.success) {
      throw new Error('Failed to create issue');
    }

    const issue = result.issueCreate.issue;
    return {
      ...issue,
      labels: issue.labels.nodes,
      state: {
        ...issue.state,
        type: issue.state.type as LinearState['type'],
      },
      appUrl: `linear://issue/${issue.identifier}`,
    };
  }

  // Update issue status
  async updateIssueState(issueId: string, stateId: string): Promise<LinearIssue['state']> {
    const mutation = `
      mutation UpdateIssueState($issueId: String!, $stateId: String!) {
        issueUpdate(id: $issueId, input: { stateId: $stateId }) {
          success
          issue {
            state {
              id
              name
              type
              color
            }
          }
        }
      }
    `;

    const result = await this.query<{
      issueUpdate: {
        success: boolean;
        issue: { state: { id: string; name: string; type: string; color: string } };
      }
    }>(mutation, { issueId, stateId });

    if (!result.issueUpdate.success) {
      throw new Error('Failed to update issue state');
    }

    return {
      ...result.issueUpdate.issue.state,
      type: result.issueUpdate.issue.state.type as LinearState['type'],
    };
  }

  // Update issue title
  async updateIssueTitle(issueId: string, title: string): Promise<void> {
    const mutation = `
      mutation UpdateIssueTitle($issueId: String!, $title: String!) {
        issueUpdate(id: $issueId, input: { title: $title }) {
          success
        }
      }
    `;

    const result = await this.query<{ issueUpdate: { success: boolean } }>(mutation, { issueId, title });

    if (!result.issueUpdate.success) {
      throw new Error('Failed to update issue title');
    }
  }

  // Update issue priority
  async updateIssuePriority(issueId: string, priority: number): Promise<{ priority: number; priorityLabel: string }> {
    const mutation = `
      mutation UpdateIssuePriority($issueId: String!, $priority: Int!) {
        issueUpdate(id: $issueId, input: { priority: $priority }) {
          success
          issue {
            priority
            priorityLabel
          }
        }
      }
    `;

    const result = await this.query<{
      issueUpdate: { success: boolean; issue: { priority: number; priorityLabel: string } };
    }>(mutation, { issueId, priority });

    if (!result.issueUpdate.success) {
      throw new Error('Failed to update issue priority');
    }

    return result.issueUpdate.issue;
  }

  // Update issue assignee
  async updateIssueAssignee(issueId: string, assigneeId: string | null): Promise<LinearIssue['assignee']> {
    const mutation = `
      mutation UpdateIssueAssignee($issueId: String!, $assigneeId: String) {
        issueUpdate(id: $issueId, input: { assigneeId: $assigneeId }) {
          success
          issue {
            assignee {
              id
              name
              avatarUrl
            }
          }
        }
      }
    `;

    const result = await this.query<{
      issueUpdate: { success: boolean; issue: { assignee?: { id: string; name: string; avatarUrl?: string } } };
    }>(mutation, { issueId, assigneeId });

    if (!result.issueUpdate.success) {
      throw new Error('Failed to update issue assignee');
    }

    return result.issueUpdate.issue.assignee;
  }
}
