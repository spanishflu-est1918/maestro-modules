/**
 * Browser Module (v2)
 *
 * Provides browser functionality with:
 * - Tab: Full browser panel with webview
 * - Command: New browser shortcut
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { BrowserTab } from './BrowserTab';

export default class BrowserModule extends MaestroModule {
  async onload() {
    // Register the tab view (browser panel)
    this.registerTab({
      id: 'browser',
      name: 'Browser',
      icon: 'Globe',
      component: BrowserTab,
    });

    // Register new browser command
    this.addCommand({
      id: 'new-browser',
      name: 'New Browser',
      shortcut: 'Cmd+Shift+B',
      callback: () => this.openNewBrowser(),
    });

    console.log('[BrowserModule] Loaded');
  }

  onunload() {
    console.log('[BrowserModule] Unloaded');
  }

  private openNewBrowser() {
    const { activeSpace } = this.app.workspace;
    if (activeSpace) {
      this.openTab('browser', { title: 'New Tab' });
    }
  }
}

