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
  onload() {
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

    console.debug('[BrowserModule] Loaded');
  }

  onunload() {
    console.debug('[BrowserModule] Unloaded');
  }

  private openNewBrowser() {
    const { activeSpace } = this.app.workspace;
    if (activeSpace) {
      void this.openTab('browser', { title: 'New Tab' });
    }
  }
}

