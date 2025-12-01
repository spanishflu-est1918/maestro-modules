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
import { CopilotSidebar } from './components/CopilotSidebar';
import { copilotStore, copilotActions } from './lib/copilot.store';
import { initWorkspaceToolsBridge } from './lib/workspace-tools-bridge';

export default class CopilotModule extends MaestroModule {
  private cleanupBridge?: () => void;

  async onload() {
    // Initialize workspace tools bridge (enables main process to call workspace tools)
    this.cleanupBridge = initWorkspaceToolsBridge();

    // Register the sidebar as an overlay
    this.registerOverlay({
      id: 'sidebar',
      component: CopilotSidebar,
      order: 100,
    });

    // Register floating nav item
    this.registerFloatingNavItem({
      id: 'copilot',
      icon: 'MessageSquare',
      tooltip: 'Copilot (⌘⇧.)',
      order: 50,
      onClick: () => copilotActions.toggleSidebar(),
      isActive: () => copilotStore.isOpen,
    });

    // Register toggle command
    this.addCommand({
      id: 'toggle-copilot',
      name: 'Toggle Copilot',
      shortcut: 'Cmd+Shift+.',
      callback: () => copilotActions.toggleSidebar(),
    });

    // Register new conversation command (only available when sidebar is open)
    this.addCommand({
      id: 'new-copilot-conversation',
      name: 'New Copilot Conversation',
      shortcut: 'Cmd+Shift+N',
      checkCallback: () => copilotStore.isOpen,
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

