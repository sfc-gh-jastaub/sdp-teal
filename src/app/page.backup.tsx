"use client";
import { useState, useMemo } from "react";
import { useApp, PHASES } from "@/lib/context";
import { usePlanning } from "@/lib/planning-context";
import { DimensionSelectors } from "@/components/dimension-selectors";
import { DashboardGrid } from "@/components/dashboard-grid";
import { DEFAULT_COMMAND_CENTER_LAYOUT } from "@/lib/card-registry";
import { generateRevenueCube, generatePeriods, queryCube, computeKpisFromCube, fmtEurB, fmtPct, isAll, CubeQuery } from "@/lib/data-cube";
import { LayoutGrid } from "lucide-react";
import { WhatChangedBanner } from "@/components/what-changed-banner";

export default function CommandCenterPage() {
  const { currentPhase } = useApp();
  const { selectedEntities, selectedBusinessUnits, selectedProducts, selectedChannels } = usePlanning();
  const currentPhaseIndex = PHASES.findIndex(p => p.id === currentPhase);
  const [customizing, setCustomizing] = useState(false);

  const periods = useMemo(() => generatePeriods(), []);
  const cube = useMemo(() => generateRevenueCube(periods), [periods]);

  const query: CubeQuery = useMemo(() => ({
    entities: selectedEntities,
    bus: selectedBusinessUnits,
    categories: selectedProducts,
    channels: selectedChannels,
  }), [selectedEntities, selectedBusinessUnits, selectedProducts, selectedChannels]);

  const filteredCells = useMemo(() => queryCube(cube, query), [cube, query]);
  const kpis = useMemo(() => computeKpisFromCube(filteredCells), [filteredCells]);

  // Per-module metrics reactive to selection
  const MODULE_METRICS = useMemo(() => [
    { metric: fmtEurB(kpis.totalRevenue), label: "Net Revenue" },
    { metric: fmtEurB(kpis.totalRevenue * 1.03), label: "Revenue Target" },
    { metric: fmtPct(kpis.grossMarginPct), label: "Gross Margin" },
    { metric: fmtEurB(kpis.totalOpEx), label: "OpEx" },
    { metric: `${Math.round(kpis.totalHeadcount).toLocaleString()}`, label: "FTE" },
    { metric: fmtEurB(kpis.totalRevenue * 0.106), label: "CapEx" },
    { metric: fmtEurB(kpis.totalRevenue * 1.03), label: "Target" },
    { metric: "4 active", label: "Scenarios" },
    { metric: fmtPct(kpis.ebitMarginPct), label: "EBIT %" },
    { metric: "3 pending", label: "Approvals" },
    { metric: "NL Query", label: "Analyst" },
  ], [kpis]);

  const stepperModules = PHASES.slice(0, 6);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <WhatChangedBanner />
      <div style={{ position: "relative" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "var(--space-4)" }}>
          <div>
            <h1 style={{ font: "var(--font-heading)", fontSize: 24, color: "var(--text-primary)" }}>Snowflake Decision Platform</h1>
            <p style={{ font: "var(--font-body)", color: "var(--text-secondary)", marginTop: "var(--space-1)" }}>FY2026 Planning Cycle — Chief Financial Officer: {"Ben Bulmer"}</p>
          </div>
          <button
            onClick={() => setCustomizing(!customizing)}
            className={customizing ? "btn-primary" : "btn-ghost"}
            style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, padding: "4px 12px" }}
          >
            {customizing ? "Done" : <><LayoutGrid size={14} /> Customize</>}
          </button>
        </div>
        <div className="filter-bar"><DimensionSelectors showChannel /></div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: "var(--space-2)", marginTop: "var(--space-5)" }}>
          {stepperModules.map((phase, idx) => {
            const isDone = idx < currentPhaseIndex;
            const isActive = idx === currentPhaseIndex;
            const m = MODULE_METRICS[idx] || { metric: "—", label: "—" };
            return (
              <div key={phase.id} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "10px 6px", background: isActive ? "rgba(30,95,160,0.06)" : "transparent", borderRadius: 8, border: isActive ? "1px solid var(--accent)" : "1px solid transparent" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, width: "100%" }}>
                  <span style={{ width: 22, height: 22, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 700, background: isDone ? "var(--success)" : isActive ? "var(--accent)" : "var(--bg-hover)", color: isDone || isActive ? "#fff" : "var(--text-muted)", flexShrink: 0 }}>{phase.step}</span>
                  <div style={{ width: "100%", height: 3, borderRadius: 2, background: isDone ? "var(--success)" : isActive ? "var(--accent)" : "var(--bg-hover)" }} />
                </div>
                <span style={{ fontSize: 10, fontWeight: isActive ? 600 : 400, color: isDone || isActive ? "var(--text-primary)" : "var(--text-muted)", textAlign: "center" }}>{phase.label}</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", fontFeatureSettings: '"tnum"' }}>{m.metric}</span>
                <span style={{ fontSize: 9, color: isDone ? "var(--success)" : isActive ? "var(--accent)" : "var(--text-muted)" }}>{isDone ? "Approved" : isActive ? "In Review" : m.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      <DashboardGrid
        pageSlug="command-center"
        defaultLayout={DEFAULT_COMMAND_CENTER_LAYOUT}
        customizing={customizing}
      />
    </div>
  );
}
