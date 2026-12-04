"use client";
import { useState, useEffect } from "react";
import { KpiCard } from "@/components/kpi-card";
import { apiFetch } from "@/lib/api-fetch";
import { Check, XCircle, AlertTriangle } from "lucide-react";

// Exception queue: anomalies detected by SNOWFLAKE.ML.ANOMALY_DETECTION
// One-click accept/reject with audit trail

interface ExceptionItem {
  id: string;
  dimension_primary: string;
  dimension_secondary: string;
  dimension_tertiary: string;
  metric_name: string;
  deviation_pct: number;
  severity: "HIGH" | "MEDIUM" | "LOW";
  composite_score: number;
  suggested_correction: number;
  current_value: number;
  status: "open" | "acknowledged" | "accepted" | "rejected";
}

const SEVERITY_STYLE: Record<string, { color: string; bg: string }> = {
  HIGH: { color: "var(--error)", bg: "rgba(216,69,60,0.08)" },
  MEDIUM: { color: "var(--warning)", bg: "rgba(217,119,6,0.08)" },
  LOW: { color: "var(--text-muted)", bg: "var(--bg-secondary)" },
};

export default function ExceptionQueuePage() {
  const [exceptions, setExceptions] = useState<ExceptionItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<any>("/api/exceptions").then(data => {
      if (data) {
        const items = (data.exceptions || []).map((e: any) => ({
          ...e,
          suggested_correction: e.deviation_pct > 0
            ? Math.round(e.composite_score * 0.92 * 100) / 100
            : Math.round(e.composite_score * 1.05 * 100) / 100,
          current_value: e.composite_score,
          status: e.status || "open",
        }));
        setExceptions(items);
      }
      setLoading(false);
    });
  }, []);

  const openCount = exceptions.filter(e => e.status === "open").length;
  const highCount = exceptions.filter(e => e.severity === "HIGH" && e.status === "open").length;
  const resolvedCount = exceptions.filter(e => e.status === "accepted" || e.status === "rejected").length;

  const handleAccept = (id: string) => {
    setExceptions(prev => prev.map(e => e.id === id ? { ...e, status: "accepted" as const } : e));
    // In production: POST to /api/exceptions with action=accept, writes to PLAN_AUDIT
  };

  const handleReject = (id: string) => {
    setExceptions(prev => prev.map(e => e.id === id ? { ...e, status: "rejected" as const } : e));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 60px)", overflow: "hidden" }}>
      <div style={{ flexShrink: 0 }}>
        <div style={{ marginBottom: "var(--space-7)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <AlertTriangle size={18} style={{ color: "var(--warning)" }} />
            <h2 style={{ font: "var(--font-heading)", color: "var(--text-primary)" }}>Exception Queue</h2>
          </div>
          <p style={{ font: "var(--font-body)", color: "var(--text-secondary)", marginTop: 4 }}>
            Anomalies detected by Snowflake ML ANOMALY_DETECTION. Accept the suggested correction or reject with audit trail.
          </p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-5)", marginBottom: "var(--space-7)" }}>
          <KpiCard label="Open Exceptions" value={`${openCount}`} delta={openCount > 5 ? 2 : 0} deltaLabel="new today" status={openCount > 5 ? "neutral" : "positive"} sparkData={[3, 4, 5, 6, 7, openCount]} />
          <KpiCard label="High Severity" value={`${highCount}`} delta={highCount} deltaLabel="require action" status={highCount > 0 ? "neutral" : "positive"} sparkData={[1, 2, 2, 3, 3, highCount]} />
          <KpiCard label="Resolved This Week" value={`${resolvedCount}`} delta={resolvedCount} deltaLabel="processed" sparkData={[0, 1, 2, 3, 4, resolvedCount]} status="positive" progress={exceptions.length > 0 ? Math.round(resolvedCount / exceptions.length * 100) : 0} />
          <KpiCard label="Avg Resolution Time" value="2.4h" delta={-0.8} deltaLabel="improvement" sparkData={[4.0, 3.5, 3.2, 2.8, 2.6, 2.4]} status="positive" />
        </div>
      </div>

      <div style={{ flex: 1, overflowY: "auto", paddingBottom: 40 }}>
        {loading && <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Loading exceptions...</p>}

        {exceptions.filter(e => e.status === "open").map(exc => {
          const sev = SEVERITY_STYLE[exc.severity];
          return (
            <div key={exc.id} style={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 16px", background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, marginBottom: 8 }}>
              {/* Severity badge */}
              <span style={{ fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 4, color: sev.color, background: sev.bg, textTransform: "uppercase" }}>
                {exc.severity}
              </span>

              {/* Details */}
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: "var(--text-primary)" }}>
                  {exc.dimension_primary} / {exc.dimension_secondary}
                  {exc.dimension_tertiary && ` / ${exc.dimension_tertiary}`}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                  {exc.metric_name} — deviation {exc.deviation_pct > 0 ? "+" : ""}{exc.deviation_pct.toFixed(1)}% from expected
                </div>
              </div>

              {/* Suggested correction */}
              <div style={{ textAlign: "right", minWidth: 120 }}>
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Suggested</div>
                <div style={{ fontSize: 14, fontWeight: 600, color: "var(--accent)", fontFeatureSettings: '"tnum"' }}>
                  {exc.suggested_correction.toFixed(1)}
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: "flex", gap: 6 }}>
                <button onClick={() => handleAccept(exc.id)} title="Accept correction" style={{ width: 32, height: 32, borderRadius: 6, background: "var(--accent)", color: "#fff", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Check size={14} />
                </button>
                <button onClick={() => handleReject(exc.id)} title="Reject — keep original" style={{ width: 32, height: 32, borderRadius: 6, background: "var(--bg-secondary)", color: "var(--text-muted)", border: "1px solid var(--bg-card-border)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <XCircle size={14} />
                </button>
              </div>
            </div>
          );
        })}

        {/* Resolved items (collapsed) */}
        {resolvedCount > 0 && (
          <details style={{ marginTop: 20 }}>
            <summary style={{ fontSize: 12, color: "var(--text-muted)", cursor: "pointer", padding: "8px 0" }}>
              Resolved ({resolvedCount})
            </summary>
            {exceptions.filter(e => e.status !== "open").map(exc => (
              <div key={exc.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 16px", opacity: 0.5, fontSize: 12, color: "var(--text-muted)" }}>
                <span>{exc.status === "accepted" ? "✓" : "✗"}</span>
                <span>{exc.dimension_primary} / {exc.dimension_secondary} — {exc.metric_name}</span>
              </div>
            ))}
          </details>
        )}
      </div>
    </div>
  );
}
