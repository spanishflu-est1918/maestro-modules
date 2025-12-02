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
import { initCopilotStore } from './lib/copilot.store';
import { initWorkspaceToolsBridge } from './lib/workspace-tools-bridge';
import { contributionRegistry } from '@/modules';

export default class CopilotModule extends MaestroModule {
  private cleanupBridge?: () => void;
  private panelId?: string;

  async onload() {
    // Create persistent store with undo/redo using the module API
    const copilotStorage = await this.createStore('data', {
      activeConversationId: null,
      conversations: [],
      isConfigured: false,
      provider: 'claude-code' as const,
      model: 'sonnet' as const,
      openRouterKey: null,
      openRouterModel: 'anthropic/claude-3.5-sonnet',
    }, {
      // Don't persist these - they're managed separately
      omit: ['openRouterKey', 'conversations', 'activeConversationId'],
    });

    // Initialize the store (loads conversations, hydrates key from keychain)
    await initCopilotStore(copilotStorage);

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
    this.addCommand({
      id: 'new-copilot-conversation',
      name: 'New Copilot Conversation',
      checkCallback: () => contributionRegistry.state.sidebarOpen,
      callback: async () => {
        await copilotActions.createNewConversation();
      },
    });

    // Register context provider - exposes Copilot state to workspace context
    this.registerContextProvider({
      id: 'state',
      name: 'Copilot State',
      getContext: () => ({
        isConfigured: copilotStore.isConfigured,
        provider: copilotStore.provider,
        model: copilotStore.model,
        hasActiveConversation: !!copilotStore.activeConversationId,
        conversationCount: copilotStore.conversations.length,
      }),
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
    console.log('[CopilotModule] Unloaded');
  }
}
