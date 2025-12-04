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
import { initCopilotStore, copilotActions, getCopilotStore } from './lib/copilot.store';
import { initWorkspaceToolsBridge } from './lib/workspace-tools-bridge';
import { contributionRegistry } from '@/modules';

export default class CopilotModule extends MaestroModule {
  private cleanupBridge?: () => void;
  private panelId?: string;

  async onload() {
    // Initialize the store (creates storage with persistWithHistory)
    await initCopilotStore();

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

    // Register toggle command
    this.addCommand({
      id: 'toggle-copilot',
      name: 'Toggle Copilot',
      shortcut: 'Cmd+Shift+.',
      callback: () => this.toggleSidebar(this.panelId),
    });

    // Register new conversation command (only available when sidebar is open)
    // No global shortcut - use Cmd+K to find it, or it's accessible from the Copilot panel
    this.addCommand({
      id: 'new-copilot-conversation',
      name: 'New Copilot Conversation',
      checkCallback: (checking: boolean) => {
        if (checking) return contributionRegistry.state.sidebarOpen;
        return contributionRegistry.state.sidebarOpen;
      },
      callback: async () => {
        await copilotActions.createNewConversation();
      },
    });

    // Register context provider - exposes Copilot state to workspace context
    this.registerContextProvider({
      id: 'state',
      name: 'Copilot State',
      getContext: () => {
        const copilotStore = getCopilotStore();
        return {
          isConfigured: copilotStore.isConfigured,
          provider: copilotStore.provider,
          model: copilotStore.model,
          hasActiveConversation: !!copilotStore.activeConversationId,
          conversationCount: copilotStore.conversations.length,
        };
      },
      priority: 50,
    });
  }

  onunload() {
    // Cleanup workspace tools bridge
    this.cleanupBridge?.();

    // Close sidebar if open when module unloads
    if (contributionRegistry.state.sidebarOpen) {
      contributionRegistry.closeSidebar();
    }
    console.debug('[CopilotModule] Unloaded');
  }
}
