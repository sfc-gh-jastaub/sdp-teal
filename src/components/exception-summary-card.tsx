"use client";
import { useState } from "react";
import { ChevronDown, X } from "lucide-react";

interface Exception {
  id: string;
  dimension_primary: string;
  dimension_secondary: string;
  dimension_tertiary: string;
  composite_score: number;
  severity: string;
  metric_name: string;
  deviation_pct: number;
  status: string;
}

// CUSTOMIZE: Replace with customer-specific anomalies during Phase 4C generation.
// Data is inline (not fetched) because SPCS ingress auth intercepts client-side API calls.
const EXCEPTIONS: Exception[] = [
  { id: "exc-1", dimension_primary: "", dimension_secondary: "Prudential Singapore Pte Ltd", dimension_tertiary: "Medical & Health", composite_score: 92, severity: "HIGH", metric_name: "Net Revenue — Category Momentum", deviation_pct: 8.2, status: "pending" },
  { id: "exc-2", dimension_primary: "Health & Protection", dimension_secondary: "Prudential Malaysia Bhd", dimension_tertiary: "Critical Illness", composite_score: 87, severity: "HIGH", metric_name: "Policies Written vs Seasonal Pattern", deviation_pct: -12.4, status: "pending" },
  { id: "exc-3", dimension_primary: "", dimension_secondary: "Prudential Malaysia Bhd", dimension_tertiary: "Medical & Health", composite_score: 68, severity: "MEDIUM", metric_name: "Volume — External Demand Signal", deviation_pct: 5.5, status: "pending" },
  { id: "exc-4", dimension_primary: "", dimension_secondary: "", dimension_tertiary: "Medical & Health", composite_score: 64, severity: "MEDIUM", metric_name: "Demand Recovery — Channel Uplift", deviation_pct: 6.2, status: "accepted" },
  { id: "exc-5", dimension_primary: "Non-Par & Linked Savings", dimension_secondary: "Prudential Hong Kong Ltd", dimension_tertiary: "Term & Protection", composite_score: 55, severity: "MEDIUM", metric_name: "Product Extension — Cannibalization Risk", deviation_pct: -3.0, status: "pending" },
  { id: "exc-6", dimension_primary: "Participating Savings", dimension_secondary: "Prudential Singapore Pte Ltd", dimension_tertiary: "Takaful & Syariah", composite_score: 28, severity: "LOW", metric_name: "Gross Margin % — Input Cost Pass-Through", deviation_pct: -1.2, status: "dismissed" },
];

export function ExceptionSummaryCard() {
  const [expanded, setExpanded] = useState(false);
  const exceptions = EXCEPTIONS;

  const high = exceptions.filter(e => e.severity === "HIGH");
  const medium = exceptions.filter(e => e.severity === "MEDIUM");
  const low = exceptions.filter(e => e.severity === "LOW");

  const severityColor = (s: string) => s === "HIGH" ? "var(--error)" : s === "MEDIUM" ? "var(--warning)" : "var(--text-muted)";

  return (
    <>
      <div className="card expandable-card" style={{ padding: "1rem 1.25rem", cursor: "pointer" }} onClick={() => setExpanded(true)}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h4 style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", textTransform: "uppercase" }}>Proactive Exceptions</h4>
          <ChevronDown size={14} style={{ color: "var(--text-muted)" }} />
        </div>
        <div style={{ display: "flex", gap: 12, marginBottom: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--error)" }} /><span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{high.length} HIGH</span></div>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--warning)" }} /><span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{medium.length} MEDIUM</span></div>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--text-muted)" }} /><span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{low.length} LOW</span></div>
        </div>
        <p style={{ fontSize: 11, color: "var(--text-muted)" }}>System detected {exceptions.length} anomalies requiring attention</p>
        <div style={{ marginTop: 8, padding: "4px 8px", background: "rgba(41,181,232,0.08)", borderRadius: 4, display: "inline-block" }}>
          <span style={{ fontSize: 9, color: "var(--accent)", fontWeight: 600 }}>Powered by SNOWFLAKE.ML.ANOMALY_DETECTION</span>
        </div>
      </div>

      {expanded && (
        <>
          <div onClick={() => setExpanded(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 60 }} />
          <div style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: 680, maxHeight: "80vh", background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 12, zIndex: 65, display: "flex", flexDirection: "column", overflow: "hidden" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1rem 1.5rem", borderBottom: "1px solid var(--bg-card-border)" }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)" }}>Proactive Exception Detection</h3>
                <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>AI-detected anomalies ranked by composite severity score</p>
              </div>
              <button onClick={() => setExpanded(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}><X size={18} /></button>
            </div>
            <div style={{ padding: "0.75rem 1.5rem", borderBottom: "1px solid var(--bg-card-border)", background: "rgba(41,181,232,0.04)" }}>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <span style={{ fontSize: 10, padding: "3px 8px", borderRadius: 4, background: "rgba(41,181,232,0.12)", color: "var(--accent)", fontWeight: 600 }}>SNOWFLAKE.ML.ANOMALY_DETECTION</span>
                <span style={{ fontSize: 10, padding: "3px 8px", borderRadius: 4, background: "rgba(41,181,232,0.12)", color: "var(--accent)", fontWeight: 600 }}>SNOWFLAKE.ML.FORECAST (CI width)</span>
                <span style={{ fontSize: 10, padding: "3px 8px", borderRadius: 4, background: "rgba(41,181,232,0.12)", color: "var(--accent)", fontWeight: 600 }}>Cortex Analyst (unreviewed detection)</span>
              </div>
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: "1rem 1.5rem" }}>
              {exceptions.sort((a, b) => b.composite_score - a.composite_score).map(exc => (
                <div key={exc.id} style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "10px 12px", background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, marginBottom: 8 }}>
                  <span style={{ fontSize: 9, fontWeight: 700, padding: "2px 6px", borderRadius: 4, background: exc.severity === "HIGH" ? "rgba(239,68,68,0.15)" : exc.severity === "MEDIUM" ? "rgba(245,158,11,0.15)" : "rgba(148,163,184,0.15)", color: severityColor(exc.severity), whiteSpace: "nowrap" }}>{exc.severity}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>{exc.dimension_primary} / {exc.dimension_secondary} / {exc.dimension_tertiary}</div>
                    <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>{exc.metric_name} — deviation: <span style={{ fontWeight: 700, color: exc.deviation_pct < 0 ? "var(--error)" : "var(--accent)" }}>{exc.deviation_pct > 0 ? "+" : ""}{exc.deviation_pct}%</span></div>
                  </div>
                  <span style={{ fontSize: 10, color: "var(--text-muted)", whiteSpace: "nowrap" }}>Score: {exc.composite_score}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}
