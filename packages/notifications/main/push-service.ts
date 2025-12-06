/**
 * Web Push Notification Service
 *
 * Sends push notifications to subscribed mobile devices.
 * Uses VAPID for authentication with push services.
 */

import webpush from 'web-push';
import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import type {
  StoredSubscription,
  NotificationPayload,
  NotificationEvent,
  NotificationPreferences,
} from '../types';
import { DEFAULT_PREFERENCES } from '../types';

// VAPID keys file location (generated on first run, stored in userData)
const VAPID_KEYS_FILE = 'vapid-keys.json';
const SUBSCRIPTIONS_FILE = 'push-subscriptions.json';

interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

let vapidKeys: VapidKeys | null = null;
let subscriptions: Map<string, StoredSubscription> = new Map();

/**
 * Get the path to a data file in userData directory
 */
function getDataPath(filename: string): string {
  return path.join(app.getPath('userData'), filename);
}

/**
 * Initialize VAPID keys (generate if not exists)
 */
export function initializeVapidKeys(): VapidKeys {
  const keysPath = getDataPath(VAPID_KEYS_FILE);

  // Try to load existing keys
  if (fs.existsSync(keysPath)) {
    try {
      const data = fs.readFileSync(keysPath, 'utf-8');
      vapidKeys = JSON.parse(data) as VapidKeys;
      console.debug('[PushService] Loaded existing VAPID keys');
    } catch (err) {
      console.error('[PushService] Failed to load VAPID keys:', err);
    }
  }

  // Generate new keys if needed
  if (!vapidKeys) {
    const keys = webpush.generateVAPIDKeys();
    vapidKeys = {
      publicKey: keys.publicKey,
      privateKey: keys.privateKey,
    };
    fs.writeFileSync(keysPath, JSON.stringify(vapidKeys, null, 2));
    console.debug('[PushService] Generated new VAPID keys');
  }

  // Configure web-push
  webpush.setVapidDetails(
    'mailto:maestro@example.com',
    vapidKeys.publicKey,
    vapidKeys.privateKey
  );

  // Load subscriptions
  loadSubscriptions();

  return vapidKeys;
}

/**
 * Get public VAPID key for client subscription
 */
export function getPublicVapidKey(): string {
  if (!vapidKeys) {
    initializeVapidKeys();
  }
  return vapidKeys?.publicKey ?? '';
}

/**
 * Load subscriptions from disk
 */
function loadSubscriptions(): void {
  const subsPath = getDataPath(SUBSCRIPTIONS_FILE);
  if (fs.existsSync(subsPath)) {
    try {
      const data = fs.readFileSync(subsPath, 'utf-8');
      const subs = JSON.parse(data) as StoredSubscription[];
      subscriptions = new Map(subs.map((s) => [s.id, s]));
      console.debug(`[PushService] Loaded ${subscriptions.size} subscriptions`);
    } catch (err) {
      console.error('[PushService] Failed to load subscriptions:', err);
    }
  }
}

/**
 * Save subscriptions to disk
 */
function saveSubscriptions(): void {
  const subsPath = getDataPath(SUBSCRIPTIONS_FILE);
  const data = Array.from(subscriptions.values());
  fs.writeFileSync(subsPath, JSON.stringify(data, null, 2));
}

/**
 * Add a new push subscription
 */
export function addSubscription(
  deviceId: string,
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  preferences: Partial<NotificationPreferences> = {}
): StoredSubscription {
  // Use endpoint as unique ID (hashed for readability)
  const id = Buffer.from(subscription.endpoint).toString('base64').slice(0, 32);

  const stored: StoredSubscription = {
    id,
    deviceId,
    endpoint: subscription.endpoint,
    keys: subscription.keys,
    createdAt: new Date().toISOString(),
    lastUsedAt: new Date().toISOString(),
    preferences: { ...DEFAULT_PREFERENCES, ...preferences },
  };

  subscriptions.set(id, stored);
  saveSubscriptions();

  console.debug(`[PushService] Added subscription for device: ${deviceId}`);
  return stored;
}

/**
 * Update subscription preferences
 */
export function updateSubscriptionPreferences(
  id: string,
  preferences: Partial<NotificationPreferences>
): StoredSubscription | null {
  const sub = subscriptions.get(id);
  if (!sub) return null;

  sub.preferences = { ...sub.preferences, ...preferences };
  saveSubscriptions();

  console.debug(`[PushService] Updated preferences for subscription: ${id}`);
  return sub;
}

/**
 * Get a subscription by ID
 */
export function getSubscription(id: string): StoredSubscription | undefined {
  return subscriptions.get(id);
}

/**
 * Remove a subscription
 */
export function removeSubscription(id: string): boolean {
  const deleted = subscriptions.delete(id);
  if (deleted) {
    saveSubscriptions();
    console.debug(`[PushService] Removed subscription: ${id}`);
  }
  return deleted;
}

/**
 * Get all subscriptions
 */
export function getSubscriptions(): StoredSubscription[] {
  return Array.from(subscriptions.values());
}

/**
 * Send push notification to all subscribed devices
 */
export async function sendPushNotification(
  payload: NotificationPayload
): Promise<{ success: number; failed: number }> {
  const results = { success: 0, failed: 0 };

  const payloadString = JSON.stringify(payload);

  for (const [id, sub] of subscriptions) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: sub.keys,
        },
        payloadString
      );

      // Update last used
      sub.lastUsedAt = new Date().toISOString();
      results.success++;
    } catch (err) {
      console.error(`[PushService] Failed to send to ${id}:`, err);
      results.failed++;

      // Remove invalid subscriptions (410 Gone or 404 Not Found)
      const statusCode = (err as { statusCode?: number }).statusCode;
      if (statusCode === 410 || statusCode === 404) {
        console.debug(`[PushService] Removing expired subscription: ${id}`);
        subscriptions.delete(id);
      }
    }
  }

  saveSubscriptions();
  return results;
}

/**
 * Check if a subscription should receive a notification based on preferences
 */
function shouldNotify(
  sub: StoredSubscription,
  type: NotificationEvent['type']
): boolean {
  const prefs = sub.preferences;
  switch (type) {
    case 'agent:completed':
      return prefs.onComplete;
    case 'agent:error':
      return prefs.onError;
    case 'agent:needs_input':
      return prefs.onNeedsInput;
    case 'agent:started':
      return true; // Always notify on start (or we could add a pref for this)
    default:
      return false;
  }
}

/**
 * Send notification for agent events (respects per-subscription preferences)
 */
export async function notifyAgentEvent(
  event: NotificationEvent
): Promise<void> {
  const { type, agentType, projectName, message, error } = event;

  let payload: NotificationPayload;

  switch (type) {
    case 'agent:completed':
      payload = {
        title: `${agentType} completed`,
        body: projectName ? `Finished working on ${projectName}` : 'Task completed',
        tag: `agent-${event.agentId}`,
        data: { agentId: event.agentId, type },
      };
      break;

    case 'agent:error':
      payload = {
        title: `${agentType} error`,
        body: error || 'An error occurred',
        tag: `agent-${event.agentId}`,
        data: { agentId: event.agentId, type },
      };
      break;

    case 'agent:needs_input':
      payload = {
        title: `${agentType} needs input`,
        body: message || 'Waiting for your response',
        tag: `agent-${event.agentId}`,
        data: { agentId: event.agentId, type },
        actions: [{ action: 'view', title: 'View' }],
      };
      break;

    case 'agent:started':
      payload = {
        title: `${agentType} started`,
        body: projectName ? `Working on ${projectName}` : 'Agent started',
        tag: `agent-${event.agentId}`,
        data: { agentId: event.agentId, type },
      };
      break;

    default:
      return;
  }

  // Send to subscriptions that have this notification type enabled
  const results = { success: 0, failed: 0, skipped: 0 };
  const payloadString = JSON.stringify(payload);

  for (const [id, sub] of subscriptions) {
    if (!shouldNotify(sub, type)) {
      results.skipped++;
      continue;
    }

    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: sub.keys },
        payloadString
      );
      sub.lastUsedAt = new Date().toISOString();
      results.success++;
    } catch (err) {
      console.error(`[PushService] Failed to send to ${id}:`, err);
      results.failed++;

      const statusCode = (err as { statusCode?: number }).statusCode;
      if (statusCode === 410 || statusCode === 404) {
        console.debug(`[PushService] Removing expired subscription: ${id}`);
        subscriptions.delete(id);
      }
    }
  }

  saveSubscriptions();
  console.debug(
    `[PushService] ${type}: ${results.success} sent, ${results.skipped} skipped, ${results.failed} failed`
  );
}
