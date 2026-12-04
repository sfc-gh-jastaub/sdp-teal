"use client";
import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "@/lib/api-fetch";

interface CalendarEvent { eventId: string; cycleId: string; eventType: string; eventName: string; startDate: string; endDate: string | null; entityId: string | null; responsibleRole: string | null; isAutoLock: boolean; colorHex: string | null; }

const EVENT_TYPES = ["OPEN", "SUBMISSION_DEADLINE", "REVIEW_WINDOW", "LOCK_DATE", "BOARD_DATE"];
const EVENT_COLORS: Record<string, string> = { OPEN: "#3b82f6", SUBMISSION_DEADLINE: "#f59e0b", REVIEW_WINDOW: "#10b981", LOCK_DATE: "#ef4444", BOARD_DATE: "#8b5cf6" };
const EVENT_ICONS: Record<string, string> = { OPEN: "▶", SUBMISSION_DEADLINE: "◆", REVIEW_WINDOW: "▬", LOCK_DATE: "|", BOARD_DATE: "★" };

export default function PlanningCalendarPage() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    try { const data = await apiFetch<CalendarEvent[]>("/api/calendar"); setEvents(data || []); }
    catch { setEvents([]); } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchEvents(); }, [fetchEvents]);

  const cycles = [...new Set(events.map(e => e.cycleId))];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div>
        <h1 style={{ font: "var(--font-heading)", color: "var(--text-primary)", margin: 0 }}>Planning Calendar</h1>
        <p style={{ font: "var(--font-body)", color: "var(--text-muted)", marginTop: 4 }}>
          Visual timeline of planning cycles, submission deadlines, review windows, and lock dates.
        </p>
      </div>

      {/* Legend */}
      <div style={{ display: "flex", gap: 16, fontSize: 11 }}>
        {EVENT_TYPES.map(t => (
          <span key={t} style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span style={{ color: EVENT_COLORS[t], fontSize: 14 }}>{EVENT_ICONS[t]}</span>
            <span style={{ color: "var(--text-muted)" }}>{t.replace(/_/g, " ")}</span>
          </span>
        ))}
      </div>

      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        {loading ? (
          <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>Loading calendar...</div>
        ) : events.length === 0 ? (
          <div style={{ padding: 40, textAlign: "center" }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", marginBottom: 4 }}>No planning events configured</div>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Add events to define your planning cycle timeline.</div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {cycles.map(cycleId => {
              const cycleEvents = events.filter(e => e.cycleId === cycleId).sort((a, b) => a.startDate.localeCompare(b.startDate));
              return (
                <div key={cycleId}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 8 }}>{cycleId}</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 4, paddingLeft: 16, borderLeft: "2px solid var(--bg-card-border)" }}>
                    {cycleEvents.map(e => {
                      const color = e.colorHex || EVENT_COLORS[e.eventType] || "#6b7280";
                      const now = new Date().toISOString().slice(0, 10);
                      const isPast = e.endDate ? e.endDate < now : e.startDate < now;
                      const isActive = e.startDate <= now && (!e.endDate || e.endDate >= now);
                      return (
                        <div key={e.eventId} style={{
                          display: "flex", alignItems: "center", gap: 8, padding: "6px 12px", borderRadius: 6,
                          background: isActive ? `${color}15` : "transparent",
                          opacity: isPast ? 0.5 : 1,
                          borderLeft: `3px solid ${color}`,
                        }}>
                          <span style={{ color, fontSize: 16, width: 20, textAlign: "center" }}>{EVENT_ICONS[e.eventType] || "●"}</span>
                          <div style={{ flex: 1 }}>
                            <span style={{ fontSize: 12, fontWeight: 600 }}>{e.eventName}</span>
                            {e.responsibleRole && <span style={{ fontSize: 10, color: "var(--text-muted)", marginLeft: 8 }}>({e.responsibleRole})</span>}
                          </div>
                          <div style={{ fontSize: 10, color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                            {e.startDate}{e.endDate ? ` → ${e.endDate}` : ""}
                          </div>
                          {e.isAutoLock && <span style={{ fontSize: 9, padding: "1px 6px", borderRadius: 3, background: "#fee2e2", color: "#991b1b" }}>AUTO-LOCK</span>}
                          {isActive && <span style={{ fontSize: 9, padding: "1px 6px", borderRadius: 3, background: "#dcfce7", color: "#166534" }}>ACTIVE</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
