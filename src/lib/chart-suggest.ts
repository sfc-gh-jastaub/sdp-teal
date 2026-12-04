/**
 * Chart suggestions for the right-hand Suggestions pane. Pure: given the live rows a chart
 * renders, propose better types for it and new charts derived from the same data.
 */
import { FitInput, dataShape, recommendTypes, isUnsuitable, VERSION } from "./chart-fit";
import { adaptCard, adaptable, NEEDS } from "./chart-adapt";
import { demoData } from "./chart-gallery-data";
let BASE: ReturnType<typeof demoData> | null = null;

export interface ChartData extends FitInput { xKey: string; fmt?: (v: number) => string }
export interface TypeSuggestion { type: string; why: string }
export interface ChartIdea extends ChartData { key: string; title: string; type: string; why: string; fmtSrc?: string; fmtScale?: number }

/** Learn a formatter's unit from one sample (fmt(1000) = "USD 1.0B" → scale 1e6, "USD #") so pinned charts keep it. */
export function learnFormat(fmt?: (v: number) => string): { fmtSrc?: string; fmtScale?: number } {
  if (!fmt) return {};
  const m = String(fmt(1000)).match(/^(\D*?)([\d.,]+)\s*([KMB]?)(.*)$/);
  if (!m) return {};
  const unit = { "": 1, K: 1e3, M: 1e6, B: 1e9 }[m[3] as "" | "K" | "M" | "B"];
  const shown = Number(m[2].replace(/,/g, "")) * unit;
  return shown > 0 ? { fmtSrc: `${m[1]}#${m[4]}`, fmtScale: shown / 1000 } : {};
}

const PLAN = /plan|budget|aop|target/i;
/** Balances and ratios: summing them over periods or slicing them into shares is meaningless. */
const BALANCE = /\b(headcount|hc|fte|balance|cwip|inventory|cash|debt|rates?|ratio|margin|price|attrition|utili[sz]ation|positions|tbh|days|yield)\b|%|\bper\b/i;
const num = (v: any) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const sum = (rows: Record<string, any>[], k: string) => rows.reduce((s, r) => s + (num(r[k]) ?? 0), 0);

const TYPE_WHY: Record<string, string> = {
  line: "Shows the trend across periods most clearly",
  area: "Emphasises volume over time",
  "stacked-area": "Shows how the parts build the total over time",
  "smooth-line": "Compares the versions as clean trend lines",
  "combo-dual-axis": "Two measures on their own scales, so neither is flattened",
  column: "Compares categories side by side",
  "clustered-column": "Compares each measure per category",
  bar: "Ranks categories with readable labels",
  donut: "Shows each part's share of the total",
};

/** Better chart types for this dataset, excluding the one in use (line/area/bar count as "Standard"). */
export function suggestTypes(current: string, d: FitInput): TypeSuggestion[] {
  const standard = ["line", "area", "bar", "standard"].includes(current);
  return recommendTypes(d)
    .filter(t => t !== current && !(standard && (t === "line" || t === "area")))
    .map(t => ({ type: t, why: TYPE_WHY[t] || "Fits the shape of this data" }));
}

/** New charts built from the same rows: cumulative, variance to plan, mix, share, ranking. */
export function chartIdeas(title: string, d: ChartData, current = ""): ChartIdea[] {
  const s = dataShape(d);
  if (!s.rows || !s.series || s.allZero || current === "waterfall") return [];
  const { rows, seriesNames: names, xKey } = d;
  const flows = !names.some(n => BALANCE.test(n)) && !BALANCE.test(title);
  const ideas: ChartIdea[] = [];
  if (s.timeSeries && flows) {
    const run: Record<string, number> = {};
    ideas.push({ key: "cumulative", title: `${title}: cumulative`, type: "line", xKey, seriesNames: names,
      rows: rows.map(r => ({ [xKey]: r[xKey], ...Object.fromEntries(names.map(n => { const x = num(r[n]); return [n, x === null ? null : (run[n] = (run[n] || 0) + x)]; })) })),
      why: "The running total shows whether the year will land on plan" });
  }
  const plan = names.find(n => PLAN.test(n));
  const actual = names.find(n => n !== plan && !PLAN.test(n));
  if (plan && actual) {
    const v = `${actual} vs ${plan}`;
    ideas.push({ key: "variance", title: `${title}: variance to ${plan}`, type: "bar", xKey, seriesNames: [v],
      rows: rows.filter(r => num(r[actual]) !== null && num(r[plan]) !== null).map(r => ({ [xKey]: r[xKey], [v]: num(r[actual])! - num(r[plan])! })),
      why: `Isolates the gap between ${actual} and ${plan} for each ${s.timeSeries ? "period" : "item"}` });
  }
  const parts = names.filter(n => !VERSION.test(n));
  if (flows && !s.hasNegative && parts.length >= 2 && parts.length <= 6) {
    if (s.timeSeries) ideas.push({ key: "mix", title: `${title}: mix`, type: "stacked-area-100", xKey, seriesNames: parts, rows,
      why: "Shows how the mix between the series shifts through the year" });
    ideas.push({ key: "share", title: `${title}: share of total`, type: "donut", xKey: "name", seriesNames: ["Total"],
      rows: parts.map(n => ({ name: n, Total: sum(rows, n) })),
      why: "Each series' share of the full-period total" });
  }
  if (!s.timeSeries && rows.length >= 3 && names.length === 1) {
    ideas.push({ key: "ranked", title: `${title}: ranked`, type: "horizontal-bar", xKey, seriesNames: names,
      rows: [...rows].sort((a, b) => (Number(b[names[0]]) || 0) - (Number(a[names[0]]) || 0)),
      why: "Sorted largest to smallest so the leaders stand out" });
  }
  // KPI, gauge, statistical and hierarchy views drawn from the same rows (lib/chart-adapt)
  const a = adaptCard(d, title, (BASE ||= demoData()));
  const same = (key: string, type: string, label: string, why: string) => { if (adaptable(type, a)) ideas.push({ key, title: `${title}: ${label}`, type, xKey, seriesNames: names, rows, why }); };
  if (a.attainment) {
    const p = a.attainment.pct;
    same("gauge", "gauge", "attainment gauge", `${a.attainment.name} is at ${p}% of plan to date — one dial for the headline`);
    same("bullet", "bullet", "vs target", "Actual against target with qualitative bands, IBCS style");
    if (s.timeSeries) same("kpi", "kpi-spark", "KPI tiles", "Headline value, trend sparkline and gap to plan in one tile");
  }
  if (!s.versions && names.length >= 2) {
    if (rows.length >= 12) same("dist", "boxplot", "spread", "Shows the range and outliers of each series across the periods");
    if (rows.length >= 8) same("corr", "regression", "relationship", `Tests whether ${names[0]} moves with ${names[1]}`);
  }
  if (!s.timeSeries && names.length === 1 && rows.length >= 3) same("pareto", "pareto", "Pareto", "Which few items make up most of the total");
  if (parts.length >= 3 && flows) same("tree", "treemap", "treemap", "Area by size makes the biggest contributors obvious");
  return ideas.filter(i => i.rows.length >= 2 && (NEEDS[i.type] ? true : !isUnsuitable(i.type, i))).map(i => ({ ...i, fmt: i.key === "share" || i.key === "mix" ? undefined : d.fmt }));
}
