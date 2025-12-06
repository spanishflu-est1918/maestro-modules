/**
 * Notifications Module Types
 */

export interface NotificationPreferences {
  onComplete: boolean;
  onError: boolean;
  onNeedsInput: boolean;
}

export const DEFAULT_PREFERENCES: NotificationPreferences = {
  onComplete: true,
  onError: true,
  onNeedsInput: true,
};

export interface PushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface StoredSubscription extends PushSubscription {
  id: string;
  deviceId: string;
  createdAt: string;
  lastUsedAt: string;
  preferences: NotificationPreferences;
}

export interface NotificationPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  tag?: string;
  data?: Record<string, unknown>;
  actions?: Array<{
    action: string;
    title: string;
  }>;
}

export type NotificationType =
  | 'agent:completed'
  | 'agent:error'
  | 'agent:needs_input'
  | 'agent:started';

export interface NotificationEvent {
  type: NotificationType;
  agentId: string;
  agentType: string;
  projectName?: string;
  message?: string;
  error?: string;
}
