/**
 * Notifications Module
 *
 * Provides push notification settings for mobile devices.
 * Registers a settings panel for configuring notification preferences.
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { NotificationsSettingsPanel } from './components/NotificationsSettingsPanel';

export default class NotificationsModule extends MaestroModule {
  onload() {
    // Register notifications settings panel
    this.registerSettingsPanel({
      id: 'notifications',
      title: 'Notifications',
      icon: 'Bell',
      component: NotificationsSettingsPanel,
      order: 30,
    });

    console.debug('[NotificationsModule] Loaded');
  }

  onunload() {
    console.debug('[NotificationsModule] Unloaded');
  }
}
