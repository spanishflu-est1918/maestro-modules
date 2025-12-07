/**
 * Notifications Module - API Routes
 *
 * Push notification endpoints registered with the RouteRegistry.
 */

import { Hono } from 'hono';
import { mainServiceRegistry } from '@/lib/main-service-registry';
import type { PushService } from '@/services/remote-server/types';
import type { NotificationPreferences } from '../types';

export const pushRouter = new Hono();

// Service accessor - get from registry at runtime
function getPushService(): PushService {
  return mainServiceRegistry.get<PushService>('push');
}

/**
 * GET /api/push/vapid-public-key
 * Returns the public VAPID key for client subscription
 */
pushRouter.get('/vapid-public-key', (c) => {
  try {
    const pushService = getPushService();
    const publicKey = pushService.getPublicVapidKey();
    return c.json({ publicKey });
  } catch (err) {
    console.error('[Push Routes] Failed to get VAPID key:', err);
    return c.json({ error: 'vapid_key_error' }, 500);
  }
});

/**
 * POST /api/push/subscribe
 * Register a push subscription for the current device
 */
pushRouter.post('/subscribe', async (c) => {
  try {
    const pushService = getPushService();
    // Device ID is set by auth middleware
    const ctx = c as unknown as { get: (key: string) => string | undefined };
    const deviceId = ctx.get('deviceId') || 'unknown';
    const body = await c.req.json<{
      subscription: {
        endpoint: string;
        keys: {
          p256dh: string;
          auth: string;
        };
      };
      preferences?: Partial<NotificationPreferences>;
    }>();

    if (!body.subscription?.endpoint || !body.subscription?.keys) {
      return c.json({ error: 'invalid_subscription' }, 400);
    }

    const stored = pushService.addSubscription(deviceId, body.subscription, body.preferences);

    return c.json({
      success: true,
      subscriptionId: stored.id,
      preferences: stored.preferences,
    });
  } catch (err) {
    console.error('[Push Routes] Subscribe error:', err);
    return c.json({ error: 'subscribe_error' }, 500);
  }
});

/**
 * GET /api/push/subscribe/:id
 * Get subscription details including preferences
 */
pushRouter.get('/subscribe/:id', (c) => {
  try {
    const pushService = getPushService();
    const id = c.req.param('id');
    const sub = pushService.getSubscription(id);

    if (!sub) {
      return c.json({ error: 'subscription_not_found' }, 404);
    }

    return c.json({
      id: sub.id,
      deviceId: sub.deviceId,
      preferences: sub.preferences,
      createdAt: sub.createdAt,
      lastUsedAt: sub.lastUsedAt,
    });
  } catch (err) {
    console.error('[Push Routes] Get subscription error:', err);
    return c.json({ error: 'get_error' }, 500);
  }
});

/**
 * PATCH /api/push/subscribe/:id/preferences
 * Update notification preferences for a subscription
 */
pushRouter.patch('/subscribe/:id/preferences', async (c) => {
  try {
    const pushService = getPushService();
    const id = c.req.param('id');
    const body = await c.req.json<Partial<NotificationPreferences>>();

    const updated = pushService.updateSubscriptionPreferences(id, body);

    if (!updated) {
      return c.json({ error: 'subscription_not_found' }, 404);
    }

    return c.json({
      success: true,
      preferences: updated.preferences,
    });
  } catch (err) {
    console.error('[Push Routes] Update preferences error:', err);
    return c.json({ error: 'update_error' }, 500);
  }
});

/**
 * DELETE /api/push/subscribe/:id
 * Unsubscribe from push notifications
 */
pushRouter.delete('/subscribe/:id', (c) => {
  try {
    const pushService = getPushService();
    const id = c.req.param('id');
    const deleted = pushService.removeSubscription(id);

    if (!deleted) {
      return c.json({ error: 'subscription_not_found' }, 404);
    }

    return c.json({ success: true });
  } catch (err) {
    console.error('[Push Routes] Unsubscribe error:', err);
    return c.json({ error: 'unsubscribe_error' }, 500);
  }
});

/**
 * GET /api/push/subscriptions
 * List all active subscriptions (for debugging)
 */
pushRouter.get('/subscriptions', (c) => {
  try {
    const pushService = getPushService();
    const subscriptions = pushService.getSubscriptions();
    return c.json({
      count: subscriptions.length,
      subscriptions: subscriptions.map((s) => ({
        id: s.id,
        deviceId: s.deviceId,
        createdAt: s.createdAt,
        lastUsedAt: s.lastUsedAt,
        // Don't expose full endpoint/keys
        endpointPreview: s.endpoint.slice(0, 50) + '...',
      })),
    });
  } catch (err) {
    console.error('[Push Routes] List subscriptions error:', err);
    return c.json({ error: 'list_error' }, 500);
  }
});

/**
 * POST /api/push/test
 * Send a test notification to all subscribers
 */
pushRouter.post('/test', async (c) => {
  try {
    const pushService = getPushService();
    const result = await pushService.sendPushNotification({
      title: 'Maestro Test',
      body: 'Push notifications are working!',
      tag: 'test',
    });

    return c.json({
      success: true,
      sent: result.success,
      failed: result.failed,
    });
  } catch (err) {
    console.error('[Push Routes] Test notification error:', err);
    return c.json({ error: 'test_error' }, 500);
  }
});
