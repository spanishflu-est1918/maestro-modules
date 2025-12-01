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
import { copilotStore, copilotActions, initCopilotPersistence } from './lib/copilot.store';
import { initWorkspaceToolsBridge } from './lib/workspace-tools-bridge';
import { contributionRegistry } from '@/modules';

export default class CopilotModule extends MaestroModule {
  private cleanupBridge?: () => void;
  private panelId?: string;

  async onload() {
    // Expose storage API to the store
    if (typeof window !== 'undefined') {
      (window as any).copilotModule = {
        loadData: <T>() => this.loadData<T>(),
        saveData: (data: unknown) => this.saveData(data),
      };
    }

    // Initialize persistence (load saved data and start watching for changes)
    await initCopilotPersistence();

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
