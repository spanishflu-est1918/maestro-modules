/**
 * Browser Module (v2)
 *
 * Provides browser functionality with:
 * - Tab: Full browser panel with webview
 * - Command: New browser shortcut
 * - Cleanup handler: Closes BrowserView when tab is closed
 * - Sync extractor: Provides URL for sync to remote/mobile
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { platform } from '@/lib/platform';
import { removeBrowserState, getBrowserStore } from '@/stores/browser.store';
import { BrowserTab } from './BrowserTab';

export default class BrowserModule extends MaestroModule {
  onload() {
    // Register the tab view (browser panel)
    this.registerTab({
      id: 'browser',
      name: 'Browser',
      icon: 'Globe',
      component: BrowserTab,
      renderHint: 'browser',
    });

    // Register cleanup handler for when browser tabs are closed
    this.registerTabCleanupHandler('browser', async (tabId: string) => {
      const label = `browser-${tabId}`;
      try {
        await platform.closeBrowserView(label);
        removeBrowserState(tabId);
        console.debug(`[BrowserModule] Closed browser view: ${label}`);
      } catch {
        // BrowserView might not exist if tab was never activated
        console.debug(`[BrowserModule] Browser view ${label} not found or already closed`);
      }
    });

    // Register sync extractor for URL state
    this.registerTabSyncExtractor('browser', (tabId: string) => {
      const browserState = getBrowserStore();
      const url = browserState.browsers[tabId]?.url;
      return url ? { url } : undefined;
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

