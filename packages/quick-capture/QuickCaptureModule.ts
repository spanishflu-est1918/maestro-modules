/**
 * Quick Capture Module
 *
 * Provides a global quick capture overlay for adding tasks to any space.
 * Press Enter to add and continue, Escape to close.
 *
 * Dependencies: Uses workspace-tasks store (same as embedded tasks module)
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { QuickCaptureOverlay } from './components/QuickCaptureOverlay';

export default class QuickCaptureModule extends MaestroModule {
  static dependencies = ['tasks'];
  onload() {
    // Register the quick capture overlay
    this.registerOverlay({
      id: 'quick-capture',
      component: QuickCaptureOverlay,
      order: 100, // Above other overlays
    });

    // Register keyboard shortcut
    this.addCommand({
      id: 'quick-capture',
      name: 'Quick Capture Task',
      shortcut: 'Cmd+Shift+C',
      callback: () => this.openQuickCapture(),
    });

    console.debug('[QuickCaptureModule] Loaded');
  }

  onunload() {
    console.debug('[QuickCaptureModule] Unloaded');
  }

  private openQuickCapture() {
    window.dispatchEvent(new CustomEvent('quick-capture:open'));
  }
}
