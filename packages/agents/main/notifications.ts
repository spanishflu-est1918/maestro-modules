/**
 * Agent Notification Helpers
 *
 * Agent-specific notification wrappers that use the core push service.
 */

import { mainServiceRegistry } from '@/lib/main-service-registry';
import type { PushService, NotificationEvent } from '@/services/remote-server/types';

// Get push service from registry (may not be available if notifications module not loaded)
function getNotifyEvent(): ((event: NotificationEvent) => Promise<void>) | null {
  const pushService = mainServiceRegistry.tryGet<PushService>('push');
  return pushService?.notifyEvent ?? null;
}

// Convenience functions for agent notifications
export async function notifyNeedsInput(
  agentName: string,
  projectName: string,
  agentId?: string
): Promise<void> {
  const notifyFn = getNotifyEvent();
  if (notifyFn) {
    await notifyFn({
      type: 'agent:needs_input',
      entityId: agentId || 'unknown',
      entityType: agentName,
      projectName,
      message: 'Waiting for your response',
    });
  }
}

export async function notifyAgentError(
  agentName: string,
  error: string,
  agentId?: string
): Promise<void> {
  const notifyFn = getNotifyEvent();
  if (notifyFn) {
    await notifyFn({
      type: 'agent:error',
      entityId: agentId || 'unknown',
      entityType: agentName,
      error: error.slice(0, 200),
    });
  }
}

export async function notifyAgentComplete(
  agentName: string,
  projectName: string,
  agentId?: string
): Promise<void> {
  const notifyFn = getNotifyEvent();
  if (notifyFn) {
    await notifyFn({
      type: 'agent:completed',
      entityId: agentId || 'unknown',
      entityType: agentName,
      projectName,
    });
  }
}

export async function notifyAgentStarted(
  agentName: string,
  projectName: string,
  agentId?: string
): Promise<void> {
  const notifyFn = getNotifyEvent();
  if (notifyFn) {
    await notifyFn({
      type: 'agent:started',
      entityId: agentId || 'unknown',
      entityType: agentName,
      projectName,
    });
  }
}
