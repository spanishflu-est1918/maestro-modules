/**
 * Terminal Module (v2)
 *
 * Provides terminal functionality with:
 * - Tab: Full terminal panel with XTerm.js
 * - Command: New terminal shortcut
 *
 * Supports both regular terminals (spawns new shell) and agent terminals
 * (connects to existing PTY session for AI agents).
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { TerminalTab } from './TerminalTab';

export default class TerminalModule extends MaestroModule {
  async onload() {
    // Register the tab view (terminal panel)
    this.registerTab({
      id: 'terminal',
      name: 'Terminal',
      icon: 'Terminal',
      component: TerminalTab,
    });

    // Register new terminal command
    this.addCommand({
      id: 'new-terminal',
      name: 'New Terminal',
      shortcut: 'Cmd+Shift+T',
      callback: () => this.openNewTerminal(),
    });

    console.log('[TerminalModule] Loaded');
  }

  onunload() {
    console.log('[TerminalModule] Unloaded');
  }

  private openNewTerminal() {
    const { activeSpace } = this.app.workspace;
    if (activeSpace) {
      this.openTab('terminal', { title: 'Terminal' });
    }
  }
}

