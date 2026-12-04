"use client";
import { useState } from "react";
import { ChevronDown, X, CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { CONFIG } from "@/lib/industry-config-data";

interface MLModel {
  model_id: string;
  model_name: string;
  series_count: number;
  horizon_months: number;
  mape: number;
  status: string;
  features_used: string[];
  last_trained: string;
  last_inference: string;
}

// CUSTOMIZE: Replace with customer-specific models during Phase 4C generation.
// Data is inline (not fetched) because SPCS ingress auth intercepts client-side API calls.
const MODELS: MLModel[] = [
  { model_id: "ape-forecast-v3", model_name: "APE & NBP Forecast", series_count: 144, horizon_months: 18, mape: 3.4, status: "PASS", features_used: ["market_channel_seasonality", "mcv_arrivals_hk", "bancassurance_partner_leads", "agency_activity_ratio", "ust_10y"], last_trained: "1 day ago", last_inference: "today" },
  { model_id: "medical-trend-v2", model_name: "Medical Claims Trend", series_count: 66, horizon_months: 12, mape: 5.9, status: "PASS", features_used: ["claims_per_1000_lives", "hospital_tariff_index", "diagnostics_mix", "repricing_calendar"], last_trained: "4 days ago", last_inference: "today" },
  { model_id: "lapse-persistency-v2", model_name: "Lapse & Persistency", series_count: 210, horizon_months: 24, mape: 7.4, status: "WATCH", features_used: ["policy_anniversary", "usd_hkd_rates", "crediting_rate_gap", "mcv_cohort_flag", "premium_holiday_use"], last_trained: "18 days ago", last_inference: "today" },
  { model_id: "csm-release-v1", model_name: "CSM Release Projection", series_count: 96, horizon_months: 36, mape: 2.1, status: "PASS", features_used: ["coverage_units", "portfolio_group", "locked_in_rates", "new_business_csm"], last_trained: "6 days ago", last_inference: "today" },
  { model_id: "anomaly-detector", model_name: "Anomaly Detector", series_count: 1400, horizon_months: 1, mape: 0, status: "PASS", features_used: ["all_pl_lines", "ci_width", "divergence", "materiality"], last_trained: "1 day ago", last_inference: "today" },
];

// Planner override rate on ML proposals, by business unit (labels from CONFIG)
const OVERRIDE_RATES = CONFIG.dimensions.secondary.values.slice(0, 5).map((bu, i) => ({
  dimension: bu,
  override_rate: [18, 32, 24, 9, 14][i],
}));

export function MLHealthCard() {
  const [expanded, setExpanded] = useState(false);
  const models = MODELS;

  const passCount = models.filter(m => m.status === "PASS").length;
  const watchCount = models.filter(m => m.status === "WATCH").length;
  const failCount = models.filter(m => m.status === "FAIL").length;
  const bestMape = models.filter(m => m.mape > 0).sort((a, b) => a.mape - b.mape)[0];

  const statusIcon = (status: string) => {
    if (status === "PASS") return <CheckCircle2 size={14} style={{ color: "var(--accent)" }} />;
    if (status === "WATCH") return <AlertTriangle size={14} style={{ color: "var(--warning)" }} />;
    return <XCircle size={14} style={{ color: "var(--error)" }} />;
  };

  return (
    <>
      <div className="card expandable-card" style={{ padding: "1rem 1.25rem", cursor: "pointer" }} onClick={() => setExpanded(true)}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h4 style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", textTransform: "uppercase" }}>ML Model Health</h4>
          <ChevronDown size={14} style={{ color: "var(--text-muted)" }} />
        </div>
        <div style={{ display: "flex", gap: 12, marginBottom: 8 }}>
          {passCount > 0 && <div style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--accent)" }} /><span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{passCount} PASS</span></div>}
          {watchCount > 0 && <div style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--warning)" }} /><span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{watchCount} WATCH</span></div>}
          {failCount > 0 && <div style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--error)" }} /><span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{failCount} FAIL</span></div>}
        </div>
        <p style={{ fontSize: 11, color: "var(--text-muted)" }}>Best MAPE: {bestMape ? `${bestMape.mape}%` : "—"} — production grade</p>
        <div style={{ marginTop: 8, padding: "4px 8px", background: "rgba(41,181,232,0.08)", borderRadius: 4, display: "inline-block" }}>
          <span style={{ fontSize: 9, color: "var(--accent)", fontWeight: 600 }}>Powered by SNOWFLAKE.ML.FORECAST</span>
        </div>
      </div>

      {expanded && (
        <>
          <div onClick={() => setExpanded(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 60 }} />
          <div style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: 760, maxHeight: "80vh", background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 12, zIndex: 65, display: "flex", flexDirection: "column", overflow: "hidden" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1rem 1.5rem", borderBottom: "1px solid var(--bg-card-border)" }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)" }}>ML Forecast Model Registry</h3>
                <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>Native Snowflake ML models trained on planning data</p>
              </div>
              <button onClick={() => setExpanded(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}><X size={18} /></button>
            </div>
            <div style={{ padding: "0.75rem 1.5rem", borderBottom: "1px solid var(--bg-card-border)", background: "rgba(41,181,232,0.04)" }}>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <span style={{ fontSize: 10, padding: "3px 8px", borderRadius: 4, background: "rgba(41,181,232,0.12)", color: "var(--accent)", fontWeight: 600 }}>SNOWFLAKE.ML.FORECAST (native time-series)</span>
                <span style={{ fontSize: 10, padding: "3px 8px", borderRadius: 4, background: "rgba(41,181,232,0.12)", color: "var(--accent)", fontWeight: 600 }}>Snowflake Model Registry (versioning)</span>
                <span style={{ fontSize: 10, padding: "3px 8px", borderRadius: 4, background: "rgba(41,181,232,0.12)", color: "var(--accent)", fontWeight: 600 }}>Snowpark ML (feature engineering)</span>
              </div>
              <p style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 6 }}>Models trained using SNOWFLAKE.ML.FORECAST with exogenous features. CI width drives exception detection. MAPE &lt; 20% = production grade.</p>
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: "1rem 1.5rem" }}>
              <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid var(--bg-card-border)" }}>
                    <th style={{ textAlign: "left", padding: "8px 10px", color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Model</th>
                    <th style={{ textAlign: "center", padding: "8px 10px", color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Status</th>
                    <th style={{ textAlign: "right", padding: "8px 10px", color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>MAPE</th>
                    <th style={{ textAlign: "right", padding: "8px 10px", color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Series</th>
                    <th style={{ textAlign: "right", padding: "8px 10px", color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Horizon</th>
                    <th style={{ textAlign: "left", padding: "8px 10px", color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Features</th>
                    <th style={{ textAlign: "right", padding: "8px 10px", color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Last Trained</th>
                  </tr>
                </thead>
                <tbody>
                  {models.map(m => (
                    <tr key={m.model_id} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                      <td style={{ padding: "10px 10px", color: "var(--text-primary)", fontWeight: 500 }}>{m.model_name}</td>
                      <td style={{ textAlign: "center", padding: "10px 10px" }}>{statusIcon(m.status)}</td>
                      <td style={{ textAlign: "right", padding: "10px 10px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "flex-end" }}>
                          <div style={{ width: 60, height: 6, background: "var(--bg-hover)", borderRadius: 3, overflow: "hidden" }}>
                            <div style={{ width: `${Math.min(100, (m.mape / 35) * 100)}%`, height: "100%", background: m.status === "PASS" ? "var(--accent)" : m.status === "WATCH" ? "var(--warning)" : "var(--error)", borderRadius: 3 }} />
                          </div>
                          <span style={{ fontWeight: 600, color: m.status === "PASS" ? "var(--accent)" : m.status === "WATCH" ? "var(--warning)" : "var(--error)" }}>{m.mape > 0 ? `${m.mape}%` : "N/A"}</span>
                        </div>
                      </td>
                      <td style={{ textAlign: "right", padding: "10px 10px", color: "var(--text-secondary)" }}>{m.series_count}</td>
                      <td style={{ textAlign: "right", padding: "10px 10px", color: "var(--text-secondary)" }}>{m.horizon_months}mo</td>
                      <td style={{ padding: "10px 10px" }}>
                        <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
                          {m.features_used.map(f => (
                            <span key={f} style={{ fontSize: 9, padding: "1px 5px", borderRadius: 3, background: "var(--bg-hover)", color: "var(--text-muted)" }}>{f}</span>
                          ))}
                        </div>
                      </td>
                      <td style={{ textAlign: "right", padding: "10px 10px", color: "var(--text-muted)", fontSize: 11 }}>{m.last_trained}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ marginTop: 20 }}>
                <h4 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: 10 }}>Planner Override Rate by Dimension</h4>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {OVERRIDE_RATES.map(r => (
                    <div key={r.dimension} style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 6, padding: "8px 12px", minWidth: 120 }}>
                      <span style={{ fontSize: 10, color: "var(--text-muted)", display: "block" }}>{r.dimension}</span>
                      <span style={{ fontSize: 16, fontWeight: 700, color: r.override_rate > 25 ? "var(--warning)" : "var(--text-primary)" }}>{r.override_rate}%</span>
                      <span style={{ fontSize: 9, color: "var(--text-muted)", display: "block" }}>overridden</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
