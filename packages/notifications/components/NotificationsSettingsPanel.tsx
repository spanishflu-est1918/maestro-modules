import { useState, useEffect } from 'react';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Bell, CheckCircle, AlertCircle, MessageCircle } from 'lucide-react';
import type { NotificationPreferences } from '../types';

/**
 * Notifications Settings Panel
 *
 * Configure push notification preferences for mobile devices.
 * Registered as a settings panel by NotificationsModule.
 */
export function NotificationsSettingsPanel() {
  const [subscriptions, setSubscriptions] = useState<
    Array<{
      id: string;
      deviceId: string;
      preferences: NotificationPreferences;
      lastUsedAt: string;
    }>
  >([]);
  const [loading, setLoading] = useState(true);

  // Load subscriptions from main process
  useEffect(() => {
    const load = async () => {
      try {
        const subs = (await window.electron.invoke('push:get-subscriptions')) as Array<{
          id: string;
          deviceId: string;
          preferences: NotificationPreferences;
          lastUsedAt: string;
        }>;
        setSubscriptions(subs);
      } catch (err) {
        console.error('Failed to load subscriptions:', err);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const handleToggle = async (
    subId: string,
    key: keyof NotificationPreferences,
    value: boolean
  ) => {
    try {
      await window.electron.invoke('push:update-preferences', { subId, preferences: { [key]: value } });
      setSubscriptions((subs) =>
        subs.map((s) =>
          s.id === subId ? { ...s, preferences: { ...s.preferences, [key]: value } } : s
        )
      );
    } catch (err) {
      console.error('Failed to update preference:', err);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Notifications</h2>
          <p className="text-sm text-muted-foreground mt-1">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Notifications</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Configure push notifications for connected mobile devices
        </p>
      </div>

      {subscriptions.length === 0 ? (
        <div className="p-6 rounded-lg border border-border bg-muted/30 text-center">
          <Bell className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
          <p className="text-muted-foreground">No devices connected</p>
          <p className="text-sm text-muted-foreground mt-1">
            Enable push notifications from the mobile app to receive alerts
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {subscriptions.map((sub) => (
            <div key={sub.id} className="space-y-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Bell className="w-4 h-4" />
                <span className="font-mono">{sub.deviceId}</span>
                <span className="text-xs">
                  · Last active {new Date(sub.lastUsedAt).toLocaleDateString()}
                </span>
              </div>

              {/* On Complete */}
              <div className="flex items-center justify-between p-4 rounded-lg border border-border hover:bg-accent/50 transition-colors">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <CheckCircle className="w-5 h-5 text-green-500 flex-shrink-0" />
                  <div className="min-w-0">
                    <Label className="text-base font-medium cursor-pointer">
                      Agent Completed
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Notify when an agent finishes its task
                    </p>
                  </div>
                </div>
                <Switch
                  checked={sub.preferences.onComplete}
                  onCheckedChange={(v) => void handleToggle(sub.id, 'onComplete', v)}
                  className="flex-shrink-0"
                />
              </div>

              {/* On Error */}
              <div className="flex items-center justify-between p-4 rounded-lg border border-border hover:bg-accent/50 transition-colors">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
                  <div className="min-w-0">
                    <Label className="text-base font-medium cursor-pointer">
                      Agent Error
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Notify when an agent encounters an error
                    </p>
                  </div>
                </div>
                <Switch
                  checked={sub.preferences.onError}
                  onCheckedChange={(v) => void handleToggle(sub.id, 'onError', v)}
                  className="flex-shrink-0"
                />
              </div>

              {/* On Needs Input */}
              <div className="flex items-center justify-between p-4 rounded-lg border border-border hover:bg-accent/50 transition-colors">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <MessageCircle className="w-5 h-5 text-blue-500 flex-shrink-0" />
                  <div className="min-w-0">
                    <Label className="text-base font-medium cursor-pointer">
                      Agent Needs Input
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Notify when an agent is waiting for your response
                    </p>
                  </div>
                </div>
                <Switch
                  checked={sub.preferences.onNeedsInput}
                  onCheckedChange={(v) => void handleToggle(sub.id, 'onNeedsInput', v)}
                  className="flex-shrink-0"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
