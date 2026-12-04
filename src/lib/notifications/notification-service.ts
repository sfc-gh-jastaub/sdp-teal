// ═══════════════════════════════════════════════════════════════
// v5.0 W6: In-App Notification Service
// ═══════════════════════════════════════════════════════════════

import { apiFetch } from "@/lib/api-fetch";

export interface Notification {
  notificationId: string;
  eventType: string;
  title: string;
  body: string;
  link: string;
  isRead: boolean;
  createdAt: string;
}

export async function fetchNotifications(): Promise<Notification[]> {
  try {
    const data = await apiFetch<Notification[]>("/api/notifications");
    return data || [];
  } catch {
    return [];
  }
}

export async function markAsRead(notificationId: string): Promise<void> {
  await apiFetch("/api/notifications", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ notificationId, isRead: true }),
  });
}

export async function markAllAsRead(): Promise<void> {
  await apiFetch("/api/notifications", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ markAllRead: true }),
  });
}
