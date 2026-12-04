"use client";
import { fmtMoney } from "@/lib/utils";
import { firstOpenPeriod } from "@/lib/version-time";
import { useMemo, useState } from "react";
import { useApp, canEditTab } from "@/lib/context";
import { DimensionSelectors } from "@/components/dimension-selectors";
import { ChartCard, SeriesConfig, ChartType } from "@/components/chart-picker";
import { MultiChart } from "@/components/multi-chart";
import { KpiCard } from "@/components/kpi-card";
import { TimePlanningGrid, TimeRow, Period, TimeGranularity, DetectedAnomaly, OverrideOrigin } from "@/components/time-planning-grid";
import { Lock } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { useCubeSlice } from "@/lib/use-cube-slice";
import { usePlanning } from "@/lib/planning-context";
import { PageDashboard } from "@/components/page-dashboard";
import { AgentPanel, AgentProposal } from "@/components/agent-panel";
import { GenerateNarrative } from "@/components/generate-narrative";
import DrillDownPanel from "@/components/DrillDownPanel";
import FormulaExplorer from "@/components/formula-explorer";
import { useFormulas, buildCurrentValues } from "@/hooks/useFormulas";
import { CURRENCY_CODE } from "@/lib/planning-constants";
import { CONFIG } from "@/lib/industry-config-data";
import { fiscalYearOf, fiscalQuarterKey, fyShortOf } from "@/lib/fiscal";

// Dimension shares from IndustryConfig BU revenues (replaces fixed 1/6 entity, 1/3 BU splits)
const _buRev = CONFIG.financials.buRevenues;
const _buRevTotal = Object.values(_buRev).reduce((s, v) => s + v, 0) || 1;
const BU_SHARE: Record<string, number> = Object.fromEntries(Object.entries(_buRev).map(([bu, v]) => [bu, v / _buRevTotal]));
const ENTITY_SHARE: Record<string, number> = Object.fromEntries(CONFIG.dimensions.primary.values.map(ent =>
  [ent, Object.entries(_buRev).reduce((s, [bu, v]) => s + v * (CONFIG.financials.buEntityShares[bu]?.[ent] ?? 0), 0) / _buRevTotal]));
// BU share within the selected entity (1 = whole BU when no entity is selected)
const buShareIn = (bu: string, ent?: string) => {
  if (!ent || ent === "ALL") return BU_SHARE[bu] ?? 0;
  const e = ENTITY_SHARE[ent] || 1;
  return (BU_SHARE[bu] ?? 0) * (CONFIG.financials.buEntityShares[bu]?.[ent] ?? 0) / e;
};

function generatePeriods(): Period[] {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return Array.from({ length: 18 }, (_, offset) => {
    const date = new Date(currentYear, currentMonth - 6 + offset, 1);
    const y = date.getFullYear();
    const m = date.getMonth();
    return {
      key: `${y}-${String(m + 1).padStart(2, "0")}`,
      label: `${monthNames[m]} ${String(y).slice(2)}`,
      isActual: date < new Date(currentYear, currentMonth, 1),
      fiscalYear: fyShortOf(y, m),
    };
  });
}

// CapEx asset roll-forward — IFP style
function generateCapexRows(): TimeRow[] {
  const periods = generatePeriods();
  const openingGross = CONFIG.capex.openingGross;
  const totalAnnualCapex = CONFIG.capex.categories.reduce((s, c) => s + c.annualAmount, 0);
  const monthlyBase = totalAnnualCapex / 12;
  const monthlyCapex = Array.from({ length: 12 }, (_, i) => Math.round(monthlyBase * (0.8 + 0.4 * Math.sin(i / 11 * Math.PI))));
  const cwipCapitalization = [0, 0, 0, 0, 0, Math.round(totalAnnualCapex * 0.15), 0, 0, 0, 0, 0, 0];
  const disposals = [0, 0, -Math.round(totalAnnualCapex * 0.008), 0, 0, 0, -Math.round(totalAnnualCapex * 0.013), 0, 0, 0, -Math.round(totalAnnualCapex * 0.005), 0];
  const _daPct = Object.values(CONFIG.financials.buDaPct)[0] ?? 0.05;
  const monthlyDepr = Math.round(CONFIG.financials.baseRevenue * _daPct / 12);

  const openingValues: Record<string, number> = {};
  const capexValues: Record<string, number> = {};
  const cwipValues: Record<string, number> = {};
  const disposalValues: Record<string, number> = {};
  const closingGrossValues: Record<string, number> = {};
  const deprValues: Record<string, number> = {};
  const accumDeprValues: Record<string, number> = {};
  const netValues: Record<string, number> = {};

  let runningGross = openingGross;
  let runningAccumDepr = CONFIG.capex.openingAccumDepr;

  periods.forEach((p, i) => {
    openingValues[p.key] = runningGross;
    capexValues[p.key] = monthlyCapex[i % 12];
    cwipValues[p.key] = cwipCapitalization[i % 12];
    disposalValues[p.key] = disposals[i % 12];
    runningGross = runningGross + monthlyCapex[i % 12] + cwipCapitalization[i % 12] + disposals[i % 12];
    closingGrossValues[p.key] = runningGross;
    deprValues[p.key] = -monthlyDepr;
    runningAccumDepr += monthlyDepr;
    accumDeprValues[p.key] = -runningAccumDepr;
    netValues[p.key] = runningGross - runningAccumDepr;
  });

  // AI suggestions for capital spend — cloud migration cost optimization
  const forecastPeriods = periods.filter(p => !p.isActual);
  const spendAiSuggestions: Record<string, number> = {};
  forecastPeriods.slice(2, 6).forEach((p) => {
    spendAiSuggestions[p.key] = Math.round(capexValues[p.key] * 0.92);
  });
  const cwipAiSuggestions: Record<string, number> = {};
  forecastPeriods.slice(4, 7).forEach((p) => {
    cwipAiSuggestions[p.key] = Math.round((cwipValues[p.key] || 0) + 12e6);
  });

  return [
    { id: "capex-opening", label: "Opening Gross Fixed Assets", level: 0, isGroup: false, values: openingValues, isCalculated: true, rowType: "amount", total: "first" },
    { id: "capex-spend", label: "+ Capital Spend (Projects & Equipment)", level: 0, isGroup: false, values: capexValues, originalValues: { ...capexValues }, overrides: {}, method: "Manual", rowType: "amount", aiSuggestions: spendAiSuggestions, aiRationale: "Capacity upgrade at Hong Kong (Group HQ) yields +8% output at 60% of new-build cost. Cortex capex model validated against 3 prior upgrade cycles. Regulatory compliance CapEx front-loaded in H1." },
    { id: "capex-cwip", label: "+ CWIP Capitalization (Assets Under Construction)", level: 0, isGroup: false, values: cwipValues, originalValues: { ...cwipValues }, overrides: {}, method: "Manual", rowType: "amount", aiSuggestions: cwipAiSuggestions, aiRationale: "Accelerating CWIP capitalization by USD 12M/month in Q4 for the Kuala Lumpur expansion and the Singapore (Eastspring HQ) upgrade. Construction milestones on track." },
    { id: "capex-disposals", label: "- Disposals", level: 0, isGroup: false, values: disposalValues, originalValues: { ...disposalValues }, overrides: {}, method: "Manual", rowType: "amount" },
    { id: "capex-closing-gross", label: "= Closing Gross Fixed Assets", level: 0, isGroup: false, values: closingGrossValues, isCalculated: true, rowType: "amount", total: "last" },
    { id: "capex-depr", label: "Depreciation Expense (monthly)", level: 0, isGroup: false, values: deprValues, isCalculated: true, rowType: "amount" },
    { id: "capex-accum-depr", label: "Accumulated Depreciation", level: 0, isGroup: false, values: accumDeprValues, isCalculated: true, rowType: "amount", total: "last" },
    { id: "capex-net", label: "Net Fixed Assets", level: 0, isGroup: false, values: netValues, isCalculated: true, rowType: "amount", total: "last" },
  ];
}

// Anomalies are built as useMemo inside the component (needs periods)

export default function CapExPlanningPage() {
  const { currentRole, currentPhase } = useApp();
  const [proposals, setProposals] = useState<AgentProposal[]>([]);
  const [formulaExplorer, setFormulaExplorer] = useState<{ accountCode: string; accountLabel: string; periodKey: string; periodLabel: string; value: number } | null>(null);
  const __formulas = useFormulas();
  const handleAcceptProposal = (id: string) => {
    const proposal = proposals.find(p => p.id === id);
    if (!proposal || proposal.current_value === 0) {
      setProposals(p => p.map(x => x.id === id ? { ...x, status: "accepted" as const } : x));
      return;
    }
    const ratio = proposal.proposed_value / proposal.current_value;
    const switchover = currentVersion?.switchoverPeriod || firstOpenPeriod(closePeriod);
    setCapexRows(prev => prev.map(row => {
      const updatedValues = { ...row.values };
      for (const [period, val] of Object.entries(updatedValues)) {
        if (period >= switchover && val) {
          updatedValues[period] = Math.round(val * ratio);
        }
      }
      return { ...row, values: updatedValues };
    }));
    setProposals(p => p.map(x => x.id === id ? { ...x, status: "accepted" as const } : x));
  };
  const handleRejectProposal = (id: string, reason: string) => setProposals(p => p.map(x => x.id === id ? { ...x, status: "rejected" as const } : x));
  const canEdit = canEditTab(currentRole, currentPhase, "capex");
  const [drillDown, setDrillDown] = useState<{ accountCode: string; rowLabel: string; periodKey: string; periodLabel: string; value: number; isActual: boolean } | null>(null);
  const handleDrillDown = (rowId: string, rowLabel: string, periodKey: string, periodLabel: string, value: number) => {
    setDrillDown({ accountCode: rowId, rowLabel, periodKey, periodLabel, value, isActual: periods.some(p => p.key === periodKey && p.isActual) });
  };
  const [timeGranularity, setTimeGranularity] = useState<TimeGranularity>("month");
  const periods = useMemo(() => generatePeriods(), []);
  const [capexRows, setCapexRows] = useState<TimeRow[]>(() => generateCapexRows());

  // Snowflake persistence
  const { selectedVersion, currentVersion, selectedEntity, selectedBusinessUnit, closePeriod } = usePlanning();
  const { writeCell: sfWriteCell } = useCubeSlice({
    version_id: selectedVersion, module: "capex", account_code: "4100",
    dim_primary: selectedEntity || "ALL", dim_secondary: selectedBusinessUnit || "ALL", dim_tertiary: "ALL", dim_quaternary: "ALL",
    group_by: "dim_primary",
  });

  // Proportional dimension filtering (entity/BU)
  const filteredCapexRows = useMemo(() => {
    let rows = [...capexRows];
    if (selectedEntity && selectedEntity !== "ALL") {
      const share = ENTITY_SHARE[selectedEntity] ?? 0;
      rows = rows.map(r => {
        const scale = (rec: Record<string, number> | undefined) => rec ? Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, Math.round((v as number) * share)])) : undefined;
        return { ...r, values: scale(r.values as any)!, originalValues: scale(r.originalValues), aiSuggestions: scale(r.aiSuggestions) };
      });
    }
    if (selectedBusinessUnit && selectedBusinessUnit !== "ALL") {
      const share = buShareIn(selectedBusinessUnit, selectedEntity);
      rows = rows.map(r => {
        const scale = (rec: Record<string, number> | undefined) => rec ? Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, Math.round((v as number) * share)])) : undefined;
        return { ...r, values: scale(r.values as any)!, originalValues: scale(r.originalValues), aiSuggestions: scale(r.aiSuggestions) };
      });
    }
    return rows;
  }, [capexRows, selectedEntity, selectedBusinessUnit]);

  const capexAnomalies: DetectedAnomaly[] = useMemo(() => {
    const fp = periods.filter(p => !p.isActual);
    const v = (rowId: string, pk: string) => capexRows.find(r => r.id === rowId)?.values[pk] || 0;
    return [
      { id: "capex-anom-1", rowId: "capex-spend", periodKey: fp[1]?.key || "", severity: "HIGH" as const, description: "Capacity project at Hong Kong (Group HQ) running 22% above approved envelope after a scope expansion. Recommend a phased approach.", suggestedValue: Math.round(v("capex-spend", fp[1]?.key || "") * 0.92) },
      { id: "capex-anom-2", rowId: "capex-cwip", periodKey: fp[3]?.key || "", severity: "MEDIUM" as const, description: "Kuala Lumpur expansion CWIP balance static for 4 months — expected capitalization was Q2. Equipment delivery delay increases carrying cost by USD 0.8M/month.", suggestedValue: Math.round(v("capex-cwip", fp[3]?.key || "") * 1.15) },
    ];
  }, [periods, capexRows]);

  const handleAcceptAi = (rowId: string, periodKey: string) => {
    setCapexRows(prev => {
      const row = prev.find(r => r.id === rowId);
      if (!row || !row.aiSuggestions?.[periodKey]) return prev;
      const aiVal = row.aiSuggestions[periodKey];
      return prev.map(r => r.id === rowId
        ? { ...r, values: { ...r.values, [periodKey]: aiVal }, overrides: { ...(r.overrides || {}), [periodKey]: "ai_cell" as OverrideOrigin } }
        : r);
    });
  };

  const handleAcceptAnomaly = (anomalyId: string, rowId: string, periodKey: string, suggestedValue: number) => {
    setCapexRows(prev => prev.map(r => r.id === rowId
      ? { ...r, values: { ...r.values, [periodKey]: suggestedValue }, overrides: { ...(r.overrides || {}), [periodKey]: "ai_cell" as OverrideOrigin } }
      : r));
  };

  const handleCapexCellChange = (rowId: string, periodKey: string, value: number) => {
    setCapexRows(prev => {
      const updated = prev.map(r => r.id === rowId ? { ...r, values: { ...r.values, [periodKey]: value } } : r);
      // Recalculate Net = Opening + Spend + CWIP - Disposals - Depreciation
      const opening = updated.find(r => r.id === "capex-opening");
      const spend = updated.find(r => r.id === "capex-spend");
      const cwip = updated.find(r => r.id === "capex-cwip");
      const disposals = updated.find(r => r.id === "capex-disposals");
      const depr = updated.find(r => r.id === "capex-depr");
      const net = updated.find(r => r.id === "capex-net");
      if (opening && spend && cwip && disposals && depr && net) {
        const newNet: Record<string, number> = {};
        periods.forEach(p => { newNet[p.key] = (opening.values[p.key] || 0) + (spend.values[p.key] || 0) + (cwip.values[p.key] || 0) - (disposals.values[p.key] || 0) - (depr.values[p.key] || 0); });
        return updated.map(r => r.id === "capex-net" ? { ...r, values: newNet } : r);
      }
      return updated;
    });
  };

  const totalCapex = Object.values(filteredCapexRows.find(r => r.id === "capex-spend")?.values || {}).reduce((s, v) => s + v, 0);
  const netAssets = filteredCapexRows.find(r => r.id === "capex-net")?.values[periods[periods.length - 1]?.key] || 0;

  const chartData = useMemo(() => periods.map(p => ({
    name: p.label,
    "Capital Spend": (filteredCapexRows.find(r => r.id === "capex-spend")?.values[p.key] || 0) / 1e6,
    "Net Fixed Assets": (filteredCapexRows.find(r => r.id === "capex-net")?.values[p.key] || 0) / 1e6,
  })), [periods, filteredCapexRows]);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 60px)", overflow: "hidden" }}>
      <div style={{ flexShrink: 0 }}>
        <div style={{ marginBottom: "var(--space-4)" }}>
          <PageHeader title="CapEx Planning" subtitle="Capital Expenditure & Project Portfolio" />
          <div className="filter-bar" style={{ marginTop: "var(--space-3)" }}><DimensionSelectors showChannel /></div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-5)", marginBottom: "var(--space-5)" }}>
          <KpiCard label="Total CapEx FY26" value={fmtMoney(totalCapex)} delta={8.5} deltaLabel="vs AOP" sparkData={[520, 540, 560, 580, 600, totalCapex / 1e6]} status="positive" progress={75} />
          <KpiCard label="Net Fixed Assets" value={fmtMoney(netAssets)} delta={2.1} deltaLabel="vs opening" sparkData={[1350, 1360, 1370, 1380, 1390, netAssets / 1e6]} />
          <KpiCard label="Annual Depreciation" value="USD 288M" delta={4.2} deltaLabel="vs prior year" sparkData={[265, 270, 275, 280, 285, 288]} />
          <KpiCard label="CWIP Balance" value="USD 95M" delta={0} deltaLabel="pending capitalization" />
        </div>
      </div>
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
      <div style={{ flex: 1, overflowY: "auto", paddingBottom: 40 }}>
        <PageDashboard pageSlug="capex" />
        <ChartCard title="CapEx Spend & Net Assets — Monthly" subtitle="Capital investment + net fixed asset balance (USD M)" chartId="capex-rollforward" defaultType="combo" height={240} seriesNames={["Capital Spend", "Net Fixed Assets"]}>
          {(series: SeriesConfig[], showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => (
            <MultiChart data={chartData} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} />
          )}
        </ChartCard>
        <TimePlanningGrid
          rows={filteredCapexRows}
          periods={periods}
          currency={CURRENCY_CODE}
          timeGranularity={timeGranularity}
          onTimeGranularityChange={setTimeGranularity}
          onCellChange={handleCapexCellChange}
          showAiSuggestions={true}
          onAcceptAi={handleAcceptAi}
          onAcceptAnomaly={handleAcceptAnomaly}
          anomalies={capexAnomalies}
          title="Net Fixed Asset Roll-Forward — Monthly Rolling"
          onDrillDown={handleDrillDown}
        />
        <GenerateNarrative phase="capex" phaseName="CapEx & Depreciation" proposals={proposals} />
      </div>
      <AgentPanel proposals={proposals.filter(p => p.level === "cluster")} onAccept={handleAcceptProposal} onReject={handleRejectProposal} agentName="Cortex CapEx Advisor" phaseName="CapEx & Depreciation" />
      </div>
      {drillDown && (
        <DrillDownPanel
          accountCode={drillDown.accountCode}
          rowLabel={drillDown.rowLabel}
          periodKey={drillDown.periodKey}
          periodLabel={drillDown.periodLabel}
          value={drillDown.value}
          isActual={drillDown.isActual}
          onClose={() => setDrillDown(null)}
          onNavigate={(code) => setDrillDown(prev => prev ? { ...prev, accountCode: code, rowLabel: code } : null)}
        />
      )}
    </div>
  );
}
