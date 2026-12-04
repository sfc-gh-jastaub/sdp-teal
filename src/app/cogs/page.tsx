"use client";
import { fmtMoney } from "@/lib/utils";
import { BUDGET_VERSION_ID, firstOpenPeriod } from "@/lib/version-time";
import { useMemo, useState } from "react";
import { useApp, canEditTab } from "@/lib/context";
import { usePlanning, useEffectiveEntityFilter, BUSINESS_UNITS, BU_ENTITY, PRODUCT_SHARES, CHANNEL_SPLITS, CATEGORIES as PLAN_CATEGORIES } from "@/lib/planning-context";
import { DimensionSelectors } from "@/components/dimension-selectors";
import { ChartCard, SeriesConfig, ChartType } from "@/components/chart-picker";
import { MultiChart } from "@/components/multi-chart";
import { KpiCard } from "@/components/kpi-card";
import { TimePlanningGrid, TimeRow, Period, ForecastMethod, TimeGranularity, OverrideOrigin, AuditEntry, DetectedAnomaly } from "@/components/time-planning-grid";
import { DriverGrid, DriverRow } from "@/components/driver-grid";
import { useAudit } from "@/lib/audit-context";
import { Lock } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { useCubeSlice } from "@/lib/use-cube-slice";
import { PageDashboard } from "@/components/page-dashboard";
import { SaveBar } from "@/components/save-bar";
import { AgentPanel, AgentProposal } from "@/components/agent-panel";
import { GenerateNarrative } from "@/components/generate-narrative";
import DrillDownPanel from "@/components/DrillDownPanel";
import FormulaExplorer from "@/components/formula-explorer";
import { useFormulas, buildCurrentValues } from "@/hooks/useFormulas";
import { CURRENCY_CODE } from "@/lib/planning-constants";
import { CONFIG } from "@/lib/industry-config-data";
import { fiscalYearOf, fiscalQuarterKey, fyShortOf } from "@/lib/fiscal";

function generatePeriods(): Period[] {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return Array.from({ length: 18 }, (_, offset) => {
    const date = new Date(currentYear, currentMonth - 6 + offset, 1);
    const y = date.getFullYear();
    const m = date.getMonth();
    return { key: `${y}-${String(m + 1).padStart(2, "0")}`, label: `${monthNames[m]} ${String(y).slice(2)}`, isActual: date < new Date(currentYear, currentMonth, 1), fiscalYear: fyShortOf(y, m) };
  });
}

const COST_CATEGORIES = CONFIG.cogs.categories.map(c => c.label);

// AI suggestions for COGS — cost inflation and supplier signals
function generateAiSuggestions(cat: string, periods: Period[], baseValues: Record<string, number>): Record<string, number> {
  const suggestions: Record<string, number> = {};
  const forecastPeriods = periods.filter(p => !p.isActual);
  // Position-based on CONFIG.cogs.categories: [0] input-cost inflation, [1] secondary input pressure, [2] productivity
  const idx = COST_CATEGORIES.indexOf(cat);
  const pattern = [[0, 4, 1.082], [1, 4, 1.055], [2, 5, 0.96]][idx];
  if (pattern) forecastPeriods.slice(pattern[0], pattern[1]).forEach(p => { suggestions[p.key] = Math.round((baseValues[p.key] || 0) * pattern[2]); });
  return suggestions;
}

function generateCogsRows(periods: Period[]): TimeRow[] {
  const rows: TimeRow[] = [];
  const totalValues: Record<string, number> = {};
  periods.forEach(p => { totalValues[p.key] = 0; });

  const baseVolumes: Record<string, number> = Object.fromEntries(CONFIG.cogs.categories.map(c => [c.label, Math.max(1, Math.round(30000 * c.share / 0.5))]));
  const baseCosts: Record<string, number> = Object.fromEntries(CONFIG.cogs.categories.map(c => [c.label, Math.max(1, Math.round(CONFIG.financials.baseRevenue * CONFIG.cogs.totalPct * c.share / 12 / baseVolumes[c.label]))]));

  COST_CATEGORIES.forEach(cat => {
    const cost = baseCosts[cat] || 3000;
    const vol = baseVolumes[cat] || 30000;
    const costValues: Record<string, number> = {};
    const volValues: Record<string, number> = {};
    const cogsValues: Record<string, number> = {};

    periods.forEach((p, i) => {
      const seasonFactor = 1 + Math.sin((i - 2) * Math.PI / 6) * 0.1;
      costValues[p.key] = Math.round(cost * (1 + i * 0.003));
      volValues[p.key] = Math.round(vol * seasonFactor);
      cogsValues[p.key] = costValues[p.key] * volValues[p.key];
      totalValues[p.key] += cogsValues[p.key];
    });

    const aiSuggestions = generateAiSuggestions(cat, periods, costValues);
    const aiRationale: string = [
      `${cat}: US 10Y Treasury Yield running +8.2% vs budget; Asia Medical Inflation Index following at +5.4%. Hedging covers 55% of H2 exposure.`,
      `${cat}: supplier price indices +5.5% vs forecast. Contract renewals at Hong Kong (Group HQ) partially offsetting.`,
      `${cat}: productivity programme at Singapore (Eastspring HQ) — throughput +8%, saving USD 2.4M per quarter.`,
      `${cat}: planned maintenance at Hong Kong (Group HQ) in Q3 adds USD 12M; compliance spend +3%.`,
    ][COST_CATEGORIES.indexOf(cat)] || "";

    rows.push({ id: `cogs-grp-${cat}`, label: cat, level: 0, isGroup: true, children: [`cogs-cost-${cat}`, `cogs-vol-${cat}`, `cogs-total-${cat}`], values: cogsValues, isCalculated: true, rowType: "amount" });
    rows.push({ id: `cogs-cost-${cat}`, label: "Unit Cost", level: 1, isGroup: false, values: costValues, originalValues: { ...costValues }, overrides: {}, method: "YoY", overrideRate: 3, aiSuggestions, aiRationale, rowType: "price" });
    rows.push({ id: `cogs-vol-${cat}`, label: "Volume (from Revenue)", level: 1, isGroup: false, values: volValues, isCalculated: true, rowType: "units" });
    rows.push({ id: `cogs-total-${cat}`, label: "COGS = Cost × Vol", level: 1, isGroup: false, values: cogsValues, isCalculated: true, rowType: "amount" });
  });

  rows.unshift({ id: "cogs-grand-total", label: "Total Cost of Goods Sold", level: 0, isGroup: true, children: COST_CATEGORIES.map(c => `cogs-grp-${c}`), values: totalValues, isCalculated: true, rowType: "amount" });
  return rows;
}

export default function CogsPlanningPage() {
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
    setCogsRows(prev => prev.map(row => {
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
  const [drillDown, setDrillDown] = useState<{ accountCode: string; rowLabel: string; periodKey: string; periodLabel: string; value: number; isActual: boolean } | null>(null);
  const handleDrillDown = (rowId: string, rowLabel: string, periodKey: string, periodLabel: string, value: number) => {
    const switchover = currentVersion?.switchoverPeriod || firstOpenPeriod(closePeriod);
    setDrillDown({ accountCode: rowId, rowLabel, periodKey, periodLabel, value, isActual: periodKey < switchover });
  };
  const canEdit = canEditTab(currentRole, currentPhase, "cogs");
  const [activeGranularities, setActiveGranularities] = useState<Set<TimeGranularity>>(new Set(["month"]));
  const periods = useMemo(() => generatePeriods(), []);

  // Build display periods with optional Q/Y aggregates
  const displayPeriods = useMemo(() => {
    const result: Period[] = [];
    const showMonths = activeGranularities.has("month");
    const showQuarters = activeGranularities.has("quarter");
    const showYear = activeGranularities.has("year");
    const quarters: Record<string, Period[]> = {};
    periods.forEach(p => { const qKey = fiscalQuarterKey(p.key); if (!quarters[qKey]) quarters[qKey] = []; quarters[qKey].push(p); });
    let prevQ = "";
    periods.forEach(p => { const qKey = fiscalQuarterKey(p.key); if (showQuarters && prevQ && prevQ !== qKey) { const qm = quarters[prevQ]; if (qm) result.push({ key: prevQ, label: prevQ.slice(2), isActual: qm.every(pp => pp.isActual), fiscalYear: qm[0].fiscalYear, isAggregate: true, aggregateOf: qm.map(pp => pp.key) }); } prevQ = qKey; if (showMonths) result.push(p); });
    if (showQuarters && prevQ && quarters[prevQ]) { const qm = quarters[prevQ]; result.push({ key: prevQ, label: prevQ.slice(2), isActual: qm.every(pp => pp.isActual), fiscalYear: qm[0].fiscalYear, isAggregate: true, aggregateOf: qm.map(pp => pp.key) }); }
    if (showYear) { [...new Set(periods.map(p => String(fiscalYearOf(p.key))))].forEach(y => { const ym = periods.filter(p => String(fiscalYearOf(p.key)) === y); result.push({ key: `${y}FY`, label: `FY${y.slice(2)}`, isActual: ym.every(pp => pp.isActual), fiscalYear: `FY${y.slice(2)}`, isAggregate: true, aggregateOf: ym.map(pp => pp.key) }); }); }
    return result;
  }, [periods, activeGranularities]);

  const handleGranularityToggle = (g: TimeGranularity) => {
    setActiveGranularities(prev => { const next = new Set(prev); if (next.has(g) && next.size > 1) next.delete(g); else next.add(g); return next; });
  };
  const [cogsRows, setCogsRows] = useState<TimeRow[]>(() => generateCogsRows(periods));
  const { selectedEntity, selectedBusinessUnit, selectedProduct, selectedVersion, currentVersion, selectedEntities, selectedProducts, selectedChannels, closePeriod } = usePlanning();
  const effectiveEntities = useEffectiveEntityFilter();

  // Snowflake persistence layer
  const { writeCell: sfWriteCell } = useCubeSlice({
    version_id: selectedVersion, module: "cogs", account_code: "2100",
    dim_primary: selectedEntity || "ALL", dim_secondary: selectedBusinessUnit || "ALL",
    dim_tertiary: selectedProduct || "ALL", dim_quaternary: "ALL",
    group_by: "dim_secondary",
  });

  // Filter COGS by dimensions — supports multi-select arrays + CHANNEL_SPLITS
  const filteredCogsRows = useMemo(() => {
    // Keep the full hierarchy (groups + totals scale linearly); unit-cost rows are rates and are never scaled
    let rows = [...cogsRows];
    const _scale = (rec: Record<string, number> | undefined, share: number) => rec ? Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, Math.round((v as number) * share)])) : undefined;
    let _rowId = "";
    const scaleRecord = (rec: Record<string, number> | undefined, share: number) => _rowId.startsWith("cogs-cost-") ? rec : _scale(rec, share);
    // Entity proportional — supports multi-select
    const activeEntities = effectiveEntities.filter(e => e !== "ALL");
    if (activeEntities.length > 0) {
      const entityShare = activeEntities.reduce((sum, ent) => {
        const buCount = Object.values(BU_ENTITY).filter(e => e === ent).length;
        return sum + buCount / Object.keys(BU_ENTITY).length;
      }, 0);
      rows = rows.map(r => (_rowId = r.id, { ...r, values: scaleRecord(r.values as any, entityShare)!, originalValues: scaleRecord(r.originalValues, entityShare), aiSuggestions: scaleRecord(r.aiSuggestions, entityShare) }));
    }
    // BU filter: single BU
    if (selectedBusinessUnit !== "ALL") {
      const share = 1 / Object.keys(BU_ENTITY).length;
      rows = rows.map(r => (_rowId = r.id, { ...r, values: scaleRecord(r.values as any, share)!, originalValues: scaleRecord(r.originalValues, share), aiSuggestions: scaleRecord(r.aiSuggestions, share) }));
    }
    // Product filter — supports multi-select
    const activeProducts = selectedProducts.filter(p => p !== "ALL");
    if (activeProducts.length > 0) {
      const share = activeProducts.length / 4; // 4 COGS categories
      rows = rows.map(r => (_rowId = r.id, { ...r, values: scaleRecord(r.values as any, share)!, originalValues: scaleRecord(r.originalValues, share), aiSuggestions: scaleRecord(r.aiSuggestions, share) }));
    }
    // Channel proportional split — supports multi-select
    const activeChannels = selectedChannels.filter(c => c !== "ALL");
    if (activeChannels.length > 0) {
      const share = activeChannels.reduce((sum, ch) => sum + (CHANNEL_SPLITS[ch] || 0.25), 0);
      rows = rows.map(r => (_rowId = r.id, { ...r, values: scaleRecord(r.values as any, share)!, originalValues: scaleRecord(r.originalValues, share), aiSuggestions: scaleRecord(r.aiSuggestions, share) }));
    }
    // Recalculate totals
    const totals: Record<string, number> = {};
    periods.forEach(p => { totals[p.key] = rows.reduce((s, r) => s + (r.values[p.key] || 0), 0); });
    return [{ ...cogsRows[0], values: totals }, ...rows];
  }, [cogsRows, effectiveEntities, selectedBusinessUnit, selectedProducts, selectedChannels, periods]);

  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);
  const { addEntry } = useAudit();

  const logAudit = (rowId: string, rowLabel: string, periodKey: string, prev: number, next: number, origin: OverrideOrigin, method?: ForecastMethod, rate?: number) => {
    const entry: AuditEntry = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, timestamp: new Date().toISOString(), rowId, rowLabel, periodKey, previousValue: prev, newValue: next, origin, method, rate };
    setAuditLog(log => [...log, entry]);
    addEntry(entry);
  };

  // Detected anomalies for COGS
  const cogsAnomalies: DetectedAnomaly[] = useMemo(() => {
    const fp = periods.filter(p => !p.isActual);
    const v = (rowId: string, pk: string) => cogsRows.find(r => r.id === rowId)?.values[pk] || 0;
    return [
      { id: "anom-cogs-1", rowId: `cogs-cost-${COST_CATEGORIES[0]}`, periodKey: fp[0]?.key || "", severity: "HIGH", description: `${COST_CATEGORIES[0]}: US 10Y Treasury Yield spot price 8.2% above budget; supplier maintenance window extended. Asia Medical Inflation Index tracking +5.4%.`, suggestedValue: Math.round(v(`cogs-cost-${COST_CATEGORIES[0]}`, fp[0]?.key || "") * 1.082) },
      { id: "anom-cogs-2", rowId: `cogs-cost-${COST_CATEGORIES[1]}`, periodKey: fp[0]?.key || "", severity: "MEDIUM", description: `${COST_CATEGORIES[1]}: unit cost +5.5% vs forecast at Hong Kong (Group HQ); contract renewal due next quarter.`, suggestedValue: Math.round(v(`cogs-cost-${COST_CATEGORIES[1]}`, fp[0]?.key || "") * 1.055) },
    ];
  }, [periods, cogsRows]);

  // Accept anomaly override
  const handleAcceptAnomaly = (anomalyId: string, rowId: string, periodKey: string, suggestedValue: number) => {
    setCogsRows(prev => {
      const row = prev.find(r => r.id === rowId);
      if (row) logAudit(rowId, row.label, periodKey, row.values[periodKey] || 0, suggestedValue, "ai_cell");
      return recalcCogs(prev.map(r => r.id === rowId ? { ...r, values: { ...r.values, [periodKey]: suggestedValue }, overrides: { ...(r.overrides || {}), [periodKey]: "ai_cell" as OverrideOrigin } } : r));
    });
  };

  // Recalculate COGS = Cost × Vol and group totals
  const recalcCogs = (rows: TimeRow[]): TimeRow[] => {
    let updated = [...rows];
    COST_CATEGORIES.forEach(cat => {
      const costRow = updated.find(r => r.id === `cogs-cost-${cat}`);
      const volRow = updated.find(r => r.id === `cogs-vol-${cat}`);
      const totalRow = updated.find(r => r.id === `cogs-total-${cat}`);
      const grpRow = updated.find(r => r.id === `cogs-grp-${cat}`);
      if (costRow && volRow && totalRow) {
        const newVals: Record<string, number> = {};
        periods.forEach(p => { newVals[p.key] = (costRow.values[p.key] || 0) * (volRow.values[p.key] || 0); });
        updated = updated.map(r => (r.id === totalRow.id || r.id === grpRow?.id) ? { ...r, values: newVals } : r);
      }
    });
    const grandTotal: Record<string, number> = {};
    periods.forEach(p => { grandTotal[p.key] = COST_CATEGORIES.reduce((s, cat) => s + (updated.find(r => r.id === `cogs-grp-${cat}`)?.values[p.key] || 0), 0); });
    return updated.map(r => r.id === "cogs-grand-total" ? { ...r, values: grandTotal } : r);
  };

  // Manual cell edit with override tracking
  const handleCellChange = (rowId: string, periodKey: string, value: number) => {
    setCogsRows(prev => {
      const row = prev.find(r => r.id === rowId);
      if (row) logAudit(rowId, row.label, periodKey, row.values[periodKey] || 0, value, "human_manual");
      const updated = prev.map(r => r.id === rowId ? { ...r, values: { ...r.values, [periodKey]: value }, overrides: { ...(r.overrides || {}), [periodKey]: "human_manual" as OverrideOrigin } } : r);
      return recalcCogs(updated);
    });
    sfWriteCell(rowId.replace("cogs-", ""), periodKey, value);
  };

  // Method change → recalculate all forecast cells
  const handleMethodChange = (rowId: string, newMethod: ForecastMethod, newRate?: number) => {
    setCogsRows(prev => {
      const row = prev.find(r => r.id === rowId);
      if (!row || !row.originalValues) return prev;
      const forecastPeriods = periods.filter(p => !p.isActual);
      const actuals = periods.filter(p => p.isActual);
      const lastKey = actuals[actuals.length - 1]?.key;
      const rate = (newRate !== undefined ? newRate : (row.overrideRate || 0)) / 100;
      if (newMethod === "Manual") return prev.map(r => r.id === rowId ? { ...r, method: newMethod, overrideRate: newRate } : r);

      const newValues = { ...row.values };
      const newOverrides: Record<string, OverrideOrigin> = {};
      forecastPeriods.forEach((p, i) => {
        const prevValue = row.values[p.key] || 0;
        let calc: number;
        if (newMethod === "YoY") { const pyKey = `${parseInt(p.key.slice(0, 4)) - 1}${p.key.slice(4)}`; calc = Math.round((row.originalValues![pyKey] || row.originalValues![lastKey] || 0) * (1 + rate)); }
        else if (newMethod === "MoM") { const prevKey = i === 0 ? lastKey : forecastPeriods[i - 1].key; calc = Math.round((newValues[prevKey] || 0) * (1 + rate)); }
        else if (newMethod === "SMA") { const l3 = actuals.slice(-3).map(a => row.originalValues![a.key] || 0); calc = Math.round(l3.reduce((s, v) => s + v, 0) / 3); }
        else if (newMethod === "MLForecast") { calc = row.aiSuggestions?.[p.key] || prevValue; }
        else { calc = row.originalValues![lastKey] || 0; }
        newValues[p.key] = calc;
        const cellOrigin = newMethod === "MLForecast" ? "ai_cell" : "method";
        newOverrides[p.key] = cellOrigin as OverrideOrigin;
        logAudit(rowId, row.label, p.key, prevValue, calc, cellOrigin as OverrideOrigin, newMethod, newRate);
      });

      const updated = prev.map(r => r.id === rowId ? { ...r, values: newValues, method: newMethod, overrideRate: newRate !== undefined ? newRate : r.overrideRate, overrides: newOverrides } : r);
      return recalcCogs(updated);
    });
  };

  // Accept AI suggestion
  const handleAcceptAi = (rowId: string, periodKey: string) => {
    setCogsRows(prev => {
      const row = prev.find(r => r.id === rowId);
      if (!row || !row.aiSuggestions?.[periodKey]) return prev;
      const aiVal = row.aiSuggestions[periodKey];
      logAudit(rowId, row.label, periodKey, row.values[periodKey] || 0, aiVal, "ai_cell");
      const updated = prev.map(r => r.id === rowId ? { ...r, values: { ...r.values, [periodKey]: aiVal }, overrides: { ...(r.overrides || {}), [periodKey]: "ai_cell" as OverrideOrigin } } : r);
      return recalcCogs(updated);
    });
  };

  // Reset all
  const handleResetAll = () => {
    setCogsRows(generateCogsRows(periods));
    setAuditLog([]);
  };

  const grandRow = cogsRows.find(r => r.id === "cogs-grand-total");
  const totalCogs = Object.values(grandRow?.values || {}).reduce((s, v) => s + v, 0);
  const overrideCount = cogsRows.reduce((c, r) => c + Object.keys(r.overrides || {}).length, 0);

  // Fetch AOP Targets (v=4) for reference line
  const { total: aopTotal } = useCubeSlice({
    version_id: BUDGET_VERSION_ID, module: "cogs", account_code: "5000",
    dim_primary: selectedEntity || "ALL", dim_secondary: "ALL",
    dim_tertiary: selectedProduct || "ALL", dim_quaternary: "ALL",
    group_by: "dim_secondary",
  });
  const showAopLine = Object.values(aopTotal).some(v => v > 0);

  const chartData = useMemo(() => periods.map((p, i) => ({
    name: p.label,
    "COGS": (grandRow?.values[p.key] || 0) / 1e6,
    // Trailing 3-month average of COGS: smooths monthly noise without inventing a margin figure.
    "3-mo Avg": periods.slice(Math.max(0, i - 2), i + 1).reduce((s, q) => s + (grandRow?.values[q.key] || 0), 0) / Math.min(3, i + 1) / 1e6,
    "AOP Target": showAopLine && (aopTotal[p.key] || 0) > 0 ? (aopTotal[p.key] || 0) / 1e6 : null,
  })), [periods, grandRow, aopTotal, showAopLine]);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 60px)", overflow: "hidden" }}>
      <div style={{ flexShrink: 0 }}>
        <div style={{ marginBottom: "var(--space-4)" }}>
          <PageHeader title="COGS & Margin" subtitle={`${COST_CATEGORIES.slice(0, 3).join(", ")} — Cost Analysis`} />
          <div className="filter-bar" style={{ marginTop: "var(--space-3)" }}><DimensionSelectors showChannel /></div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-5)", marginBottom: "var(--space-5)" }}>
          <KpiCard label="Total COGS" value={fmtMoney(totalCogs)} delta={2.8} deltaLabel="vs AOP" sparkData={[6.0, 6.1, 6.2, 6.2, 6.3, totalCogs / 1e9]} status={totalCogs / 1e9 > 6.5 ? "neutral" : "positive"} />
          <KpiCard label="Gross Margin %" value="33.7%" delta={-0.4} deltaLabel="vs AOP 34.1%" sparkData={[34.5, 34.3, 34.1, 34.0, 33.8, 33.7]} status="positive" progress={34} />
          <KpiCard label="AI Cost Signals" value="8 suggestions" delta={8} deltaLabel="across 3 categories" status="neutral" sparkData={[3, 4, 5, 6, 7, 8]} />
          <KpiCard label="Active Overrides" value={`${overrideCount}`} delta={overrideCount} deltaLabel="cells modified" status={overrideCount > 0 ? "neutral" : "positive"} sparkData={[0, 1, 2, 3, overrideCount, overrideCount]} />
        </div>
      </div>
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
      <div style={{ flex: 1, overflowY: "auto", paddingBottom: 40 }}>
        <PageDashboard pageSlug="cogs" />
        <ChartCard title="COGS — Monthly" subtitle="Driver-based (USD M)" chartId="cogs-monthly" defaultType="combo" height={260} seriesNames={["COGS", "3-mo Avg", ...(showAopLine ? ["AOP Target"] : [])]}>
          {(series: SeriesConfig[], showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => (
            <MultiChart data={chartData} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} />
          )}
        </ChartCard>

        <TimePlanningGrid
          rows={filteredCogsRows}
          periods={displayPeriods}
          currency={CURRENCY_CODE}
          activeGranularities={activeGranularities}
          onGranularityToggle={handleGranularityToggle}
          onCellChange={handleCellChange}
          onMethodChange={handleMethodChange}
          onAcceptAi={handleAcceptAi}
          onAcceptAnomaly={handleAcceptAnomaly}
          onResetAll={handleResetAll}
          showAiSuggestions={true}
          anomalies={cogsAnomalies}
          title="COGS Plan — Monthly Rolling"
          auditLog={auditLog}
          onDrillDown={handleDrillDown}
        />
        <GenerateNarrative phase="cogs" phaseName="COGS & Margin" proposals={proposals} />
      </div>
      <AgentPanel proposals={proposals.filter(p => p.level === "cluster")} onAccept={handleAcceptProposal} onReject={handleRejectProposal} agentName="Cortex Cost Advisor" phaseName="COGS & Margin" />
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
      <SaveBar dirtyCount={overrideCount} versionName="Working Forecast" onSave={async () => {}} onDiscard={() => {}} />
    </div>
  );
}
