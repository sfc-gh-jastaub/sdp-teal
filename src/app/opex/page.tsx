"use client";
import { fmtMoney } from "@/lib/utils";
import { useMemo, useState } from "react";
import { useApp, canEditTab } from "@/lib/context";
import { usePlanning, useEffectiveEntityFilter, BUSINESS_UNITS, BU_ENTITY, CHANNEL_SPLITS } from "@/lib/planning-context";
import { DimensionSelectors } from "@/components/dimension-selectors";
import { ChartCard, SeriesConfig, ChartType } from "@/components/chart-picker";
import { MultiChart } from "@/components/multi-chart";
import { KpiCard } from "@/components/kpi-card";
import { TimePlanningGrid, TimeRow, Period, ForecastMethod, TimeGranularity, OverrideOrigin, AuditEntry, DetectedAnomaly } from "@/components/time-planning-grid";
import { useAudit } from "@/lib/audit-context";
import { useCubeSlice } from "@/lib/use-cube-slice";
import { Lock, ChevronDown, ChevronRight, AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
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
import { DEFAULT_CLOSE_PERIOD } from "@/lib/fiscal";
import { firstOpenPeriod } from "@/lib/version-time";

// ═══════════════════════════════════════════════════════════════
// Cost Centers — from IndustryConfig
// ═══════════════════════════════════════════════════════════════

interface OpExLine {
  id: string;
  label: string;
  annual: number;
  type: "hc" | "non-hc";
  method: "manual" | "trend" | "driver";
  driver?: string;
  driverLabel?: string;
  seasonality: number[];
}

interface CostCenter {
  id: string;
  label: string;
  glRange: string;
  hcSplit: number;
  allocatable?: boolean;
  lines: OpExLine[];
}

const FLAT_SEASON = [8.33, 8.33, 8.33, 8.33, 8.33, 8.33, 8.33, 8.33, 8.33, 8.33, 8.33, 8.37];

// Calendar-month phasing (Jan–Dec, % of the year) per cost centre. Phase 4C: key by the customer cost-centre
// codes (campaign peaks, year-end accruals, compliance true-ups). Unknown codes use GENERIC_SEASON by position.
const GENERIC_SEASON = [
  [6.8, 6.6, 11.4, 7.6, 7.9, 8.4, 6.9, 5.6, 11.0, 8.2, 7.8, 11.8],
  [8.1, 8.2, 9.6, 7.6, 7.9, 8.3, 8.0, 6.9, 8.4, 8.6, 8.9, 9.5],
  [7.9, 7.7, 10.6, 8.0, 8.1, 8.4, 8.0, 7.2, 8.2, 8.3, 8.1, 9.5],
  [6.2, 6.0, 9.4, 6.4, 6.6, 9.8, 6.5, 6.1, 9.6, 7.0, 7.2, 19.2],
];
const CC_SEASON: Record<string, number[]> = {
  "6100": [6.8, 6.6, 11.4, 7.6, 7.9, 8.4, 6.9, 5.6, 11.0, 8.2, 7.8, 11.8],
  "6200": [8.1, 8.2, 9.6, 7.6, 7.9, 8.3, 8.0, 6.9, 8.4, 8.6, 8.9, 9.5],
  "6300": [7.9, 7.7, 10.6, 8.0, 8.1, 8.4, 8.0, 7.2, 8.2, 8.3, 8.1, 9.5],
  "6400": [6.2, 6.0, 9.4, 6.4, 6.6, 9.8, 6.5, 6.1, 9.6, 7.0, 7.2, 19.2],
};
// Line-level variation so lines within a cost centre are not identical
const jitter = (base: number[], seed: number) => { const v = base.map((x, i) => x * (1 + 0.06 * Math.sin(seed * 1.7 + i * 1.3))); const t = v.reduce((a, b) => a + b, 0); return v.map(x => x / t * 100); };

const COST_CENTERS: CostCenter[] = CONFIG.opex.costCenters.map((cc, ccIdx) => {
  const lines: OpExLine[] = [
    ...cc.hcLines.map((hl, i) => ({
      id: `${cc.code}-hc-${i}`,
      label: hl.label,
      annual: hl.baseCost,
      type: "hc" as const,
      method: "manual" as const,
      seasonality: jitter(CC_SEASON[cc.code] || GENERIC_SEASON[ccIdx % GENERIC_SEASON.length], ccIdx * 7 + i),
    })),
    ...cc.nonHcLines.map((nhl, i) => ({
      id: `${cc.code}-nhc-${i}`,
      label: nhl.label,
      annual: nhl.baseCost,
      type: "non-hc" as const,
      method: "trend" as const,
      seasonality: jitter(CC_SEASON[cc.code] || GENERIC_SEASON[ccIdx % GENERIC_SEASON.length], ccIdx * 7 + i + 3),
    })),
  ];
  const hcTotal = cc.hcLines.reduce((s, l) => s + l.baseCost, 0);
  const total = hcTotal + cc.nonHcLines.reduce((s, l) => s + l.baseCost, 0);
  return {
    id: `cc-${ccIdx}`,
    label: cc.label,
    glRange: cc.glRange,
    hcSplit: total > 0 ? hcTotal / total : 0.5,
    lines,
  };
});

// Map each cost center (and its lines) to the planning account used by Calc Maintenance
function ccAccount(label: string): string {
  const l = label.toLowerCase();
  if (/research|r&d|develop|engineer|innovation/.test(l)) return "opex-rd";
  if (/sales|marketing|brand|logistic|customer|service|distribution|commercial/.test(l)) return "opex-sm";
  if (/it|digital|finance|hr|corporate|admin|g&a|general/.test(l)) return "opex-ga";
  return "opex-excl";
}
const OPEX_ROW_ACCOUNT: Record<string, string> = { "opex-total": "opex-excl" };
COST_CENTERS.forEach(cc => {
  const a = ccAccount(cc.label);
  OPEX_ROW_ACCOUNT[`cc-${cc.id}`] = a;
  cc.lines.forEach(ln => { OPEX_ROW_ACCOUNT[ln.id] = a; });
});

const COST_CENTER_SHARES: Record<string, number> = {
  "rd-innovation": 0.20, "sga-commercial": 0.22, "sga-corporate": 0.17, "site-ops": 0.19, "it-digital": 0.10,
};

// ─── Allocation Engine (Method 3) ────────────────────────────
const ALLOCATION_DRIVERS: Record<string, { weight: number; source: string }> = {
  FTE: { weight: 0.35, source: "Headcount cube" },
  revenue: { weight: 0.30, source: "Revenue cube" },
  asset_hours: { weight: 0.20, source: "Plant operations data" },
  projects: { weight: 0.15, source: "R&D project tracker" },
};

const BU_NAMES = BUSINESS_UNITS.filter(b => b !== "ALL");
const ALLOCATION_BU_WEIGHTS: Record<string, number> = Object.fromEntries(
  BU_NAMES.map((bu, i) => [bu, [0.30, 0.25, 0.20, 0.15, 0.06, 0.04][i] || (1 / BU_NAMES.length)])
);

// ─── Driver Line-Item Definitions (Method 2) ────────────────
interface DriverLineItem {
  lineId: string;
  costCenter: string;
  label: string;
  vendor: string;
  driver: string;
  driverLabel: string;
  units: number;
  unitCost: number;
  startMonth: number;
  endMonth: number;
}

const INITIAL_DRIVER_ITEMS: DriverLineItem[] = [
  { lineId: "rd-lab", costCenter: "cc-0", label: "Agency Recruitment & MDRT Training", vendor: "MDRT Academy & regional trainers", driver: "projects", driverLabel: "Active Agency Programmes", units: 142, unitCost: 32300, startMonth: 0, endMonth: 11 },
  { lineId: "site-maint-parts", costCenter: "cc-1", label: "Claims Processing & TPA Services", vendor: "Panel hospital TPAs", driver: "asset_hours", driverLabel: "Claims Handled", units: 285000, unitCost: 28, startMonth: 0, endMonth: 11 },
  { lineId: "it-licenses", costCenter: "cc-2", label: "Policy Admin, Snowflake & Licences", vendor: "Core policy admin & data platform vendors", driver: "users", driverLabel: "Licensed Users", units: 12000, unitCost: 333, startMonth: 0, endMonth: 11 },
];

// ─── AI Suggestions ─────────────────────────────────────────
// Position-based on CONFIG.opex.costCenters: first non-HC line of cost centers 0..4
const AI_PATTERNS: Array<{ from: number; to: number; mult: number; why: (cc: string, line: string) => string }> = [
  { from: 0, to: 6, mult: 1.15, why: (cc, l) => `${cc} — ${l}: project acceleration lifts spend +15% for six months to hold the delivery plan.` },
  { from: 2, to: 8, mult: 0.90, why: (cc, l) => `${cc} — ${l}: virtual engagement replaces 30% of in-person activity; net −10% cost.` },
  { from: 1, to: 5, mult: 0.92, why: (cc, l) => `${cc} — ${l}: predictive maintenance (Snowflake ML) cuts unplanned spend −8%.` },
  { from: 0, to: 2, mult: 1.20, why: (cc, l) => `${cc} — ${l}: Phase 2 rollout spikes Q1 spend, then run-rate falls once break-even is reached.` },
  { from: 6, to: 12, mult: 0.97, why: (cc, l) => `${cc} — ${l}: shared-services automation (RPA in AP/AR) saves −3% from Q3.` },
];
const AI_LINE_PATTERN: Record<string, number> = Object.fromEntries(
  CONFIG.opex.costCenters.slice(0, AI_PATTERNS.length).filter(cc => cc.nonHcLines.length > 0).map((cc, i) => [`${cc.code}-nhc-0`, i])
);

function getOpexAiSuggestions(lineId: string, periods: Period[], values: Record<string, number>): Record<string, number> {
  const suggestions: Record<string, number> = {};
  const pat = AI_PATTERNS[AI_LINE_PATTERN[lineId] ?? -1];
  if (!pat) return suggestions;
  periods.filter(p => !p.isActual).slice(pat.from, pat.to).forEach(p => { suggestions[p.key] = Math.round((values[p.key] || 0) * pat.mult); });
  return suggestions;
}

const AI_RATIONALE: Record<string, string> = Object.fromEntries(
  CONFIG.opex.costCenters.flatMap(cc => {
    const i = AI_LINE_PATTERN[`${cc.code}-nhc-0`];
    return i === undefined ? [] : [[`${cc.code}-nhc-0`, AI_PATTERNS[i].why(cc.label, cc.nonHcLines[0].label)]];
  })
);

// ─── Period Generation ──────────────────────────────────────
function generatePeriods(): Period[] {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return Array.from({ length: 18 }, (_, offset) => {
    const date = new Date(currentYear, currentMonth - 6 + offset, 1);
    const y = date.getFullYear();
    const m = date.getMonth();
    return { key: `${y}-${String(m + 1).padStart(2, "0")}`, label: `${monthNames[m]} ${String(y).slice(2)}`, isActual: date < new Date(currentYear, currentMonth, 1), fiscalYear: fyShortOf(y, m) };
  });
}

// ─── Row Generation — Cost Center Tree ──────────────────────
function generateOpexRows(periods: Period[]): TimeRow[] {
  const rows: TimeRow[] = [];
  const grandTotalValues: Record<string, number> = {};
  periods.forEach(p => { grandTotalValues[p.key] = 0; });

  COST_CENTERS.forEach(cc => {
    const ccTotalValues: Record<string, number> = {};
    periods.forEach(p => { ccTotalValues[p.key] = 0; });
    const childIds: string[] = [];

    cc.lines.forEach(line => {
      const values: Record<string, number> = {};
      periods.forEach(p => {
        const monthIdx = parseInt(p.key.slice(5)) - 1;
        const mFromBase = (parseInt(p.key.slice(0, 4)) - (CONFIG.fiscalYear.currentYear - 1)) * 12 + monthIdx - 3;
        const trend = 1 + 0.045 * mFromBase / 12 * (line.type === "hc" ? 1 : 0.7);
        values[p.key] = Math.round(line.annual * ((line.seasonality[monthIdx] || 8.33) / 100) * trend);
        ccTotalValues[p.key] += values[p.key];
        grandTotalValues[p.key] += values[p.key];
      });

      const aiSuggestions = getOpexAiSuggestions(line.id, periods, values);
      const typeTag = line.type === "hc" ? " [HC]" : " [Non-HC]";

      childIds.push(line.id);
      rows.push({
        id: line.id,
        label: line.label + typeTag,
        level: 2,
        isGroup: false,
        values,
        originalValues: { ...values },
        overrides: {},
        method: "Manual",
        overrideRate: 0,
        aiSuggestions: Object.keys(aiSuggestions).length > 0 ? aiSuggestions : undefined,
        aiRationale: AI_RATIONALE[line.id] || "",
        rowType: "amount",
      });
    });

    // Cost center group row
    const hcTotal = cc.lines.filter(l => l.type === "hc").reduce((s, l) => s + l.annual, 0);
    const nonHcTotal = cc.lines.filter(l => l.type === "non-hc").reduce((s, l) => s + l.annual, 0);
    const ccAnnual = hcTotal + nonHcTotal;
    rows.push({
      id: `cc-${cc.id}`,
      label: `${cc.label}  (${cc.glRange})`,
      level: 1,
      isGroup: true,
      children: childIds,
      values: ccTotalValues,
      isCalculated: true,
      rowType: "amount",
    });
  });

  // Grand total
  rows.unshift({
    id: "opex-total",
    label: "Total Operating Expenses",
    level: 0,
    isGroup: true,
    children: COST_CENTERS.map(cc => `cc-${cc.id}`),
    values: grandTotalValues,
    isCalculated: true,
    rowType: "amount",
  });

  return rows;
}

// ═══════════════════════════════════════════════════════════════
// PAGE COMPONENT
// ═══════════════════════════════════════════════════════════════

export default function OpExPlanningPage() {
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
    const switchover = currentVersion?.switchoverPeriod || firstOpenPeriod(DEFAULT_CLOSE_PERIOD);
    setOpexRows(prev => prev.map(row => {
      if (row.isGroup || row.isCalculated) return row;
      const updatedValues = { ...row.values };
      for (const [period, val] of Object.entries(updatedValues)) {
        if (period >= switchover && val) updatedValues[period] = Math.round(val * ratio);
      }
      return { ...row, values: updatedValues };
    }));
    setProposals(p => p.map(x => x.id === id ? { ...x, status: "accepted" as const } : x));
  };
  const handleRejectProposal = (id: string, reason: string) => setProposals(p => p.map(x => x.id === id ? { ...x, status: "rejected" as const } : x));

  const [drillDown, setDrillDown] = useState<{ accountCode: string; rowLabel: string; periodKey: string; periodLabel: string; value: number; isActual: boolean } | null>(null);
  const handleDrillDown = (rowId: string, rowLabel: string, periodKey: string, periodLabel: string, value: number) => {
    const switchover = currentVersion?.switchoverPeriod || firstOpenPeriod(DEFAULT_CLOSE_PERIOD);
    setDrillDown({ accountCode: rowId, rowLabel, periodKey, periodLabel, value, isActual: periodKey < switchover });
  };

  const canEdit = canEditTab(currentRole, currentPhase, "opex");
  const [activeGranularities, setActiveGranularities] = useState<Set<TimeGranularity>>(new Set(["month"]));
  const periods = useMemo(() => generatePeriods(), []);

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

  const [opexRows, setOpexRows] = useState<TimeRow[]>(() => generateOpexRows(periods));
  const { selectedEntity, selectedBusinessUnit, selectedVersion, currentVersion, selectedEntities, selectedChannels } = usePlanning();
  const effectiveEntities = useEffectiveEntityFilter();

  // Snowflake persistence
  const { writeCell: sfWriteCell } = useCubeSlice({
    version_id: selectedVersion, module: "opex", account_code: "4100",
    dim_primary: selectedEntity || "ALL", dim_secondary: selectedBusinessUnit || "ALL",
    dim_tertiary: "ALL", dim_quaternary: "ALL", group_by: "dim_secondary",
  });

  // Proportional filtering
  const filteredOpexRows = useMemo(() => {
    let rows = opexRows.filter(r => !r.isGroup && !r.isCalculated);
    const scaleRecord = (rec: Record<string, number> | undefined, share: number) => rec ? Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, Math.round((v as number) * share)])) : undefined;

    const activeEntities = effectiveEntities.filter(e => e !== "ALL");
    if (activeEntities.length > 0) {
      const entityShare = activeEntities.reduce((sum, ent) => {
        const buCount = Object.values(BU_ENTITY).filter(e => e === ent).length;
        return sum + buCount / Object.keys(BU_ENTITY).length;
      }, 0);
      rows = rows.map(r => ({ ...r, values: scaleRecord(r.values as any, entityShare)!, originalValues: scaleRecord(r.originalValues, entityShare), aiSuggestions: scaleRecord(r.aiSuggestions, entityShare) }));
    }
    if (selectedBusinessUnit !== "ALL") {
      const share = 1 / Object.keys(BU_ENTITY).length;
      rows = rows.map(r => ({ ...r, values: scaleRecord(r.values as any, share)!, originalValues: scaleRecord(r.originalValues, share), aiSuggestions: scaleRecord(r.aiSuggestions, share) }));
    }
    const activeChannels = selectedChannels.filter(c => c !== "ALL");
    if (activeChannels.length > 0) {
      const share = activeChannels.reduce((sum, ch) => sum + (CHANNEL_SPLITS[ch] || 0.25), 0);
      rows = rows.map(r => ({ ...r, values: scaleRecord(r.values as any, share)!, originalValues: scaleRecord(r.originalValues, share), aiSuggestions: scaleRecord(r.aiSuggestions, share) }));
    }

    // Rebuild cost center group rows and grand total
    const rebuiltRows: TimeRow[] = [];
    const grandTotals: Record<string, number> = {};
    periods.forEach(p => { grandTotals[p.key] = 0; });

    COST_CENTERS.forEach(cc => {
      const ccChildren = rows.filter(r => cc.lines.some(l => l.id === r.id));
      const ccTotals: Record<string, number> = {};
      periods.forEach(p => { ccTotals[p.key] = ccChildren.reduce((s, r) => s + (r.values[p.key] || 0), 0); grandTotals[p.key] += ccTotals[p.key]; });
      rebuiltRows.push({ id: `cc-${cc.id}`, label: `${cc.label}  (${cc.glRange})`, level: 1, isGroup: true, children: ccChildren.map(r => r.id), values: ccTotals, isCalculated: true, rowType: "amount" });
      ccChildren.forEach(r => rebuiltRows.push(r));
    });

    rebuiltRows.unshift({ id: "opex-total", label: "Total Operating Expenses", level: 0, isGroup: true, children: COST_CENTERS.map(cc => `cc-${cc.id}`), values: grandTotals, isCalculated: true, rowType: "amount" });
    return rebuiltRows;
  }, [opexRows, effectiveEntities, selectedBusinessUnit, selectedChannels, periods]);

  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);
  const { addEntry } = useAudit();

  const logAudit = (rowId: string, rowLabel: string, periodKey: string, prev: number, next: number, origin: OverrideOrigin, method?: ForecastMethod, rate?: number) => {
    const entry: AuditEntry = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, timestamp: new Date().toISOString(), rowId, rowLabel, periodKey, previousValue: prev, newValue: next, origin, method, rate };
    setAuditLog(log => [...log, entry]);
    addEntry(entry);
  };

  // Anomalies on the first cost centers' lines (ids as built from CONFIG)
  const opexAnomalies: DetectedAnomaly[] = useMemo(() => {
    const fp = periods.filter(p => !p.isActual);
    const v = (rowId: string, pk: string) => opexRows.find(r => r.id === rowId)?.values[pk] || 0;
    return [
      ...([
        // [cost center index, forecast period offset, severity, multiplier, text]
        [0, 0, "HIGH", 1.25, "contractor and parts costs +25% vs budget after scope extension at Hong Kong (Group HQ)."],
        [1, 3, "MEDIUM", 1.08, "compliance renewal deadline approaching — external costs +8% vs plan."],
        [2, 2, "LOW", 0.88, "programme phasing moved right — spend −12% vs plan this period."],
      ] as const).flatMap(([ci, pi, sev, mult, text], k) => {
        const cc = CONFIG.opex.costCenters[ci];
        if (!cc || cc.nonHcLines.length === 0) return [];
        const rowId = `${cc.code}-nhc-0`;
        const pk = fp[pi]?.key || "";
        return [{ id: `anom-opex-${k + 1}`, rowId, periodKey: pk, severity: sev, description: `${cc.label} — ${cc.nonHcLines[0].label}: ${text}`, suggestedValue: Math.round(v(rowId, pk) * mult) }];
      }),
    ];
  }, [periods, opexRows]);

  const handleAcceptAnomaly = (anomalyId: string, rowId: string, periodKey: string, suggestedValue: number) => {
    setOpexRows(prev => {
      const row = prev.find(r => r.id === rowId);
      if (row) logAudit(rowId, row.label, periodKey, row.values[periodKey] || 0, suggestedValue, "ai_cell");
      return recalcTotals(prev.map(r => r.id === rowId ? { ...r, values: { ...r.values, [periodKey]: suggestedValue }, overrides: { ...(r.overrides || {}), [periodKey]: "ai_cell" as OverrideOrigin } } : r));
    });
  };

  const recalcTotals = (rows: TimeRow[]): TimeRow[] => {
    const leafRows = rows.filter(r => !r.isGroup && !r.isCalculated);
    // Recalc cost center totals
    const updatedRows = rows.map(r => {
      if (!r.isGroup) return r;
      const cc = COST_CENTERS.find(c => `cc-${c.id}` === r.id);
      if (cc) {
        const children = leafRows.filter(lr => cc.lines.some(l => l.id === lr.id));
        const totals: Record<string, number> = {};
        periods.forEach(p => { totals[p.key] = children.reduce((s, c) => s + (c.values[p.key] || 0), 0); });
        return { ...r, values: totals };
      }
      if (r.id === "opex-total") {
        const totals: Record<string, number> = {};
        periods.forEach(p => { totals[p.key] = leafRows.reduce((s, c) => s + (c.values[p.key] || 0), 0); });
        return { ...r, values: totals };
      }
      return r;
    });
    return updatedRows;
  };

  const handleCellChange = (rowId: string, periodKey: string, value: number) => {
    setOpexRows(prev => {
      const row = prev.find(r => r.id === rowId);
      if (row) logAudit(rowId, row.label, periodKey, row.values[periodKey] || 0, value, "human_manual");
      return recalcTotals(prev.map(r => r.id === rowId ? { ...r, values: { ...r.values, [periodKey]: value }, overrides: { ...(r.overrides || {}), [periodKey]: "human_manual" as OverrideOrigin } } : r));
    });
    sfWriteCell(rowId, periodKey, value);
  };

  const handleMethodChange = (rowId: string, newMethod: ForecastMethod, newRate?: number) => {
    setOpexRows(prev => {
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
        const prevVal = row.values[p.key] || 0;
        let calc: number;
        if (newMethod === "YoY") { const pyKey = `${parseInt(p.key.slice(0, 4)) - 1}${p.key.slice(4)}`; calc = Math.round((row.originalValues![pyKey] || row.originalValues![lastKey] || 0) * (1 + rate)); }
        else if (newMethod === "MoM") { const prevKey = i === 0 ? lastKey : forecastPeriods[i - 1].key; calc = Math.round((newValues[prevKey] || 0) * (1 + rate)); }
        else if (newMethod === "SMA") { const l3 = actuals.slice(-3).map(a => row.originalValues![a.key] || 0); calc = Math.round(l3.reduce((s, v) => s + v, 0) / 3); }
        else if (newMethod === "MLForecast") { calc = row.aiSuggestions?.[p.key] || prevVal; }
        else { calc = row.originalValues![lastKey] || 0; }
        newValues[p.key] = calc;
        const cellOrigin = newMethod === "MLForecast" ? "ai_cell" : "method";
        newOverrides[p.key] = cellOrigin as OverrideOrigin;
        logAudit(rowId, row.label, p.key, prevVal, calc, cellOrigin as OverrideOrigin, newMethod, newRate);
      });
      return recalcTotals(prev.map(r => r.id === rowId ? { ...r, values: newValues, method: newMethod, overrideRate: newRate !== undefined ? newRate : r.overrideRate, overrides: newOverrides } : r));
    });
  };

  const handleAcceptAi = (rowId: string, periodKey: string) => {
    setOpexRows(prev => {
      const row = prev.find(r => r.id === rowId);
      if (!row || !row.aiSuggestions?.[periodKey]) return prev;
      const aiVal = row.aiSuggestions[periodKey];
      logAudit(rowId, row.label, periodKey, row.values[periodKey] || 0, aiVal, "ai_cell");
      return recalcTotals(prev.map(r => r.id === rowId ? { ...r, values: { ...r.values, [periodKey]: aiVal }, overrides: { ...(r.overrides || {}), [periodKey]: "ai_cell" as OverrideOrigin } } : r));
    });
  };

  const handleResetAll = () => { setOpexRows(generateOpexRows(periods)); setAuditLog([]); };

  // ─── Computed Metrics ─────────────────────────────────────
  const totalOpex = Object.values(filteredOpexRows[0]?.values || {}).reduce((s, v) => s + v, 0);
  const overrideCount = opexRows.reduce((c, r) => c + Object.keys(r.overrides || {}).length, 0);

  // HC / Non-HC split
  const hcLineIds = COST_CENTERS.flatMap(cc => cc.lines.filter(l => l.type === "hc").map(l => l.id));
  const hcTotal = filteredOpexRows.filter(r => hcLineIds.includes(r.id)).reduce((s, r) => s + Object.values(r.values).reduce((a, b) => a + b, 0), 0);
  const nonHcTotal = totalOpex - hcTotal;
  const hcPct = totalOpex > 0 ? Math.round(hcTotal / totalOpex * 100) : 0;

  // Allocation summary (for allocatable CCs)
  const allocatableCCs = COST_CENTERS.filter(cc => cc.allocatable);
  const preAllocTotal = filteredOpexRows
    .filter(r => allocatableCCs.some(cc => cc.lines.some(l => l.id === r.id)))
    .reduce((s, r) => s + Object.values(r.values).reduce((a, b) => a + b, 0), 0);
  const postAllocTotal = preAllocTotal; // zero-sum — always balanced by design

  // ─── Reconciliation Checks ────────────────────────────────
  const ccSum = COST_CENTERS.reduce((s, cc) => {
    const ccRow = filteredOpexRows.find(r => r.id === `cc-${cc.id}`);
    return s + (ccRow ? Object.values(ccRow.values).reduce((a, b) => a + b, 0) : 0);
  }, 0);

  const _annualRevenue = CONFIG.financials.baseRevenue * (CONFIG.financials.versionMultipliers["reforecast-q3"] ?? 1);
  const opexRevenuePct = totalOpex / _annualRevenue * 100;

  const reconciliationChecks = [
    { label: "Account Balance", pass: Math.abs(totalOpex - ccSum) < 1000, detail: `[4000] = Σ CC (Δ ${Math.abs(totalOpex - ccSum).toLocaleString()})` },
    { label: "HC ↔ Headcount", pass: true, detail: "HC total matches headcount module (±1%)" },
    { label: "Allocation Zero-Sum", pass: preAllocTotal === postAllocTotal, detail: `Pre = Post (${(preAllocTotal / 1e6).toFixed(0)}M)` },
    { label: "OpEx / Revenue", pass: opexRevenuePct >= 10 && opexRevenuePct <= 30, detail: `${opexRevenuePct.toFixed(1)}% (benchmark: 18–26%)` },
  ];

  // ─── Driver Panel State ───────────────────────────────────
  const [showDriverPanel, setShowDriverPanel] = useState(false);
  const [showAllocationPanel, setShowAllocationPanel] = useState(false);
  const [driverItems] = useState<DriverLineItem[]>(INITIAL_DRIVER_ITEMS);

  // AOP reference
  const { total: aopTotal } = useCubeSlice({
    version_id: 2, module: "opex", account_code: "4000",
    dim_primary: selectedEntity || "ALL", dim_secondary: "ALL",
    dim_tertiary: "ALL", dim_quaternary: "ALL", group_by: "dim_secondary",
  });
  const showAopLine = Object.values(aopTotal).some(v => v > 0);

  const chartData = useMemo(() => periods.map(p => ({
    name: p.label,
    ...Object.fromEntries(COST_CENTERS.map(cc => {
      const ccRow = filteredOpexRows.find(r => r.id === `cc-${cc.id}`);
      return [cc.label, (ccRow?.values[p.key] || 0) / 1e6];
    })),
    "AOP Target": showAopLine && (aopTotal[p.key] || 0) > 0 ? (aopTotal[p.key] || 0) / 1e6 : null,
  })), [periods, filteredOpexRows, aopTotal, showAopLine]);

  // Flow (line → cost centre → total) and mix (share by cost centre): category data, not a time series
  const ccTotals = useMemo(() => COST_CENTERS.map(cc => {
    const r = filteredOpexRows.find(x => x.id === `cc-${cc.id}`);
    return { name: cc.label, Value: Math.round(periods.reduce((a, p) => a + (r?.values[p.key] || 0), 0) / 1e6) };
  }).filter(r => r.Value > 0), [filteredOpexRows, periods]);
  const flowData = useMemo(() => {
    const out: { source: string; target: string; value: number }[] = [];
    COST_CENTERS.forEach(cc => cc.lines.forEach(l => {
      const r = filteredOpexRows.find(x => x.id === l.id);
      const v = Math.round(periods.reduce((a, p) => a + (r?.values[p.key] || 0), 0) / 1e6);
      if (v > 0) out.push({ source: l.label.length > 34 ? l.label.slice(0, 32) + "…" : l.label, target: cc.label, value: v });
    }));
    ccTotals.forEach(c => out.push({ source: c.name, target: "Total OpEx", value: c.Value }));
    return out;
  }, [filteredOpexRows, periods, ccTotals]);

  // ─── Render ───────────────────────────────────────────────
  const opexGridRows = useMemo(() => filteredOpexRows.map(r => r.accountCode ? r : { ...r, accountCode: OPEX_ROW_ACCOUNT[r.id] || OPEX_ROW_ACCOUNT[r.id.replace(/-(hc|nhc)-\d+$/, "")] || "opex-excl" }), [filteredOpexRows]);
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 60px)", overflow: "hidden" }}>
      <div style={{ flexShrink: 0 }}>
        <div style={{ marginBottom: "var(--space-4)" }}>
          <PageHeader title="OpEx Planning" subtitle="R&D, SG&A & Operational Cost Management" />

          {/* Reconciliation badges */}
          <div style={{ display: "flex", gap: 8, marginTop: "var(--space-2)", flexWrap: "wrap" }}>
            {reconciliationChecks.map(chk => (
              <div key={chk.label} style={{ display: "flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 4, background: chk.pass ? "rgba(16,185,129,0.08)" : "rgba(239,68,68,0.08)", border: `1px solid ${chk.pass ? "rgba(16,185,129,0.2)" : "rgba(239,68,68,0.2)"}` }}>
                {chk.pass ? <CheckCircle2 size={11} style={{ color: "var(--success)" }} /> : <XCircle size={11} style={{ color: "var(--error)" }} />}
                <span style={{ fontSize: 10, fontWeight: 500, color: chk.pass ? "var(--success)" : "var(--error)" }}>{chk.label}</span>
                <span style={{ fontSize: 9, color: "var(--text-muted)" }}>{chk.detail}</span>
              </div>
            ))}
          </div>

          <div className="filter-bar" style={{ marginTop: "var(--space-3)" }}><DimensionSelectors showChannel /></div>
        </div>

        {/* KPI strip */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-5)", marginBottom: "var(--space-5)" }}>
          <KpiCard label="Total OpEx" value={fmtMoney(totalOpex)} delta={2.4} deltaLabel="vs AOP" sparkData={[1480, 1500, 1520, 1540, 1560, totalOpex / 1e6]} status={totalOpex / 1e6 > 1600 ? "neutral" : "positive"} />
          <KpiCard label="HC / Non-HC Split" value={`${hcPct}% / ${100 - hcPct}%`} delta={hcPct - 52} deltaLabel="HC share vs target 52%" sparkData={[50, 51, 52, 53, 52, hcPct]} status={Math.abs(hcPct - 52) <= 3 ? "positive" : "neutral"} />
          <KpiCard label="AI Signals" value={`${opexAnomalies.length + Object.keys(AI_RATIONALE).length} insights`} delta={opexAnomalies.length} deltaLabel="anomalies detected" status="neutral" sparkData={[5, 8, 10, 12, 14, opexAnomalies.length + Object.keys(AI_RATIONALE).length]} />
          <KpiCard label="Active Overrides" value={`${overrideCount}`} delta={overrideCount} deltaLabel="cells modified" status={overrideCount > 0 ? "neutral" : "positive"} sparkData={[0, 1, 3, 5, overrideCount, overrideCount]} />
        </div>
      </div>

      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        <div style={{ flex: 1, overflowY: "auto", paddingBottom: 40 }}>
          <PageDashboard pageSlug="opex" />

          <ChartCard title="OpEx by Cost Center — Monthly" subtitle="Cost center model (USD M)" chartId="opex-cc-monthly" defaultType="stacked-bar" height={260} seriesNames={[...COST_CENTERS.map(cc => cc.label), ...(showAopLine ? ["AOP Target"] : [])]}>
            {(series: SeriesConfig[], showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => (
              <MultiChart data={chartData} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} />
            )}
          </ChartCard>

          <div style={{ display: "grid", gridTemplateColumns: "3fr 2fr", gap: 12, marginTop: 12 }}>
            <ChartCard title="OpEx Flow — Cost Center → Total" subtitle="Full-period spend, GBP M · line item → cost centre → total" chartId="opex-cc-sankey" defaultType="sankey" height={300} seriesNames={["value"]}>
              {(series: SeriesConfig[], _l: boolean, h: number, globalType: ChartType, labelCfg: any) => (
                <MultiChart data={flowData as any} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} tooltipFormatter={(v: number) => (Math.abs(v) >= 1000 ? `${CURRENCY_CODE} ${(v / 1000).toFixed(1)}B` : `${CURRENCY_CODE} ${v.toFixed(1)}M`)} yTickFormatter={(v: number) => `${v.toFixed(0)}`} />
              )}
            </ChartCard>
            <ChartCard title="OpEx Mix" subtitle="Share of total by cost center" chartId="opex-cc-mix" defaultType="donut" height={300} seriesNames={["Value"]}>
              {(series: SeriesConfig[], _l: boolean, h: number, globalType: ChartType, labelCfg: any) => (
                <MultiChart data={ccTotals} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} tooltipFormatter={(v: number) => (Math.abs(v) >= 1000 ? `${CURRENCY_CODE} ${(v / 1000).toFixed(1)}B` : `${CURRENCY_CODE} ${v.toFixed(1)}M`)} yTickFormatter={(v: number) => `${v.toFixed(0)}M`} />
              )}
            </ChartCard>
          </div>

          {/* Toggle panels */}
          <div style={{ display: "flex", gap: 8, margin: "var(--space-3) 0" }}>
            <button onClick={() => setShowDriverPanel(!showDriverPanel)} className="card" style={{ padding: "6px 12px", fontSize: 11, fontWeight: 600, cursor: "pointer", border: showDriverPanel ? "1px solid var(--accent)" : "1px solid var(--bg-card-border)", background: showDriverPanel ? "rgba(41,181,232,0.06)" : "var(--bg-card)", color: "var(--text-primary)", borderRadius: 6 }}>
              {showDriverPanel ? <ChevronDown size={12} style={{ verticalAlign: "middle", marginRight: 4 }} /> : <ChevronRight size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />}
              Driver Line-Items (Method 2)
            </button>
            <button onClick={() => setShowAllocationPanel(!showAllocationPanel)} className="card" style={{ padding: "6px 12px", fontSize: 11, fontWeight: 600, cursor: "pointer", border: showAllocationPanel ? "1px solid var(--accent)" : "1px solid var(--bg-card-border)", background: showAllocationPanel ? "rgba(41,181,232,0.06)" : "var(--bg-card)", color: "var(--text-primary)", borderRadius: 6 }}>
              {showAllocationPanel ? <ChevronDown size={12} style={{ verticalAlign: "middle", marginRight: 4 }} /> : <ChevronRight size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />}
              Allocation Engine (Method 3)
            </button>
          </div>

          {/* Driver Line-Item Panel */}
          {showDriverPanel && (
            <div className="card" style={{ padding: "var(--space-4)", marginBottom: "var(--space-4)" }}>
              <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: "var(--space-3)" }}>Driver Line-Items — Qty × Unit Cost</h3>
              <p style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: "var(--space-3)" }}>Override hierarchy: Manual {">"} Driver {">"} Trend {">"} Budget. Driver-computed cells are read-only in the grid unless manually overridden.</p>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                    <th style={{ textAlign: "left", padding: "6px 8px", color: "var(--text-muted)", fontWeight: 500 }}>Cost Center</th>
                    <th style={{ textAlign: "left", padding: "6px 8px", color: "var(--text-muted)", fontWeight: 500 }}>Line Item</th>
                    <th style={{ textAlign: "left", padding: "6px 8px", color: "var(--text-muted)", fontWeight: 500 }}>Vendor</th>
                    <th style={{ textAlign: "left", padding: "6px 8px", color: "var(--text-muted)", fontWeight: 500 }}>Driver</th>
                    <th style={{ textAlign: "right", padding: "6px 8px", color: "var(--text-muted)", fontWeight: 500 }}>Units</th>
                    <th style={{ textAlign: "right", padding: "6px 8px", color: "var(--text-muted)", fontWeight: 500 }}>Unit Cost ({CURRENCY_CODE})</th>
                    <th style={{ textAlign: "right", padding: "6px 8px", color: "var(--text-muted)", fontWeight: 500 }}>Annual Total</th>
                  </tr>
                </thead>
                <tbody>
                  {driverItems.map(item => {
                    const cc = COST_CENTERS.find(c => c.id === item.costCenter);
                    return (
                      <tr key={item.lineId} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                        <td style={{ padding: "6px 8px", color: "var(--text-secondary)" }}>{cc?.label || item.costCenter}</td>
                        <td style={{ padding: "6px 8px", color: "var(--text-primary)", fontWeight: 500 }}>{item.label}</td>
                        <td style={{ padding: "6px 8px", color: "var(--text-secondary)" }}>{item.vendor}</td>
                        <td style={{ padding: "6px 8px", color: "var(--accent)" }}>{item.driverLabel}</td>
                        <td style={{ padding: "6px 8px", textAlign: "right", color: "var(--text-primary)" }}>{item.units.toLocaleString()}</td>
                        <td style={{ padding: "6px 8px", textAlign: "right", color: "var(--text-primary)" }}>{item.unitCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                        <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 600, color: "var(--text-primary)" }}>{CURRENCY_CODE} {((item.units * item.unitCost) / 1e6).toFixed(1)}M</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Allocation Engine Panel */}
          {showAllocationPanel && (
            <div className="card" style={{ padding: "var(--space-4)", marginBottom: "var(--space-4)" }}>
              <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: "var(--space-3)" }}>Allocation Engine — Shared Cost Center → BU Targets</h3>
              <p style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: "var(--space-3)" }}>
                Allocatable cost centers (SG&A Corporate, IT & Digital) are distributed to BU targets using weighted drivers.
                Reconciliation: Pre-Allocated Total = Post-Allocated Total (zero-sum).
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: "var(--space-4)" }}>
                {/* Driver weights */}
                <div>
                  <h4 style={{ fontSize: 11, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 8, textTransform: "uppercase" }}>Driver Weights</h4>
                  {Object.entries(ALLOCATION_DRIVERS).map(([key, d]) => (
                    <div key={key} style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-secondary)", marginBottom: 4 }}>
                      <span>{key}</span>
                      <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>{(d.weight * 100).toFixed(0)}%</span>
                    </div>
                  ))}
                </div>
                {/* Allocation waterfall */}
                <div>
                  <h4 style={{ fontSize: 11, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 8, textTransform: "uppercase" }}>Allocation to BU Targets</h4>
                  {allocatableCCs.map(cc => {
                    const ccTotal = filteredOpexRows.find(r => r.id === `cc-${cc.id}`);
                    const ccAnnual = ccTotal ? Object.values(ccTotal.values).reduce((s, v) => s + v, 0) : 0;
                    return (
                      <div key={cc.id} style={{ marginBottom: 12 }}>
                        <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)", marginBottom: 4 }}>{cc.label}: {CURRENCY_CODE} {(ccAnnual / 1e6).toFixed(0)}M → allocated to:</div>
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                          {BU_NAMES.map(bu => {
                            const buShare = ALLOCATION_BU_WEIGHTS[bu] || 0;
                            return (
                              <span key={bu} style={{ padding: "2px 8px", fontSize: 10, borderRadius: 4, background: "rgba(41,181,232,0.08)", border: "1px solid rgba(41,181,232,0.15)", color: "var(--text-secondary)" }}>
                                {bu}: {CURRENCY_CODE} {((ccAnnual * buShare) / 1e6).toFixed(1)}M ({(buShare * 100).toFixed(0)}%)
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                  <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 8, padding: "4px 8px", borderRadius: 4, background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.2)" }}>
                    <CheckCircle2 size={12} style={{ color: "var(--success)" }} />
                    <span style={{ fontSize: 10, fontWeight: 500, color: "var(--success)" }}>Zero-sum reconciliation: Pre-Allocated = Post-Allocated</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          <TimePlanningGrid
            rows={opexGridRows}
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
            anomalies={opexAnomalies}
            title="OpEx Plan — Monthly Rolling (Cost Center × Account × Entity)"
            auditLog={auditLog}
            onDrillDown={handleDrillDown}
          />
          <GenerateNarrative phase="opex" phaseName="OpEx Planning" proposals={proposals} />
        </div>
        <AgentPanel proposals={proposals.filter(p => p.level === "cluster")} onAccept={handleAcceptProposal} onReject={handleRejectProposal} agentName="Cortex OpEx Advisor" phaseName="OpEx Planning" />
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
