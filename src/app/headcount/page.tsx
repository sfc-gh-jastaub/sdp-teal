"use client";
import { fmtMoney } from "@/lib/utils";
import { useMemo, useState, useEffect } from "react";
import { useApp, canEditTab } from "@/lib/context";
import { usePlanning, BUSINESS_UNITS, CATEGORIES } from "@/lib/planning-context";
import { DimensionSelectors } from "@/components/dimension-selectors";
import { apiFetch } from "@/lib/api-fetch";
import { ChartCard, SeriesConfig, ChartType } from "@/components/chart-picker";
import { MultiChart } from "@/components/multi-chart";
import { KpiCard } from "@/components/kpi-card";
import { TimePlanningGrid, TimeRow, Period, TimeGranularity, DetectedAnomaly, OverrideOrigin } from "@/components/time-planning-grid";
import { AgentPanel, AgentProposal } from "@/components/agent-panel";
import { PlanNarrative } from "@/components/plan-narrative";
import { GenerateNarrative } from "@/components/generate-narrative";
import { Lock, Check, XCircle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { useCubeSlice } from "@/lib/use-cube-slice";
import { PageDashboard } from "@/components/page-dashboard";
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

// Headcount movement report rows — IFP style
function generateHcRows(): TimeRow[] {
  const periods = generatePeriods();
  const baseHc = CONFIG.headcount.baseHc;
  const rows: TimeRow[] = [];

  const beginningValues: Record<string, number> = {};
  const hiresValues: Record<string, number> = {};
  const transfersInValues: Record<string, number> = {};
  const departuresValues: Record<string, number> = {};
  const transfersOutValues: Record<string, number> = {};
  const endingValues: Record<string, number> = {};
  const tbhValues: Record<string, number> = {};
  const attritionValues: Record<string, number> = {};
  const costValues: Record<string, number> = {};

  let running = baseHc;
  periods.forEach((p, i) => {
    beginningValues[p.key] = running;
    const m = (parseInt(p.key.slice(5), 10) || 1) - 1;
    const season = 1 + 0.12 * Math.cos((m - 8) * Math.PI / 6); // hiring peaks in autumn
    hiresValues[p.key] = Math.round(running * 0.0142 * season);
    transfersInValues[p.key] = Math.round(running * 0.001 * (1 + 0.2 * Math.sin(i)));
    departuresValues[p.key] = -Math.round(running * (0.0186 + 0.002 * Math.cos((m - 6) * Math.PI / 6)) * 0.72);
    transfersOutValues[p.key] = -Math.round(running * 0.0009 * (1 + 0.2 * Math.cos(i)));
    running = running + hiresValues[p.key] + transfersInValues[p.key] + departuresValues[p.key] + transfersOutValues[p.key];
    endingValues[p.key] = running;
    tbhValues[p.key] = Math.max(0, Math.round(baseHc * 0.01 * (1 - i * 0.05))); // TBH pipeline reducing over time
    attritionValues[p.key] = Number((Math.abs(departuresValues[p.key]) / beginningValues[p.key] * 1200).toFixed(1)); // annualized %
    costValues[p.key] = Math.round(running * CONFIG.headcount.avgCostPerFte / 12); // monthly fully loaded cost
  });

  rows.push({ id: "hc-beginning", label: "Beginning Headcount", level: 0, isGroup: false, values: beginningValues, isCalculated: true, rowType: "units", total: "first" });
  // AI suggests ramping hires in Q3-Q4 to meet year-end headcount target
  const hireForecastPeriods = periods.filter(p => !p.isActual);
  const hireAiSuggestions: Record<string, number> = {};
  hireForecastPeriods.slice(3, 8).forEach((p, i) => {
    hireAiSuggestions[p.key] = hiresValues[p.key] + Math.round(2 + i * 0.8);
  });
  rows.push({ id: "hc-hires", label: "+ New Hires", level: 0, isGroup: false, values: hiresValues, originalValues: { ...hiresValues }, overrides: {}, rowType: "units", aiSuggestions: hireAiSuggestions, aiRationale: "Cortex ML workforce model recommends accelerating hires in Q3-Q4 to close 180 open positions before year-end freeze. Process engineer and R&D scientist roles have 58-day avg time-to-fill — front-loading by +2-3/month compensates for Q4 offer drop-off." });
  rows.push({ id: "hc-transfers-in", label: "+ Incoming Transfers", level: 0, isGroup: false, values: transfersInValues, rowType: "units" });
  // AI suggests lower attrition after retention programme kicks in
  const deptAiSuggestions: Record<string, number> = {};
  hireForecastPeriods.slice(2, 6).forEach((p) => {
    deptAiSuggestions[p.key] = Math.round(departuresValues[p.key] * 0.88); // ~12% fewer departures
  });
  rows.push({ id: "hc-departures", label: "- Departures", level: 0, isGroup: false, values: departuresValues, originalValues: { ...departuresValues }, overrides: {}, rowType: "units", aiSuggestions: deptAiSuggestions, aiRationale: "Retention bonus programme (approved Q2) for critical process engineers and R&D scientists historically reduces voluntary attrition by 10-15% within 3 months. Model projects ~12% reduction in departures for the 24/7 continuous operations cohort." });
  rows.push({ id: "hc-transfers-out", label: "- Outgoing Transfers", level: 0, isGroup: false, values: transfersOutValues, rowType: "units" });
  rows.push({ id: "hc-ending", label: "= Ending Headcount", level: 0, isGroup: false, values: endingValues, isCalculated: true, rowType: "units", total: "last" });
  rows.push({ id: "hc-tbh", label: "Open TBH Positions", level: 0, isGroup: false, values: tbhValues, rowType: "units", total: "last" });
  rows.push({ id: "hc-attrition", label: "Attrition Rate % (annualized)", level: 0, isGroup: false, values: attritionValues, isCalculated: true, rowType: "adjustment", total: "avg" });
  rows.push({ id: "hc-cost", label: "Fully Loaded Cost (USD)", level: 0, isGroup: false, values: costValues, isCalculated: true, rowType: "amount" });

  return rows;
}

// Anomalies are built as useMemo inside the component (needs periods)

const PROPOSALS: AgentProposal[] = [
  { id: "h1", level: "cluster", dimensions: { "Department": "Commercial Operations" }, metric: "Attrition Risk", current_value: 12, proposed_value: 15, confidence: 0.78, rationale: "Cortex ML detects 3 high-tenure regional managers (10+ yrs) in Europe approaching departure threshold. Replacement cost USD 85K/head. Recommend retention bonus allocation.", status: "pending" },
];

export default function HeadcountPlanningPage() {
  const { currentRole, currentPhase } = useApp();
  const canEdit = canEditTab(currentRole, currentPhase, "headcount");
  const [drillDown, setDrillDown] = useState<{ accountCode: string; rowLabel: string; periodKey: string; periodLabel: string; value: number; isActual: boolean } | null>(null);
  const [formulaExplorer, setFormulaExplorer] = useState<{ accountCode: string; accountLabel: string; periodKey: string; periodLabel: string; value: number } | null>(null);
  const __formulas = useFormulas();
  const handleDrillDown = (rowId: string, rowLabel: string, periodKey: string, periodLabel: string, value: number) => {
    setDrillDown({ accountCode: rowId, rowLabel, periodKey, periodLabel, value, isActual: periods.some(p => p.key === periodKey && p.isActual) });
  };
  const [timeGranularity, setTimeGranularity] = useState<TimeGranularity>("month");
  const [proposals, setProposals] = useState(PROPOSALS);
  const [narrative, setNarrative] = useState<{ narrative: string; signals: { title: string; source: string }[] } | null>(null);

  useEffect(() => { apiFetch<any>("/api/narrative?phase=headcount&type=opening").then(d => { if (d) setNarrative(d); }); }, []);

  const periods = useMemo(() => generatePeriods(), []);
  const [hcRows, setHcRows] = useState<TimeRow[]>(() => generateHcRows());

  // Snowflake persistence
  const { selectedVersion, selectedEntity, selectedBusinessUnit } = usePlanning();
  const { writeCell: sfWriteCell } = useCubeSlice({
    version_id: selectedVersion, module: "headcount", account_code: "5100",
    dim_primary: selectedEntity || "ALL", dim_secondary: selectedBusinessUnit || "ALL", dim_tertiary: "ALL", dim_quaternary: "ALL",
    group_by: "dim_secondary",
  });

  // Proportional dimension filtering (entity/BU)
  const filteredHcRows = useMemo(() => {
    let rows = [...hcRows];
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
  }, [hcRows, selectedEntity, selectedBusinessUnit]);

  const headcountAnomalies: DetectedAnomaly[] = useMemo(() => {
    const fp = periods.filter(p => !p.isActual);
    return [
      { id: "hc-anom-1", rowId: "hc-departures", periodKey: fp[1]?.key || "", severity: "HIGH" as const, description: "Departures at Hong Kong (Group HQ) and Singapore (Eastspring HQ) running 40% above seasonal norm. Three senior specialists flagged as high attrition risk by the Cortex attrition model.", suggestedValue: 8 },
      { id: "hc-anom-2", rowId: "hc-hires", periodKey: fp[0]?.key || "", severity: "MEDIUM" as const, description: "Specialist hiring pipeline 35% below plan. Average time-to-fill for critical roles increased from 42 to 58 days.", suggestedValue: 8 },
    ];
  }, [periods]);

  const handleAcceptAi = (rowId: string, periodKey: string) => {
    setHcRows(prev => {
      const row = prev.find(r => r.id === rowId);
      if (!row || !row.aiSuggestions?.[periodKey]) return prev;
      const aiVal = row.aiSuggestions[periodKey];
      return prev.map(r => r.id === rowId
        ? { ...r, values: { ...r.values, [periodKey]: aiVal }, overrides: { ...(r.overrides || {}), [periodKey]: "ai_cell" as OverrideOrigin } }
        : r);
    });
  };

  const handleAcceptAnomaly = (anomalyId: string, rowId: string, periodKey: string, suggestedValue: number) => {
    setHcRows(prev => prev.map(r => r.id === rowId
      ? { ...r, values: { ...r.values, [periodKey]: suggestedValue }, overrides: { ...(r.overrides || {}), [periodKey]: "ai_cell" as OverrideOrigin } }
      : r));
  };

  const handleHcCellChange = (rowId: string, periodKey: string, value: number) => {
    setHcRows(prev => {
      const updated = prev.map(r => r.id === rowId ? { ...r, values: { ...r.values, [periodKey]: value } } : r);
      // Recalculate Ending HC = Beginning + Hires + TransfersIn - Departures - TransfersOut
      const beginning = updated.find(r => r.id === "hc-beginning");
      const hires = updated.find(r => r.id === "hc-hires");
      const transfersIn = updated.find(r => r.id === "hc-transfers-in");
      const transfersOut = updated.find(r => r.id === "hc-transfers-out");
      const departures = updated.find(r => r.id === "hc-departures");
      const ending = updated.find(r => r.id === "hc-ending");
      if (beginning && hires && transfersIn && transfersOut && departures && ending) {
        const newEnding: Record<string, number> = {};
        periods.forEach(p => { newEnding[p.key] = (beginning.values[p.key] || 0) + (hires.values[p.key] || 0) + (transfersIn.values[p.key] || 0) - (transfersOut.values[p.key] || 0) - (departures.values[p.key] || 0); });
        return updated.map(r => r.id === "hc-ending" ? { ...r, values: newEnding } : r);
      }
      return updated;
    });
  };

  const lastPeriod = periods[periods.length - 1]?.key || "";
  const endingHc = filteredHcRows.find(r => r.id === "hc-ending")?.values[lastPeriod] || 39200;
  const openTbh = filteredHcRows.find(r => r.id === "hc-tbh")?.values[lastPeriod] || 0;
  const attrVals = Object.values(filteredHcRows.find(r => r.id === "hc-attrition")?.values || {});
  const avgAttrition = attrVals.length ? Math.round(attrVals.reduce((s, v) => s + v, 0) / attrVals.length * 10) / 10 : 0;

  const chartData = useMemo(() => periods.map(p => ({
    name: p.label,
    "Ending HC": filteredHcRows.find(r => r.id === "hc-ending")?.values[p.key] || 0,
    "TBH": filteredHcRows.find(r => r.id === "hc-tbh")?.values[p.key] || 0,
  })), [periods, filteredHcRows]);
  // Reference line (MANDATORY): plan year-end HC from un-overridden values
  const planYearEndHc = useMemo(() => {
    const row = filteredHcRows.find(r => r.id === "hc-ending");
    const last = periods[periods.length - 1];
    return row && last ? Number((row as any).originalValues?.[last.key] ?? row.values[last.key]) || undefined : undefined;
  }, [periods, filteredHcRows]);

  const handleAccept = (id: string) => setProposals(prev => prev.map(p => p.id === id ? { ...p, status: "accepted" as const } : p));
  const handleReject = (id: string) => setProposals(prev => prev.map(p => p.id === id ? { ...p, status: "rejected" as const } : p));

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 60px)", overflow: "hidden" }}>
      <div style={{ flexShrink: 0 }}>
        <div style={{ marginBottom: "var(--space-4)" }}>
          <PageHeader title="Headcount & Compensation" subtitle="Workforce Planning & Cost Analysis" />
          <div className="filter-bar" style={{ marginTop: "var(--space-3)" }}><DimensionSelectors showChannel /></div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-5)", marginBottom: "var(--space-5)" }}>
          <KpiCard label="Ending Headcount" value={`${endingHc.toLocaleString()}`} delta={2.1} deltaLabel="vs beginning" sparkData={[21000, 21100, 21200, 21250, 21300, endingHc]} status="positive" progress={Math.round(endingHc / 22000 * 100)} />
          <KpiCard label="Open TBH" value={`${openTbh}`} delta={-15} deltaLabel="vs prior month" sparkData={[180, 160, 140, 120, 100, openTbh]} status="positive" />
          <KpiCard label="Avg Attrition %" value={`${avgAttrition.toFixed(1)}%`} delta={avgAttrition > 9 ? 1.2 : -0.5} deltaLabel="vs 8% target" status={avgAttrition > 9 ? "neutral" : "positive"} sparkData={[9.5, 9.2, 9.0, 8.8, 8.5, avgAttrition]} />
          <KpiCard label="Fully Loaded Cost" value={fmtMoney(endingHc * 82000)} delta={3.5} deltaLabel="vs AOP" sparkData={[1.68, 1.70, 1.71, 1.72, 1.73, endingHc * 82000 / 1e9]} />
        </div>
      </div>
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
      <div style={{ flex: 1, overflowY: "auto", paddingBottom: 40 }}>
        <PageDashboard pageSlug="headcount" />
        {narrative && <PlanNarrative phase="headcount" narrative={narrative.narrative} signals={narrative.signals} />}
        <ChartCard title="Headcount Movement — Monthly" subtitle="Ending HC + TBH Pipeline" chartId="hc-movement" defaultType="combo" height={240} seriesNames={["Ending HC", "TBH"]}>
          {(series: SeriesConfig[], showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => (
            <MultiChart data={chartData} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} autoYAxisWidth
              referenceLines={planYearEndHc ? [{ y: planYearEndHc, label: "Plan year-end HC" }] : []} />
          )}
        </ChartCard>

        {proposals.filter(p => p.status === "pending").length > 0 && (
          <div className="card" style={{ marginTop: 16 }}>
            <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: 10 }}>AI Workforce Intelligence</h3>
            {proposals.filter(p => p.status === "pending").map(p => (
              <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 8, marginBottom: 6 }}>
                <div style={{ flex: 1 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>{Object.values(p.dimensions).join(" / ")}</span>
                  <p style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 3 }}>{p.rationale}</p>
                </div>
                <button onClick={() => handleAccept(p.id)} style={{ width: 28, height: 28, borderRadius: 6, background: "var(--accent)", color: "#fff", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><Check size={14} /></button>
                <button onClick={() => handleReject(p.id)} style={{ width: 28, height: 28, borderRadius: 6, background: "var(--bg-secondary)", color: "var(--text-muted)", border: "1px solid var(--bg-card-border)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><XCircle size={14} /></button>
              </div>
            ))}
          </div>
        )}

        <TimePlanningGrid
          rows={filteredHcRows}
          periods={periods}
          currency={CURRENCY_CODE}
          timeGranularity={timeGranularity}
          onTimeGranularityChange={setTimeGranularity}
          onCellChange={handleHcCellChange}
          showAiSuggestions={true}
          onAcceptAi={handleAcceptAi}
          onAcceptAnomaly={handleAcceptAnomaly}
          anomalies={headcountAnomalies}
          title="Headcount Movement — Monthly Rolling"
          onDrillDown={handleDrillDown}
        />
        <GenerateNarrative phase="headcount" phaseName="Headcount & Compensation" proposals={proposals} />
      </div>
      <AgentPanel proposals={proposals.filter(p => p.level === "cluster")} onAccept={handleAccept} onReject={handleReject} agentName="Cortex Workforce Advisor" phaseName="Headcount & Compensation" />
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
