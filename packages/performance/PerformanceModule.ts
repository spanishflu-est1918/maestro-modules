/**
 * Performance Module (v2)
 *
 * Provides real-time performance monitoring:
 * - StatusBar: System-wide metrics display
 * - Store: Transient metrics collection (no persistence)
 *
 * Metrics are collected from the main process via IPC and include:
 * - Per-BrowserView CPU and memory
 * - Per-tab aggregated metrics
 * - Per-space aggregated metrics
 * - System-wide metrics
 *
 * Note: Per-space metrics are displayed inline in SpaceCard footer
 * because the footer has a specific layout that doesn't use the widget registry.
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { PerformanceStatusBarItem } from './components/PerformanceStatusBarItem';

export default class PerformanceModule extends MaestroModule {
  async onload() {
    // Register system metrics in status bar
    this.addStatusBarItem({
      id: 'system-metrics',
      component: PerformanceStatusBarItem,
      position: 'right',
      order: 100,
    });

    console.log('[PerformanceModule] Loaded');
  }

  onunload() {
    console.log('[PerformanceModule] Unloaded');
  }
}
