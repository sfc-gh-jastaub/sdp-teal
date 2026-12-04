"use client";
import { useState, useEffect } from "react";
import { ChartCard, SeriesConfig, ChartType } from "@/components/chart-picker";
import { apiFetch } from "@/lib/api-fetch";
import { MultiChart } from "@/components/multi-chart";
import { Activity, RefreshCw, CheckCircle2, AlertTriangle, XCircle } from "lucide-react";

// Baseline shown until (and merged with) live FACT_AI_AUDIT rows from /api/ml-health.
const BASELINE = {
  models: [
    { model_id: "m1", model_name: "Revenue Baseline", series_count: 36, mape: 6.8, status: "PASS", features_used: [], last_trained: "2026-10-01" },
    { model_id: "m2", model_name: "Revenue + Price/Volume Drivers", series_count: 36, mape: 4.2, status: "PASS", features_used: ["Price", "Volume"], last_trained: "2026-10-01" },
    { model_id: "m3", model_name: "OpEx Feature-Enhanced", series_count: 48, mape: 9.5, status: "PASS", features_used: ["Headcount", "Activity"], last_trained: "2026-09-28" },
    { model_id: "m4", model_name: "COGS Experimental", series_count: 24, mape: 22.4, status: "WATCH", features_used: ["FX", "Freight"], last_trained: "2026-09-20" },
  ],
  accuracy_trend: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep"].map((month, i) => ({
    month, Baseline: +(9.5 - i * 0.3).toFixed(1), "Feature-Enhanced": +(7.8 - i * 0.4).toFixed(1), Experimental: +(26 - i * 0.6).toFixed(1),
  })),
  agent_performance: [
    { agent_name: "Forecast Agent", runs_7d: 42, proposals: 118, accept_rate: 78, avg_confidence: 0.86, trend: [62, 66, 70, 71, 74, 76, 78] },
    { agent_name: "Variance Agent", runs_7d: 35, proposals: 74, accept_rate: 64, avg_confidence: 0.79, trend: [55, 58, 57, 61, 60, 63, 64] },
    { agent_name: "Scenario Agent", runs_7d: 14, proposals: 22, accept_rate: 45, avg_confidence: 0.71, trend: [50, 48, 47, 44, 46, 45, 45] },
  ],
  override_rates: [
    { dimension: "Segment A", override_rate: 12 }, { dimension: "Segment B", override_rate: 9 },
    { dimension: "Segment C", override_rate: 18 }, { dimension: "Segment D", override_rate: 7 }, { dimension: "Segment E", override_rate: 24 },
  ],
};

export default function ObservabilityPage() {
  const [data, setData] = useState<any>(BASELINE);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    apiFetch<any>("/api/ml-health", { credentials: "include" }).then(d => {
      if (Array.isArray(d) && d.length) {
        setData({ ...BASELINE, agent_performance: d.map((m: any) => {
          const total = Number(m.totalSuggestions) || 0, acc = Number(m.accepted) || 0, rate = total ? Math.round(acc / total * 100) : 0;
          return { agent_name: m.modelName, runs_7d: total, proposals: total, accept_rate: rate, avg_confidence: Number(m.avgConfidence) || 0, trend: Array(7).fill(rate) };
        }) });
      } else if (d && !Array.isArray(d) && Array.isArray(d.models)) setData({ ...BASELINE, ...d });
    });
  }, []);

  if (!data) return <div style={{ padding: 40, color: "var(--text-muted)" }}>Loading...</div>;

  const handleRefresh = async () => {
    setRefreshing(true);
    await new Promise(r => setTimeout(r, 1500));
    setRefreshing(false);
  };

  const statusIcon = (status: string) => {
    if (status === "PASS") return <CheckCircle2 size={14} style={{ color: "var(--accent)" }} />;
    if (status === "WATCH") return <AlertTriangle size={14} style={{ color: "var(--warning)" }} />;
    return <XCircle size={14} style={{ color: "var(--error)" }} />;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Banner */}
      <div className="phase-banner">
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <Activity size={18} style={{ color: "var(--accent)" }} />
          <h2 style={{ fontSize: 20, fontWeight: 700, color: "var(--text-primary)" }}>AI & ML Observability</h2>
        </div>
        <p style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>Model health, agent performance, and forecast accuracy — powered by Snowflake ML</p>
        <button onClick={handleRefresh} className="btn-primary" style={{ marginTop: 12, display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
          <RefreshCw size={12} className={refreshing ? "animate-spin" : ""} /> {refreshing ? "Refreshing..." : "Refresh Forecast Models"}
        </button>
      </div>

      {/* Model Registry */}
      <div className="card">
        <h3 style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", marginBottom: 12 }}>Model Registry — SNOWFLAKE.ML.FORECAST</h3>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
              <th style={{ textAlign: "left", padding: "8px 10px", color: "var(--text-muted)", fontWeight: 500 }}>Model</th>
              <th style={{ textAlign: "center", padding: "8px 10px", color: "var(--text-muted)", fontWeight: 500 }}>Series</th>
              <th style={{ textAlign: "center", padding: "8px 10px", color: "var(--text-muted)", fontWeight: 500 }}>MAPE</th>
              <th style={{ textAlign: "center", padding: "8px 10px", color: "var(--text-muted)", fontWeight: 500 }}>Status</th>
              <th style={{ textAlign: "left", padding: "8px 10px", color: "var(--text-muted)", fontWeight: 500 }}>Features</th>
              <th style={{ textAlign: "right", padding: "8px 10px", color: "var(--text-muted)", fontWeight: 500 }}>Last Trained</th>
            </tr>
          </thead>
          <tbody>
            {data.models.map((m: any) => (
              <tr key={m.model_id} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                <td style={{ padding: "8px 10px", color: "var(--text-primary)", fontWeight: 500 }}>{m.model_name}</td>
                <td style={{ textAlign: "center", padding: "8px 10px", color: "var(--text-secondary)" }}>{m.series_count}</td>
                <td style={{ textAlign: "center", padding: "8px 10px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "center" }}>
                    <div style={{ width: 60, height: 6, borderRadius: 3, background: "var(--bg-hover)", overflow: "hidden" }}>
                      <div style={{ width: `${Math.min(m.mape / 35 * 100, 100)}%`, height: "100%", borderRadius: 3, background: m.status === "PASS" ? "var(--accent)" : m.status === "WATCH" ? "var(--warning)" : "var(--error)" }} />
                    </div>
                    <span style={{ fontSize: 11, color: "var(--text-primary)", fontWeight: 600 }}>{m.mape}%</span>
                  </div>
                </td>
                <td style={{ textAlign: "center", padding: "8px 10px" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>{statusIcon(m.status)} <span style={{ fontSize: 10, fontWeight: 600 }}>{m.status}</span></span>
                </td>
                <td style={{ padding: "8px 10px", color: "var(--text-secondary)", fontSize: 10 }}>{m.features_used?.length > 0 ? m.features_used.join(", ") : "None (baseline)"}</td>
                <td style={{ textAlign: "right", padding: "8px 10px", color: "var(--text-muted)", fontSize: 11 }}>{m.last_trained}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Accuracy Trend */}
      <ChartCard title="Forecast Accuracy Trend (MAPE %)" subtitle="Lower is better — PASS threshold at 20%" chartId="obs-accuracy" defaultType="line" height={260} seriesNames={["Baseline", "Feature-Enhanced", "Experimental"]}>
        {(series: SeriesConfig[], showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => (
          <MultiChart data={data.accuracy_trend} series={series} globalType={globalType} height={h} xKey="month" labelConfig={labelCfg} />
        )}
      </ChartCard>

      {/* Agent Performance */}
      <div className="card">
        <h3 style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", marginBottom: 12 }}>Agent Performance (7-day rolling)</h3>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
              <th style={{ textAlign: "left", padding: "8px 10px", color: "var(--text-muted)", fontWeight: 500 }}>Agent</th>
              <th style={{ textAlign: "center", padding: "8px 10px", color: "var(--text-muted)", fontWeight: 500 }}>Runs</th>
              <th style={{ textAlign: "center", padding: "8px 10px", color: "var(--text-muted)", fontWeight: 500 }}>Proposals</th>
              <th style={{ textAlign: "center", padding: "8px 10px", color: "var(--text-muted)", fontWeight: 500 }}>Accept Rate</th>
              <th style={{ textAlign: "center", padding: "8px 10px", color: "var(--text-muted)", fontWeight: 500 }}>Avg Confidence</th>
              <th style={{ textAlign: "center", padding: "8px 10px", color: "var(--text-muted)", fontWeight: 500 }}>Trend</th>
            </tr>
          </thead>
          <tbody>
            {data.agent_performance.map((a: any) => (
              <tr key={a.agent_name} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                <td style={{ padding: "8px 10px", color: "var(--text-primary)", fontWeight: 500 }}>{a.agent_name}</td>
                <td style={{ textAlign: "center", padding: "8px 10px", color: "var(--text-secondary)" }}>{a.runs_7d}</td>
                <td style={{ textAlign: "center", padding: "8px 10px", color: "var(--text-secondary)" }}>{a.proposals}</td>
                <td style={{ textAlign: "center", padding: "8px 10px" }}>
                  <span style={{ fontWeight: 600, color: a.accept_rate >= 70 ? "var(--accent)" : a.accept_rate >= 50 ? "var(--warning)" : "var(--error)" }}>{a.accept_rate}%</span>
                </td>
                <td style={{ textAlign: "center", padding: "8px 10px", color: "var(--text-secondary)" }}>{(a.avg_confidence * 100).toFixed(0)}%</td>
                <td style={{ textAlign: "center", padding: "8px 10px" }}>
                  <div style={{ display: "inline-flex", gap: 1, alignItems: "flex-end", height: 16 }}>
                    {(a.trend || []).map((v: number, i: number) => (
                      <div key={i} style={{ width: 4, height: `${(v / 100) * 16}px`, borderRadius: 1, background: i === a.trend.length - 1 ? "var(--accent)" : "var(--accent-dark)", opacity: i === a.trend.length - 1 ? 1 : 0.5 }} />
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Override Rate */}
      <ChartCard title="Planner Override Rate by Product Pillar" subtitle="% of ML forecasts manually adjusted by planners" chartId="obs-overrides" defaultType="horizontal-bar" height={240} seriesNames={["Override Rate %"]}>
        {(series: SeriesConfig[], showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => (
          <MultiChart data={data.override_rates.map((d: any) => ({ dimension: d.dimension, "Override Rate %": d.override_rate }))} series={series} globalType={globalType} height={h} xKey="dimension" labelConfig={labelCfg} />
        )}
      </ChartCard>
    </div>
  );
}
