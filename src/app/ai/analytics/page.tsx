"use client";
import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "@/lib/api-fetch";

interface AnalyticsData {
  totalSuggestions: number; accepted: number; rejected: number; modified: number; expired: number;
  acceptanceRate: number; avgConfidence: number;
  accuracyByModule: Array<{ module: string; mape: number; count: number }>;
  accuracyOverTime: Array<{ period: string; mape: number }>;
  driftAlert: boolean; driftPct: number;
}

export default function AiAnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const d = await apiFetch<AnalyticsData>("/api/ai/analytics");
      setData(d);
    } catch {
      setData({
        totalSuggestions: 0, accepted: 0, rejected: 0, modified: 0, expired: 0,
        acceptanceRate: 0, avgConfidence: 0, accuracyByModule: [], accuracyOverTime: [], driftAlert: false, driftPct: 0,
      });
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  if (loading) return <div style={{ padding: 40, textAlign: "center", color: "var(--text-muted)" }}>Loading AI analytics...</div>;
  if (!data) return null;

  const actionBreakdown = [
    { label: "Accepted", value: data.accepted, color: "#166534", bg: "#dcfce7" },
    { label: "Rejected", value: data.rejected, color: "#991b1b", bg: "#fee2e2" },
    { label: "Modified", value: data.modified, color: "#1e40af", bg: "#dbeafe" },
    { label: "Expired", value: data.expired, color: "#6b7280", bg: "#f1f5f9" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <h1 style={{ font: "var(--font-heading)", color: "var(--text-primary)", margin: 0 }}>AI Impact Analytics</h1>
        <p style={{ font: "var(--font-body)", color: "var(--text-muted)", marginTop: 4 }}>
          Measure AI suggestion accuracy, acceptance rates, and model drift.
        </p>
      </div>

      {data.driftAlert && (
        <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 8, padding: 12, display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 16 }}>Warning:</span>
          <span style={{ fontSize: 12, color: "#991b1b" }}>
            Model drift detected — MAPE increased {data.driftPct.toFixed(1)}% from 6-month average. Consider retraining.
          </span>
        </div>
      )}

      {/* KPI Row */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16, textAlign: "center" }}>
          <div style={{ fontSize: 28, fontWeight: 700, color: "var(--text-primary)" }}>{data.totalSuggestions.toLocaleString()}</div>
          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Total Suggestions</div>
        </div>
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16, textAlign: "center" }}>
          <div style={{ fontSize: 28, fontWeight: 700, color: "#166534" }}>{(data.acceptanceRate * 100).toFixed(1)}%</div>
          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Acceptance Rate</div>
        </div>
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16, textAlign: "center" }}>
          <div style={{ fontSize: 28, fontWeight: 700, color: "#1E5FA0" }}>{(data.avgConfidence * 100).toFixed(0)}%</div>
          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Avg Confidence</div>
        </div>
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16, textAlign: "center" }}>
          <div style={{ fontSize: 28, fontWeight: 700, color: data.driftAlert ? "#991b1b" : "#166534" }}>
            {data.accuracyOverTime.length > 0 ? `${data.accuracyOverTime[data.accuracyOverTime.length - 1].mape.toFixed(1)}%` : "—"}
          </div>
          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Current MAPE</div>
        </div>
      </div>

      {/* Action Breakdown */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16 }}>
        <h2 style={{ fontSize: 13, fontWeight: 600, margin: "0 0 12px" }}>Suggestion Outcomes</h2>
        <div style={{ display: "flex", gap: 12 }}>
          {actionBreakdown.map(a => (
            <div key={a.label} style={{ flex: 1, background: a.bg, borderRadius: 6, padding: 12, textAlign: "center" }}>
              <div style={{ fontSize: 20, fontWeight: 700, color: a.color }}>{a.value}</div>
              <div style={{ fontSize: 10, color: a.color }}>{a.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Accuracy by Module */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16 }}>
        <h2 style={{ fontSize: 13, fontWeight: 600, margin: "0 0 12px" }}>Accuracy by Module (MAPE)</h2>
        {data.accuracyByModule.length === 0 ? (
          <div style={{ padding: 16, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>No accuracy data yet — actuals needed to measure.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {data.accuracyByModule.map(m => (
              <div key={m.module} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 100, fontSize: 11, fontWeight: 500 }}>{m.module}</span>
                <div style={{ flex: 1, height: 16, background: "#f1f5f9", borderRadius: 8, overflow: "hidden" }}>
                  <div style={{ width: `${Math.min(100, (1 - m.mape / 100) * 100)}%`, height: "100%", background: m.mape < 10 ? "#10b981" : m.mape < 20 ? "#f59e0b" : "#ef4444", borderRadius: 8 }} />
                </div>
                <span style={{ width: 60, textAlign: "right", fontSize: 11, fontWeight: 600, color: m.mape < 10 ? "#166534" : m.mape < 20 ? "#92400e" : "#991b1b" }}>{m.mape.toFixed(1)}%</span>
                <span style={{ width: 40, textAlign: "right", fontSize: 10, color: "var(--text-muted)" }}>n={m.count}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
