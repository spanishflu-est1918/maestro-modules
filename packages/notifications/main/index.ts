/**
 * Notifications Module - Main Process Entry Point
 *
 * Registers push notification services, routes, and IPC handlers.
 */

import { ipcMain } from 'electron';
import { mainServiceRegistry } from '@/lib/main-service-registry';
import { routeRegistry } from '@/lib/route-registry';
import {
  initializeVapidKeys,
  getPublicVapidKey,
  addSubscription,
  removeSubscription,
  getSubscriptions,
  getSubscription,
  updateSubscriptionPreferences,
  sendPushNotification,
  notifyAgentEvent,
} from './push-service';
import { pushRouter } from './routes';
import type { NotificationPreferences } from '../types';

export interface ModuleMainContext {
  getMainWindow: () => unknown;
}

/**
 * Register the notifications module in the main process.
 */
export function register(_context: ModuleMainContext): void {
  console.debug('[NotificationsModule] Registering main process services...');

  // Register push service functions in the registry
  mainServiceRegistry.register('push', {
    initializeVapidKeys,
    getPublicVapidKey,
    addSubscription,
    removeSubscription,
    getSubscriptions,
    getSubscription,
    updateSubscriptionPreferences,
    sendPushNotification,
    notifyAgentEvent,
  });

  // Register API routes
  routeRegistry.register('/api/push', pushRouter, 'notifications');

  // Register IPC handlers
  setupPushIpc();
}

/**
 * Cleanup the notifications module in the main process.
 */
export function cleanup(): void {
  console.debug('[NotificationsModule] Cleaning up main process services...');

  // Remove IPC handlers
  ipcMain.removeHandler('push:get-subscriptions');
  ipcMain.removeHandler('push:update-preferences');

  // Unregister routes
  routeRegistry.unregister('/api/push');

  // Unregister services
  mainServiceRegistry.unregister('push');
}

/**
 * Setup IPC handlers for push notifications
 */
function setupPushIpc(): void {
  // Get all push subscriptions
  ipcMain.handle('push:get-subscriptions', () => {
    const subs = getSubscriptions();
    return subs.map((s) => ({
      id: s.id,
      deviceId: s.deviceId,
      preferences: s.preferences,
      lastUsedAt: s.lastUsedAt,
    }));
  });

  // Update preferences for a subscription
  ipcMain.handle(
    'push:update-preferences',
    (_event, args: { subId: string; preferences: Partial<NotificationPreferences> }) => {
      const updated = updateSubscriptionPreferences(args.subId, args.preferences);
      return updated
        ? { success: true, preferences: updated.preferences }
        : { success: false, error: 'Subscription not found' };
    }
  );
}
