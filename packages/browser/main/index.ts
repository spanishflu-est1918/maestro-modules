/**
 * Browser Module - Main Process
 *
 * Registers browser view services for use by other modules and core infrastructure.
 * Discovered by module-main-loader.ts via import.meta.glob.
 */

import type { ModuleMainContext } from '@/ipc/module-main-loader';
import { setGetViewsMapFn } from '@/ipc/remote-view';
import { registerMetricsProvider, unregisterMetricsProvider } from '@/ipc/performance';
import { registerViewableProvider, unregisterViewableProvider } from '@/services/remote-server/websocket/handler';
import { registerBrowserHandlers, getBrowserViewsMap } from './ipc';
import { mobileRegistry } from '@/lib/mobile-registry';

/**
 * Register browser module services in main process.
 * Called by module-main-loader during startup.
 */
export function register(context: ModuleMainContext): void {
  // Register IPC handlers for browser view operations
  registerBrowserHandlers(context.getMainWindow);

  // Inject browser views getter into remote-view (dependency injection)
  setGetViewsMapFn(getBrowserViewsMap);

  // Register as metrics provider for performance monitoring
  registerMetricsProvider('browser', {
    getProcesses: () => {
      const processes: Array<{ label: string; pid: number }> = [];
      for (const [label, info] of getBrowserViewsMap()) {
        try {
          const webContents = info.view.webContents;
          if (webContents && !webContents.isDestroyed()) {
            processes.push({ label, pid: webContents.getOSProcessId() });
          }
        } catch {
          // Skip views that can't be accessed
        }
      }
      return processes;
    },
  });

  // Register as viewable provider for remote view
  registerViewableProvider('browser', {
    getItems: () => {
      const items: Array<{
        id: string;
        label: string;
        url: string;
        title: string;
        bounds: { width: number; height: number };
      }> = [];
      for (const [label, info] of getBrowserViewsMap()) {
        try {
          const url = info.view.webContents.getURL();
          const title = info.view.webContents.getTitle();
          const bounds = info.view.getBounds();
          items.push({
            id: label,
            label,
            url,
            title,
            bounds: { width: bounds.width, height: bounds.height },
          });
        } catch {
          // Skip views that can't be accessed
        }
      }
      return items;
    },
  });

  // Mobile screens
  mobileRegistry.registerScreen('browser', {
    id: 'remote-view',
    path: '/remote-view',
    nav: { tab: 'primary', icon: '🖥️', label: 'Remote', order: 2 },
    component: 'browser',
    dataEndpoint: '/api/browser/state',
    wsChannel: 'browser',
    wsEvents: ['browser:screenshot', 'browser:navigated', 'browser:state'],
    renderHints: {
      supportsTouch: true,
      inputEvents: ['browser:click', 'browser:scroll', 'browser:navigate'],
    },
  });

  console.debug('[BrowserModule] Main process services registered');
}

/**
 * Cleanup browser module services.
 */
export function cleanup(): void {
  // Clear the injected dependencies
  setGetViewsMapFn(() => new Map());
  unregisterMetricsProvider('browser');
  unregisterViewableProvider('browser');

  // Unregister mobile screens
  mobileRegistry.unregisterModule('browser');

  console.debug('[BrowserModule] Main process services disposed');
}
