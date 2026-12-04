"use client";
// Client-side report analytics over the Snowflake report cube (/api/reports/cube).
// Every report slices the same cube, so numbers reconcile across the whole Reports section.
import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { CONFIG } from "@/lib/industry-config-data";
import { usePlanning } from "@/lib/planning-context";
import { ACTUALS_VERSION_ID, BUDGET_VERSION_ID, CURRENT_FY } from "@/lib/version-time";
import { fiscalPeriods, toFiscalOrder } from "@/lib/fiscal";

// Customer-neutral labels: currency, revenue line and COA line names come from the industry config
const COA_IS: { id: string; label: string }[] = (CONFIG as any).coa?.is || [];
const coaLabel = (id: string, fb: string) => (COA_IS.find(a => a.id === id)?.label || fb).replace(/\s*\([^)]*\)\s*$/, "");
export const CUR: string = (CONFIG as any).currency?.code || "EUR";
export const CUR_SYM: string = (CONFIG as any).currency?.symbol || `${CUR} `;
export const REV_LABEL = coaLabel("rev", "Net sales");
export const REV_LC = REV_LABEL.toLowerCase();
const CO_SHORT = String((CONFIG as any).company?.short || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const CO_PREFIX = CO_SHORT ? new RegExp(`^${CO_SHORT} `) : /^$/;

export type Scen = "AC" | "BU" | "FC" | "PY" | "LE" | "CX";
export type View = "MTD" | "YTD" | "FY";
/** BU / FC = same-year budget / forecast, PY = prior-year actuals, CX = any other Version × Year (ProFilter.cx) */
export type Cmp = "BU" | "PY" | "FC" | "CX";
export type Dim = "entity" | "category" | "month";

export interface CubeMeta {
  year: number; lastActualMonth: number; entities: string[]; categories: string[];
  accounts: { code: string; name: string }[];
  versions: { BU: string; FC: string; PY: string; AC: string; CX?: string };
  people?: { scen: "AC" | "BU" | "FC" | "PY"; ent: number; m: number; cost: number }[];
  fteScale?: number; generatedAt: string;
  productLines?: string[]; regions?: string[]; brands?: string[]; allocated?: boolean;
}
type Fact = [number, number, number, number, number, number, number, number, number?];

export interface LineDef { id: string; label: string; accts?: (code: string) => boolean; sum?: string[]; level: "leaf" | "sub" | "total" | "ratio"; ratio?: [string, string]; cost?: boolean }

export const LINES: LineDef[] = [
  { id: "gross", label: coaLabel("rev-gross", "Gross sales"), accts: c => c === "rev-gross", level: "leaf" },
  { id: "ded", label: coaLabel("rev-ded", "Sales deductions"), accts: c => c === "rev-ded", level: "leaf", cost: true },
  { id: "ns", label: coaLabel("rev", "Net sales"), sum: ["gross", "ded"], level: "total" },
  { id: "mat", label: coaLabel("cogs-mat", "Material"), accts: c => c === "cogs-mat", level: "leaf", cost: true },
  { id: "lab", label: coaLabel("cogs-lab", "Direct labour"), accts: c => c === "cogs-lab", level: "leaf", cost: true },
  { id: "oh", label: coaLabel("cogs-oh", "Manufacturing overhead"), accts: c => c === "cogs-oh", level: "leaf", cost: true },
  { id: "cogs", label: coaLabel("cogs", "Cost of sales"), sum: ["mat", "lab", "oh"], level: "sub", cost: true },
  { id: "gp", label: coaLabel("gp", "Gross profit"), sum: ["ns", "cogs"], level: "total" },
  { id: "sm", label: coaLabel("opex-sm", "Selling & marketing"), accts: c => c === "opex-sm", level: "leaf", cost: true },
  { id: "rd", label: coaLabel("opex-rd", "Research & development"), accts: c => c === "opex-rd", level: "leaf", cost: true },
  { id: "ga", label: coaLabel("opex-ga", "General & admin"), accts: c => c === "opex-ga", level: "leaf", cost: true },
  { id: "opex", label: "Operating expenses", sum: ["sm", "rd", "ga"], level: "sub", cost: true },
  { id: "ebitda", label: "EBITDA", sum: ["gp", "opex"], level: "total" },
  { id: "da", label: coaLabel("da", "Depreciation & amortisation"), accts: c => c === "da" || c.startsWith("da-"), level: "leaf", cost: true },
  { id: "ebit", label: "EBIT", sum: ["ebitda", "da"], level: "total" },
  { id: "fin", label: "Financial & other result", accts: c => c.startsWith("nonop"), level: "leaf" },
  { id: "ebt", label: "Earnings before tax", sum: ["ebit", "fin"], level: "total" },
  { id: "tax", label: coaLabel("tax", "Income tax"), accts: c => c === "tax", level: "leaf", cost: true },
  { id: "ni", label: coaLabel("ni", "Net income"), sum: ["ebt", "tax"], level: "total" },
  { id: "gm", label: "Gross margin %", level: "ratio", ratio: ["gp", "ns"] },
  { id: "ebitdam", label: "EBITDA margin %", level: "ratio", ratio: ["ebitda", "ns"] },
  { id: "ebitm", label: "EBIT margin %", level: "ratio", ratio: ["ebit", "ns"] },
];
export const LINE = Object.fromEntries(LINES.map(l => [l.id, l])) as Record<string, LineDef>;

export const CAL_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Month labels in fiscal order (index 0 = first fiscal month, see lib/fiscal.ts) */
export const MONTHS = toFiscalOrder(CAL_MONTHS);
export const DIM_LABEL: Record<Dim, string> = {
  entity: CONFIG.dimensions?.primary?.label || "Entity",
  category: CONFIG.dimensions?.secondary?.label || "Category",
  month: "Month",
};
export const DIM_ALL: Record<"entity" | "category", string> = {
  entity: CONFIG.dimensions?.primary?.allLabel || "All entities",
  category: CONFIG.dimensions?.secondary?.allLabel || "All categories",
};

export interface Slice { ent?: number | null; cat?: number | null; months: number[] }

/** Configured role plan mapped to the P&L line each role is charged to (keyword match, default G&A) */
export const WORKFORCE = (CONFIG.headcount?.roles || []).map(r => {
  const l = r.label.toLowerCase();
  const line = /maint|quality|technician|plant tech/.test(l) && !/r&d|engineer/.test(l) ? "oh"
    : /operator|production|assembly|factory|manufactur|crew|pilot|nurse|clinical/.test(l) ? "lab"
    : /r&d|research|engineer|scien|develop/.test(l) ? "rd"
    : /sales|market|brand|logistic|customer|service|retail|commercial/.test(l) ? "sm" : "ga";
  return { label: r.label, line, count: r.count, cost: r.count * r.costPerFte };
});

const NS = 5; // scenario slots per cell: AC, BU, FC, PY, CX

export class ReportCube {
  meta: CubeMeta;
  private E: number; private C: number;
  private leafIdx = new Map<string, number>();
  private data: Float64Array;           // [leaf][ent][cat][month][scen 0..4]
  private memo = new Map<string, number>();

  constructor(raw: { meta: CubeMeta; facts: Fact[] }) {
    this.meta = raw.meta;
    this.E = raw.meta.entities.length; this.C = raw.meta.categories.length;
    const leaves = LINES.filter(l => l.accts);
    leaves.forEach((l, i) => this.leafIdx.set(l.id, i));
    this.data = new Float64Array(leaves.length * this.E * this.C * 12 * NS);
    const acctLeaf = raw.meta.accounts.map(a => leaves.findIndex(l => l.accts!(a.code)));
    for (const f of raw.facts) {
      const li = acctLeaf[f[0]]; if (li < 0 || f[3] < 1 || f[3] > 12) continue;
      const base = ((((li * this.E + f[1]) * this.C + f[2]) * 12) + (f[3] - 1)) * NS;
      for (let s = 0; s < NS; s++) this.data[base + s] += f[4 + s] ?? 0;
    }
  }

  get last() { return this.meta.lastActualMonth; }
  /** Scenario actually used for a month when "LE" is requested */
  scenFor(s: Scen, m: number): 0 | 1 | 2 | 3 | 4 { const k = s === "LE" ? (m <= this.last ? "AC" : "FC") : s; return ({ AC: 0, BU: 1, FC: 2, PY: 3, CX: 4 } as const)[k]; }

  val(line: string, scen: Scen, sl: Slice): number {
    const key = `${line}|${scen}|${sl.ent ?? "*"}|${sl.cat ?? "*"}|${sl.months.join(",")}`;
    const hit = this.memo.get(key); if (hit !== undefined) return hit;
    const def = LINE[line]; let out = 0;
    if (def.ratio) {
      const d = this.val(def.ratio[1], scen, sl); out = d ? this.val(def.ratio[0], scen, sl) / d * 100 : 0;
    } else if (def.sum) {
      out = def.sum.reduce((s, id) => s + this.val(id, scen, sl), 0);
    } else {
      const li = this.leafIdx.get(line)!;
      const es = sl.ent == null ? [...Array(this.E).keys()] : [sl.ent];
      const cs = sl.cat == null ? [...Array(this.C).keys()] : [sl.cat];
      for (const e of es) for (const c of cs) for (const m of sl.months) {
        out += this.data[((((li * this.E + e) * this.C + c) * 12) + (m - 1)) * NS + this.scenFor(scen, m)];
      }
    }
    this.memo.set(key, out); return out;
  }

  people(scen: Scen, sl: Slice): number { return this.workforce(scen, sl).cost; }
  /** Average FTE over the months in the slice */
  fte(scen: Scen, sl: Slice): number { return this.workforce(scen, sl).fte; }
  /**
   * Workforce driver model: each configured role (CONFIG.headcount.roles) is charged to a P&L line
   * (direct labour, overhead, R&D, S&M, G&A). Its cost and FTE flex with that line's live value
   * relative to the full-year group budget, so people cost splits by entity, category and month.
   */
  workforce(scen: Scen, sl: Slice): { cost: number; fte: number } {
    const all = { ent: null, cat: null, months: Array.from({ length: 12 }, (_, i) => i + 1) };
    let cost = 0, fte = 0;
    for (const p of WORKFORCE) {
      const base = this.val(p.line, "BU", all);
      if (!base) continue;
      const k = this.val(p.line, scen, sl) / base;
      cost += p.cost * k;
      fte += p.count * k * (sl.months.length ? 12 / sl.months.length : 0);
    }
    return { cost, fte };
  }

  members(dim: Dim): { idx: number; label: string }[] {
    if (dim === "entity") return this.meta.entities.map((label, idx) => ({ idx, label }));
    if (dim === "category") return this.meta.categories.map((label, idx) => ({ idx, label }));
    return MONTHS.map((label, i) => ({ idx: i + 1, label }));
  }
  sliceFor(dim: Dim, idx: number, base: Slice): Slice {
    if (dim === "entity") return { ...base, ent: idx };
    if (dim === "category") return { ...base, cat: idx };
    return { ...base, months: [idx] };
  }
}

// ─── Shared report filter (persists across all reports) ───────────────────────
export interface ProFilter { view: View; month: number; cmp: Cmp; cx: string | null; ent: number | null; cat: number | null; pl: string | null; rg: string | null; br: string | null }
interface Ctx { cube: ReportCube | null; error: string | null; f: ProFilter; setF: (u: Partial<ProFilter>) => void }
const C = createContext<Ctx>({ cube: null, error: null, f: { view: "YTD", month: 9, cmp: "BU", cx: null, ent: null, cat: null, pl: null, rg: null, br: null }, setF: () => {} });

const p2 = (m: number) => String(m).padStart(2, "0");
/** Months (1..12) of the selected fiscal year inside the global Period from–to range */
function rangeMonths(year: number, from: string, to: string): number[] {
  const out: number[] = [];
  fiscalPeriods(year).forEach((k, i) => { if (k >= from && k <= to) out.push(i + 1); });
  return out.length ? out : Array.from({ length: 12 }, (_, i) => i + 1);
}

// Reports follow the global Version × Fiscal Year × Period selection (same as Financial Statements),
// so every figure reconciles with the statements. Report-local filters: comparison, dims.
export function ProReportProvider({ children }: { children: ReactNode }) {
  const { selectedYear, periodFrom, periodTo, setPeriodRange } = usePlanning();
  const year = selectedYear || CURRENT_FY;
  const [cube, setCube] = useState<ReportCube | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loc, setLoc] = useState<Omit<ProFilter, "view" | "month">>({ cmp: "BU", cx: null, ent: null, cat: null, pl: null, rg: null, br: null });
  // Product Line / Region / Brand + comparison series are applied server-side
  useEffect(() => {
    const qs = new URLSearchParams({ year: String(year) });
    if (loc.pl) qs.set("pl", loc.pl); if (loc.rg) qs.set("rg", loc.rg); if (loc.br) qs.set("br", loc.br);
    if (loc.cmp === "CX" && loc.cx) qs.set("cx", loc.cx);
    let live = true;
    apiFetch<any>(`/api/reports/cube?${qs}`).then(raw => {
      if (!live) return;
      if (!raw?.facts) { setError("Report data could not be loaded from Snowflake."); return; }
      setError(null); setCube(new ReportCube(raw));
    });
    return () => { live = false; };
  }, [year, loc.pl, loc.rg, loc.br, loc.cmp, loc.cx]);

  const months = rangeMonths(year, periodFrom, periodTo);
  const first = months[0], lastM = months[months.length - 1];
  const view: View = months.length === 12 ? "FY" : months.length === 1 ? "MTD" : first === 1 ? "YTD" : "YTD";
  const f: ProFilter = { ...loc, view, month: lastM };
  const setF = (u: Partial<ProFilter>) => {
    // view / month edits (drills, toggles) move the global period range
    if (u.view !== undefined || u.month !== undefined) {
      const v = u.view ?? view, m = u.month ?? lastM;
      const fp = fiscalPeriods(year);
      if (v === "FY") setPeriodRange(fp[0], fp[11]);
      else if (v === "MTD") setPeriodRange(fp[m - 1], fp[m - 1]);
      else setPeriodRange(fp[0], fp[m - 1]);
    }
    const { view: _v, month: _m, ...rest } = u;
    if (Object.keys(rest).length) setLoc(s => ({ ...s, ...rest }));
  };
  return <C.Provider value={{ cube, error, f, setF }}>{children}</C.Provider>;
}

export function useProReport() {
  const ctx = useContext(C);
  const { cube, f } = ctx;
  const { selectedVersion, selectedYear, periodFrom, periodTo, versions } = usePlanning();
  const helpers = useMemo(() => {
    const year = cube?.meta.year ?? selectedYear ?? CURRENT_FY;
    const months = rangeMonths(year, periodFrom, periodTo);
    const slice: Slice = { ent: f.ent, cat: f.cat, months };
    const last = cube?.last ?? 0;
    // Current column = the globally selected version for the selected year. The forecast is
    // composed (actuals for closed months, forecast after), i.e. the latest estimate.
    const cur: Scen = selectedVersion === ACTUALS_VERSION_ID ? "AC" : selectedVersion === BUDGET_VERSION_ID ? "BU" : "LE";
    const cmp: Scen = f.cmp;
    const a = months[0], b = months[months.length - 1];
    const periodLabel = months.length === 12 ? `FY${year}` : a === b ? `${MONTHS[a - 1]} ${year}` : a === 1 ? `YTD ${MONTHS[b - 1]} ${year}` : `${MONTHS[a - 1]}–${MONTHS[b - 1]} ${year}`;
    const vName = versions.find(v => v.id === selectedVersion)?.label;
    const scenLabel = (s: Scen) => s === "LE" ? `${vName || "LE"} (${last}+${12 - last})` : s === "CX" ? (cube?.meta.versions.CX || "Comparison") : s;
    const scope = [f.ent != null ? cube?.meta.entities[f.ent] : null, f.cat != null ? cube?.meta.categories[f.cat] : null, f.pl, f.rg, f.br].filter(Boolean).join(" · ") || "Group";
    return { months, slice, cur, cmp, periodLabel, scenLabel, scope, year };
  }, [cube, f.ent, f.cat, f.pl, f.rg, f.br, f.cmp, selectedVersion, selectedYear, periodFrom, periodTo, versions]);
  return { ...ctx, ...helpers };
}

// ─── Formatting ───────────────────────────────────────────────────────────────
export const UNIT = `${CUR} M`;
export const fmtM = (v: number, d = 1) => (v / 1e6).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmtSignedM = (v: number, d = 1) => (v > 0 ? "+" : v < 0 ? "−" : "±") + fmtM(Math.abs(v), d);
export const fmtBig = (v: number) => { const a = Math.abs(v), s = v < 0 ? "−" : ""; return a >= 1e9 ? `${s}${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${s}${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${s}${(a / 1e3).toFixed(0)}k` : `${s}${a.toFixed(0)}`; };
export const fmtSignedBig = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "±") + fmtBig(Math.abs(v));
export const pct = (a: number, b: number) => b ? (a - b) / Math.abs(b) * 100 : 0;
export const fmtPct = (v: number, d = 1) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v).toFixed(d)}%`;
export const fmtPp = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v).toFixed(1)}pp`;
/** Display value: costs as positive amounts when `abs` (expense views), else signed contribution */
export const disp = (line: string, v: number, abs = false) => abs && LINE[line]?.cost ? -v : v;

/** Compact text table for the AI context block */
export function aiTable(header: string[], rows: (string | number)[][]): string {
  return [header.join(" | "), ...rows.map(r => r.map(c => typeof c === "number" ? (Math.abs(c) >= 1e5 ? fmtBig(c) : c.toFixed(1)) : c).join(" | "))].join("\n");
}
