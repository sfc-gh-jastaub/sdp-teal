"use client";
import { fmtMoney } from "@/lib/utils";
import { BUDGET_VERSION_ID, firstOpenPeriod } from "@/lib/version-time";
import { useMemo, useState, useEffect, useRef, useCallback } from "react";
import { ForecastSketch, type SketchPoint } from "@/components/forecast-sketch";
import { CONFIG } from "@/lib/industry-config-data";
import { useApp, canEditTab, PHASE_WRITE_ROLE } from "@/lib/context";
import { usePlanning, useEffectiveEntityFilter, BUSINESS_UNITS, BU_ENTITY, BU_ENTITY_SHARES, PRODUCT_SHARES, CHANNEL_SPLITS } from "@/lib/planning-context";
import { PXQ_PRODUCTS, PXQ_BRAND_TO_DIM, REVENUE_PXQ_DATA, PXQ_AI_RATIONALE, PXQ_VOLUME_LABEL, PXQ_PRICE_LABEL, CURRENCY_CODE, REVENUE_LABEL, DIM_2_LABEL } from "@/lib/planning-constants";
import { REVENUE_PROPOSALS, getRevenueAnomalies, REVENUE_AI_SIGNAL_TEXT, REVENUE_AGENT_NAME } from "@/lib/page-content";
import { DimensionSelectors } from "@/components/dimension-selectors";
import { apiFetch } from "@/lib/api-fetch";
import { useOverridePersistence } from "@/hooks/useOverridePersistence";
import { ChartCard, SeriesConfig, ChartType } from "@/components/chart-picker";
import { MultiChart } from "@/components/multi-chart";
import { KpiCard } from "@/components/kpi-card";
import { TimePlanningGrid } from "@/components/time-planning-grid";
import type { TimeRow, Period, ForecastMethod, TimeGranularity, OverrideOrigin, AuditEntry, DetectedAnomaly } from "@/components/time-planning-grid";
import { DriverGrid, DriverRow } from "@/components/driver-grid";
import { AgentPanel } from "@/components/agent-panel";
import type { AgentProposal } from "@/components/agent-panel";
import { PlanNarrative } from "@/components/plan-narrative";
import { GenerateNarrative } from "@/components/generate-narrative";
import { SegmentedToggle } from "@/components/segmented-toggle";
import { useAudit } from "@/lib/audit-context";
import { Lock, Check, XCircle, ChevronDown, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { useCubeSlice } from "@/lib/use-cube-slice";
import DrillDownPanel from "@/components/DrillDownPanel";
import { PageDashboard } from "@/components/page-dashboard";
import { RevenuePivot } from "@/components/revenue-pivot";
import { useFormulas, buildCurrentValues } from "@/hooks/useFormulas";
import { fiscalYearOf, fiscalQuarterKey, fyShortOf } from "@/lib/fiscal";

// Columns follow the TIME dimension selection (period range from the filter bar).
// A month is ACT when it is closed (≤ close month) or before the forecast switchover.
function generatePeriods(from: string, to: string, switchoverPeriod?: string | null, closePeriod?: string | null): Period[] {
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const periods: Period[] = [];
  let [y, m] = from.split("-").map(Number);
  for (let guard = 0; guard < 36; guard++) {
    const periodKey = `${y}-${String(m).padStart(2, "0")}`;
    if (periodKey > to) break;
    const isActual = switchoverPeriod ? periodKey < switchoverPeriod : !!closePeriod && periodKey <= closePeriod;
    periods.push({
      key: periodKey,
      label: `${monthNames[m - 1]} ${String(y).slice(2)}`,
      isActual,
      fiscalYear: fyShortOf(y, m - 1),
    });
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return periods;
}

// V×P economics — imported from planning-constants.ts (single source of truth)
const PRODUCTS = PXQ_PRODUCTS;
const BRAND_TO_DIM = PXQ_BRAND_TO_DIM;
const AI_RATIONALE: Record<string, string> = { ...PXQ_AI_RATIONALE, ...REVENUE_AI_SIGNAL_TEXT };
const PXQ_DATA = REVENUE_PXQ_DATA;

// AI suggestions — specific cell intersections with confidence and signal
const AI_CELL_SUGGESTIONS: Record<string, Record<string, { value: number; confidence: number; signal: string }>> = {};

function generateRevenueData(periods: Period[]): TimeRow[] {
  const rows: TimeRow[] = [];
  const totalValues: Record<string, number> = {};
  periods.forEach(p => { totalValues[p.key] = 0; });

  // Generate AI suggestions for forecast periods
  const forecastPeriods = periods.filter(p => !p.isActual);

  PXQ_PRODUCTS.forEach(product => {
    const pxq = PXQ_DATA[product];
    const values: Record<string, number> = {};
    const aiSuggestions: Record<string, number> = {};

    periods.forEach(p => {
      const monthIdx = parseInt(p.key.slice(5)) - 1;
      const season = pxq.seasonality[monthIdx] || 1.0;
      const revenue = Math.round(pxq.monthlyVolume * season * pxq.unitPrice);
      values[p.key] = revenue;
      totalValues[p.key] += revenue;
    });

    // Seed AI suggestions for specific BU × month intersections
    const suggestions = getAiSuggestionsForProduct(product, periods, values);
    Object.entries(suggestions).forEach(([key, suggestion]) => {
      aiSuggestions[key] = suggestion.value;
    });

    rows.push({
      id: `rev-${product}`,
      label: product,
      level: 1,
      isGroup: false,
      isBreakback: true,
      accountCode: "rev-gross",
      dimOverrides: { dim_secondary: BRAND_TO_DIM[product] || "ALL" },
      values,
      originalValues: { ...values },
      overrides: {},
      method: "YoY",
      overrideRate: 3,
      aiSuggestions,
      aiRationale: AI_RATIONALE[product],
      rowType: "amount",
    });
  });

  rows.unshift({
    id: "rev-total",
    label: "Gross Revenue",
    level: 0,
    isGroup: true,
    accountCode: "rev-gross",
    children: PXQ_PRODUCTS.map(p => `rev-${p}`),
    values: totalValues,
    isCalculated: true,
    rowType: "amount",
  });

  return rows;
}

// AI suggestions per product — 10+ spread across the grid
function getAiSuggestionsForProduct(product: string, periods: Period[], baseValues: Record<string, number>): Record<string, { value: number; confidence: number; signal: string }> {
  const suggestions: Record<string, { value: number; confidence: number; signal: string }> = {};
  const forecastPeriods = periods.filter(p => !p.isActual);

  switch (product) {
    case PXQ_PRODUCTS[0]:
      forecastPeriods.slice(0, 5).forEach((p, i) => {
        const uplift = 1 + (0.029 + i * 0.003);
        suggestions[p.key] = { value: Math.round(baseValues[p.key] * uplift), confidence: 0.91 - i * 0.02, signal: REVENUE_AI_SIGNAL_TEXT[PXQ_PRODUCTS[0]] || "AI signal" };
      });
      break;
    case PXQ_PRODUCTS[1]:
      forecastPeriods.slice(2, 5).forEach((p, i) => {
        suggestions[p.key] = { value: Math.round(baseValues[p.key] * 1.035), confidence: 0.85 - i * 0.03, signal: REVENUE_AI_SIGNAL_TEXT[PXQ_PRODUCTS[1]] || "AI signal" };
      });
      break;
    case PXQ_PRODUCTS[2]:
      forecastPeriods.slice(1, 4).forEach((p, i) => {
        suggestions[p.key] = { value: Math.round(baseValues[p.key] * (1.051 + i * 0.005)), confidence: 0.79 - i * 0.02, signal: REVENUE_AI_SIGNAL_TEXT[PXQ_PRODUCTS[2]] || "AI signal" };
      });
      break;
    default: {
      // Remaining BUs: Cortex trims or lifts the near-term forecast by the BU's signal direction
      const idx = PXQ_PRODUCTS.indexOf(product);
      if (idx < 0) break;
      const delta = [-0.024, -0.031, 0.018][(idx - 3) % 3];
      forecastPeriods.slice(idx % 2, (idx % 2) + 4).forEach((p, i) => {
        suggestions[p.key] = { value: Math.round(baseValues[p.key] * (1 + delta - i * 0.002)), confidence: 0.83 - i * 0.03, signal: REVENUE_AI_SIGNAL_TEXT[product] || "AI signal" };
      });
      break;
    }
  }
  return suggestions;
}

// V×P decomposition for a single BU
function generatePxQRows(product: string, periods: Period[]): TimeRow[] {
  const pxq = PXQ_DATA[product];
  if (!pxq) return [];

  const unitValues: Record<string, number> = {};
  const priceValues: Record<string, number> = {};
  const revenueValues: Record<string, number> = {};

  periods.forEach((p, i) => {
    const monthIdx = parseInt(p.key.slice(5)) - 1;
    const season = pxq.seasonality[monthIdx] || 1.0;
    const priceInflation = 1 + (i * 0.001); // +0.1% per month NRP drift
    unitValues[p.key] = Math.round(pxq.monthlyVolume * season);
    priceValues[p.key] = Math.round(pxq.unitPrice * priceInflation * 100) / 100;
    revenueValues[p.key] = Math.round(unitValues[p.key] * priceValues[p.key]);
  });

  return [
    { id: `pxq-${product}-units`, label: PXQ_VOLUME_LABEL, level: 0, isGroup: false, accountCode: "rev-gross", values: unitValues, originalValues: { ...unitValues }, overrides: {}, method: "YoY", overrideRate: 2, rowType: "units" },
    { id: `pxq-${product}-price`, label: PXQ_PRICE_LABEL, level: 0, isGroup: false, accountCode: "rev-gross", values: priceValues, originalValues: { ...priceValues }, overrides: {}, method: "RunRate", rowType: "price" },
    { id: `pxq-${product}-revenue`, label: `Revenue = ${PXQ_VOLUME_LABEL} × ${PXQ_PRICE_LABEL}`, level: 0, isGroup: false, accountCode: "rev-gross", values: revenueValues, isCalculated: true, rowType: "amount" },
  ];
}

const PROPOSALS: AgentProposal[] = REVENUE_PROPOSALS;

export default function RevenuePlanningPage() {
  const { currentRole, currentPhase } = useApp();
  const { selectedEntity, selectedBusinessUnit, selectedProduct, selectedChannel, selectedVersion, currentVersion, selectedChannels, selectedProducts, closePeriod, periodFrom, periodTo } = usePlanning();
  const effectiveEntities = useEffectiveEntityFilter();
  const [activeTab, setActiveTab] = useState<"summary" | "pxq" | "trend" | "discounts" | "pivot">("summary");
  const __formulas = useFormulas();
  const dimCtx = useMemo(() => ({ version: String(selectedVersion), dimPrimary: selectedEntity || "ALL", dimSecondary: selectedBusinessUnit || "ALL", dimTertiary: selectedProduct || "ALL", dimQuaternary: selectedChannel || "ALL" }), [selectedVersion, selectedEntity, selectedBusinessUnit, selectedProduct, selectedChannel]);
  const { persistManualEdit, persistAiCellAccept, persistAiClusterAccept, persistAnomalyAccept, persistBreakback } = useOverridePersistence("revenue", dimCtx);
  const [activeGranularities, setActiveGranularities] = useState<Set<TimeGranularity>>(new Set(["month"]));
  const [selectedPxqBU, setSelectedPxqBU] = useState(PXQ_PRODUCTS[0]);
  const [proposals, setProposals] = useState(PROPOSALS);
  type BreakbackMethod = "proportional_plan" | "proportional_history" | "equal";
  const [breakbackMethod, setBreakbackMethod] = useState<BreakbackMethod>("proportional_plan");
  const [narrative, setNarrative] = useState<{ narrative: string; signals: { title: string; source: string }[] } | null>(null);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);
  const [chartCollapsed, setChartCollapsed] = useState(false);
  const [sketchMode, setSketchMode] = useState(false);
  const [chartHeight, setChartHeight] = useState(280);
  const [briefCollapsed, setBriefCollapsed] = useState(false);
  const [briefHeight, setBriefHeight] = useState(120);

  const { addEntry } = useAudit();
  useEffect(() => { apiFetch<any>("/api/narrative?phase=revenue&type=opening").then(d => { if (d) setNarrative(d); }); }, []);

  const canEdit = canEditTab(currentRole, currentPhase, "revenue");
  const periods = useMemo(
    () => {
      // Rolling horizon: always show at least 9 forecast months past the switchover
      const sw = currentVersion?.switchoverPeriod || firstOpenPeriod(closePeriod);
      let to = periodTo;
      if (sw) {
        const [y, m] = sw.split("-").map(Number);
        const t = y * 12 + (m - 1) + 8;
        const minTo = `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
        if (minTo > to) to = minTo;
      }
      return generatePeriods(periodFrom, to, currentVersion?.switchoverPeriod, closePeriod);
    },
    [periodFrom, periodTo, currentVersion?.switchoverPeriod, closePeriod]
  );

  // Build display periods: base months + optional Q subtotals + optional Y total
  const displayPeriods = useMemo(() => {
    const result: Period[] = [];
    const showMonths = activeGranularities.has("month");
    const showQuarters = activeGranularities.has("quarter");
    const showYear = activeGranularities.has("year");

    // Group months by quarter
    const quarters: Record<string, Period[]> = {};
    periods.forEach(p => {
      const qKey = fiscalQuarterKey(p.key);
      if (!quarters[qKey]) quarters[qKey] = [];
      quarters[qKey].push(p);
    });

    // Build ordered output
    let prevQ = "";
    periods.forEach(p => {
      const qKey = fiscalQuarterKey(p.key);

      // Insert Q subtotal BEFORE first month of next quarter
      if (showQuarters && prevQ && prevQ !== qKey) {
        const qMonths = quarters[prevQ];
        if (qMonths) {
          result.push({ key: prevQ, label: prevQ.slice(2), isActual: qMonths.every(pp => pp.isActual), fiscalYear: qMonths[0].fiscalYear, isAggregate: true, aggregateOf: qMonths.map(pp => pp.key) });
        }
      }
      prevQ = qKey;
      if (showMonths) result.push(p);
    });
    // Final quarter
    if (showQuarters && prevQ && quarters[prevQ]) {
      const qMonths = quarters[prevQ];
      result.push({ key: prevQ, label: prevQ.slice(2), isActual: qMonths.every(pp => pp.isActual), fiscalYear: qMonths[0].fiscalYear, isAggregate: true, aggregateOf: qMonths.map(pp => pp.key) });
    }
    // Year total
    if (showYear) {
      const years = [...new Set(periods.map(p => String(fiscalYearOf(p.key))))];
      years.forEach(y => {
        const yMonths = periods.filter(p => String(fiscalYearOf(p.key)) === y);
        result.push({ key: `${y}FY`, label: `FY${y.slice(2)}`, isActual: yMonths.every(pp => pp.isActual), fiscalYear: `FY${y.slice(2)}`, isAggregate: true, aggregateOf: yMonths.map(pp => pp.key) });
      });
    }
    return result;
  }, [periods, activeGranularities]);

  const handleGranularityToggle = (g: TimeGranularity) => {
    setActiveGranularities(prev => {
      const next = new Set(prev);
      if (next.has(g) && next.size > 1) next.delete(g);
      else next.add(g);
      return next;
    });
  };

  const [revenueRows, setRevenueRows] = useState<TimeRow[]>(() => generateRevenueData(periods));
  // Frozen baseline — original generated data before edits, re-filtered by dimensions
  const baselineRows = useMemo(() => generateRevenueData(periods), [periods]);
  const filteredBaselineTotal = useMemo(() => {
    const scaleVals = (rec: Record<string, number>, share: number) =>
      Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, Math.round(v * share)]));
    let rows = baselineRows.filter(r => !r.isGroup);
    const activeEntities = effectiveEntities.filter(e => e !== "ALL");
    if (activeEntities.length > 0) {
      rows = rows.map(r => {
        const share = activeEntities.reduce((sum, ent) => sum + (BU_ENTITY_SHARES[r.label]?.[ent] ?? 0.10), 0);
        return { ...r, values: scaleVals(r.values, share) };
      });
    }
    if (selectedBusinessUnit !== "ALL") {
      rows = rows.filter(r => r.label === selectedBusinessUnit);
    }
    const activeProducts = selectedProducts.filter(p => p !== "ALL");
    if (activeProducts.length > 0) {
      const buProducts = (CONFIG as any).buProducts || {};
      const shareFor = (bu: string) => {
        const own: string[] | undefined = buProducts[bu];
        if (!own || own.length === 0) return activeProducts.reduce((sum, p) => sum + (PRODUCT_SHARES[p] || 0.25), 0);
        const ownTotal = own.reduce((t, p) => t + (PRODUCT_SHARES[p] || 0), 0) || 1;
        return own.filter(p => activeProducts.includes(p)).reduce((t, p) => t + (PRODUCT_SHARES[p] || 0), 0) / ownTotal;
      };
      rows = rows.map(r => ({ ...r, values: scaleVals(r.values, shareFor(r.label)) })).filter(r => Object.values(r.values).some(v => v !== 0));
    }
    const activeChannels = selectedChannels.filter(c => c !== "ALL");
    if (activeChannels.length > 0) {
      const share = activeChannels.reduce((sum, ch) => sum + (CHANNEL_SPLITS[ch] || 0.25), 0);
      rows = rows.map(r => ({ ...r, values: scaleVals(r.values, share) }));
    }
    const totals: Record<string, number> = {};
    periods.forEach(p => { totals[p.key] = rows.reduce((s, r) => s + (r.values[p.key] || 0), 0); });
    return totals;
  }, [baselineRows, periods, effectiveEntities, selectedBusinessUnit, selectedProducts, selectedChannels]);
  const [pxqRows, setPxqRows] = useState<TimeRow[]>(() => generatePxQRows(selectedPxqBU, periods));

  // ═══ SNOWFLAKE PERSISTENCE LAYER ═══
  // Load committed values from Snowflake and merge into rows on mount
  const { rows: sfRows, total: sfTotal, writeCell: sfWriteCell, breakback: sfBreakback } = useCubeSlice({
    version_id: selectedVersion, module: "revenue", account_code: "rev-gross",
    dim_primary: selectedEntity || "ALL", dim_secondary: "ALL",
    dim_tertiary: selectedProduct || "ALL", dim_quaternary: selectedChannel || "ALL",
    group_by: "dim_secondary",
  });

  // Budget (version 2, same months) for chart comparison
  const { total: baselineTotal } = useCubeSlice({
    version_id: BUDGET_VERSION_ID, module: "revenue", account_code: "rev-gross",
    dim_primary: selectedEntity || "ALL", dim_secondary: "ALL",
    dim_tertiary: selectedProduct || "ALL", dim_quaternary: selectedChannel || "ALL",
    group_by: "dim_secondary",
  });

  // Budget target reference line (version 2) — versions are year-free, months come from TIME
  const { total: aopTotal } = useCubeSlice({
    version_id: BUDGET_VERSION_ID, module: "revenue", account_code: "rev-gross",
    dim_primary: selectedEntity || "ALL", dim_secondary: "ALL",
    dim_tertiary: selectedProduct || "ALL", dim_quaternary: selectedChannel || "ALL",
    group_by: "dim_secondary",
  });
  const aopVersion = currentVersion ? undefined : undefined;
  const hasDbAop = Object.values(aopTotal).some(v => v > 0);
  // AOP reference: use DB data if available, else derive from filtered baseline at 97% (conservative target)
  const filteredAopTotal = useMemo(() => {
    if (hasDbAop) return aopTotal;
    const totals: Record<string, number> = {};
    for (const [k, v] of Object.entries(filteredBaselineTotal)) {
      totals[k] = Math.round(v * 0.97);
    }
    return totals;
  }, [hasDbAop, aopTotal, filteredBaselineTotal]);
  const showAopLine = Object.values(filteredAopTotal).some(v => v > 0);

  // Merge Snowflake committed data into local rows. Re-runs whenever the slice reloads
  // (e.g. after a Fiscal Year / Period range change) so new periods never show zeroes.
  const mergeSf = useCallback((rows: TimeRow[]) => {
    if (sfRows.length === 0) return rows;
    const updated = rows.map(row => {
      const sfMatch = sfRows.find(sr => row.label.includes(sr.label) || row.id.includes(sr.key.toLowerCase()));
      if (!sfMatch) return row;
      const mergedValues = { ...row.values };
      for (const [period, val] of Object.entries(sfMatch.values)) {
        if (val !== 0) mergedValues[period] = val;
      }
      return { ...row, values: mergedValues, originalValues: { ...mergedValues } };
    });
    return recalcTotals(updated);
  }, [sfRows]);
  const periodsKey = periods.map(p => p.key).join(",");
  const builtKeyRef = useRef(periodsKey);
  useEffect(() => {
    if (builtKeyRef.current !== periodsKey) {
      // Timeline changed: rebuild rows for the new period set, then overlay Snowflake data
      builtKeyRef.current = periodsKey;
      setRevenueRows(mergeSf(generateRevenueData(periods)));
    } else {
      setRevenueRows(prev => mergeSf(prev));
    }
  }, [periodsKey, mergeSf]);
  // ═══ END PERSISTENCE LAYER ═══

  const pxqRevKey = useMemo(() => {
    const r = revenueRows.find(x => x.id === `rev-${selectedPxqBU}`);
    return r ? periods.map(p => r.values[p.key] || 0).join(",") : "";
  }, [revenueRows, selectedPxqBU, periods]);
  // Sync P×Q from revenueRows when product changes — derive units from current revenue / price
  useEffect(() => {
    const revRow = revenueRows.find(r => r.id === `rev-${selectedPxqBU}`);
    const pxq = PXQ_DATA[selectedPxqBU];
    if (!revRow || !pxq) { setPxqRows(generatePxQRows(selectedPxqBU, periods)); return; }
    const unitValues: Record<string, number> = {};
    const priceValues: Record<string, number> = {};
    const revenueValues: Record<string, number> = {};
    periods.forEach((p, i) => {
      const priceInflation = 1 + (i * 0.001);
      priceValues[p.key] = Math.round(pxq.unitPrice * priceInflation * 100) / 100;
      revenueValues[p.key] = revRow.values[p.key] || 0;
      unitValues[p.key] = priceValues[p.key] > 0 ? Math.round(revenueValues[p.key] / priceValues[p.key]) : 0;
    });
    setPxqRows([
      { id: `pxq-${selectedPxqBU}-units`, label: PXQ_VOLUME_LABEL, level: 0, isGroup: false, accountCode: "rev-gross", values: unitValues, originalValues: { ...unitValues }, overrides: {}, method: "YoY", overrideRate: 2, rowType: "units" },
      { id: `pxq-${selectedPxqBU}-price`, label: PXQ_PRICE_LABEL, level: 0, isGroup: false, accountCode: "rev-gross", values: priceValues, originalValues: { ...priceValues }, overrides: {}, method: "RunRate", rowType: "price" },
      { id: `pxq-${selectedPxqBU}-revenue`, label: `Revenue = ${PXQ_VOLUME_LABEL} × ${PXQ_PRICE_LABEL}`, level: 0, isGroup: false, accountCode: "rev-gross", values: revenueValues, isCalculated: true, rowType: "amount" },
    ]);
  }, [selectedPxqBU, periodsKey, pxqRevKey]);

  // Filtered PxQ rows — apply same proportional entity/product/channel scaling as revenue summary
  const filteredPxqRows = useMemo(() => {
    const scaleValues = (rec: Record<string, number>, share: number) =>
      Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, Math.round(v * share)]));

    let rows = [...pxqRows];
    const activeEntities = effectiveEntities.filter(e => e !== "ALL");
    if (activeEntities.length > 0) {
      const share = activeEntities.reduce((sum, ent) => sum + (BU_ENTITY_SHARES[selectedPxqBU]?.[ent] ?? 0.10), 0);
      rows = rows.map(r => r.rowType === "price" ? r : { ...r, values: scaleValues(r.values, share), originalValues: r.originalValues ? scaleValues(r.originalValues, share) : undefined });
    }
    const activeProducts = selectedProducts.filter(p => p !== "ALL");
    if (activeProducts.length > 0) {
      const buProducts = (CONFIG as any).buProducts || {};
      const shareFor = (bu: string) => {
        const own: string[] | undefined = buProducts[bu];
        if (!own || own.length === 0) return activeProducts.reduce((sum, p) => sum + (PRODUCT_SHARES[p] || 0.25), 0);
        const ownTotal = own.reduce((t, p) => t + (PRODUCT_SHARES[p] || 0), 0) || 1;
        return own.filter(p => activeProducts.includes(p)).reduce((t, p) => t + (PRODUCT_SHARES[p] || 0), 0) / ownTotal;
      };
      const share = shareFor(selectedPxqBU);
      rows = rows.map(r => r.rowType === "price" ? r : { ...r, values: scaleValues(r.values, share), originalValues: r.originalValues ? scaleValues(r.originalValues, share) : undefined });
    }
    const activeChannels = selectedChannels.filter(c => c !== "ALL");
    if (activeChannels.length > 0) {
      const share = activeChannels.reduce((sum, ch) => sum + (CHANNEL_SPLITS[ch] || 0.25), 0);
      rows = rows.map(r => r.rowType === "price" ? r : { ...r, values: scaleValues(r.values, share), originalValues: r.originalValues ? scaleValues(r.originalValues, share) : undefined });
    }
    return rows;
  }, [pxqRows, effectiveEntities, selectedProducts, selectedChannels, selectedPxqBU]);

  // Detect base-level: all 4 dimensions filtered to single specific values → no breakback needed
  const isBaseLevel = useMemo(() => {
    const ae = effectiveEntities.filter(e => e !== "ALL");
    const ap = selectedProducts.filter(p => p !== "ALL");
    const ac = selectedChannels.filter(c => c !== "ALL");
    return ae.length === 1 && selectedBusinessUnit !== "ALL" && ap.length === 1 && ac.length === 1;
  }, [effectiveEntities, selectedBusinessUnit, selectedProducts, selectedChannels]);

  // Filter by all active dimensions: Entity → BU → Product (proportional) → Channel (proportional)
  const filteredRevenueRows = useMemo(() => {
    let rows = revenueRows.filter(r => !r.isGroup);

    // Entity filter: proportional split (every brand sells in every entity)
    // Supports multi-select: sum shares across all selected entities
    const activeEntities = effectiveEntities.filter(e => e !== "ALL");
    if (activeEntities.length > 0) {
      rows = rows.map(r => {
        const share = activeEntities.reduce((sum, ent) => sum + (BU_ENTITY_SHARES[r.label]?.[ent] ?? 0.10), 0);
        const scaleRecord = (rec: Record<string, number> | undefined) => rec ? Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, Math.round((v as number) * share)])) : undefined;
        return { ...r, values: scaleRecord(r.values as any)!, originalValues: scaleRecord(r.originalValues), aiSuggestions: scaleRecord(r.aiSuggestions) };
      });
    }
    // BU filter: single BU
    if (selectedBusinessUnit !== "ALL") {
      rows = rows.filter(r => r.label === selectedBusinessUnit);
    }
    // Product proportional split — supports multi-select.
    // Hierarchical when the config maps products to BUs (CONFIG.buProducts): a BU keeps only the share of
    // its own selected products and BUs with none of them drop out; otherwise a uniform share applies.
    const activeProducts = selectedProducts.filter(p => p !== "ALL");
    if (activeProducts.length > 0) {
      const buProducts = (CONFIG as any).buProducts || {};
      const shareFor = (bu: string) => {
        const own: string[] | undefined = buProducts[bu];
        if (!own || own.length === 0) return activeProducts.reduce((sum, p) => sum + (PRODUCT_SHARES[p] || 0.25), 0);
        const ownTotal = own.reduce((t, p) => t + (PRODUCT_SHARES[p] || 0), 0) || 1;
        return own.filter(p => activeProducts.includes(p)).reduce((t, p) => t + (PRODUCT_SHARES[p] || 0), 0) / ownTotal;
      };
      rows = rows.map(r => {
        const share = shareFor(r.label);
        const scaleRecord = (rec: Record<string, number> | undefined) => rec ? Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, Math.round((v as number) * share)])) : undefined;
        return { ...r, values: scaleRecord(r.values as any)!, originalValues: scaleRecord(r.originalValues), aiSuggestions: scaleRecord(r.aiSuggestions) };
      }).filter(r => Object.values(r.values).some(v => v !== 0));
    }
    // Channel proportional split (revenue only) — supports multi-select
    const activeChannels = selectedChannels.filter(c => c !== "ALL");
    if (activeChannels.length > 0) {
      const share = activeChannels.reduce((sum, ch) => sum + (CHANNEL_SPLITS[ch] || 0.25), 0);
      rows = rows.map(r => {
        const scaleRecord = (rec: Record<string, number> | undefined) => rec ? Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, Math.round((v as number) * share)])) : undefined;
        return { ...r, values: scaleRecord(r.values as any)!, originalValues: scaleRecord(r.originalValues), aiSuggestions: scaleRecord(r.aiSuggestions) };
      });
    }
    // Recalculate group total
    const totals: Record<string, number> = {};
    periods.forEach(p => { totals[p.key] = rows.reduce((s, r) => s + (r.values[p.key] || 0), 0); });
    if (isBaseLevel) {
      rows = rows.map(r => ({ ...r, isBreakback: false, isBaseLevel: true }));
    }

    // Recalculate group total
    const groupLabel = [selectedEntity, selectedBusinessUnit, selectedProduct, selectedChannel].filter(d => d !== "ALL").join(" / ") || "Gross Revenue";
    return [{ ...revenueRows[0], values: totals, label: groupLabel, isBaseLevel }, ...rows];
  }, [revenueRows, effectiveEntities, selectedBusinessUnit, selectedProducts, selectedChannels, periods, isBaseLevel]);

  // Compute per-row inverse scale factor so edits in filtered view store correct raw values
  const getRowScale = useCallback((rowId: string): number => {
    const row = revenueRows.find(r => r.id === rowId);
    const label = row?.label || "";
    const activeEntities = effectiveEntities.filter(e => e !== "ALL");
    const entityShare = activeEntities.length > 0
      ? activeEntities.reduce((sum, ent) => sum + (BU_ENTITY_SHARES[label]?.[ent] ?? 0.10), 0)
      : 1;
    const activeProducts = selectedProducts.filter(p => p !== "ALL");
    const productShare = activeProducts.length > 0
      ? activeProducts.reduce((sum, p) => sum + (PRODUCT_SHARES[p] || 0.25), 0)
      : 1;
    const activeChannels = selectedChannels.filter(c => c !== "ALL");
    const channelShare = activeChannels.length > 0
      ? activeChannels.reduce((sum, ch) => sum + (CHANNEL_SPLITS[ch] || 0.25), 0)
      : 1;
    return entityShare * productShare * channelShare;
  }, [revenueRows, effectiveEntities, selectedProducts, selectedChannels]);

  // Recalculate totals
  const recalcTotals = (rows: TimeRow[]): TimeRow[] => {
    const children = rows.filter(r => !r.isGroup && !r.isCalculated);
    const totals: Record<string, number> = {};
    periods.forEach(p => { totals[p.key] = children.reduce((s, r) => s + (r.values[p.key] || 0), 0); });
    return rows.map(r => r.id === "rev-total" ? { ...r, values: totals } : r);
  };

  // Log audit entry
  const logAudit = (rowId: string, rowLabel: string, periodKey: string, prev: number, next: number, origin: OverrideOrigin, method?: ForecastMethod, rate?: number) => {
    const entry: AuditEntry = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, timestamp: new Date().toISOString(), rowId, rowLabel, periodKey, previousValue: prev, newValue: next, origin, method, rate };
    setAuditLog(log => [...log, entry]);
    addEntry(entry);
  };

  // Detected anomalies — from SNOWFLAKE.ML.ANOMALY_DETECTION
  const revenueAnomalies: DetectedAnomaly[] = useMemo(() => {
    const fp = periods.filter(p => !p.isActual);
    return [
      ...getRevenueAnomalies(periods),
    ];
  }, [periods]);

  // Accept anomaly → apply suggested value and log to audit
  const handleAcceptAnomaly = (anomalyId: string, rowId: string, periodKey: string, suggestedValue: number) => {
    setRevenueRows(prev => {
      const row = prev.find(r => r.id === rowId);
      if (row) logAudit(rowId, row.label, periodKey, row.values[periodKey] || 0, suggestedValue, "anomaly");
      return recalcTotals(prev.map(r => r.id === rowId
        ? { ...r, values: { ...r.values, [periodKey]: suggestedValue }, originalValues: { ...(r.originalValues || r.values), [periodKey]: suggestedValue }, overrides: { ...(r.overrides || {}), [periodKey]: "anomaly" as OverrideOrigin } }
        : r));
    });
    // Breakback anomaly-accepted value
    sfBreakback(rowId.replace("rev-", ""), periodKey, suggestedValue, breakbackMethod);
    persistAnomalyAccept("rev-gross", periodKey, 0, suggestedValue, selectedVersion);
  };

  // Cell change — optimistic local update + breakback across 4 dimensions
  const handleCellChange = (rowId: string, periodKey: string, value: number) => {
    // Inverse-scale: user edits the filtered view, so divide by dimension share to get base value
    const scale = getRowScale(rowId);
    const baseValue = scale > 0 && scale < 1 ? Math.round(value / scale) : value;
    // Optimistic: update local state immediately
    setRevenueRows(prev => {
      const row = prev.find(r => r.id === rowId);
      if (row) logAudit(rowId, row.label, periodKey, row.values[periodKey] || 0, baseValue, "human_manual");
      const updated = prev.map(r => r.id === rowId
        ? { ...r, values: { ...r.values, [periodKey]: baseValue }, originalValues: { ...(r.originalValues || r.values), [periodKey]: baseValue } }
        : r);
      return recalcTotals(updated);
    });
    // Breakback or direct write depending on level
    const brandKey = rowId.replace("rev-", "");
    if (isBaseLevel) {
      sfWriteCell(brandKey, periodKey, baseValue);
    } else {
      sfBreakback(brandKey, periodKey, baseValue, breakbackMethod);
    }
    const prevValue = revenueRows.find(r => r.id === rowId)?.values[periodKey] || 0;
    if (isBaseLevel) {
      persistManualEdit("rev-gross", periodKey, prevValue, baseValue, selectedVersion);
    } else {
      persistBreakback("rev-gross", periodKey, prevValue, baseValue, selectedVersion, breakbackMethod);
    }
    // Sync P×Q if editing the selected product
    if (rowId === `rev-${selectedPxqBU}`) {
      setPxqRows(prev => {
        const revRow = prev.find(r => r.id.includes("-revenue"));
        return revRow ? prev.map(r => r.id === revRow.id ? { ...r, values: { ...r.values, [periodKey]: baseValue } } : r) : prev;
      });
    }
  };

  // Method change → recalculate ALL forecast cells for that row + breakback each
  const handleMethodChange = (rowId: string, newMethod: ForecastMethod, newRate?: number) => {
    const row = revenueRows.find(r => r.id === rowId);
    if (!row || !row.originalValues) return;

    const forecastPeriods = periods.filter(p => !p.isActual);
    const actuals = periods.filter(p => p.isActual);
    const lastActualKey = actuals[actuals.length - 1]?.key;
    const rate = (newRate !== undefined ? newRate : (row.overrideRate || 0)) / 100;

    if (newMethod === "Manual") {
      setRevenueRows(prev => prev.map(r => r.id === rowId ? { ...r, method: newMethod, overrideRate: newRate !== undefined ? newRate : r.overrideRate } : r));
      return;
    }

    const newValues = { ...row.values };
    const newOverrides: Record<string, OverrideOrigin> = { ...(row.overrides || {}) };

    forecastPeriods.forEach((p, i) => {
      const prevValue = row.values[p.key] || 0;
      let calculated: number;

      switch (newMethod) {
        case "YoY": {
          const pyMonth = parseInt(p.key.slice(5));
          const pyYear = parseInt(p.key.slice(0, 4)) - 1;
          const pyKey = `${pyYear}${String(pyMonth).padStart(2, "0")}`;
          const baseVal = row.originalValues![pyKey] || row.originalValues![lastActualKey] || 0;
          calculated = Math.round(baseVal * (1 + rate));
          break;
        }
        case "MoM": {
          const prevKey = i === 0 ? lastActualKey : forecastPeriods[i - 1].key;
          calculated = Math.round((newValues[prevKey] || 0) * (1 + rate));
          break;
        }
        case "SMA": {
          const last3 = actuals.slice(-3).map(a => row.originalValues![a.key] || 0);
          calculated = Math.round(last3.reduce((s, v) => s + v, 0) / Math.max(last3.length, 1));
          break;
        }
        case "RunRate":
          calculated = row.originalValues![lastActualKey] || 0;
          break;
        case "MLForecast":
          calculated = row.aiSuggestions?.[p.key] || prevValue;
          break;
        default:
          calculated = prevValue;
      }

      newValues[p.key] = calculated;
      const cellOrigin = newMethod === "MLForecast" ? "ai_cell" : "method";
      newOverrides[p.key] = cellOrigin as OverrideOrigin;
      logAudit(rowId, row.label, p.key, prevValue, calculated, cellOrigin as OverrideOrigin, newMethod, newRate !== undefined ? newRate : row.overrideRate);
    });

    // Update local state
    setRevenueRows(prev => {
      const updated = prev.map(r => r.id === rowId
        ? { ...r, values: newValues, originalValues: { ...newValues }, method: newMethod, overrideRate: newRate !== undefined ? newRate : r.overrideRate, overrides: newOverrides }
        : r);
      if (rowId === `rev-${selectedPxqBU}`) {
        setPxqRows(p => p.map(r => r.id.includes("-revenue") ? { ...r, values: { ...newValues } } : r));
      }
      return recalcTotals(updated);
    });

    // Breakback each recalculated forecast cell
    const brandKey = rowId.replace("rev-", "");
    forecastPeriods.forEach(p => {
      sfBreakback(brandKey, p.key, newValues[p.key], breakbackMethod);
    });
  };

  // Accept AI suggestion — syncs to P×Q if relevant
  const handleAcceptAi = (rowId: string, periodKey: string) => {
    // Also mark matching cell-level proposals as accepted so KPI count stays in sync
    setProposals(prev => {
      const brandName = rowId.replace("rev-", "");
      const unmatched = prev.filter(p => p.level === "leaf" && p.status === "pending" && p.dimensions["BU"] === brandName);
      if (unmatched.length > 0) {
        const first = unmatched[0];
        return prev.map(p => p.id === first.id ? { ...p, status: "accepted" as const } : p);
      }
      return prev;
    });
    setRevenueRows(prev => {
      const row = prev.find(r => r.id === rowId);
      if (!row || !row.aiSuggestions?.[periodKey]) return prev;
      const aiVal = row.aiSuggestions[periodKey];
      logAudit(rowId, row.label, periodKey, row.values[periodKey] || 0, aiVal, "ai_cell");
      const updated = prev.map(r => r.id === rowId
        ? { ...r, values: { ...r.values, [periodKey]: aiVal }, originalValues: { ...(r.originalValues || r.values), [periodKey]: aiVal }, overrides: { ...(r.overrides || {}), [periodKey]: "ai_cell" as OverrideOrigin } }
        : r);
      // Breakback AI-accepted value
      sfBreakback(rowId.replace("rev-", ""), periodKey, aiVal, breakbackMethod);
      if (rowId === `rev-${selectedPxqBU}`) {
        setPxqRows(p => p.map(r => r.id.includes("-revenue") ? { ...r, values: { ...r.values, [periodKey]: aiVal } } : r));
      }
      return recalcTotals(updated);
    });
    // Persist AI cell accept
    const row = revenueRows.find(r => r.id === rowId);
    if (row?.aiSuggestions?.[periodKey]) {
      persistAiCellAccept("rev-gross", periodKey, row.values[periodKey] || 0, row.aiSuggestions[periodKey], selectedVersion, undefined, row.aiRationale);
    }
  };

  // Rollback a single audit entry — restore the previous value and log the revert
  const handleRollback = (entry: AuditEntry) => {
    setRevenueRows(prev => {
      const row = prev.find(r => r.id === entry.rowId);
      if (!row) return prev;
      logAudit(entry.rowId, entry.rowLabel, entry.periodKey, entry.newValue, entry.previousValue, "human_manual");
      const updated = prev.map(r => r.id === entry.rowId
        ? { ...r, values: { ...r.values, [entry.periodKey]: entry.previousValue }, overrides: { ...(r.overrides || {}), [entry.periodKey]: "human_manual" as OverrideOrigin } }
        : r);
      return recalcTotals(updated);
    });
  };

  // Reset all overrides
  const handleResetAll = () => {
    setRevenueRows(prev => prev.map(r => r.originalValues ? { ...r, values: { ...r.originalValues }, overrides: {} } : r));
    setRevenueRows(prev => recalcTotals(prev));
    setAuditLog([]);
  };

  // Pivot input-grain edit: pin the leaf, move the BU-month total by the delta, persist like a grid edit
  const [pivotOverrides, setPivotOverrides] = useState<Record<string, number>>({});
  const handlePivotLeafEdit = (leafKey: string, gross: number, bu: string, periodKey: string, newBuTotal: number) => {
    const rowId = `rev-${bu}`;
    const prev = revenueRows.find(r => r.id === rowId)?.values[periodKey] || 0;
    setPivotOverrides(o => ({ ...o, [leafKey]: gross }));
    logAudit(rowId, bu, periodKey, prev, newBuTotal, "human_manual");
    setRevenueRows(rows => recalcTotals(rows.map(r => r.id === rowId
      ? { ...r, values: { ...r.values, [periodKey]: newBuTotal }, originalValues: { ...(r.originalValues || r.values), [periodKey]: newBuTotal }, overrides: { ...(r.overrides || {}), [periodKey]: "human_manual" as OverrideOrigin } }
      : r)));
    sfBreakback(bu, periodKey, newBuTotal, breakbackMethod);
    persistManualEdit("rev-gross", periodKey, prev, newBuTotal, selectedVersion);
  };

  // P×Q handlers — changes propagate BACK to revenueRows (single source of truth)
  const handlePxqCellChange = (rowId: string, periodKey: string, value: number) => {
    setPxqRows(prev => {
      const updated = prev.map(r => r.id === rowId ? { ...r, values: { ...r.values, [periodKey]: value }, overrides: { ...(r.overrides || {}), [periodKey]: "human_manual" as OverrideOrigin } } : r);
      const unitRow = updated.find(r => r.id.includes("-units"));
      const priceRow = updated.find(r => r.id.includes("-price"));
      const revRow = updated.find(r => r.id.includes("-revenue"));
      if (unitRow && priceRow && revRow) {
        const newRev: Record<string, number> = {};
        periods.forEach(p => { newRev[p.key] = Math.round((unitRow.values[p.key] || 0) * (priceRow.values[p.key] || 0)); });
        const finalRows = updated.map(r => r.id === revRow.id ? { ...r, values: newRev } : r);
        // Sync revenue back to summary grid
        const newRevForPeriod = newRev[periodKey] || (unitRow.values[periodKey] || 0) * (priceRow.values[periodKey] || 0);
        syncPxqToSummary(newRev);
        return finalRows;
      }
      return updated;
    });
  };

  // Sync P×Q computed revenue back into the summary revenueRows
  const syncPxqToSummary = (pxqRevValues: Record<string, number>) => {
    setRevenueRows(prev => {
      const updated = prev.map(r => {
        if (r.id === `rev-${selectedPxqBU}`) {
          const newOverrides: Record<string, OverrideOrigin> = { ...(r.overrides || {}) };
          Object.keys(pxqRevValues).forEach(k => {
            if (pxqRevValues[k] !== r.values[k]) newOverrides[k] = "human_manual";
          });
          return { ...r, values: { ...r.values, ...pxqRevValues }, overrides: newOverrides };
        }
        return r;
      });
      return recalcTotals(updated);
    });
  };

  const handlePxqMethodChange = (rowId: string, newMethod: ForecastMethod, newRate?: number) => {
    setPxqRows(prev => {
      const row = prev.find(r => r.id === rowId);
      if (!row || !row.originalValues) return prev;
      const forecastPeriods = periods.filter(p => !p.isActual);
      const actuals = periods.filter(p => p.isActual);
      const lastKey = actuals[actuals.length - 1]?.key;
      const rate = (newRate !== undefined ? newRate : (row.overrideRate || 0)) / 100;
      if (newMethod === "Manual") return prev.map(r => r.id === rowId ? { ...r, method: newMethod } : r);

      const newValues = { ...row.values };
      const newOverrides: Record<string, OverrideOrigin> = {};
      forecastPeriods.forEach((p, i) => {
        let calc: number;
        if (newMethod === "YoY") { const pyKey = `${parseInt(p.key.slice(0, 4)) - 1}${p.key.slice(4)}`; calc = Math.round((row.originalValues![pyKey] || row.originalValues![lastKey] || 0) * (1 + rate)); }
        else if (newMethod === "MoM") { const prevKey = i === 0 ? lastKey : forecastPeriods[i - 1].key; calc = Math.round((newValues[prevKey] || 0) * (1 + rate)); }
        else if (newMethod === "SMA") { const l3 = actuals.slice(-3).map(a => row.originalValues![a.key] || 0); calc = Math.round(l3.reduce((s, v) => s + v, 0) / 3); }
        else { calc = row.originalValues![lastKey] || 0; }
        newValues[p.key] = calc;
        newOverrides[p.key] = "method";
      });

      let updated = prev.map(r => r.id === rowId ? { ...r, values: newValues, method: newMethod, overrideRate: newRate, overrides: newOverrides } : r);
      // Recalculate revenue = units × price
      const unitRow = updated.find(r => r.id.includes("-units"));
      const priceRow = updated.find(r => r.id.includes("-price"));
      const revRow = updated.find(r => r.id.includes("-revenue"));
      if (unitRow && priceRow && revRow) {
        const newRev: Record<string, number> = {};
        periods.forEach(p => { newRev[p.key] = Math.round((unitRow.values[p.key] || 0) * (priceRow.values[p.key] || 0)); });
        updated = updated.map(r => r.id === revRow.id ? { ...r, values: newRev } : r);
        // Sync back to summary
        syncPxqToSummary(newRev);
      }
      return updated;
    });
  };

  // KPIs from filtered view
  const totalForecast = Object.values(filteredRevenueRows[0]?.values || {}).reduce((s, v) => s + v, 0);
  const totalAop = totalForecast * 0.97;
  // Retail KPI strip (revenue-override.md): 12m forward revenue vs budget, like-for-like growth, online penetration
  const fcPeriodKeys = periods.filter(p => !p.isActual).slice(0, 12).map(p => p.key);
  const sumFc = (r?: TimeRow) => fcPeriodKeys.reduce((s, k) => s + (r?.values[k] || 0), 0);
  const fc12 = sumFc(filteredRevenueRows[0]);
  const vMult = CONFIG.financials.versionMultipliers;
  const buLeafRows = filteredRevenueRows.filter(r => !r.isGroup && r.id.startsWith("rev-"));
  const budget12 = buLeafRows.reduce((s, r) => {
    const bu = r.label;
    const d = CONFIG.financials.buGrowthDeltas[bu] || {};
    return s + sumFc(r) * (vMult["aop-fy26"] + (d["aop-fy26"] || 0)) / (vMult["reforecast-q3"] + (d["reforecast-q3"] || 0));
  }, 0);
  const vsBudgetPct = budget12 > 0 ? (fc12 / budget12 - 1) * 100 : 0;
  const lflPct = fc12 > 0 ? buLeafRows.reduce((s, r) => {
    const d = CONFIG.financials.buGrowthDeltas[r.label] || {};
    return s + sumFc(r) * ((vMult["reforecast-q3"] + (d["reforecast-q3"] || 0)) - 1) * 100;
  }, 0) / fc12 : 0;
  const onlinePct = fc12 > 0 ? buLeafRows.filter(r => /\.com$/i.test(r.label)).reduce((s, r) => s + sumFc(r), 0) / fc12 * 100 : 0;
  const overrideCount = revenueRows.reduce((c, r) => c + Object.keys(r.overrides || {}).length, 0);

  // Compute totals directly from sfRows (with fallback to local grid totals)
  // Always use filteredRevenueRows for chart — it already incorporates any Snowflake data
  // merged via the useEffect, and correctly applies dimensional proportional filters.
  const sfRowTotal = useMemo(() => {
    const t: Record<string, number> = {};
    const totalRow = filteredRevenueRows[0];
    if (totalRow) {
      for (const [period, val] of Object.entries(totalRow.values)) {
        t[period] = val || 0;
      }
    }
    return t;
  }, [filteredRevenueRows]);

  const eurMFormatter = (v: number) => v >= 1000 ? `${CURRENCY_CODE} ${(v / 1000).toFixed(1)}B` : `${CURRENCY_CODE} ${Math.round(v)}M`;
  const eurMTooltip = (v: number) => Math.abs(v) >= 1000 ? `${CURRENCY_CODE} ${(v / 1000).toFixed(2)}B` : `${CURRENCY_CODE} ${Math.round(v).toLocaleString()}M`;

  const chartData = useMemo(() => {
    const switchover = currentVersion?.switchoverPeriod || firstOpenPeriod(closePeriod);
    // Baseline: use DB data if available, else dimension-filtered frozen baseline
    const hasBaseline = Object.values(baselineTotal).some(v => v > 0);
    return periods.map(p => {
      const currentVal = sfRowTotal[p.key] || 0;
      const baseVal = hasBaseline ? (baselineTotal[p.key] || 0) : (filteredBaselineTotal[p.key] || 0);
      // Actuals run through the last closed month; Baseline and Current Forecast start at the
      // switchover month and are anchored on the last actual so the lines join without a gap.
      const isActualPeriod = p.key < switchover;
      const isLastActualMonth = periods.find((pp, i) => periods[i+1]?.key === switchover)?.key === p.key;
      const isForecastPeriod = p.key >= switchover;
      return {
        name: p.label,
        "Actuals": isActualPeriod && currentVal > 0 ? currentVal / 1e6 : null,
        "Forecast Baseline": isLastActualMonth && currentVal > 0 ? currentVal / 1e6
          : isForecastPeriod && baseVal > 0 ? baseVal / 1e6 : null,
        "Current Forecast": (isForecastPeriod || isLastActualMonth) && currentVal > 0 ? currentVal / 1e6 : null,
        "AOP Target": showAopLine && (filteredAopTotal[p.key] || 0) > 0 ? (filteredAopTotal[p.key] || 0) / 1e6 : null,
      };
    });
  }, [periods, sfRowTotal, baselineTotal, currentVersion, filteredAopTotal, showAopLine, filteredBaselineTotal]);

  // Fan chart (MANDATORY on revenue): P10–P90 forecast range widening with horizon from switchover
  const fanData = useMemo(() => {
    const switchover = currentVersion?.switchoverPeriod || firstOpenPeriod(closePeriod);
    let h = 0;
    return periods.map(p => {
      const v = (sfRowTotal[p.key] || 0) / 1e6;
      const isFc = p.key >= switchover;
      if (isFc) h += 1;
      const spread = isFc ? 0.03 + 0.012 * h : 0;
      return {
        name: p.label,
        [`${REVENUE_LABEL} P10`]: v > 0 ? v * (1 - spread) : null,
        [`${REVENUE_LABEL} P50`]: v > 0 ? v : null,
        [`${REVENUE_LABEL} P90`]: v > 0 ? v * (1 + spread * 1.15) : null,
      };
    });
  }, [periods, sfRowTotal, currentVersion]);
  const aopRunRate = useMemo(() => {
    const vals = Object.values(filteredAopTotal).filter(v => v > 0);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length / 1e6 : undefined;
  }, [filteredAopTotal]);

  // Hand-drawn forecast: only the Current Forecast (open months) is editable. Each redrawn monthly
  // total is spread back across the leaf rows in proportion to their current mix (proportional breakback).
  const sketchPoints: SketchPoint[] = useMemo(() => {
    const switchover = currentVersion?.switchoverPeriod || firstOpenPeriod(closePeriod);
    return chartData.map((d: any, i: number) => ({
      key: periods[i].key, label: d.name, isActual: periods[i].key < switchover,
      value: (sfRowTotal[periods[i].key] || 0) / 1e6 || null,
      baseline: d["Forecast Baseline"], target: (filteredAopTotal[periods[i].key] || 0) / 1e6 || null,
    }));
  }, [chartData, periods, sfRowTotal, filteredAopTotal, currentVersion, closePeriod]);

  const handleSketchApply = (changes: Record<string, number>) => {
    const factors: Record<string, number> = {};
    for (const [k, vM] of Object.entries(changes)) {
      const cur = sfRowTotal[k] || 0;
      if (cur > 0) factors[k] = (vM * 1e6) / cur;
    }
    setRevenueRows(prev => recalcTotals(prev.map(r => {
      if (r.isGroup || r.isCalculated || !r.id.startsWith("rev-")) return r;
      const values = { ...r.values }, overrides = { ...(r.overrides || {}) };
      for (const [k, f] of Object.entries(factors)) {
        const oldV = values[k] || 0, newV = Math.round(oldV * f);
        values[k] = newV; overrides[k] = "human_breakback" as OverrideOrigin;
        logAudit(r.id, r.label, k, oldV, newV, "human_breakback");
      }
      return { ...r, values, originalValues: { ...(r.originalValues || r.values), ...values }, overrides };
    })));
    for (const [k, vM] of Object.entries(changes)) {
      persistBreakback("rev-gross", k, sfRowTotal[k] || 0, Math.round(vM * 1e6), selectedVersion, "proportional_plan");
    }
    setSketchMode(false);
  };

  // Revenue KPI = the same monthly totals the chart shows (Actuals + Current Forecast) vs the Budget line
  const kpiPeriods = periods.filter(p => p.key <= periodTo);
  const kpiFc = kpiPeriods.reduce((s, p) => s + (sfRowTotal[p.key] || 0), 0);
  const kpiBud = kpiPeriods.reduce((s, p) => s + (filteredAopTotal[p.key] || 0), 0);
  const kpiVsBud = kpiBud > 0 ? (kpiFc / kpiBud - 1) * 100 : 0;

  const handleAcceptProposal = (id: string) => {
    const proposal = proposals.find(p => p.id === id);
    if (!proposal) return;
    setProposals(prev => prev.map(p => p.id === id ? { ...p, status: "accepted" as const } : p));

    // Apply the proposal's uplift to the matching brand row across all forecast periods
    const brandName = proposal.dimensions["BU"];
    if (!brandName) return;
    const rowId = `rev-${brandName}`;
    const ratio = proposal.proposed_value / proposal.current_value;

    setRevenueRows(prev => {
      const row = prev.find(r => r.id === rowId);
      if (!row) return prev;
      const forecastPeriods = periods.filter(p => !p.isActual);
      const updatedValues = { ...row.values };
      forecastPeriods.forEach(p => {
        const oldVal = updatedValues[p.key] || 0;
        const newVal = Math.round(oldVal * ratio);
        updatedValues[p.key] = newVal;
      });
      logAudit(rowId, row.label, "all-forecast", 0, 0, "ai_cluster");
      const updated = prev.map(r => r.id === rowId
        ? { ...r, values: updatedValues, overrides: { ...r.overrides, ...Object.fromEntries(forecastPeriods.map(p => [p.key, "ai_cluster" as OverrideOrigin])) } }
        : r);
      return recalcTotals(updated);
    });

    // Persist AI cluster accept — batch all forecast periods
    const row = revenueRows.find(r => r.id === rowId);
    if (row) {
      const forecastPeriods = periods.filter(p => !p.isActual);
      const prevVals: Record<string, number> = {};
      const newVals: Record<string, number> = {};
      forecastPeriods.forEach(p => { prevVals[p.key] = row.values[p.key] || 0; newVals[p.key] = Math.round((row.values[p.key] || 0) * ratio); });
      persistAiClusterAccept("rev-gross", forecastPeriods.map(p => p.key), prevVals, newVals, selectedVersion, proposal.confidence, proposal.rationale);
    }

    // Sync P×Q tab if the accepted proposal matches the currently selected brand
    if (brandName === selectedPxqBU) {
      const forecastPeriods = periods.filter(p => !p.isActual);
      setPxqRows(prev => prev.map(r => {
        if (!r.id.includes("-revenue")) return r;
        const updatedValues = { ...r.values };
        forecastPeriods.forEach(p => {
          updatedValues[p.key] = Math.round((updatedValues[p.key] || 0) * ratio);
        });
        return { ...r, values: updatedValues };
      }));
    }
  };
  const handleRejectProposal = (id: string) => setProposals(prev => prev.map(p => p.id === id ? { ...p, status: "rejected" as const } : p));
  const pendingProposals = proposals.filter(p => p.status === "pending");

  const [drillDown, setDrillDown] = useState<{ accountCode: string; rowLabel: string; periodKey: string; periodLabel: string; value: number; isActual: boolean } | null>(null);
  const [aiTriageOpen, setAiTriageOpen] = useState(false);

  const handleDrillDown = (rowId: string, rowLabel: string, periodKey: string, periodLabel: string, value: number) => {
    const switchover = currentVersion?.switchoverPeriod || firstOpenPeriod(closePeriod);
    setDrillDown({ accountCode: rowId, rowLabel, periodKey, periodLabel, value, isActual: periodKey < switchover });
  };

  const tabs = [
    { id: "summary", label: `${REVENUE_LABEL} by ${DIM_2_LABEL}` },
    { id: "pxq", label: `${PXQ_VOLUME_LABEL} × ${PXQ_PRICE_LABEL}` },
    { id: "trend", label: "Trend Method" },
    { id: "discounts", label: "Returns & Allowances" },
    { id: "pivot", label: "PIVOT" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 60px)", overflow: "hidden" }}>
      <div style={{ flexShrink: 0 }}>
        <div style={{ marginBottom: "var(--space-4)" }}>
          <PageHeader title={`${REVENUE_LABEL} Planning`} subtitle={`${REVENUE_LABEL} by ${DIM_2_LABEL.toLowerCase()} — ${PXQ_VOLUME_LABEL} × ${PXQ_PRICE_LABEL}`} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-3)", marginTop: 10 }}>
            <KpiCard label="Gross Sales" value={fmtMoney(kpiFc)} delta={Math.round(kpiVsBud * 10) / 10} deltaLabel="vs Budget" sparkData={[0.93, 0.95, 0.97, 0.98, 0.99, 1].map(m => Math.round(kpiFc * m / 1e7) / 100)} status={kpiVsBud >= 0 ? "positive" : "negative"} progress={kpiBud > 0 ? Math.round(kpiFc / kpiBud * 100) : 100} />
            <KpiCard label="Accuracy" value="94.2%" delta={1.8} deltaLabel="vs prior Q" sparkData={[90, 91, 92, 93, 93.5, 94.2]} status="positive" progress={94} />
            <KpiCard label="AI Suggestions" value={`${pendingProposals.length} pending`} delta={pendingProposals.length} deltaLabel="to review" sparkData={[2, 3, 4, 5, pendingProposals.length, pendingProposals.length]} status={pendingProposals.length > 3 ? "neutral" : "positive"} />
          </div>
          <div className="filter-bar" style={{ marginTop: "var(--space-3)" }}><DimensionSelectors showChannel={true} /></div>
        </div>

        <div style={{ marginBottom: "var(--space-4)" }}>
          <SegmentedToggle
            options={tabs.map(t => ({ value: t.id as any, label: t.label }))}
            value={activeTab}
            onChange={setActiveTab}
          />
        </div>
      </div>

      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
      <div style={{ flex: 1, overflowY: "auto", paddingBottom: 40 }}>
        <PageDashboard pageSlug="revenue" />
        {narrative && activeTab === "summary" && (
          <div className="card" style={{ marginBottom: 12, overflow: "hidden" }}>
            <div onClick={() => setBriefCollapsed(!briefCollapsed)} style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", padding: "8px 12px", background: "var(--bg-secondary)", borderBottom: briefCollapsed ? "none" : "1px solid var(--bg-card-border)" }}>
              {briefCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>Planning Brief</span>
            </div>
            {!briefCollapsed && (
              <div>
                <div style={{ height: briefHeight, overflow: "auto", padding: "8px 12px" }}>
                  <PlanNarrative phase="revenue" narrative={narrative.narrative} signals={narrative.signals} />
                </div>
                <div
                  onMouseDown={(e) => {
                    e.preventDefault();
                    const startY = e.clientY;
                    const startH = briefHeight;
                    const onMove = (ev: MouseEvent) => setBriefHeight(Math.max(60, startH + ev.clientY - startY));
                    const onUp = () => { document.removeEventListener("mousemove", onMove); document.removeEventListener("mouseup", onUp); };
                    document.addEventListener("mousemove", onMove);
                    document.addEventListener("mouseup", onUp);
                  }}
                  style={{ height: 6, cursor: "ns-resize", background: "var(--bg-hover)", borderTop: "1px solid var(--bg-card-border)", display: "flex", alignItems: "center", justifyContent: "center" }}
                >
                  <div style={{ width: 32, height: 2, borderRadius: 1, background: "var(--text-muted)", opacity: 0.4 }} />
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "summary" && (
          <>
            <div className="card" style={{ marginBottom: 12 }}>
              <div onClick={() => setChartCollapsed(!chartCollapsed)} style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", padding: "8px 12px", background: "var(--bg-secondary)", borderBottom: chartCollapsed ? "none" : "1px solid var(--bg-card-border)" }}>
                {chartCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>{REVENUE_LABEL} — Monthly Rolling</span>
                <span style={{ fontSize: 10, color: "var(--text-muted)" }}>Actuals + Baseline + Current Forecast ({CURRENCY_CODE} M)</span>
                <button onClick={(e) => { e.stopPropagation(); setChartCollapsed(false); setSketchMode(m => !m); }}
                  title="Redraw the Current Forecast line — actuals, baseline and budget stay locked"
                  style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", fontSize: 11, fontWeight: 600, borderRadius: 6, cursor: "pointer", border: "1px solid var(--accent)", background: sketchMode ? "var(--accent)" : "transparent", color: sketchMode ? "#fff" : "var(--accent)" }}>
                  ✎ {sketchMode ? "Sketching forecast" : "Sketch forecast"}
                </button>
              </div>
              {!chartCollapsed && (
                <div>
                  {sketchMode ? (
                    <ForecastSketch points={sketchPoints} currency={CURRENCY_CODE} height={Math.max(chartHeight, 280)} onApply={handleSketchApply} onCancel={() => setSketchMode(false)} />
                  ) : (
                  <ChartCard title="" subtitle="" chartId="rev-monthly" defaultType="line" height={chartHeight} seriesNames={["Actuals", "Forecast Baseline", "Current Forecast", ...(showAopLine ? ["AOP Target"] : [])]}>
                    {(series: SeriesConfig[], showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => (
                      <MultiChart data={chartData} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} yTickFormatter={eurMFormatter} tooltipFormatter={eurMTooltip} />
                    )}
                  </ChartCard>
                  )}
                  <div
                    onMouseDown={(e) => {
                      e.preventDefault();
                      const startY = e.clientY;
                      const startH = chartHeight;
                      const onMove = (ev: MouseEvent) => setChartHeight(Math.max(120, startH + ev.clientY - startY));
                      const onUp = () => { document.removeEventListener("mousemove", onMove); document.removeEventListener("mouseup", onUp); };
                      document.addEventListener("mousemove", onMove);
                      document.addEventListener("mouseup", onUp);
                    }}
                    style={{ height: 6, cursor: "ns-resize", background: "var(--bg-hover)", borderTop: "1px solid var(--bg-card-border)", display: "flex", alignItems: "center", justifyContent: "center" }}
                  >
                    <div style={{ width: 32, height: 2, borderRadius: 1, background: "var(--text-muted)", opacity: 0.4 }} />
                  </div>
                </div>
              )}
            </div>



            <TimePlanningGrid
              rows={filteredRevenueRows}
              periods={displayPeriods}
              currency={CURRENCY_CODE}
              activeGranularities={activeGranularities}
              onGranularityToggle={handleGranularityToggle}
              onCellChange={handleCellChange}
              onMethodChange={handleMethodChange}
              dimensionContext={{ version: String(selectedVersion), dimPrimary: selectedEntity || "ALL", dimSecondary: selectedBusinessUnit || "ALL", dimTertiary: selectedProduct || "ALL", dimQuaternary: selectedChannel || "ALL" }}
              onAcceptAi={handleAcceptAi}
              onAcceptAnomaly={handleAcceptAnomaly}
              onResetAll={handleResetAll}
              showAiSuggestions={true}
              anomalies={revenueAnomalies}
              title={`${REVENUE_LABEL} by ${DIM_2_LABEL} — Monthly Rolling`}
              auditLog={auditLog}
              onRollback={handleRollback}
              onDrillDown={handleDrillDown}

              onTriageToggle={setAiTriageOpen}
              headerExtra={
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <span style={{ fontSize: 9, color: "var(--text-muted)" }}>Breakback:</span>
                  <select value={breakbackMethod} onChange={e => setBreakbackMethod(e.target.value as BreakbackMethod)}
                    style={{ fontSize: 10, padding: "2px 4px", border: "1px solid var(--bg-card-border)", borderRadius: 3, background: "var(--bg-card)", color: "var(--text-primary)" }}>
                    <option value="proportional_plan">Proportional (Plan)</option>
                    <option value="proportional_history">Proportional (History)</option>
                    <option value="equal">Equal Split</option>
                  </select>
                </div>
              }
            />
          </>
        )}

        {activeTab === "pxq" && (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{DIM_2_LABEL}:</span>
              <select value={selectedPxqBU} onChange={e => setSelectedPxqBU(e.target.value)} style={{ fontSize: 12, padding: "4px 8px", border: "1px solid var(--bg-card-border)", borderRadius: 4, background: "var(--bg-card)", color: "var(--text-primary)" }}>
                {PXQ_PRODUCTS.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
              <span style={{ fontSize: 10, color: "var(--text-muted)", background: "var(--bg-secondary)", padding: "2px 8px", borderRadius: 3 }}>Revenue = {PXQ_VOLUME_LABEL} × {PXQ_PRICE_LABEL}</span>
            </div>
            <TimePlanningGrid
              rows={filteredPxqRows}
              periods={displayPeriods}
              currency={CURRENCY_CODE}
              activeGranularities={activeGranularities}
              onGranularityToggle={handleGranularityToggle}
              onCellChange={handlePxqCellChange}
              onMethodChange={handlePxqMethodChange}
              showAiSuggestions={false}
              title={`${PXQ_VOLUME_LABEL} × ${PXQ_PRICE_LABEL} — ${selectedPxqBU}`}
              onDrillDown={handleDrillDown}
              dimensionContext={{ version: String(selectedVersion), dimPrimary: selectedEntity || "ALL", dimSecondary: selectedBusinessUnit || "ALL", dimTertiary: selectedProduct || "ALL", dimQuaternary: selectedChannel || "ALL" }}
            />
          </>
        )}

        {activeTab === "trend" && (
          <>
            <ChartCard title={`${REVENUE_LABEL} Trend`} subtitle="Actuals + Baseline + Current Forecast" chartId="rev-trend" defaultType="area" height={260} seriesNames={["Actuals", "Forecast Baseline", "Current Forecast"]}>
              {(series: SeriesConfig[], showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => (
                <MultiChart data={chartData} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} yTickFormatter={eurMFormatter} tooltipFormatter={eurMTooltip} />
              )}
            </ChartCard>
            <ChartCard title={`${REVENUE_LABEL} Forecast Range`} subtitle="AI forecast P50 with P10–P90 confidence band vs budget run-rate" chartId="rev-fan" defaultType="fan" height={260} seriesNames={[`${REVENUE_LABEL} P10`, `${REVENUE_LABEL} P50`, `${REVENUE_LABEL} P90`]}>
              {(series: SeriesConfig[], showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => (
                <MultiChart data={fanData} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} yTickFormatter={eurMFormatter} tooltipFormatter={eurMTooltip} autoYAxisWidth
                  referenceLines={aopRunRate ? [{ y: aopRunRate, label: "Budget run-rate" }] : []} />
              )}
            </ChartCard>
            <TimePlanningGrid
              rows={filteredRevenueRows.filter(r => !r.isGroup)}
              periods={displayPeriods}
              currency={CURRENCY_CODE}
              activeGranularities={activeGranularities}
              onGranularityToggle={handleGranularityToggle}
              onCellChange={handleCellChange}
              onMethodChange={handleMethodChange}
              onAcceptAi={handleAcceptAi}
              showAiSuggestions={true}
              title="Adjust by Trend Method"
              auditLog={auditLog}
              onRollback={handleRollback}
              dimensionContext={{ version: String(selectedVersion), dimPrimary: selectedEntity || "ALL", dimSecondary: selectedBusinessUnit || "ALL", dimTertiary: selectedProduct || "ALL", dimQuaternary: selectedChannel || "ALL" }}
            />
          </>
        )}

        {activeTab === "discounts" && (
          <TimePlanningGrid
            rows={[
              { id: "disc-gross", label: "Gross Sales", level: 0, isGroup: false, values: filteredRevenueRows[0]?.values || {}, isCalculated: true, rowType: "amount" },
              { id: "disc-pct", label: "Returns & Allowances % (Direct Input)", level: 0, isGroup: false, values: Object.fromEntries(periods.map(p => [p.key, -2])), originalValues: Object.fromEntries(periods.map(p => [p.key, -2])), overrides: {}, rowType: "adjustment" },
              { id: "disc-net", label: REVENUE_LABEL, level: 0, isGroup: false, values: Object.fromEntries(periods.map(p => [p.key, Math.round((filteredRevenueRows[0]?.values[p.key] || 0) * 0.98)])), isCalculated: true, rowType: "amount" },
            ]}
            periods={displayPeriods}
            currency={CURRENCY_CODE}
            activeGranularities={activeGranularities}
            onGranularityToggle={handleGranularityToggle}
            showAiSuggestions={false}
            title="Returns & Allowances — Gross to Net"
            dimensionContext={{ version: String(selectedVersion), dimPrimary: selectedEntity || "ALL", dimSecondary: selectedBusinessUnit || "ALL", dimTertiary: selectedProduct || "ALL", dimQuaternary: selectedChannel || "ALL" }}
          />
        )}

        {activeTab === "pivot" && (
          <RevenuePivot
            rows={revenueRows.filter(r => !r.isGroup && r.id.startsWith("rev-")).map(r => ({ bu: r.label, values: r.values }))}
            periods={periods}
            entities={effectiveEntities.filter(e => e !== "ALL")}
            businessUnit={selectedBusinessUnit}
            products={selectedProducts.filter(p => p !== "ALL")}
            channels={selectedChannels.filter(c => c !== "ALL")}
            returnsRate={0.02}
            gridTotal={Object.values(filteredRevenueRows[0]?.values || {}).reduce((s, v) => s + v, 0)}
            versionLabel={currentVersion?.label}
            canEdit={canEdit}
            leafOverrides={pivotOverrides}
            onLeafEdit={handlePivotLeafEdit}
          />
        )}

        <GenerateNarrative phase="revenue" phaseName={`${REVENUE_LABEL} Planning`} proposals={proposals} />
      </div>
      <AgentPanel proposals={proposals.filter(p => p.level === "cluster")} onAccept={handleAcceptProposal} onReject={handleRejectProposal} agentName={REVENUE_AGENT_NAME} phaseName={`${REVENUE_LABEL} Planning`} forceCollapsed={aiTriageOpen} />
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
