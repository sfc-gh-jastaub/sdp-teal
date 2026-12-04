/**
 * Card → GalleryData adapter. Derives every Chart Gallery dataset that can honestly be built
 * from the rows a chart card renders, so all registry builders can draw that card's live data.
 * Datasets that cannot be derived keep the base (demo or Snowflake view) data and are not flagged.
 */
import type { GalleryData, DatasetKey } from "./chart-gallery-data";
import { dataShape, VERSION } from "./chart-fit";
import type { ChartData } from "./chart-suggest";

const PLAN = /plan|budget|aop|target/i;
const PRIOR = /prior|\bpy\b|\bly\b|last year/i;
const BALANCE = /\b(headcount|hc|fte|balance|cwip|inventory|cash|debt|rates?|ratio|margin|price|attrition|utili[sz]ation|positions|tbh|days|yield)\b|%|\bper\b/i;
const num = (v: any) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const r1 = (v: number) => Math.round(v * 10) / 10;
const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);

export interface Adapted { data: GalleryData; derived: Set<DatasetKey>; attainment?: { name: string; actual: number; plan: number; pct: number } }

/** Which datasets each non-series gallery type reads. Types absent here need data a card does not have. */
export const NEEDS: Record<string, DatasetKey[]> = {
  waterfall: ["pnl"], "margin-ladder": ["pnl"], "variance-bridge": ["variance"], "overlap-columns": ["variance"],
  bullet: ["kpi"], gauge: ["kpi"], "multi-ring": ["kpi"], liquid: ["kpi"], "kpi-spark": ["monthly", "variance"],
  "budget-burn": ["monthly"], "sparkline-grid": ["monthly"], fan: ["monthly"], "confidence-band": ["monthly"], "correlation-matrix": ["monthly"],
  bump: ["rank"], treemap: ["hierarchy"], sunburst: ["hierarchy"], marimekko: ["hierarchy"], pareto: ["hierarchy"], alluvial: ["hierarchy"],
  tree: ["hierarchy"], "radial-tree": ["hierarchy"], icicle: ["hierarchy"], "circle-pack": ["hierarchy"], "convex-treemap": ["hierarchy"],
  waffle: ["variance"], histogram: ["dist"], boxplot: ["dist"], violin: ["dist"], ridgeline: ["dist"], beeswarm: ["dist"], density: ["dist"], "error-bars": ["dist"],
  scatter: ["points"], bubble: ["points"], regression: ["points"], "scatter-matrix": ["points"], quadrant: ["points"], parallel: ["points"],
  sankey: ["flow"], chord: ["variance"], heatmap: ["matrix"], "monte-carlo": ["variance"],
  // Phase 3: Snowflake views (see /api/charts/extended)
  "calendar-heatmap": ["daily"], "activity-grid": ["daily"], candlestick: ["ohlc"], network: ["network"], "arc-diagram": ["network"], "org-chart": ["network", "variance"],
};

export function adaptCard(d: ChartData, title: string, base: GalleryData): Adapted {
  const s = dataShape(d);
  const { seriesNames: names, xKey } = d;
  // Actual-type series report 0 for months not yet closed: treat trailing zeros as "not reported".
  const lastReal = (n: string) => { for (let i = d.rows.length - 1; i >= 0; i--) if ((num(d.rows[i][n]) ?? 0) !== 0) return i; return -1; };
  const actualLike = names.filter(n => /actual/i.test(n));
  const rows = actualLike.length ? d.rows.map((r, i) => { const o = { ...r }; actualLike.forEach(n => { if (i > lastReal(n)) o[n] = null; }); return o; }) : d.rows;
  const x = rows.map((r, i) => String(r[xKey] ?? `#${i + 1}`));
  const col = (n: string) => rows.map(r => num(r[n]));
  const out: GalleryData = { ...base, live: { ...base.live }, months: x };
  const derived = new Set<DatasetKey>();
  if (!rows.length || !names.length || s.allZero) return { data: out, derived };

  const plan = names.find(n => PLAN.test(n));
  const prior = names.find(n => PRIOR.test(n));
  const actual = names.find(n => n !== plan && n !== prior && VERSION.test(n)) || names.find(n => n !== plan && n !== prior);
  const flows = !names.some(n => BALANCE.test(n)) && !BALANCE.test(title);
  const parts = s.versions ? [] : names;

  // monthly: every series over the x axis (gaps → 0 only where a builder needs dense values)
  out.monthly = names.map(n => ({ name: n, values: col(n).map(v => v ?? 0) }));
  derived.add("monthly");

  // variance: actual vs plan (vs prior) per x — only where both exist
  if (actual && plan) {
    const v = rows.map((r, i) => ({ name: x[i], actual: num(r[actual]), plan: num(r[plan]), py: prior ? num(r[prior]) : null }))
      .filter(v => v.actual !== null && v.plan !== null)
      .map(v => ({ name: v.name, actual: v.actual!, plan: v.plan!, py: v.py ?? v.plan! }));
    if (v.length >= 2) { out.variance = v; derived.add("variance"); }
  } else if (!s.timeSeries && names.length === 1 && !s.hasNegative) {
    out.variance = rows.map((r, i) => ({ name: x[i], actual: num(r[names[0]]) ?? 0, plan: num(r[names[0]]) ?? 0, py: num(r[names[0]]) ?? 0 }));
  }

  // pnl: category bridge (one series, not a time series) → steps + total
  if (!s.timeSeries && names.length === 1 && rows.length >= 3) {
    const vals = col(names[0]).map(v => v ?? 0);
    out.pnl = [...x.map((label, i) => ({ label, value: r1(vals[i]) })), { label: "Total", value: r1(sum(vals)), total: true }];
    derived.add("pnl");
  }

  // hierarchy / flow: parts that add up (non-version, non-negative flows)
  if (flows && !s.hasNegative && (parts.length >= 2 || (!s.timeSeries && rows.length >= 3))) {
    if (parts.length >= 2) out.hierarchy = parts.map(n => ({ name: n, children: rows.map((r, i) => ({ name: x[i], value: num(r[n]) ?? 0 })).filter(c => c.value > 0) }));
    else out.hierarchy = [{ name: title, children: rows.map((r, i) => ({ name: x[i], value: num(r[names[0]]) ?? 0 })).filter(c => c.value > 0) }];
    const tops = out.hierarchy.map(h => ({ name: h.name, value: r1(sum(h.children.map(c => c.value))) }));
    out.flow = { nodes: [...tops.map(t => ({ name: t.name })), { name: "Total" }], links: tops.filter(t => t.value > 0).map(t => ({ source: t.name, target: "Total", value: t.value })) };
    if (out.hierarchy.length && sum(tops.map(t => t.value)) > 0) { derived.add("hierarchy"); if (tops.length >= 2) derived.add("flow"); }
  }

  // matrix: x × series
  if (rows.length >= 3 && names.length >= 2) {
    out.matrix = { x, y: names, v: names.flatMap((n, yi) => rows.map((r, xi) => [xi, yi, r1(num(r[n]) ?? 0)] as [number, number, number])) };
    derived.add("matrix");
  }

  // dist: values of each series across the axis (needs enough points to be a distribution)
  if (rows.length >= 8) {
    out.dist = names.map(n => ({ name: n, values: col(n).filter((v): v is number => v !== null) })).filter(d => d.values.length >= 8);
    if (out.dist.length) derived.add("dist");
  }

  // points: two measures against each other (not versions of one figure)
  if (names.length >= 2 && rows.length >= 5 && !s.versions) {
    const [a, b, c] = names;
    out.points = rows.map((r, i) => ({ name: x[i], x: num(r[a]) ?? 0, y: num(r[b]) ?? 0, size: c ? Math.max(1, num(r[c]) ?? 1) : 10, group: s.timeSeries ? (x[i].match(/\d{2,4}$/)?.[0] || "") : "" }));
    derived.add("points");
  }

  // rank: series ranking per x
  if (names.length >= 3 && rows.length >= 3 && !s.versions) {
    out.rank = names.map(n => ({ name: n, ranks: [] as number[] }));
    rows.forEach(r => [...names].sort((p, q) => (num(r[q]) ?? 0) - (num(r[p]) ?? 0)).forEach((n, k) => out.rank.find(z => z.name === n)!.ranks.push(k + 1)));
    derived.add("rank");
  }

  // kpi: attainment of actual vs plan over the periods that have actuals; kpi[1] is the headline (gauge/liquid)
  let attainment: Adapted["attainment"];
  if (actual && plan) {
    const both = rows.filter(r => num(r[actual]) !== null && num(r[plan]) !== null);
    const A = sum(both.map(r => num(r[actual])!)), P = sum(both.map(r => num(r[plan])!));
    if (both.length && P !== 0) {
      const pct = r1(flows ? (A / P) * 100 : (num(both[both.length - 1][actual])! / num(both[both.length - 1][plan])!) * 100);
      attainment = { name: `${actual} vs ${plan}`, actual: A, plan: P, pct };
      const fullPlan = sum(rows.map(r => num(r[plan]) ?? 0));
      out.kpi = [
        { name: "Plan consumed", value: fullPlan ? r1((A / fullPlan) * 100) : 0, target: fullPlan ? r1((sum(both.map(r => num(r[plan])!)) / fullPlan) * 100) : 100 },
        { name: "Attainment", value: pct, target: 100 },
        ...(prior ? [{ name: `vs ${prior}`, value: r1((A / (sum(both.map(r => num(r[prior]) ?? 0)) || A)) * 100), target: 100 }] : []),
      ];
      derived.add("kpi");
    }
  }

  out.live = Object.fromEntries([...derived].map(k => [k, true]));
  out.unit = "";
  return { data: out, derived, attainment };
}

/** A gallery type can draw this card if every dataset it reads was derived from it. */
export const adaptable = (id: string, a: Adapted) => !!NEEDS[id] && NEEDS[id].every(k => a.derived.has(k));
