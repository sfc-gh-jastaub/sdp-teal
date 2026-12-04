// Chart Gallery data layer: one GalleryData object feeds all registry builders.
// Seeded demo generators (stable across renders) are labelled from the industry config;
// liveFromCube() overlays the finance-natural datasets with the Snowflake report cube
// (/api/reports/cube — the same source as P&L Summary), so those charts show real plan data.
import { CONFIG } from "@/lib/industry-config-data";

export type DatasetKey = "monthly" | "variance" | "pnl" | "hierarchy" | "matrix" | "flow" | "daily" | "dist" | "points" | "ohlc" | "network" | "kpi" | "rank";

export interface GalleryData {
  live: Partial<Record<DatasetKey, boolean>>;
  unit: string;
  months: string[];
  /** Revenue by primary dimension × month (latest estimate) */
  monthly: { name: string; values: number[] }[];
  /** Plan vs actual / LE per primary member */
  variance: { name: string; actual: number; plan: number; py: number }[];
  /** P&L walk: start → deltas → total */
  pnl: { label: string; value: number; total?: boolean }[];
  /** Primary → secondary revenue tree */
  hierarchy: { name: string; children: { name: string; value: number }[] }[];
  /** Variance % heatmap: primary × month */
  matrix: { x: string[]; y: string[]; v: [number, number, number][] };
  flow: { nodes: { name: string }[]; links: { source: string; target: string; value: number }[] };
  daily: [string, number][];
  dist: { name: string; values: number[] }[];
  points: { name: string; x: number; y: number; size: number; group: string }[];
  ohlc: { date: string; o: number; c: number; l: number; h: number }[];
  network: { nodes: { name: string; value: number; category: number }[]; links: { source: string; target: string; value: number }[]; categories: string[] };
  kpi: { name: string; value: number; target: number }[];
  rank: { name: string; ranks: number[] }[];
}

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** mulberry32 — deterministic RNG so demo charts are identical on every render */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = (r: () => number) => { const u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const r1 = (v: number) => Math.round(v * 10) / 10;
const short = (s: string) => s.replace(/\s*\([^)]*\)/g, "").replace(/^(The )?\S+ /, m => (CONFIG as any).company?.short && m.trim() === (CONFIG as any).company.short ? "" : m).trim();

const PRIMARY: string[] = ((CONFIG as any).dimensions?.primary?.values || ["North", "South", "East", "West", "Central", "International"]).map(short);
const SECONDARY: string[] = ((CONFIG as any).dimensions?.secondary?.values || ["Product A", "Product B", "Product C", "Product D"]).map(short);
const COA_IS: { id: string; label: string }[] = (CONFIG as any).coa?.is || [];
const coa = (id: string, fb: string) => (COA_IS.find(a => a.id === id)?.label || fb).replace(/\s*\([^)]*\)\s*$/, "");
const CUR: string = (CONFIG as any).currency?.code || "USD";

export function demoData(): GalleryData {
  const r = rng(2026);
  const scale = Math.max(1, ((CONFIG as any).financials?.buRevenues ? Object.values((CONFIG as any).financials.buRevenues as Record<string, number>).reduce((s, v) => s + v, 0) : 1.2e10) / 1e9 / 12 / PRIMARY.length);
  const seas = [0.96, 0.94, 0.99, 1.0, 1.02, 1.04, 1.05, 1.03, 1.0, 0.99, 0.98, 1.0];
  const monthly = PRIMARY.map((name, i) => {
    const base = scale * (1.6 - i * 0.18);
    return { name, values: seas.map(s => r1(base * s * (1 + gauss(r) * 0.025))) };
  });
  const variance = monthly.map(m => {
    const actual = r1(m.values.reduce((s, v) => s + v, 0));
    return { name: m.name, actual, plan: r1(actual * (1 + (r() - 0.35) * 0.08)), py: r1(actual * (0.93 + r() * 0.06)) };
  });
  const rev = variance.reduce((s, v) => s + v.actual, 0);
  const pnl = [
    { label: coa("rev", "Revenue"), value: r1(rev), total: true },
    { label: coa("cogs", "Cost of sales"), value: r1(-rev * 0.5) },
    { label: "OpEx", value: r1(-rev * 0.063) },
    { label: "D&A", value: r1(-rev * 0.052) },
    { label: "Finance", value: r1(-rev * 0.011) },
    { label: "Tax", value: r1(-rev * 0.17) },
    { label: coa("ni", "Net income"), value: r1(rev * (1 - 0.5 - 0.063 - 0.052 - 0.011 - 0.17)), total: true },
  ];
  const hierarchy = PRIMARY.map((name, i) => ({
    name, children: SECONDARY.slice(0, 3 + (i % 3)).map((c, j) => ({ name: c, value: r1(variance[i].actual * (0.5 / (j + 1)) * (0.8 + r() * 0.4)) })),
  }));
  const matrix = { x: MONTHS, y: PRIMARY, v: [] as [number, number, number][] };
  PRIMARY.forEach((_, yi) => MONTHS.forEach((_, xi) => matrix.v.push([xi, yi, r1(gauss(r) * 3.2)])));
  const flow = flowFromPnl(variance.map(v => ({ name: v.name, value: v.actual })), rev);
  const daily: [string, number][] = [];
  const d0 = Date.UTC(2026, 0, 1);
  for (let i = 0; i < 365; i++) { const d = new Date(d0 + i * 864e5); const dow = d.getUTCDay(); daily.push([d.toISOString().slice(0, 10), dow === 0 || dow === 6 ? Math.round(r() * 3) : Math.round(4 + r() * 18)]); }
  const dist = SECONDARY.slice(0, 5).map((name, i) => ({ name, values: Array.from({ length: 120 }, () => r1(60 + i * 6 + gauss(r) * (8 + i * 1.5))) }));
  const groups = SECONDARY.slice(0, 4);
  const points = Array.from({ length: 48 }, (_, i) => { const x = r1(5 + r() * 45); return { name: `${groups[i % 4]} ${Math.floor(i / 4) + 1}`, x, y: r1(8 + x * 0.55 + gauss(r) * 5), size: Math.round(5 + r() * 40), group: groups[i % 4] }; });
  const ohlc: GalleryData["ohlc"] = []; let px = 74;
  for (let i = 0; i < 60; i++) { const o = px; const c = r1(o + gauss(r) * 1.6); const h = r1(Math.max(o, c) + r() * 1.4); const l = r1(Math.min(o, c) - r() * 1.4); ohlc.push({ date: new Date(Date.UTC(2026, 6, 1) + i * 864e5).toISOString().slice(5, 10), o: r1(o), c, l, h }); px = c; }
  const categories = ["Group", PRIMARY.length ? (CONFIG as any).dimensions?.primary?.label || "Entity" : "Entity", "Partner"];
  const nodes = [{ name: (CONFIG as any).company?.short || "Group", value: 100, category: 0 }, ...PRIMARY.map((n, i) => ({ name: n, value: 40 - i * 4, category: 1 })), ...["JV Alpha", "JV Beta", "JV Gamma", "JV Delta"].map((n, i) => ({ name: n, value: 18 - i * 3, category: 2 }))];
  const links = [...PRIMARY.map(n => ({ source: nodes[0].name, target: n, value: 100 })), ...["JV Alpha", "JV Beta", "JV Gamma", "JV Delta"].map((n, i) => ({ source: PRIMARY[i % PRIMARY.length], target: n, value: 30 + i * 10 }))];
  const kpi = [{ name: "EBITDA margin", value: 43.4, target: 43.6 }, { name: "Plan attainment", value: 96.4, target: 100 }, { name: "Cash conversion", value: 88, target: 90 }, { name: "Forecast accuracy", value: 97.1, target: 95 }];
  const rank = PRIMARY.map((name) => ({ name, ranks: [] as number[] }));
  for (let q = 0; q < 6; q++) { const order = PRIMARY.map((_, i) => ({ i, s: variance[i].actual * (0.9 + r() * 0.25) })).sort((a, b) => b.s - a.s); order.forEach((o, k) => rank[o.i].ranks.push(k + 1)); }
  return { live: {}, unit: `${CUR} B`, months: MONTHS, monthly, variance, pnl, hierarchy, matrix, flow, daily, dist, points, ohlc, network: { nodes, links, categories }, kpi, rank };
}

function flowFromPnl(rev: { name: string; value: number }[], total: number, cogs = 0.5, opex = 0.063, da = 0.052, tax = 0.17): GalleryData["flow"] {
  const R = coa("rev", "Revenue"), GP = coa("gp", "Gross profit"), EB = "EBIT";
  const links = [
    ...rev.map(v => ({ source: v.name, target: R, value: r1(v.value) })),
    { source: R, target: coa("cogs", "Cost of sales"), value: r1(total * cogs) },
    { source: R, target: GP, value: r1(total * (1 - cogs)) },
    { source: GP, target: "OpEx", value: r1(total * opex) },
    { source: GP, target: "D&A", value: r1(total * da) },
    { source: GP, target: EB, value: r1(total * (1 - cogs - opex - da)) },
    { source: EB, target: "Tax & finance", value: r1(total * tax) },
    { source: EB, target: coa("ni", "Net income"), value: r1(total * (1 - cogs - opex - da - tax)) },
  ].filter(l => l.value > 0);
  const names = [...new Set(links.flatMap(l => [l.source, l.target]))];
  return { nodes: names.map(name => ({ name })), links };
}

// ─── Live overlay from the Snowflake report cube ────────────────────────────
type Raw = { meta: { lastActualMonth: number; entities: string[]; categories: string[]; accounts: { code: string }[] }; facts: number[][] };

/** Facts: [acct, ent, cat, month, AC, BU, FC, PY, CX] — contribution-signed (income +, cost −). */
export function liveFromCube(raw: Raw | null, base: GalleryData): GalleryData {
  if (!raw?.facts?.length) return base;
  const { meta, facts } = raw, last = meta.lastActualMonth;
  const code = (i: number) => meta.accounts[i]?.code || "";
  const le = (f: number[]) => (f[3] <= last ? f[4] : f[6]);
  const E = meta.entities.length, C = meta.categories.length;
  const revM = Array.from({ length: E }, () => Array(12).fill(0));
  const revEC = Array.from({ length: E }, () => Array(C).fill(0));
  const ebit = Array.from({ length: E }, () => ({ le: 0, bu: 0, py: 0 }));
  const ebitM = Array.from({ length: E }, () => Array.from({ length: 12 }, () => ({ le: 0, bu: 0 })));
  const lines: Record<string, number> = {};
  for (const f of facts) {
    const c = code(f[0]); if (!c || /^(bs|cf)/.test(c)) continue;
    const isRev = c === "rev-gross" || c === "rev-ded";
    const isEbit = !(c.startsWith("nonop") || c === "tax");
    if (isRev) { revM[f[1]][f[3] - 1] += le(f); revEC[f[1]][f[2]] += le(f); }
    if (isEbit) { ebit[f[1]].le += le(f); ebit[f[1]].bu += f[5]; ebit[f[1]].py += f[7]; ebitM[f[1]][f[3] - 1].le += le(f); ebitM[f[1]][f[3] - 1].bu += f[5]; }
    const g = isRev ? "rev" : c.startsWith("cogs") ? "cogs" : c.startsWith("opex") ? "opex" : c === "da" || c.startsWith("da-") ? "da" : c.startsWith("nonop") ? "fin" : c === "tax" ? "tax" : "other";
    lines[g] = (lines[g] || 0) + le(f);
  }
  const B = 1e9, names = meta.entities.map(short);
  const out: GalleryData = { ...base, live: { ...base.live } };
  out.monthly = names.map((name, i) => ({ name, values: revM[i].map(v => r1(v / B)) }));
  out.variance = names.map((name, i) => ({ name, actual: r1(ebit[i].le / B), plan: r1(ebit[i].bu / B), py: r1(ebit[i].py / B) }));
  out.hierarchy = names.map((name, i) => ({ name, children: meta.categories.map((c, j) => ({ name: short(c), value: r1(revEC[i][j] / B) })).filter(x => x.value > 0) }));
  out.matrix = { x: MONTHS, y: names, v: names.flatMap((_, yi) => MONTHS.map((_, xi) => { const m = ebitM[yi][xi]; return [xi, yi, m.bu ? r1((m.le - m.bu) / Math.abs(m.bu) * 100) : 0] as [number, number, number]; })) };
  const rev = lines.rev || 0;
  const neg = (k: string) => r1((lines[k] || 0) / B);
  const ni = rev + (lines.cogs || 0) + (lines.opex || 0) + (lines.da || 0) + (lines.fin || 0) + (lines.tax || 0) + (lines.other || 0);
  out.pnl = [
    { label: coa("rev", "Revenue"), value: r1(rev / B), total: true },
    { label: coa("cogs", "Cost of sales"), value: neg("cogs") },
    { label: "OpEx", value: neg("opex") },
    { label: "D&A", value: neg("da") },
    { label: "Finance", value: neg("fin") },
    { label: "Tax", value: neg("tax") },
    { label: coa("ni", "Net income"), value: r1(ni / B), total: true },
  ];
  if (rev > 0) out.flow = flowFromPnl(out.variance.map((v, i) => ({ name: v.name, value: revM[i].reduce((s, x) => s + x, 0) / B })), rev / B,
    -(lines.cogs || 0) / rev, -(lines.opex || 0) / rev, -(lines.da || 0) / rev, -((lines.tax || 0) + (lines.fin || 0)) / rev);
  out.live = { ...out.live, monthly: true, variance: true, hierarchy: true, matrix: true, pnl: true, flow: rev > 0 };
  return out;
}

/** Overlay the datasets served by /api/charts/extended (daily postings, commodity OHLC, ownership network). */
export function liveExtended(raw: { daily?: [string, number][]; ohlc?: GalleryData["ohlc"]; network?: { source: string; target: string; value: number; type: string }[] } | null, base: GalleryData): GalleryData {
  if (!raw) return base;
  const out: GalleryData = { ...base, live: { ...base.live } };
  if (raw.daily?.length) { out.daily = raw.daily; out.live.daily = true; }
  if (raw.ohlc?.length) { out.ohlc = raw.ohlc; out.live.ohlc = true; }
  if (raw.network?.length) {
    const cats = ["Group", "Entity", "Partner"];
    const names = [...new Set(raw.network.flatMap(l => [l.source, l.target]))];
    const typeOf = (n: string) => n === raw.network![0].source ? 0 : raw.network!.find(l => l.target === n)?.type === "Partner" ? 2 : 1;
    out.network = {
      categories: cats,
      nodes: names.map(n => ({ name: short(n), value: typeOf(n) === 0 ? 100 : raw.network!.filter(l => l.target === n).reduce((s, l) => s + l.value, 0) / 2 + 10, category: typeOf(n) })),
      links: raw.network.map(l => ({ source: short(l.source), target: short(l.target), value: l.value })),
    };
    out.live.network = true;
  }
  return out;
}
