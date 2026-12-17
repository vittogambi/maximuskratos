import { fetchAuthed } from '@/lib/api';

export type NotificationPreferenceView = {
  id: string;
  enabled: boolean;
  inAppEnabled: boolean;
  webPushEnabled: boolean;
  emailEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  timezone: string;
  leadMinutes: number;
  enabledKinds: string[];
};

export type NotificationItemView = {
  id: string;
  dedupKey: string;
  kind: string;
  title: string;
  body: string;
  href: string;
  status: string;
  readAt: string | null;
  createdAt: string;
};

export type NotificationsInboxView = {
  items: NotificationItemView[];
  unreadCount: number;
  preferences: NotificationPreferenceView;
  sandboxMode: boolean;
};

async function req<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetchAuthed(token, path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export const fetchNotificationsUnreadCount = (token: string) =>
  req<{ unreadCount: number }>('/api/v1/notifications/unread-count', token);

export const fetchNotificationsInbox = (token: string) =>
  req<NotificationsInboxView>('/api/v1/notifications', token);

export const updateNotificationPreferences = (
  token: string,
  body: Partial<Pick<NotificationPreferenceView, 'enabled' | 'inAppEnabled' | 'webPushEnabled' | 'emailEnabled' | 'quietStart' | 'quietEnd' | 'timezone' | 'leadMinutes' | 'enabledKinds'>>,
) =>
  req<NotificationPreferenceView>('/api/v1/notifications/preferences', token, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });

export const markNotificationRead = (token: string, id: string) =>
  req<NotificationItemView>(`/api/v1/notifications/${encodeURIComponent(id)}/read`, token, { method: 'POST' });

export const dismissNotification = (token: string, id: string) =>
  req<NotificationItemView>(`/api/v1/notifications/${encodeURIComponent(id)}/dismiss`, token, { method: 'POST' });

export const markAllNotificationsRead = (token: string) =>
  req<{ updated: number }>('/api/v1/notifications/read-all', token, { method: 'POST' });
