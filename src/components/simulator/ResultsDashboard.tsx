"use client";
import { useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import type { CalculationResult, ProcessConfig, MonthlyBreakdown } from "@/lib/simulator/types";
import { ProcessHeatmap } from "./ProcessHeatmap";
import { LineageCorner } from "@/components/lineage/lineage-panel";

interface Props {
  result: CalculationResult;
  processes: ProcessConfig[];
  monthlyBreakdown: MonthlyBreakdown[];
}

const COLORS = ["#29B5E8", "#11567F", "#003545", "#0891b2", "#06b6d4", "#64748b", "#f59e0b", "#8b5cf6"];

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toLocaleString()}`;
}

function fmtCredits(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

function KpiTile({ label, value, subValue }: { label: string; value: string; subValue?: string }) {
  return (
    <div style={{ background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16, textAlign: "center" }}>
      <div style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 700, color: "var(--text-primary)", margin: "6px 0 2px" }}>{value}</div>
      {subValue && <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>{subValue}</div>}
    </div>
  );
}

export function ResultsDashboard({ result, processes, monthlyBreakdown }: Props) {
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const annualWarning = result.totalAnnualCost > 2_000_000;

  const layerChartData = result.layerSummary.filter(l => l.cost > 0).map(l => ({ name: l.layer, cost: Math.round(l.cost) }));
  const creditTypeData = [
    { name: "Platform", value: result.totalMonthlyPlatformCredits - result.totalMonthlyStorageCredits },
    { name: "AI", value: result.totalMonthlyAICredits },
    { name: "Storage", value: result.totalMonthlyStorageCredits },
    { name: "Marketplace", value: Math.round(result.marketplaceMonthlyCost) },
  ].filter(d => d.value > 0);

  const monthlyChartData = monthlyBreakdown.map(m => ({
    month: m.month,
    Platform: Math.round(m.platformCredits),
    AI: Math.round(m.aiCredits),
    Storage: Math.round(m.storageCredits),
  }));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Section A: KPI Summary */}
      {annualWarning && (
        <div style={{ background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.3)", borderRadius: 8, padding: "10px 16px", fontSize: 12, color: "#f59e0b" }}>
          Estimated annual cost exceeds $2M. Please validate assumptions with the customer.
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 12 }}>
        <KpiTile label="Platform Credits/mo" value={fmtCredits(result.totalMonthlyPlatformCredits)} />
        <KpiTile label="AI Credits/mo" value={fmtCredits(result.totalMonthlyAICredits)} />
        <KpiTile label="Storage Credits/mo" value={fmtCredits(result.totalMonthlyStorageCredits)} />
        <KpiTile label="Marketplace/mo" value={fmt(result.marketplaceMonthlyCost)} />
        <KpiTile label="Total Monthly Cost" value={fmt(result.totalMonthlyCost)} subValue="all-in" />
        <KpiTile label="Total Annual Cost" value={fmt(result.totalAnnualCost)} subValue="12-month estimate" />
      </div>

      {/* Section B: Charts */}
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12 }}>
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16 }}>
          <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 8px" }}>Monthly Cost by Layer</h3>
          <LineageCorner title="Monthly Cost by Layer" data={layerChartData} staticNote="Computed in the browser by the cost simulator from your inputs — no Snowflake query." />
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={layerChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-card-border)" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--text-muted)" }} angle={-20} textAnchor="end" height={50} />
              <YAxis tick={{ fontSize: 10, fill: "var(--text-muted)" }} tickFormatter={v => `$${(v / 1000).toFixed(0)}K`} />
              <RTooltip formatter={(v: number) => fmt(v)} contentStyle={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 6, fontSize: 12 }} />
              <Bar dataKey="cost" fill="#29B5E8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16 }}>
          <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 8px" }}>Credit Type Split</h3>
          <LineageCorner title="Credit Type Split" data={creditTypeData} staticNote="Computed in the browser by the cost simulator from your inputs — no Snowflake query." />
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={creditTypeData} dataKey="value" cx="50%" cy="50%" innerRadius={50} outerRadius={90} paddingAngle={3}>
                {creditTypeData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <RTooltip formatter={(v: number) => fmtCredits(v)} contentStyle={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 6, fontSize: 12 }} />
              <Legend iconSize={8} wrapperStyle={{ fontSize: 11, color: "var(--text-secondary)" }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Monthly distribution stacked bar */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16 }}>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 8px" }}>Monthly Breakdown (Jan-Dec)</h3>
        <LineageCorner title="Monthly Breakdown (Jan-Dec)" data={monthlyChartData} staticNote="Computed in the browser by the cost simulator from your inputs — no Snowflake query." />
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={monthlyChartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-card-border)" />
            <XAxis dataKey="month" tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
            <YAxis tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
            <RTooltip contentStyle={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 6, fontSize: 12 }} />
            <Legend iconSize={8} wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="Platform" stackId="a" fill="#29B5E8" />
            <Bar dataKey="AI" stackId="a" fill="#11567F" />
            <Bar dataKey="Storage" stackId="a" fill="#003545" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Section C: Heatmap */}
      <ProcessHeatmap processes={processes} monthlyBreakdown={monthlyBreakdown} />

      {/* Section D: Detailed Breakdown Table */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", margin: 0 }}>Detailed Breakdown</h3>
          <button
            onClick={() => setBreakdownOpen(!breakdownOpen)}
            style={{ background: "none", border: "none", color: "var(--accent)", fontSize: 12, cursor: "pointer", fontWeight: 500 }}
          >
            {breakdownOpen ? "Collapse" : "Expand"}
          </button>
        </div>
        {breakdownOpen && (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                  {["Category", "Sub-Category", "Monthly Credits", "Type", "Monthly Cost", "Annual Cost", "% of Total"].map(h => (
                    <th key={h} style={{ textAlign: h === "Category" || h === "Sub-Category" || h === "Type" ? "left" : "right", padding: "6px 8px", color: "var(--text-muted)", fontWeight: 500 }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.breakdown.map((row, i) => (
                  <tr key={i} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                    <td style={{ padding: "5px 8px", color: "var(--text-secondary)", fontWeight: 500 }}>{row.category}</td>
                    <td style={{ padding: "5px 8px", color: "var(--text-primary)" }}>{row.subCategory}</td>
                    <td style={{ padding: "5px 8px", textAlign: "right", color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>{Math.round(row.monthlyCredits).toLocaleString()}</td>
                    <td style={{ padding: "5px 8px" }}>
                      <span style={{
                        fontSize: 9, padding: "2px 5px", borderRadius: 3, fontWeight: 600, textTransform: "uppercase",
                        background: row.creditType === "ai" ? "rgba(139,92,246,0.15)" : row.creditType === "marketplace" ? "rgba(245,158,11,0.15)" : "rgba(41,181,232,0.15)",
                        color: row.creditType === "ai" ? "#8b5cf6" : row.creditType === "marketplace" ? "#f59e0b" : "#29B5E8",
                      }}>
                        {row.creditType}
                      </span>
                    </td>
                    <td style={{ padding: "5px 8px", textAlign: "right", color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>{fmt(Math.round(row.monthlyCost))}</td>
                    <td style={{ padding: "5px 8px", textAlign: "right", color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>{fmt(Math.round(row.annualCost))}</td>
                    <td style={{ padding: "5px 8px", textAlign: "right", color: "var(--text-muted)" }}>{row.percentOfTotal.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Disclaimer */}
      <div style={{ fontSize: 10, color: "var(--text-muted)", lineHeight: 1.5, padding: "8px 0" }}>
        This simulator provides directional estimates based on typical usage patterns. Actual consumption will vary based on query complexity, data volumes, concurrency, and feature usage. Always refer to the official Snowflake Service Consumption Table for current rates.
      </div>
    </div>
  );
}
