/**
 * Agents Module
 *
 * Provides AI agent integration with:
 * - Tab: Agent conversation/terminal view
 * - SpaceWidget: Agent sidebar showing active sessions
 * - SpaceAction: Launch agent dropdown in header
 * - Commands: Launch agent, jump to agent terminal
 * - MCP Tools: list_agent_sessions, get_agent_session, get_agents_for_space, get_agent_activity
 */

import { z } from 'zod';
import { MaestroModule } from '@/lib/maestro-sdk';
import { AgentTab } from './components/AgentTab';
import { LaunchAgentAction } from './components/LaunchAgentAction';
import { AgentSpaceWidget } from './widgets/AgentSpaceWidget';
import { AgentStatusRow } from './components/AgentStatusRow';
import { getAgentLabel, getLaunchableAgents } from './constants';
import { agentStoreActions, getActiveSessions, getSessionById, getSessionsForSpace } from './store';
import { createAgentService, type AgentService } from './service';
import type { AgentType } from './shared/types';
import { mcpSuccess } from '@/lib/mcp/types';

export default class AgentsModule extends MaestroModule {
  static dependencies = ['terminal'];
  private unsubscribers: (() => void)[] = [];
  private agentService: AgentService | null = null;

  async onload() {
    console.debug('[AgentsModule] Loading...');

    // Register the agents service for other modules to consume
    this.agentService = createAgentService();
    this.app.services.register('agents', this.agentService);

    // Store is initialized via top-level await in store.ts

    // Register the agent tab (terminal + conversation view)
    this.registerTab({
      id: 'agent',
      name: 'Agent',
      icon: 'Bot',
      component: AgentTab,
      renderHint: 'agent',
    });

    // Register the space widget (agent sidebar)
    this.registerSpaceWidget({
      id: 'agents-widget',
      component: AgentSpaceWidget,
      section: 'body',
      order: 5, // Before tasks
    });

    // Register agent status row (footer widget showing repo + agents)
    this.registerSpaceWidget({
      id: 'agents-status',
      component: AgentStatusRow,
      section: 'footer',
      order: 1,
    });

    // Register space action (launch agent dropdown in header)
    this.registerSpaceAction({
      id: 'launch-agent',
      component: LaunchAgentAction,
      position: 'right',
      order: 20,
    });

    // Register launch commands for each launchable agent
    const launchableAgents = getLaunchableAgents();
    launchableAgents.forEach((agent, index) => {
      this.addCommand({
        id: `launch-${agent.type}`,
        name: `Launch ${agent.label}`,
        // First agent gets the shortcut
        shortcut: index === 0 ? 'Cmd+Shift+G' : undefined,
        callback: () => this.launchAgent(agent.type),
      });
    });

    // Initialize agent monitoring for current spaces
    await this.initializeAgentMonitoring();

    // Register MCP tools for AI access to agent sessions
    this.registerAgentsMcpTools();

    console.debug('[AgentsModule] Loaded');
  }

  /**
   * Register MCP tools for agent session management
   */
  private registerAgentsMcpTools() {
    this.registerMcpTool({
      name: 'list_agent_sessions',
      description: 'List active AI agent sessions. Returns session IDs, agent types, status, and recent activity.',
      inputSchema: z.object({
        status: z.enum(['active', 'idle', 'needs_input', 'paused', 'ended']).optional()
          .describe('Filter by session status'),
      }),
      annotations: { readOnlyHint: true },
      handler: (args) => {
        let sessions = getActiveSessions();
        if (args.status) {
          sessions = sessions.filter((s) => s.status === args.status);
        }
        const result = sessions.map((s) => ({
          id: s.id,
          agentType: s.agentType,
          agentLabel: getAgentLabel(s.agentType),
          status: s.status,
          projectPath: s.projectPath,
          lastActivityAt: s.lastActivityAt,
          lastSummary: s.lastSummary,
        }));
        return mcpSuccess(result);
      },
    });

    this.registerMcpTool({
      name: 'get_agent_session',
      description: 'Get detailed information about a specific agent session.',
      inputSchema: z.object({
        sessionId: z.string().describe('The session ID to retrieve'),
      }),
      annotations: { readOnlyHint: true },
      handler: (args) => {
        const session = getSessionById(args.sessionId);
        if (!session) {
          return {
            content: [{ type: 'text' as const, text: JSON.stringify({ error: `Session not found: ${args.sessionId}` }) }],
            isError: true,
          };
        }
        return mcpSuccess({
          id: session.id,
          agentType: session.agentType,
          agentLabel: getAgentLabel(session.agentType),
          status: session.status,
          projectPath: session.projectPath,
          startedAt: session.startedAt,
          lastActivityAt: session.lastActivityAt,
          lastSummary: session.lastSummary,
          endReason: session.endReason,
        });
      },
    });

    this.registerMcpTool({
      name: 'get_agents_for_space',
      description: 'Get all agent sessions associated with a specific space.',
      inputSchema: z.object({
        spaceId: z.string().describe('The space ID to get agents for'),
      }),
      annotations: { readOnlyHint: true },
      handler: (args) => {
        const sessions = getSessionsForSpace(args.spaceId);
        const result = sessions.map((s) => ({
          id: s.id,
          agentType: s.agentType,
          agentLabel: getAgentLabel(s.agentType),
          status: s.status,
          lastActivityAt: s.lastActivityAt,
          lastSummary: s.lastSummary,
        }));
        return mcpSuccess(result);
      },
    });

    this.registerMcpTool({
      name: 'get_agent_activity',
      description: 'Get the activity/conversation log for a specific agent session.',
      inputSchema: z.object({
        sessionId: z.string().describe('The session ID to get activity for'),
      }),
      annotations: { readOnlyHint: true },
      handler: (args) => {
        const session = getSessionById(args.sessionId);
        if (!session) {
          return {
            content: [{ type: 'text' as const, text: JSON.stringify({ error: `Session not found: ${args.sessionId}` }) }],
            isError: true,
          };
        }
        // Return session details - activity logs would come from the agent service
        return mcpSuccess({
          sessionId: session.id,
          agentType: session.agentType,
          status: session.status,
          lastSummary: session.lastSummary,
          startedAt: session.startedAt,
          lastActivityAt: session.lastActivityAt,
        });
      },
    });
  }

  onunload() {
    console.debug('[AgentsModule] Unloading...');
    
    // Clean up event subscriptions
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];

    console.debug('[AgentsModule] Unloaded');
  }

  /**
   * Initialize agent monitoring
   * Note: Repos are connected lazily when widgets/tabs access them,
   * reading directly from space.repo at that time.
   */
  private async initializeAgentMonitoring() {
    // Initialize the store (sets up IPC subscriptions and loads initial data)
    await agentStoreActions.initialize();

    // Subscribe to agent state change notifications
    this.subscribeToAgentEvents();
  }

  /**
   * Subscribe to agent events and show notifications
   */
  private subscribeToAgentEvents() {
    if (!this.agentService) return;

    // Notify when agent needs user input
    const unsubUpdated = this.agentService.onSessionUpdated((session) => {
      if (session.status === 'needs_input') {
        this.app.notify.toast(
          `${getAgentLabel(session.agentType)} needs your input`,
          'warning'
        );
      }
    });
    this.unsubscribers.push(unsubUpdated);

    // Notify when agent session ends
    const unsubEnded = this.agentService.onSessionEnded((session) => {
      const agentName = getAgentLabel(session.agentType);
      
      if (session.endReason === 'completed') {
        this.app.notify.toast(`${agentName} completed`, 'success');
      } else if (session.endReason === 'crashed') {
        this.app.notify.toast(`${agentName} crashed`, 'error');
      } else if (session.endReason === 'timeout') {
        this.app.notify.toast(`${agentName} timed out`, 'error');
      }
      // Don't notify for user_stopped - they already know
    });
    this.unsubscribers.push(unsubEnded);
  }

  /**
   * Launch an AI agent in the current space
   */
  private async launchAgent(agentType: AgentType) {
    const { activeSpace } = this.app.workspace;
    if (!activeSpace) {
      this.app.notify.toast('No active space', 'warning');
      return;
    }

    if (!activeSpace.repo?.path) {
      this.app.notify.toast('Connect a repository first', 'warning');
      return;
    }

    const label = getAgentLabel(agentType);

    // Open a terminal tab with the agent
    await this.openTab('agent', {
      agentType,
      repoPath: activeSpace.repo.path,
      title: label,
    });

    this.app.notify.toast(`Launching ${label}...`, 'info');
  }
}

