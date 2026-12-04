"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { fetchNotifications, markAsRead, markAllAsRead, type Notification } from "@/lib/notifications/notification-service";

export function NotificationBell() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const data = await fetchNotifications();
    setNotifications(data);
  }, []);

  useEffect(() => { load(); const interval = setInterval(load, 30000); return () => clearInterval(interval); }, [load]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const unread = notifications.filter(n => !n.isRead).length;

  const handleRead = async (id: string) => {
    await markAsRead(id);
    setNotifications(prev => prev.map(n => n.notificationId === id ? { ...n, isRead: true } : n));
  };

  const handleMarkAll = async () => {
    await markAllAsRead();
    setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
  };

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button onClick={() => setOpen(!open)} style={{
        width: 32, height: 32, borderRadius: "50%", border: "1px solid var(--bg-card-border)",
        background: "white", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 14, position: "relative",
      }}>
        🔔
        {unread > 0 && (
          <span style={{
            position: "absolute", top: -2, right: -2, width: 16, height: 16, borderRadius: "50%",
            background: "#ef4444", color: "white", fontSize: 9, fontWeight: 700,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div style={{
          position: "absolute", top: 36, right: 0, width: 340, maxHeight: 400,
          background: "white", border: "1px solid var(--bg-card-border)", borderRadius: 8,
          boxShadow: "0 4px 12px rgba(0,0,0,0.15)", overflow: "hidden", zIndex: 100,
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", borderBottom: "1px solid var(--bg-card-border)" }}>
            <span style={{ fontSize: 13, fontWeight: 700 }}>Notifications</span>
            {unread > 0 && (
              <button onClick={handleMarkAll} style={{ fontSize: 10, color: "#1E5FA0", background: "none", border: "none", cursor: "pointer" }}>
                Mark all read
              </button>
            )}
          </div>
          <div style={{ overflow: "auto", maxHeight: 340 }}>
            {notifications.length === 0 ? (
              <div style={{ padding: 24, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>No notifications</div>
            ) : (
              notifications.slice(0, 20).map(n => (
                <div key={n.notificationId} onClick={() => handleRead(n.notificationId)} style={{
                  padding: "8px 12px", borderBottom: "1px solid var(--bg-card-border)", cursor: "pointer",
                  background: n.isRead ? "white" : "#eff6ff",
                }}>
                  <div style={{ fontSize: 12, fontWeight: n.isRead ? 400 : 600, color: "var(--text-primary)" }}>{n.title}</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>{n.body}</div>
                  <div style={{ fontSize: 9, color: "var(--text-muted)", marginTop: 4 }}>
                    {n.createdAt ? new Date(n.createdAt).toLocaleString() : ""}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
