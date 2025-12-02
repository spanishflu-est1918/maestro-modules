/**
 * What's Next Module (v2)
 *
 * Provides a focused "what's next" indicator for spaces:
 * - SpaceWidget: Editable bubble showing the current focus/next action
 * - Command: Quick focus to set what's next
 *
 * The "what's next" text is stored on the space itself (space.next)
 * and synced across desktop/mobile.
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { WhatsNextEmbedded } from './WhatsNextEmbedded';

export default class WhatsNextModule extends MaestroModule {
  async onload() {
    // Register the space widget (embedded in SpaceCard header area, non-scrollable)
    this.registerSpaceWidget({
      id: 'whats-next-widget',
      component: WhatsNextEmbedded,
      section: 'header',
      order: 0,
    });

    // Register quick focus command
    this.addCommand({
      id: 'set-focus',
      name: "Set What's Next",
      shortcut: 'Cmd+Shift+W',
      callback: () => this.focusNextInput(),
    });

    console.log('[WhatsNextModule] Loaded');
  }

  onunload() {
    console.log('[WhatsNextModule] Unloaded');
  }

  private focusNextInput() {
    // Focus the what's next input in the active space
    const { activeSpace } = this.app.workspace;
    if (activeSpace) {
      const input = document.querySelector(
        `[data-space-next-input="${activeSpace.id}"]`
      ) as HTMLInputElement;
      if (input) {
        input.focus();
        input.select();
      }
    }
  }
}
