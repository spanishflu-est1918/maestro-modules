/**
 * Agents Module
 *
 * Provides AI agent integration with:
 * - Tab: Agent conversation/terminal view
 * - SpaceWidget: Agent sidebar showing active sessions
 * - SpaceAction: Launch agent dropdown in header
 * - Commands: Launch agent, jump to agent terminal
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { AgentTab } from './components/AgentTab';
import { LaunchAgentAction } from './components/LaunchAgentAction';
import { AgentSpaceWidget } from './widgets/AgentSpaceWidget';
import { AgentStatusRow } from './components/AgentStatusRow';
import { getAgentLabel, getLaunchableAgents } from './constants';
import { agentStoreActions, initAgentStore } from './store';
import type { AgentType } from './shared/types';

export default class AgentsModule extends MaestroModule {
  private unsubscribers: (() => void)[] = [];

  async onload() {
    console.debug('[AgentsModule] Loading...');

    // Initialize the agent store
    await initAgentStore();

    // Register the agent tab (terminal + conversation view)
    this.registerTab({
      id: 'agent',
      name: 'Agent',
      icon: 'Bot',
      component: AgentTab,
    });

    // Register the space widget (agent sidebar)
    this.registerSpaceWidget({
      id: 'agents-widget',
      component: AgentSpaceWidget,
      section: 'body',
      order: 5, // Before tasks
      collapsible: true,
      label: 'Agents',
      icon: 'Bot',
    });

    // Register agent status row (footer widget showing repo + agents)
    this.registerSpaceWidget({
      id: 'agents-status',
      component: AgentStatusRow,
      section: 'footer',
      order: 1,
      collapsible: false,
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

    console.debug('[AgentsModule] Loaded');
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
   * Initialize agent monitoring by connecting repos for all spaces
   */
  private async initializeAgentMonitoring() {
    // Initialize the store (sets up IPC subscriptions and loads initial data)
    await agentStoreActions.initialize();
    
    const agentService = this.app.services.get('agents');
    
    // Connect repos for spaces that have them
    for (const space of Object.values(this.app.workspace.spaces)) {
      if (space.repo?.watchAgents && space.repo.path) {
        try {
          await agentService.connectRepo(space.id, space.repo.path, {
            monitoringEnabled: true,
            autoCreateSegments: true,
          });
        } catch (error) {
          console.warn(`[AgentsModule] Failed to connect repo for space ${space.name}:`, error);
        }
      }
    }

    // Subscribe to agent state change notifications
    this.subscribeToAgentEvents();
  }

  /**
   * Subscribe to agent events and show notifications
   */
  private subscribeToAgentEvents() {
    const agentService = this.app.services.get('agents');

    // Notify when agent needs user input
    const unsubUpdated = agentService.onSessionUpdated((session) => {
      if (session.status === 'needs_input') {
        this.app.notify.toast(
          `${getAgentLabel(session.agentType)} needs your input`,
          'warning'
        );
      }
    });
    this.unsubscribers.push(unsubUpdated);

    // Notify when agent session ends
    const unsubEnded = agentService.onSessionEnded((session) => {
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

