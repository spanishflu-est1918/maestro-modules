/**
 * Copilot Module (v2)
 *
 * Provides AI assistant sidebar functionality with:
 * - Floating sidebar panel for AI conversations
 * - Conversation history persistence
 * - Multi-provider support (Anthropic, OpenRouter)
 * - Workspace-aware tools (read tabs, search notes, etc.)
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { CopilotPanel } from './components/CopilotPanel';
import { copilotActions } from './lib/copilot.store';
import { initWorkspaceToolsBridge } from './lib/workspace-tools-bridge';
import { contributionRegistry } from '@/modules';

export default class CopilotModule extends MaestroModule {
  private cleanupBridge?: () => void;
  private panelId?: string;

  async onload() {
    // Initialize workspace tools bridge (enables main process to call workspace tools)
    this.cleanupBridge = initWorkspaceToolsBridge();

    // Register as a sidebar panel
    this.panelId = this.registerSidebarPanel({
      id: 'copilot',
      title: 'Copilot',
      icon: 'MessageSquare',
      component: CopilotPanel,
      order: 10,
    });

    // Register floating nav item to toggle the sidebar panel
    this.registerFloatingNavItem({
      id: 'copilot',
      icon: 'MessageSquare',
      tooltip: 'Copilot (⌘⇧.)',
      order: 50,
      onClick: () => this.toggleSidebar(this.panelId),
      isActive: () => contributionRegistry.state.sidebarOpen && 
                      contributionRegistry.state.activeSidebarPanel === this.panelId,
    });

    // Register toggle command
    this.addCommand({
      id: 'toggle-copilot',
      name: 'Toggle Copilot',
      shortcut: 'Cmd+Shift+.',
      callback: () => this.toggleSidebar(this.panelId),
    });

    // Register new conversation command (only available when sidebar is open)
    this.addCommand({
      id: 'new-copilot-conversation',
      name: 'New Copilot Conversation',
      shortcut: 'Cmd+Shift+N',
      checkCallback: () => contributionRegistry.state.sidebarOpen,
      callback: async () => {
        await copilotActions.createNewConversation();
      },
    });

    console.log('[CopilotModule] Loaded');
  }

  onunload() {
    // Cleanup workspace tools bridge
    this.cleanupBridge?.();

    // Close sidebar if open when module unloads
    if (copilotStore.isOpen) {
      copilotActions.toggleSidebar();
    }
    console.log('[CopilotModule] Unloaded');
  }
}

