"use client";
// Chart registry — single source of truth for the Chart Gallery and the chart picker.
// 84 chart types in 12 families. Each def builds an ECharts option (or a custom SVG node)
// from GalleryData; `live` names the dataset that is overlaid from the Snowflake report cube.
import type { ReactNode } from "react";
import type { ChartTheme } from "@/components/charts/echart";
import type { GalleryData, DatasetKey } from "@/lib/chart-gallery-data";
import { rng } from "@/lib/chart-gallery-data";
import { seriesOption, SeriesInput, SeriesType, GRID, cat, val, axisStyle, isSeriesType } from "@/lib/chart-series-option";
import { BulletChart, KpiSparkTiles, Marimekko, Waffle, ConvexTreemap, CirclePack, Icicle, LiquidGauge } from "@/components/charts/custom-visuals";

export type Family = "Comparison" | "Trend" | "Part-to-whole" | "Finance / IBCS" | "Distribution" | "Correlation" | "Flow" | "Hierarchy" | "Matrix & time grid" | "Uncertainty & trade-off" | "KPI & gauges" | "Markets & network";
export const FAMILIES: Family[] = ["Finance / IBCS", "Comparison", "Trend", "Part-to-whole", "Distribution", "Correlation", "Flow", "Hierarchy", "Matrix & time grid", "Uncertainty & trade-off", "KPI & gauges", "Markets & network"];
export type DataShape = "series" | "hierarchy" | "flow" | "matrix" | "distribution" | "ohlc" | "points" | "kpi";
export type Built = { option: any } | { node: ReactNode };

export interface ChartDef {
  id: string; label: string; family: Family; shape: DataShape; use: string;
  /** Dataset overlaid from Snowflake when available */
  live?: DatasetKey;
  /** Selectable in the chart picker on report pages (series-shaped) */
  picker?: boolean;
  build: (d: GalleryData, t: ChartTheme, h: number) => Built;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
const monthly = (d: GalleryData, k = 4): SeriesInput => ({ x: d.months, series: d.monthly.slice(0, k) });
const byEntity = (d: GalleryData): SeriesInput => ({ x: d.variance.map(v => v.name), series: [{ name: "LE", values: d.variance.map(v => v.actual) }, { name: "Budget", values: d.variance.map(v => v.plan) }, { name: "Prior year", values: d.variance.map(v => v.py) }] });
const totals = (d: GalleryData): SeriesInput => ({ x: d.monthly.map(m => m.name), series: [{ name: "Revenue", values: d.monthly.map(m => r1(sum(m.values))) }] });
const quarterly = (d: GalleryData): SeriesInput => ({ x: ["Q1", "Q2", "Q3", "Q4"], series: d.monthly.slice(0, 4).map(m => ({ name: m.name, values: [0, 1, 2, 3].map(q => r1(sum(m.values.slice(q * 3, q * 3 + 3)))) })) });
const S = (type: SeriesType, input: (d: GalleryData) => SeriesInput) => (d: GalleryData, t: ChartTheme) => ({ option: seriesOption(type, input(d), t) });
const tip = { tooltip: { trigger: "axis" } };

// ─── Statistics helpers ─────────────────────────────────────────────────────
const quant = (s: number[], q: number) => { const a = [...s].sort((x, y) => x - y), p = (a.length - 1) * q, b = Math.floor(p); return a[b] + (a[Math.min(b + 1, a.length - 1)] - a[b]) * (p - b); };
const mean = (a: number[]) => sum(a) / (a.length || 1);
const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))); };
function kde(values: number[], lo: number, hi: number, steps = 40): [number, number][] {
  const bw = 1.06 * sd(values) * values.length ** -0.2 || 1;
  return Array.from({ length: steps + 1 }, (_, i) => { const x = lo + (hi - lo) * i / steps; return [r1(x), mean(values.map(v => Math.exp(-0.5 * ((x - v) / bw) ** 2))) / (bw * Math.sqrt(2 * Math.PI))]; });
}
function bins(values: number[], k = 14) {
  const lo = Math.min(...values), hi = Math.max(...values), w = (hi - lo) / k || 1;
  const c = Array(k).fill(0); values.forEach(v => c[Math.min(k - 1, Math.floor((v - lo) / w))]++);
  return c.map((n, i) => ({ label: r1(lo + w * (i + 0.5)).toString(), n }));
}
const corr = (a: number[], b: number[]) => { const ma = mean(a), mb = mean(b); const num = sum(a.map((v, i) => (v - ma) * (b[i] - mb))); const den = Math.sqrt(sum(a.map(v => (v - ma) ** 2)) * sum(b.map(v => (v - mb) ** 2))); return den ? num / den : 0; };

// ─── Finance builders ───────────────────────────────────────────────────────
function waterfall(steps: { label: string; value: number; total?: boolean }[], t: ChartTheme) {
  let run = 0; const base: number[] = [], up: (number | string)[] = [], down: (number | string)[] = [], tot: (number | string)[] = [];
  steps.forEach(s => {
    if (s.total) { run = s.value; base.push(0); tot.push(s.value); up.push("-"); down.push("-"); return; }
    const start = run; run = r1(run + s.value);
    base.push(Math.min(start, run)); tot.push("-");
    if (s.value >= 0) { up.push(r1(s.value)); down.push("-"); } else { down.push(r1(-s.value)); up.push("-"); }
  });
  const lbl = { show: true, position: "top", fontSize: 8, color: t.muted };
  return {
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, formatter: (p: any[]) => { const i = p[0].dataIndex; return `${steps[i].label}: ${steps[i].value}`; } },
    grid: GRID, xAxis: cat(t, steps.map(s => s.label), { axisLabel: { color: t.muted, fontSize: 8, interval: 0, rotate: steps.length > 7 ? 30 : 0 } }), yAxis: val(t),
    series: [
      { type: "bar", stack: "w", data: base, itemStyle: { color: "transparent" }, emphasis: { disabled: true }, tooltip: { show: false } },
      { type: "bar", stack: "w", name: "Total", data: tot, itemStyle: { color: t.palette[0] }, label: lbl, barMaxWidth: 34 },
      { type: "bar", stack: "w", name: "Increase", data: up, itemStyle: { color: t.pos }, label: lbl },
      { type: "bar", stack: "w", name: "Decrease", data: down, itemStyle: { color: t.neg }, label: { ...lbl, formatter: (p: any) => `−${p.value}` } },
    ],
  };
}

function ibcsVariance(d: GalleryData, t: ChartTheme) {
  const names = d.variance.map(v => v.name), delta = d.variance.map(v => r1(v.actual - v.plan));
  const pct = d.variance.map(v => v.plan ? r1((v.actual - v.plan) / Math.abs(v.plan) * 100) : 0);
  const yc = (gi: number) => ({ ...cat(t, names, { inverse: true, axisLabel: { show: gi === 0, color: t.muted, fontSize: 9 } }), gridIndex: gi });
  return {
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" } }, legend: { show: true, data: ["LE", "Budget"] },
    grid: [{ left: 8, width: "38%", top: 28, bottom: 8, containLabel: true }, { left: "52%", width: "21%", top: 28, bottom: 8, containLabel: false }, { left: "77%", width: "21%", top: 28, bottom: 8, containLabel: false }],
    xAxis: [{ ...val(t), gridIndex: 0 }, { ...val(t, { name: "ΔBU", nameLocation: "middle", nameGap: 2, nameTextStyle: { color: t.muted, fontSize: 9 }, axisLabel: { show: false }, splitLine: { show: false } }), gridIndex: 1 }, { ...val(t, { name: "ΔBU %", nameLocation: "middle", nameGap: 2, nameTextStyle: { color: t.muted, fontSize: 9 }, axisLabel: { show: false }, splitLine: { show: false } }), gridIndex: 2 }],
    yAxis: [yc(0), yc(1), yc(2)],
    series: [
      { type: "bar", name: "Budget", data: d.variance.map(v => v.plan), xAxisIndex: 0, yAxisIndex: 0, barWidth: "62%", itemStyle: { color: "transparent", borderColor: t.text, borderWidth: 1 } },
      { type: "bar", name: "LE", data: d.variance.map(v => v.actual), xAxisIndex: 0, yAxisIndex: 0, barWidth: "40%", barGap: "-82%", itemStyle: { color: t.dark ? "#CBD5E1" : "#404040" } },
      { type: "bar", name: "ΔBU", data: delta.map(v => ({ value: v, itemStyle: { color: v >= 0 ? t.pos : t.neg } })), xAxisIndex: 1, yAxisIndex: 1, barWidth: "50%", label: { show: true, position: "right", fontSize: 8, color: t.muted, formatter: (p: any) => (p.value > 0 ? "+" : "") + p.value } },
      { type: "scatter", name: "ΔBU %", data: pct.map(v => ({ value: v, itemStyle: { color: v >= 0 ? t.pos : t.neg } })), xAxisIndex: 2, yAxisIndex: 2, symbol: "rect", symbolSize: [6, 6], label: { show: true, position: "right", fontSize: 8, color: t.muted, formatter: (p: any) => (p.value > 0 ? "+" : "") + p.value + "%" },
        markLine: { symbol: "none", silent: true, lineStyle: { color: t.text }, data: [{ xAxis: 0 }], label: { show: false } } },
      { type: "bar", data: pct.map(v => ({ value: v, itemStyle: { color: v >= 0 ? t.pos : t.neg } })), xAxisIndex: 2, yAxisIndex: 2, barWidth: 2, tooltip: { show: false } },
    ],
  };
}

// ─── Registry ───────────────────────────────────────────────────────────────
export const CHARTS: ChartDef[] = [
  // Finance / IBCS (10)
  { id: "waterfall", label: "P&L Waterfall", family: "Finance / IBCS", shape: "series", live: "pnl", use: "Revenue to net income walk with subtotals", build: (d, t) => ({ option: waterfall(d.pnl, t) }) },
  { id: "variance-bridge", label: "Variance Bridge", family: "Finance / IBCS", shape: "series", live: "variance", use: "EBIT prior year → LE, contribution by entity", build: (d, t) => {
    const py = r1(sum(d.variance.map(v => v.py))), le = r1(sum(d.variance.map(v => v.actual)));
    return { option: waterfall([{ label: "Prior year", value: py, total: true }, ...d.variance.map(v => ({ label: v.name, value: r1(v.actual - v.py) })), { label: "LE", value: le, total: true }], t) };
  } },
  { id: "ibcs-variance", label: "IBCS Variance Chart", family: "Finance / IBCS", shape: "series", live: "variance", use: "EBIT LE vs budget with absolute and % variance (IBCS notation)", build: (d, t) => ({ option: ibcsVariance(d, t) }) },
  { id: "bullet", label: "Bullet Chart", family: "Finance / IBCS", shape: "kpi", use: "KPI actual vs target with qualitative bands", build: (d, t, h) => ({ node: <BulletChart d={d} t={t} h={h} /> }) },
  { id: "overlap-columns", label: "Actual vs Plan Overlap", family: "Finance / IBCS", shape: "series", live: "variance", picker: true, use: "EBIT LE (solid) inside budget (outline) by entity", build: S("overlap-columns", byEntity) },
  { id: "combo-dual-axis", label: "Combo (Dual Axis)", family: "Finance / IBCS", shape: "series", live: "monthly", picker: true, use: "Revenue bars with margin-style line on a second axis", build: S("combo-dual-axis", d => monthly(d, 2)) },
  { id: "cumulative-ytd", label: "Cumulative YTD vs Plan", family: "Finance / IBCS", shape: "series", live: "monthly", picker: true, use: "Cumulative revenue against plan run-rate", build: S("cumulative-ytd", d => monthly(d, 1)) },
  { id: "budget-burn", label: "Budget Burn-down", family: "Finance / IBCS", shape: "series", live: "monthly", use: "Remaining annual budget vs straight-line burn", build: (d, t) => {
    const spend = d.months.map((_, i) => sum(d.monthly.map(m => m.values[i])) * 0.063), budget = r1(sum(spend) * 1.04);
    let left = budget; const rem = spend.map(v => (left = r1(left - v)));
    return { option: { ...tip, legend: { show: true }, grid: GRID, xAxis: cat(t, d.months), yAxis: val(t), series: [
      { type: "line", name: "Remaining budget", data: rem, areaStyle: { opacity: 0.15 }, itemStyle: { color: t.palette[0] }, symbolSize: 5 },
      { type: "line", name: "Straight-line", data: d.months.map((_, i) => r1(budget * (1 - (i + 1) / 12))), symbol: "none", lineStyle: { type: "dashed", color: t.muted }, itemStyle: { color: t.muted } },
      { type: "bar", name: "Monthly OpEx", data: spend.map(r1), barMaxWidth: 10, itemStyle: { color: t.palette[4], opacity: 0.6 } }] } };
  } },
  { id: "margin-ladder", label: "Margin Ladder", family: "Finance / IBCS", shape: "series", live: "pnl", use: "Gross → EBITDA → EBIT → net margin step-down", build: (d, t) => {
    const p = d.pnl, rev = p[0]?.value || 1, gp = rev + (p[1]?.value || 0), ebitda = gp + (p[2]?.value || 0), ebit = ebitda + (p[3]?.value || 0), ni = p[p.length - 1]?.value || 0;
    const m = [["Gross margin", gp], ["EBITDA margin", ebitda], ["EBIT margin", ebit], ["Net margin", ni]].map(([k, v]) => [k as string, r1((v as number) / rev * 100)] as const);
    return { option: { tooltip: { trigger: "axis" }, grid: { ...GRID, right: 40 }, xAxis: val(t, { max: 100, axisLabel: { color: t.muted, fontSize: 9, formatter: "{value}%" } }), yAxis: cat(t, m.map(x => x[0]), { inverse: true }),
      series: [{ type: "bar", data: m.map((x, i) => ({ value: x[1], itemStyle: { color: t.palette[i] } })), barWidth: "55%", label: { show: true, position: "right", fontSize: 9, color: t.text, formatter: "{c}%" } }] } };
  } },
  { id: "kpi-spark", label: "KPI Tiles + Sparkline", family: "Finance / IBCS", shape: "kpi", live: "monthly", use: "Headline revenue per entity with trend and Δ vs budget", build: (d, t, h) => ({ node: <KpiSparkTiles d={d} t={t} h={h} /> }) },

  // Comparison (10)
  { id: "column", label: "Column", family: "Comparison", shape: "series", live: "monthly", picker: true, use: "Revenue by entity (FY latest estimate)", build: S("column", totals) },
  { id: "clustered-column", label: "Clustered Column", family: "Comparison", shape: "series", live: "variance", picker: true, use: "EBIT LE vs budget vs prior year by entity", build: S("clustered-column", byEntity) },
  { id: "bar", label: "Bar", family: "Comparison", shape: "series", live: "monthly", picker: true, use: "Ranked revenue by entity", build: S("bar", totals) },
  { id: "clustered-bar", label: "Clustered Bar", family: "Comparison", shape: "series", live: "variance", picker: true, use: "EBIT versions side by side, horizontal", build: S("clustered-bar", byEntity) },
  { id: "lollipop", label: "Lollipop", family: "Comparison", shape: "series", live: "monthly", picker: true, use: "Low-ink ranking of entity revenue", build: S("lollipop", totals) },
  { id: "dot-plot", label: "Dot Plot", family: "Comparison", shape: "series", live: "variance", picker: true, use: "LE, budget and prior year as dots per entity", build: S("dot-plot", byEntity) },
  { id: "dumbbell", label: "Dumbbell", family: "Comparison", shape: "series", live: "variance", picker: true, use: "Gap between budget and LE per entity", build: S("dumbbell", d => ({ ...byEntity(d), series: byEntity(d).series.slice(0, 2) })) },
  { id: "slope", label: "Slope Chart", family: "Comparison", shape: "series", live: "monthly", picker: true, use: "January vs December revenue per entity", build: S("slope", d => monthly(d, 6)) },
  { id: "pictorial-bar", label: "Pictorial Bar", family: "Comparison", shape: "series", live: "monthly", picker: true, use: "Infographic-style revenue by entity", build: S("pictorial-bar", totals) },
  { id: "polar-bar", label: "Polar Bar", family: "Comparison", shape: "series", live: "monthly", picker: true, use: "Seasonal revenue profile, stacked by entity", build: S("polar-bar", d => monthly(d, 3)) },

  // Trend (10)
  { id: "line", label: "Line", family: "Trend", shape: "series", live: "monthly", picker: true, use: "Monthly revenue by entity", build: S("line", monthly) },
  { id: "smooth-line", label: "Smooth Line", family: "Trend", shape: "series", live: "monthly", picker: true, use: "Smoothed revenue trend", build: S("smooth-line", monthly) },
  { id: "step-line", label: "Step Line", family: "Trend", shape: "series", live: "monthly", picker: true, use: "Price/tariff changes as discrete steps", build: S("step-line", d => monthly(d, 2)) },
  { id: "area", label: "Area", family: "Trend", shape: "series", live: "monthly", picker: true, use: "Revenue volume over time", build: S("area", d => monthly(d, 3)) },
  { id: "stacked-area", label: "Stacked Area", family: "Trend", shape: "series", live: "monthly", picker: true, use: "Group revenue built up by entity", build: S("stacked-area", d => monthly(d, 6)) },
  { id: "stacked-area-100", label: "100% Stacked Area", family: "Trend", shape: "series", live: "monthly", picker: true, use: "Entity revenue mix over time", build: S("stacked-area-100", d => monthly(d, 6)) },
  { id: "theme-river", label: "Stream / Theme River", family: "Trend", shape: "series", live: "monthly", picker: true, use: "Flowing revenue mix through the year", build: S("theme-river", d => monthly(d, 6)) },
  { id: "sparkline-grid", label: "Sparkline Grid", family: "Trend", shape: "series", live: "monthly", use: "Small multiples: one trend per entity", build: (d, t) => {
    const m = d.monthly.slice(0, 6), cols = 3, rows = Math.ceil(m.length / cols);
    return { option: { tooltip: { trigger: "axis" },
      title: m.map((s, i) => ({ text: s.name.slice(0, 20), left: `${(i % cols) * 33.3 + 1}%`, top: `${Math.floor(i / cols) * (100 / rows) + 1}%`, textStyle: { fontSize: 9, color: t.muted, fontWeight: 500 } })),
      grid: m.map((_, i) => ({ left: `${(i % cols) * 33.3 + 2}%`, width: "29%", top: `${Math.floor(i / cols) * (100 / rows) + 12}%`, height: `${100 / rows - 20}%` })),
      xAxis: m.map((_, i) => ({ type: "category", data: d.months, gridIndex: i, show: false })), yAxis: m.map((_, i) => ({ type: "value", gridIndex: i, show: false, scale: true })),
      series: m.map((s, i) => ({ type: "line", data: s.values, xAxisIndex: i, yAxisIndex: i, symbol: "none", lineStyle: { width: 1.6 }, areaStyle: { opacity: 0.1 }, itemStyle: { color: t.palette[i] }, markPoint: { symbol: "circle", symbolSize: 5, label: { show: false }, data: [{ type: "max" }] } })) } };
  } },
  { id: "bump", label: "Bump / Rank Chart", family: "Trend", shape: "series", picker: true, use: "Entity ranking by quarter", build: (d, t) => ({ option: seriesOption("bump", { x: ["Q1", "Q2", "Q3", "Q4", "Q5", "Q6"], series: d.rank.map(r => ({ name: r.name, values: r.ranks.map(k => d.rank.length - k + 1) })) }, t) }) },
  { id: "annotated-line", label: "Annotated Line", family: "Trend", shape: "series", live: "monthly", picker: true, use: "Peak, trough and average annotated", build: S("annotated-line", d => monthly(d, 1)) },

  // Part-to-whole (10)
  { id: "pie", label: "Pie", family: "Part-to-whole", shape: "series", live: "monthly", picker: true, use: "Revenue share by entity", build: S("pie", totals) },
  { id: "donut", label: "Donut", family: "Part-to-whole", shape: "series", live: "monthly", picker: true, use: "Revenue share by entity (donut)", build: S("donut", totals) },
  { id: "rose", label: "Nightingale Rose", family: "Part-to-whole", shape: "series", live: "monthly", picker: true, use: "Share encoded by radius", build: S("rose", totals) },
  { id: "half-donut", label: "Half Donut", family: "Part-to-whole", shape: "series", live: "monthly", picker: true, use: "Compact share header", build: S("half-donut", totals) },
  { id: "stacked-column", label: "Stacked Column", family: "Part-to-whole", shape: "series", live: "monthly", picker: true, use: "Quarterly revenue by entity", build: S("stacked-column", quarterly) },
  { id: "stacked-column-100", label: "100% Stacked Column", family: "Part-to-whole", shape: "series", live: "monthly", picker: true, use: "Quarterly entity mix", build: S("stacked-column-100", quarterly) },
  { id: "treemap", label: "Treemap", family: "Part-to-whole", shape: "hierarchy", live: "hierarchy", use: "Revenue by entity → category", build: (d, t) => ({ option: { tooltip: { formatter: (p: any) => `${p.treePathInfo.map((x: any) => x.name).filter(Boolean).join(" › ")}: ${r1(p.value)}` },
    series: [{ type: "treemap", data: d.hierarchy, roam: false, nodeClick: "zoomToNode", breadcrumb: { show: false }, top: 4, left: 4, right: 4, bottom: 4, label: { fontSize: 9 }, upperLabel: { show: true, height: 16, fontSize: 9, color: "#fff" },
      levels: [{ itemStyle: { borderColor: t.card, borderWidth: 2, gapWidth: 2 } }, { colorSaturation: [0.35, 0.6], itemStyle: { gapWidth: 1, borderColorSaturation: 0.7 } }] }] } }) },
  { id: "sunburst", label: "Sunburst", family: "Part-to-whole", shape: "hierarchy", live: "hierarchy", use: "Radial entity → category revenue hierarchy", build: (d, t) => ({ option: { tooltip: {}, series: [{ type: "sunburst", data: d.hierarchy, radius: ["12%", "92%"], itemStyle: { borderColor: t.card, borderWidth: 1.5 }, label: { fontSize: 8, minAngle: 12, rotate: "radial" }, levels: [{}, { r0: "12%", r: "50%" }, { r0: "50%", r: "92%", label: { align: "right" } }] }] } }) },
  { id: "marimekko", label: "Marimekko", family: "Part-to-whole", shape: "hierarchy", live: "hierarchy", use: "Entity size (width) × category mix (height)", build: (d, t, h) => ({ node: <Marimekko d={d} t={t} h={h} /> }) },
  { id: "waffle", label: "Waffle", family: "Part-to-whole", shape: "series", live: "variance", use: "EBIT share per entity in 100 squares", build: (d, t, h) => ({ node: <Waffle d={d} t={t} h={h} /> }) },

  // Distribution (8)
  { id: "histogram", label: "Histogram", family: "Distribution", shape: "distribution", use: "Distribution of item-level margin %", build: (d, t) => { const b = bins(d.dist[0].values); return { option: { tooltip: { trigger: "axis" }, grid: GRID, xAxis: cat(t, b.map(x => x.label)), yAxis: val(t), series: [{ type: "bar", data: b.map(x => x.n), barCategoryGap: "4%", itemStyle: { color: t.palette[0] } }] } }; } },
  { id: "boxplot", label: "Box Plot", family: "Distribution", shape: "distribution", use: "Margin dispersion by category", build: (d, t) => ({ option: { tooltip: { trigger: "item" }, grid: GRID, xAxis: cat(t, d.dist.map(x => x.name)), yAxis: val(t, { scale: true }),
    series: [{ type: "boxplot", data: d.dist.map(x => [Math.min(...x.values), quant(x.values, 0.25), quant(x.values, 0.5), quant(x.values, 0.75), Math.max(...x.values)].map(r1)), itemStyle: { color: t.palette[0] + "33", borderColor: t.palette[0] } }] } }) },
  { id: "violin", label: "Violin", family: "Distribution", shape: "distribution", use: "Full density shape of margins by category", build: (d, t) => {
    const all = d.dist.flatMap(x => x.values), lo = Math.min(...all), hi = Math.max(...all), dens = d.dist.map(x => kde(x.values, lo, hi)), maxD = Math.max(...dens.flat().map(p => p[1]));
    return { option: { tooltip: { show: false }, grid: GRID, xAxis: cat(t, d.dist.map(x => x.name)), yAxis: val(t, { min: Math.floor(lo), max: Math.ceil(hi) }),
      series: [{ type: "custom", data: d.dist.map((_, i) => [i]), renderItem: (_: any, api: any) => { const i = api.value(0), w = api.size([1, 0])[0] * 0.42, c = api.coord([i, lo]);
        const pts = [...dens[i].map(([y, v]) => [c[0] + (v / maxD) * w, api.coord([i, y])[1]]), ...[...dens[i]].reverse().map(([y, v]) => [c[0] - (v / maxD) * w, api.coord([i, y])[1]])];
        return { type: "polygon", shape: { points: pts }, style: { fill: t.palette[i % t.palette.length], opacity: 0.7, stroke: t.palette[i % t.palette.length] } }; } },
        { type: "scatter", data: d.dist.map((x, i) => [i, r1(quant(x.values, 0.5))]), symbolSize: 7, itemStyle: { color: "#fff", borderColor: t.text, borderWidth: 1.5 } }] } };
  } },
  { id: "ridgeline", label: "Ridgeline", family: "Distribution", shape: "distribution", use: "Overlapping margin distributions by category", build: (d, t) => {
    const all = d.dist.flatMap(x => x.values), lo = Math.min(...all), hi = Math.max(...all), dens = d.dist.map(x => kde(x.values, lo, hi, 50)), maxD = Math.max(...dens.flat().map(p => p[1]));
    return { option: { grid: { ...GRID, left: 90 }, xAxis: val(t, { min: Math.floor(lo), max: Math.ceil(hi) }), yAxis: { type: "value", min: 0, max: d.dist.length + 0.6, show: false },
      graphic: [], series: dens.map((dn, i) => ({ type: "custom", data: [[i]], z: d.dist.length - i, renderItem: (_: any, api: any) => {
        const pts = dn.map(([x, v]) => api.coord([x, i + (v / maxD) * 1.5])), b0 = api.coord([lo, i]), b1 = api.coord([hi, i]);
        return { type: "group", children: [{ type: "polygon", shape: { points: [b0, ...pts, b1] }, style: { fill: t.palette[i % t.palette.length], opacity: 0.75, stroke: t.card, lineWidth: 1 } },
          { type: "text", style: { text: d.dist[i].name.slice(0, 16), x: b0[0] - 6, y: b0[1] - 4, align: "right", fill: t.muted, fontSize: 9 } }] }; } })) } };
  } },
  { id: "beeswarm", label: "Beeswarm / Jitter", family: "Distribution", shape: "distribution", use: "Every observation visible, by category", build: (d, t) => { const r = rng(7);
    return { option: { tooltip: { trigger: "item" }, legend: { show: false }, grid: { ...GRID, left: 90 }, xAxis: val(t, { scale: true }), yAxis: { type: "value", min: -1, max: d.dist.length, interval: 1, ...axisStyle(t), splitLine: { show: false }, axisLabel: { color: t.muted, fontSize: 9, formatter: (v: number) => d.dist[v]?.name.slice(0, 16) ?? "" } },
      series: d.dist.map((x, i) => ({ type: "scatter", name: x.name, data: x.values.map(v => [v, i + (r() - 0.5) * 0.6]), symbolSize: 4, itemStyle: { color: t.palette[i % t.palette.length], opacity: 0.65 } })) } }; } },
  { id: "density", label: "Density Plot", family: "Distribution", shape: "distribution", use: "Smoothed distribution comparison", build: (d, t) => { const all = d.dist.flatMap(x => x.values), lo = Math.min(...all), hi = Math.max(...all);
    return { option: { ...tip, legend: { show: true }, grid: GRID, xAxis: val(t, { min: Math.floor(lo), max: Math.ceil(hi) }), yAxis: val(t, { axisLabel: { show: false } }),
      series: d.dist.slice(0, 4).map((x, i) => ({ type: "line", name: x.name, data: kde(x.values, lo, hi), smooth: true, symbol: "none", areaStyle: { opacity: 0.15 }, itemStyle: { color: t.palette[i] } })) } }; } },
  { id: "pareto", label: "Pareto", family: "Distribution", shape: "hierarchy", live: "hierarchy", use: "80/20 view: items ranked with cumulative share", build: (d, t) => {
    const items = d.hierarchy.flatMap(p => p.children.map(c => ({ name: `${c.name}`.slice(0, 14), v: c.value }))).sort((a, b) => b.v - a.v).slice(0, 14), tot = sum(items.map(i => i.v)) || 1;
    let c = 0; const cum = items.map(i => r1((c += i.v) / tot * 100));
    return { option: { ...tip, grid: GRID, xAxis: cat(t, items.map(i => i.name), { axisLabel: { color: t.muted, fontSize: 8, rotate: 35, interval: 0 } }), yAxis: [val(t), val(t, { max: 100, splitLine: { show: false }, axisLabel: { color: t.muted, fontSize: 9, formatter: "{value}%" } })],
      series: [{ type: "bar", data: items.map(i => r1(i.v)), itemStyle: { color: t.palette[0] } }, { type: "line", data: cum, yAxisIndex: 1, symbolSize: 5, itemStyle: { color: t.palette[4] }, markLine: { symbol: "none", lineStyle: { type: "dashed", color: t.neg }, data: [{ yAxis: 80 }], label: { fontSize: 8, formatter: "80%" } } }] } };
  } },
  { id: "error-bars", label: "Error Bars", family: "Distribution", shape: "distribution", use: "Mean ± 1σ margin by category", build: (d, t) => {
    const st = d.dist.map(x => ({ m: r1(mean(x.values)), s: r1(sd(x.values)) }));
    return { option: { tooltip: { trigger: "axis" }, grid: GRID, xAxis: cat(t, d.dist.map(x => x.name)), yAxis: val(t, { scale: true }),
      series: [{ type: "bar", data: st.map(x => x.m), barWidth: "40%", itemStyle: { color: t.palette[0], opacity: 0.8 } },
        { type: "custom", data: st.map((x, i) => [i, x.m - x.s, x.m + x.s]), z: 3, renderItem: (_: any, api: any) => { const lo = api.coord([api.value(0), api.value(1)]), hi = api.coord([api.value(0), api.value(2)]), w = 6;
          return { type: "group", children: [{ type: "line", shape: { x1: lo[0], y1: lo[1], x2: hi[0], y2: hi[1] }, style: { stroke: t.text, lineWidth: 1.5 } }, { type: "line", shape: { x1: lo[0] - w, y1: lo[1], x2: lo[0] + w, y2: lo[1] }, style: { stroke: t.text, lineWidth: 1.5 } }, { type: "line", shape: { x1: hi[0] - w, y1: hi[1], x2: hi[0] + w, y2: hi[1] }, style: { stroke: t.text, lineWidth: 1.5 } }] }; } }] } };
  } },

  // Correlation (6)
  { id: "scatter", label: "Scatter", family: "Correlation", shape: "points", use: "Investment vs operating cash flow by item", build: (d, t) => ({ option: { tooltip: { trigger: "item", formatter: (p: any) => `${p.data[2]}: ${p.data[0]}, ${p.data[1]}` }, legend: { show: true }, grid: GRID, xAxis: val(t, { scale: true, name: "Capex", nameTextStyle: { color: t.muted, fontSize: 9 } }), yAxis: val(t, { scale: true, name: "OCF", nameTextStyle: { color: t.muted, fontSize: 9 } }),
    series: [...new Set(d.points.map(p => p.group))].map((g, i) => ({ type: "scatter", name: g, data: d.points.filter(p => p.group === g).map(p => [p.x, p.y, p.name]), symbolSize: 8, itemStyle: { color: t.palette[i], opacity: 0.8 } })) } }) },
  { id: "bubble", label: "Bubble", family: "Correlation", shape: "points", use: "Capex vs OCF, bubble = volume", build: (d, t) => ({ option: { tooltip: { trigger: "item", formatter: (p: any) => `${p.data[3]}: capex ${p.data[0]}, OCF ${p.data[1]}, vol ${p.data[2]}` }, legend: { show: true }, grid: GRID, xAxis: val(t, { scale: true }), yAxis: val(t, { scale: true }),
    series: [...new Set(d.points.map(p => p.group))].map((g, i) => ({ type: "scatter", name: g, data: d.points.filter(p => p.group === g).map(p => [p.x, p.y, p.size, p.name]), symbolSize: (v: number[]) => Math.sqrt(v[2]) * 3.2, itemStyle: { color: t.palette[i], opacity: 0.55, borderColor: t.palette[i] } })) } }) },
  { id: "regression", label: "Scatter + Regression", family: "Correlation", shape: "points", use: "Driver relationship with fitted trend and R²", build: (d, t) => {
    const xs = d.points.map(p => p.x), ys = d.points.map(p => p.y), mx = mean(xs), my = mean(ys), b = sum(xs.map((x, i) => (x - mx) * (ys[i] - my))) / (sum(xs.map(x => (x - mx) ** 2)) || 1), a = my - b * mx, r2 = corr(xs, ys) ** 2;
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    return { option: { tooltip: { trigger: "item" }, grid: GRID, xAxis: val(t, { scale: true }), yAxis: val(t, { scale: true }),
      title: { text: `y = ${b.toFixed(2)}x + ${a.toFixed(1)}   R² = ${r2.toFixed(2)}`, right: 10, top: 0, textStyle: { fontSize: 9, color: t.muted, fontWeight: 500 } },
      series: [{ type: "scatter", data: d.points.map(p => [p.x, p.y]), symbolSize: 7, itemStyle: { color: t.palette[0], opacity: 0.7 } }, { type: "line", data: [[x0, r1(a + b * x0)], [x1, r1(a + b * x1)]], symbol: "none", lineStyle: { color: t.neg, width: 2, type: "dashed" } }] } };
  } },
  { id: "scatter-matrix", label: "Scatter Matrix (SPLOM)", family: "Correlation", shape: "points", use: "Pairwise view of capex, OCF and volume", build: (d, t) => {
    const vars = [["Capex", d.points.map(p => p.x)], ["OCF", d.points.map(p => p.y)], ["Volume", d.points.map(p => p.size)]] as const, k = 3, cells: { i: number; j: number }[] = [];
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) cells.push({ i, j });
    return { option: { tooltip: { trigger: "item" },
      grid: cells.map(c => ({ left: `${c.j * 32 + 6}%`, top: `${c.i * 31 + 6}%`, width: "28%", height: "26%" })),
      xAxis: cells.map((c, g) => ({ type: "value", gridIndex: g, scale: true, ...axisStyle(t), axisLabel: { show: c.i === k - 1, color: t.muted, fontSize: 8 }, name: c.i === k - 1 ? vars[c.j][0] : "", nameLocation: "middle", nameGap: 18, nameTextStyle: { color: t.muted, fontSize: 9 } })),
      yAxis: cells.map((c, g) => ({ type: "value", gridIndex: g, scale: true, ...axisStyle(t), axisLabel: { show: c.j === 0, color: t.muted, fontSize: 8 }, name: c.j === 0 ? vars[c.i][0] : "", nameLocation: "middle", nameGap: 26, nameTextStyle: { color: t.muted, fontSize: 9 } })),
      series: cells.map((c, g) => c.i === c.j
        ? { type: "bar", xAxisIndex: g, yAxisIndex: g, data: bins([...vars[c.i][1]], 8).map((b, bi) => [Number(b.label), b.n, bi]), barWidth: "70%", itemStyle: { color: t.palette[4] } }
        : { type: "scatter", xAxisIndex: g, yAxisIndex: g, data: vars[c.j][1].map((x, n) => [x, vars[c.i][1][n]]), symbolSize: 4, itemStyle: { color: t.palette[0], opacity: 0.6 } }) } };
  } },
  { id: "quadrant", label: "Quadrant (2×2)", family: "Correlation", shape: "points", use: "Portfolio matrix: invest / harvest / fix / exit", build: (d, t) => {
    const mx = r1(mean(d.points.map(p => p.x))), my = r1(mean(d.points.map(p => p.y)));
    const q = (x: string, y: string, label: string) => [{ xAxis: x === "lo" ? "min" : mx, yAxis: y === "lo" ? "min" : my, name: label }, { xAxis: x === "lo" ? mx : "max", yAxis: y === "lo" ? my : "max" }];
    return { option: { tooltip: { trigger: "item" }, grid: GRID, xAxis: val(t, { scale: true }), yAxis: val(t, { scale: true }),
      series: [{ type: "scatter", data: d.points.map(p => [p.x, p.y, p.name]), symbolSize: 8, itemStyle: { color: t.palette[0] },
        markLine: { symbol: "none", silent: true, lineStyle: { color: t.muted, type: "dashed" }, label: { show: false }, data: [{ xAxis: mx }, { yAxis: my }] },
        markArea: { silent: true, label: { fontSize: 9, color: t.muted, position: "insideTopLeft" }, data: [
          [{ ...q("hi", "hi", "Invest")[0], itemStyle: { color: t.pos, opacity: 0.07 } }, q("hi", "hi", "")[1]], [{ ...q("lo", "hi", "Harvest")[0], itemStyle: { color: t.palette[0], opacity: 0.06 } }, q("lo", "hi", "")[1]],
          [{ ...q("hi", "lo", "Fix")[0], itemStyle: { color: "#F59E0B", opacity: 0.07 } }, q("hi", "lo", "")[1]], [{ ...q("lo", "lo", "Exit")[0], itemStyle: { color: t.neg, opacity: 0.06 } }, q("lo", "lo", "")[1]]] } }] } };
  } },
  { id: "hexbin", label: "Binned Density Heatmap", family: "Correlation", shape: "points", use: "Concentration of 2,000 simulated price × volume outcomes", build: (d, t) => {
    const r = rng(11), K = 16, grid = Array.from({ length: K }, () => Array(K).fill(0));
    for (let n = 0; n < 2000; n++) { const u = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()), v = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); const x = Math.floor((u * 0.7 + 0.35 * v + 3) / 6 * K), y = Math.floor((v + 3) / 6 * K); if (x >= 0 && x < K && y >= 0 && y < K) grid[y][x]++; }
    const lab = Array.from({ length: K }, (_, i) => String(i + 1)), data = grid.flatMap((row, y) => row.map((c, x) => [x, y, c]));
    return { option: { tooltip: {}, grid: { ...GRID, bottom: 30 }, xAxis: cat(t, lab, { name: "Price bin", nameTextStyle: { color: t.muted, fontSize: 9 } }), yAxis: cat(t, lab, { name: "Volume bin", nameTextStyle: { color: t.muted, fontSize: 9 } }),
      visualMap: { min: 0, max: Math.max(...data.map(x => x[2])), show: false, inRange: { color: [t.dark ? "#0B2540" : "#F1F7FC", t.palette[0], "#0B3A66"] } }, series: [{ type: "heatmap", data, itemStyle: { borderColor: t.card, borderWidth: 0.5 } }] } };
  } },

  // Flow (6)
  { id: "sankey", label: "Sankey", family: "Flow", shape: "flow", live: "flow", use: "Revenue → costs → profit flow", build: (d, t) => ({ option: { tooltip: { trigger: "item" }, series: [{ type: "sankey", data: d.flow.nodes, links: d.flow.links, left: 4, right: 70, top: 6, bottom: 6, nodeGap: 6, emphasis: { focus: "adjacency" }, lineStyle: { color: "gradient", opacity: 0.35, curveness: 0.5 }, label: { fontSize: 8, color: t.text } }] } }) },
  { id: "chord", label: "Chord", family: "Flow", shape: "flow", use: "Intercompany flows between entities", build: (d, t) => { const r = rng(5), names = d.variance.map(v => v.name);
    const links = names.flatMap((a, i) => names.map((b, j) => ({ source: a, target: b, value: i !== j && r() > 0.35 ? Math.round(2 + r() * 20) : 0 }))).filter(l => l.value);
    const deg = names.map(n => sum(links.filter(l => l.source === n || l.target === n).map(l => l.value)));
    return { option: { tooltip: {}, series: [{ type: "graph", layout: "circular", circular: { rotateLabel: false }, data: names.map((name, i) => ({ name, symbolSize: 10 + deg[i] / 4, itemStyle: { color: t.palette[i] } })), links: links.map(l => ({ ...l, lineStyle: { width: l.value / 4, color: "source", curveness: 0.35, opacity: 0.45 } })), label: { show: true, position: "right", fontSize: 8, color: t.text }, top: 26, bottom: 26, left: 50, right: 50, emphasis: { focus: "adjacency" } }] } };
  } },
  { id: "alluvial", label: "Alluvial", family: "Flow", shape: "flow", live: "hierarchy", use: "Entity → category → contract status", build: (d, t) => {
    const l1 = d.hierarchy.flatMap(p => p.children.map(c => ({ source: p.name, target: `${c.name} `, value: c.value })));
    const assets = [...new Set(l1.map(l => l.target))];
    const l2 = assets.flatMap(a => { const v = sum(l1.filter(l => l.target === a).map(l => l.value)); return [{ source: a, target: "Contracted", value: r1(v * 0.62) }, { source: a, target: "Uncontracted", value: r1(v * 0.38) }]; });
    const links = [...l1, ...l2].filter(l => l.value > 0), nodes = [...new Set(links.flatMap(l => [l.source, l.target]))].map(name => ({ name }));
    return { option: { tooltip: { trigger: "item" }, series: [{ type: "sankey", data: nodes, links, nodeAlign: "justify", left: 4, right: 70, top: 6, bottom: 6, nodeWidth: 10, nodeGap: 4, lineStyle: { color: "source", opacity: 0.3, curveness: 0.5 }, label: { fontSize: 8, color: t.text } }] } };
  } },
  { id: "funnel", label: "Funnel", family: "Flow", shape: "series", picker: true, use: "Sales pipeline: leads → won", build: (d, t) => ({ option: seriesOption("funnel", { x: ["Leads", "Qualified", "Proposal", "Negotiation", "Committed", "Won"], series: [{ name: "Count", values: [100, 64, 38, 22, 12, 7] }] }, t) }) },
  { id: "flow-lines", label: "Flow Map (Lines)", family: "Flow", shape: "flow", use: "Shipments between sites, animated", build: (d, t) => {
    const hubs: [string, number, number][] = [["Site A", 10, 60], ["Plant B", 30, 20], ["Hub C", 55, 70], ["Warehouse D", 80, 30], ["Market E", 95, 80], ["Depot F", 60, 10]];
    const routes = [[0, 1], [0, 2], [1, 3], [2, 4], [2, 3], [3, 5], [1, 5], [4, 3]];
    return { option: { tooltip: { trigger: "item" }, grid: { left: 10, right: 10, top: 10, bottom: 10 }, xAxis: { type: "value", show: false, min: 0, max: 105 }, yAxis: { type: "value", show: false, min: 0, max: 90 },
      series: [{ type: "lines", coordinateSystem: "cartesian2d", polyline: false, data: routes.map(([a, b]) => ({ coords: [[hubs[a][1], hubs[a][2]], [hubs[b][1], hubs[b][2]]] })), lineStyle: { color: t.palette[0], width: 1.5, opacity: 0.5, curveness: 0.25 }, effect: { show: true, period: 4, trailLength: 0.4, symbolSize: 4, color: t.palette[4] } },
        { type: "effectScatter", data: hubs.map(h => [h[1], h[2], h[0]]), symbolSize: 9, rippleEffect: { scale: 2.6, brushType: "stroke" }, itemStyle: { color: t.palette[0] }, label: { show: true, formatter: (p: any) => p.data[2], position: "right", fontSize: 8, color: t.text } }] } };
  } },
  { id: "arc-diagram", label: "Arc Diagram", family: "Flow", shape: "flow", live: "network", use: "Shared-service dependencies between entities", build: (d, t) => { const r = rng(9), names = d.network.nodes.map(n => n.name), W = 100;
    const links = names.flatMap((a, i) => names.slice(i + 1).map(b => ({ source: a, target: b, value: r() > 0.62 ? Math.round(1 + r() * 8) : 0 }))).filter(l => l.value);
    return { option: { tooltip: {}, series: [{ type: "graph", layout: "none", data: [...names.map((name, i) => ({ name, x: (i / (names.length - 1)) * W, y: 60, symbolSize: 9, itemStyle: { color: t.palette[i % t.palette.length] } })),
        { name: "\u200b", x: 0, y: 0, symbolSize: 0, label: { show: false }, tooltip: { show: false } }, { name: "\u200b\u200b", x: W, y: 62, symbolSize: 0, label: { show: false }, tooltip: { show: false } }],
      links: links.map(l => ({ ...l, lineStyle: { width: l.value / 2, curveness: 0.8, opacity: 0.5, color: "source" } })), label: { show: true, position: "bottom", rotate: 40, fontSize: 8, color: t.muted, align: "right" }, top: 10, bottom: 60, left: 30, right: 30, emphasis: { focus: "adjacency" } }] } };
  } },

  // Hierarchy (6)
  { id: "tree", label: "Tree", family: "Hierarchy", shape: "hierarchy", live: "hierarchy", use: "Entity → category structure with values", build: (d, t) => ({ option: { tooltip: {}, series: [{ type: "tree", data: [{ name: "Group", children: d.hierarchy.map(p => ({ ...p, collapsed: false })) }], top: 6, bottom: 6, left: 40, right: 110, symbolSize: 6, initialTreeDepth: 2, label: { fontSize: 8, color: t.text, position: "left" }, leaves: { label: { position: "right" } }, lineStyle: { color: t.border, width: 1.2 }, itemStyle: { color: t.palette[0] } }] } }) },
  { id: "radial-tree", label: "Radial Tree", family: "Hierarchy", shape: "hierarchy", live: "hierarchy", use: "Compact radial view of the entity hierarchy", build: (d, t) => ({ option: { tooltip: {}, series: [{ type: "tree", layout: "radial", data: [{ name: "Group", children: d.hierarchy }], symbolSize: 6, initialTreeDepth: 2, top: "14%", bottom: "14%", label: { fontSize: 8, color: t.text }, leaves: { label: { show: false } }, lineStyle: { color: t.border }, itemStyle: { color: t.palette[0] } }] } }) },
  { id: "icicle", label: "Icicle / Partition", family: "Hierarchy", shape: "hierarchy", live: "hierarchy", use: "Linear partition of revenue hierarchy", build: (d, t, h) => ({ node: <Icicle d={d} t={t} h={h} /> }) },
  { id: "circle-pack", label: "Circle Packing", family: "Hierarchy", shape: "hierarchy", live: "hierarchy", use: "Nested circles sized by revenue", build: (d, t, h) => ({ node: <CirclePack d={d} t={t} h={h} /> }) },
  { id: "org-chart", label: "Org Chart", family: "Hierarchy", shape: "hierarchy", live: "network", use: "Legal-entity / reporting structure", build: (d, t) => ({ option: { tooltip: {}, series: [{ type: "tree", orient: "TB", data: [{ name: (d.network.nodes[0]?.name || "Group"), children: d.variance.map(v => ({ name: v.name.slice(0, 16), children: [{ name: "Finance" }, { name: "Ops" }] })) }], top: 30, bottom: 40, left: 10, right: 10, symbol: "roundRect", symbolSize: [56, 18], edgeShape: "polyline", initialTreeDepth: 1,
    label: { position: "inside", fontSize: 7, color: "#fff" }, itemStyle: { color: t.palette[0], borderWidth: 0 }, lineStyle: { color: t.border }, leaves: { label: { position: "inside" } }, expandAndCollapse: true }] } }) },
  { id: "convex-treemap", label: "Convex (Voronoi-style) Treemap", family: "Hierarchy", shape: "hierarchy", live: "hierarchy", use: "Organic polygon treemap of entity × category revenue", build: (d, t, h) => ({ node: <ConvexTreemap d={d} t={t} h={h} /> }) },

  // Matrix & time grid (6)
  { id: "heatmap", label: "Heatmap", family: "Matrix & time grid", shape: "matrix", live: "matrix", picker: true, use: "EBIT variance % vs budget: entity × month", build: (d, t) => {
    const vals = d.matrix.v.map(x => x[2]), m = Math.max(1, ...vals.map(Math.abs));
    return { option: { tooltip: { position: "top", formatter: (p: any) => `${d.matrix.y[p.data[1]]} · ${d.matrix.x[p.data[0]]}: ${p.data[2]}%` }, grid: { ...GRID, bottom: 34 }, xAxis: cat(t, d.matrix.x), yAxis: cat(t, d.matrix.y),
      visualMap: { min: -m, max: m, orient: "horizontal", left: "center", bottom: 0, itemHeight: 90, itemWidth: 8, textStyle: { color: t.muted, fontSize: 8 }, inRange: { color: [t.neg, t.dark ? "#1F2937" : "#F8FAFC", t.pos] } },
      series: [{ type: "heatmap", data: d.matrix.v, label: { show: true, fontSize: 7, formatter: (p: any) => p.data[2].toFixed(0) }, itemStyle: { borderColor: t.card, borderWidth: 1 } }] } };
  } },
  { id: "calendar-heatmap", label: "Calendar Heatmap", family: "Matrix & time grid", shape: "matrix", live: "daily", use: "Daily journal postings across FY2026", build: (d, t) => ({ option: { tooltip: {}, visualMap: { min: 0, max: Math.max(...d.daily.map(x => x[1])), show: false, inRange: { color: [t.dark ? "#0B2540" : "#EEF5FB", t.palette[0]] } },
    calendar: { range: "2026", top: 22, left: 30, right: 6, bottom: 4, cellSize: ["auto", "auto"], splitLine: { show: false }, itemStyle: { borderColor: t.card, borderWidth: 1.5 }, dayLabel: { color: t.muted, fontSize: 7, firstDay: 1 }, monthLabel: { color: t.muted, fontSize: 8 }, yearLabel: { show: false } },
    series: [{ type: "heatmap", coordinateSystem: "calendar", data: d.daily }] } }) },
  { id: "punch-card", label: "Punch Card", family: "Matrix & time grid", shape: "matrix", use: "Planning-app activity by weekday × hour", build: (d, t) => { const r = rng(3), days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], hrs = Array.from({ length: 12 }, (_, i) => `${i + 7}h`);
    const data = days.flatMap((_, y) => hrs.map((_, x) => [x, y, Math.round((y < 5 ? 1 : 0.15) * Math.exp(-((x - 4) ** 2) / 10) * 40 * (0.6 + r() * 0.8))]));
    return { option: { tooltip: { formatter: (p: any) => `${days[p.data[1]]} ${hrs[p.data[0]]}: ${p.data[2]} sessions` }, grid: GRID, xAxis: cat(t, hrs, { boundaryGap: true }), yAxis: cat(t, days, { inverse: true }),
      series: [{ type: "scatter", data, symbolSize: (v: number[]) => Math.sqrt(v[2]) * 3, itemStyle: { color: t.palette[0], opacity: 0.8 } }] } }; } },
  { id: "correlation-matrix", label: "Correlation Matrix", family: "Matrix & time grid", shape: "matrix", live: "monthly", use: "Correlation of monthly revenue between entities", build: (d, t) => {
    const m = d.monthly, names = m.map(x => x.name.slice(0, 12)), data = m.flatMap((a, y) => m.map((b, x) => [x, y, Math.round(corr(a.values, b.values) * 100) / 100]));
    return { option: { tooltip: {}, grid: { ...GRID, bottom: 30 }, xAxis: cat(t, names, { axisLabel: { color: t.muted, fontSize: 8, rotate: 30, interval: 0 } }), yAxis: cat(t, names, { inverse: true }),
      visualMap: { min: -1, max: 1, show: false, inRange: { color: [t.neg, t.dark ? "#1F2937" : "#FFFFFF", t.palette[0]] } }, series: [{ type: "heatmap", data, label: { show: true, fontSize: 8 }, itemStyle: { borderColor: t.card, borderWidth: 1 } }] } };
  } },
  { id: "cohort-triangle", label: "Cohort / Retention Triangle", family: "Matrix & time grid", shape: "matrix", use: "Customer contract retention by start quarter", build: (d, t) => { const r = rng(13), cohorts = ["Q1-25", "Q2-25", "Q3-25", "Q4-25", "Q1-26", "Q2-26", "Q3-26"], ages = cohorts.map((_, i) => `+${i}Q`);
    const data = cohorts.flatMap((_, y) => ages.slice(0, cohorts.length - y).map((_, x) => [x, y, x === 0 ? 100 : Math.round(100 * Math.pow(0.9 + r() * 0.06, x))]));
    return { option: { tooltip: {}, grid: GRID, xAxis: cat(t, ages, { position: "top" }), yAxis: cat(t, cohorts, { inverse: true }), visualMap: { min: 50, max: 100, show: false, inRange: { color: [t.dark ? "#1F2937" : "#F1F7FC", t.palette[0]] } },
      series: [{ type: "heatmap", data, label: { show: true, fontSize: 8, formatter: (p: any) => `${p.data[2]}%` }, itemStyle: { borderColor: t.card, borderWidth: 1 } }] } }; } },
  { id: "activity-grid", label: "Activity Grid", family: "Matrix & time grid", shape: "matrix", live: "daily", use: "Week × weekday close-task completions", build: (d, t) => {
    const weeks = Array.from({ length: 52 }, (_, i) => `W${i + 1}`), days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const data = d.daily.slice(0, 364).map((x, i) => [Math.floor(i / 7), i % 7, x[1]]);
    return { option: { tooltip: { formatter: (p: any) => `${weeks[p.data[0]]} ${days[p.data[1]]}: ${p.data[2]}` }, grid: { left: 30, right: 6, top: 10, bottom: 18 }, xAxis: cat(t, weeks, { axisLabel: { color: t.muted, fontSize: 7, interval: 7 } }), yAxis: cat(t, days, { inverse: true }),
      visualMap: { min: 0, max: Math.max(...data.map(x => x[2])), show: false, inRange: { color: [t.dark ? "#0B2540" : "#EEF5FB", t.palette[4]] } }, series: [{ type: "heatmap", data, itemStyle: { borderColor: t.card, borderWidth: 1.5, borderRadius: 2 } }] } };
  } },

  // Uncertainty & trade-off (5)
  { id: "fan", label: "Fan Chart (P10–P90)", family: "Uncertainty & trade-off", shape: "series", live: "monthly", use: "Monte Carlo revenue outlook with P10–P90 band", build: (d, t) => {
    const base = d.months.map((_, i) => r1(sum(d.monthly.map(m => m.values[i])))), w = base.map((b, i) => r1(b * (0.02 + i * 0.008)));
    return { option: { ...tip, legend: { show: true, data: ["P50", "P10–P90"] }, grid: GRID, xAxis: cat(t, d.months, { boundaryGap: false }), yAxis: val(t, { scale: true }), series: [
      { type: "line", data: base.map((b, i) => r1(b - w[i])), stack: "band", symbol: "none", lineStyle: { opacity: 0 }, tooltip: { show: false } },
      { type: "line", name: "P10–P90", data: w.map(x => r1(x * 2)), stack: "band", symbol: "none", lineStyle: { opacity: 0 }, areaStyle: { color: t.palette[0], opacity: 0.18 } },
      { type: "line", name: "P50", data: base, symbolSize: 5, itemStyle: { color: t.palette[0] }, lineStyle: { width: 2.5 } }] } };
  } },
  { id: "confidence-band", label: "Confidence Band", family: "Uncertainty & trade-off", shape: "series", live: "monthly", use: "Forecast with ±1σ / ±2σ ranges", build: (d, t) => {
    const base = d.monthly[0].values, sdv = base.map((b, i) => b * (0.012 + i * 0.004)), band = (k: number, name: string, op: number) => [
      { type: "line", data: base.map((b, i) => r1(b - k * sdv[i])), stack: name, symbol: "none", lineStyle: { opacity: 0 }, tooltip: { show: false } },
      { type: "line", name, data: sdv.map(s => r1(2 * k * s)), stack: name, symbol: "none", lineStyle: { opacity: 0 }, areaStyle: { color: t.palette[0], opacity: op } }];
    return { option: { ...tip, legend: { show: true, data: ["Forecast", "±1σ", "±2σ"] }, grid: GRID, xAxis: cat(t, d.months, { boundaryGap: false }), yAxis: val(t, { scale: true }), series: [...band(2, "±2σ", 0.1), ...band(1, "±1σ", 0.2), { type: "line", name: "Forecast", data: base, itemStyle: { color: t.palette[0] }, symbolSize: 4 }] } };
  } },
  { id: "frontier", label: "Efficient Frontier", family: "Uncertainty & trade-off", shape: "points", use: "Scenario cost vs value, frontier and chosen option", build: (d, t) => {
    const pts = Array.from({ length: 60 }, (_, i) => { const c = 10 + (i * 37) % 90; return [c, Math.round(20 + Math.sqrt(c) * 8 - ((i * 13) % 25))]; });
    const front: number[][] = []; [...pts].sort((a, b) => a[0] - b[0]).forEach(p => { if (!front.length || p[1] > front[front.length - 1][1]) front.push(p); });
    return { option: { tooltip: { trigger: "item" }, legend: { show: true }, grid: GRID, xAxis: val(t, { name: "Cost", nameTextStyle: { color: t.muted, fontSize: 9 } }), yAxis: val(t, { name: "Value", nameTextStyle: { color: t.muted, fontSize: 9 } }), series: [
      { type: "scatter", name: "Scenarios", data: pts, symbolSize: 7, itemStyle: { color: t.palette[2], opacity: 0.6 }, markLine: { symbol: "none", lineStyle: { color: t.neg, type: "dashed" }, data: [{ yAxis: 60, name: "Goal" }], label: { fontSize: 8, formatter: "Goal" } } },
      { type: "line", name: "Frontier", data: front, symbolSize: 6, itemStyle: { color: t.palette[0] }, lineStyle: { width: 2.5 } },
      { type: "effectScatter", name: "Chosen", data: [front[Math.floor(front.length * 0.6)]], symbolSize: 12, itemStyle: { color: t.pos } }] } };
  } },
  { id: "monte-carlo", label: "Monte Carlo Distribution", family: "Uncertainty & trade-off", shape: "distribution", live: "variance", use: "10,000-run EBIT outcome distribution with P10/P50/P90", build: (d, t) => {
    const r = rng(21), base = sum(d.variance.map(v => v.actual)) || 100, sims = Array.from({ length: 10000 }, () => base * (1 + Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()) * 0.06 - (r() < 0.08 ? 0.08 : 0)));
    const b = bins(sims, 40), p = [0.1, 0.5, 0.9].map(q => r1(quant(sims, q))), lab = b.map(x => x.label), near = (v: number) => lab.reduce((best, l, i) => Math.abs(Number(l) - v) < Math.abs(Number(lab[best]) - v) ? i : best, 0);
    return { option: { tooltip: { trigger: "axis" }, grid: GRID, xAxis: cat(t, lab, { axisLabel: { color: t.muted, fontSize: 8, interval: 7 } }), yAxis: val(t, { axisLabel: { show: false } }),
      series: [{ type: "bar", data: b.map(x => x.n), barCategoryGap: "6%", itemStyle: { color: t.palette[0], opacity: 0.85 }, markLine: { symbol: "none", label: { fontSize: 8, color: t.text }, lineStyle: { color: t.text, type: "dashed" }, data: [["P10", 0], ["P50", 1], ["P90", 2]].map(([n, i]) => ({ xAxis: near(p[i as number]), label: { formatter: `${n} ${p[i as number]}` } })) } }] } };
  } },
  { id: "tornado", label: "Tornado Sensitivity", family: "Uncertainty & trade-off", shape: "series", use: "EBIT impact of ±10% driver shocks", build: (d, t) => {
    const drivers = [["Price", -18.4, 17.9], ["Volume", -9.6, 9.1], ["FX (USD)", -6.2, 5.4], ["Input cost", -5.1, 5.6], ["OpEx", -3.4, 3.1], ["Mix", -2.9, 2.2], ["Tax rate", -1.8, 0.9]] as const;
    return { option: { tooltip: { trigger: "axis", axisPointer: { type: "shadow" } }, legend: { show: true }, grid: GRID, xAxis: val(t), yAxis: cat(t, drivers.map(x => x[0]), { inverse: true }), series: [
      { type: "bar", name: "Downside", stack: "t", data: drivers.map(x => x[1]), itemStyle: { color: t.neg }, label: { show: true, position: "insideLeft", fontSize: 8, color: "#fff" } },
      { type: "bar", name: "Upside", stack: "t", data: drivers.map(x => x[2]), itemStyle: { color: t.pos }, label: { show: true, position: "insideRight", fontSize: 8, color: "#fff" } }] } };
  } },

  // KPI & gauges (4)
  { id: "gauge", label: "Gauge", family: "KPI & gauges", shape: "kpi", use: "Plan attainment with RAG bands", build: (d, t) => ({ option: { series: [{ type: "gauge", min: 0, max: 120, radius: "92%", center: ["50%", "60%"], splitNumber: 6, progress: { show: true, width: 12, itemStyle: { color: t.palette[0] } }, axisLine: { lineStyle: { width: 12, color: [[0.75, t.neg + "44"], [0.85, "#F59E0B44"], [1, t.pos + "44"]] } },
    axisTick: { show: false }, splitLine: { length: 8, lineStyle: { color: t.muted } }, axisLabel: { color: t.muted, fontSize: 8, distance: 16 }, pointer: { width: 4, itemStyle: { color: t.text } }, anchor: { show: true, size: 10, itemStyle: { color: t.text } },
    detail: { valueAnimation: true, formatter: "{value}%", fontSize: 18, fontWeight: 700, color: t.text, offsetCenter: [0, "38%"] }, title: { color: t.muted, fontSize: 10, offsetCenter: [0, "62%"] }, data: [{ value: d.kpi[1]?.value ?? 96, name: d.kpi[1]?.name ?? "Attainment" }] }] } }) },
  { id: "multi-ring", label: "Multi-ring Progress", family: "KPI & gauges", shape: "kpi", use: "Several KPIs vs target as concentric rings", build: (d, t) => ({ option: { tooltip: {}, polar: { radius: ["22%", "88%"], center: ["58%", "52%"] }, angleAxis: { max: 100, startAngle: 90, show: false },
    radiusAxis: { type: "category", data: d.kpi.map(k => k.name), axisLabel: { show: false }, axisLine: { show: false }, axisTick: { show: false } },
    series: [{ type: "bar", coordinateSystem: "polar", roundCap: true, barWidth: 9, showBackground: true, backgroundStyle: { color: t.grid }, data: d.kpi.map((k, i) => ({ value: Math.min(100, k.value), itemStyle: { color: t.palette[i] } })), label: { show: true, position: "start", formatter: (p: any) => `${d.kpi[p.dataIndex].name}  ${p.value}%`, fontSize: 8, color: t.text, align: "right", offset: [-6, 0] } }] } }) },
  { id: "liquid", label: "Liquid Fill Gauge", family: "KPI & gauges", shape: "kpi", use: "Plan attainment as fill level", build: (d, t, h) => ({ node: <LiquidGauge d={d} t={t} h={h} /> }) },
  { id: "radar", label: "Radar", family: "KPI & gauges", shape: "series", live: "variance", picker: true, use: "EBIT profile by entity across versions", build: S("radar", byEntity) },

  // Markets & network (3)
  { id: "candlestick", label: "Candlestick (OHLC)", family: "Markets & network", shape: "ohlc", live: "ohlc", use: "Commodity daily OHLC with 10-day moving average", build: (d, t) => { const c = d.ohlc.map(x => x.c), ma = c.map((_, i) => i < 9 ? null : r1(mean(c.slice(i - 9, i + 1))));
    return { option: { tooltip: { trigger: "axis", axisPointer: { type: "cross" } }, legend: { show: true, data: ["Commodity", "MA10"] }, grid: { ...GRID, bottom: 30 }, xAxis: cat(t, d.ohlc.map(x => x.date)), yAxis: val(t, { scale: true }), dataZoom: [{ type: "inside", start: 30, end: 100 }, { type: "slider", height: 12, bottom: 4, start: 30, end: 100, textStyle: { color: t.muted, fontSize: 8 } }],
      series: [{ type: "candlestick", name: "Commodity", data: d.ohlc.map(x => [x.o, x.c, x.l, x.h]), itemStyle: { color: t.pos, color0: t.neg, borderColor: t.pos, borderColor0: t.neg } }, { type: "line", name: "MA10", data: ma, symbol: "none", smooth: true, lineStyle: { width: 1.5, color: "#F59E0B" } }] } }; } },
  { id: "parallel", label: "Parallel Coordinates", family: "Markets & network", shape: "points", use: "Multi-criteria comparison of items", build: (d, t) => { const groups = [...new Set(d.points.map(p => p.group))];
    return { option: { tooltip: {}, legend: { show: true }, parallelAxis: [{ dim: 0, name: "Capex" }, { dim: 1, name: "OCF" }, { dim: 2, name: "Volume" }, { dim: 3, name: "OCF / Capex" }].map(a => ({ ...a, nameTextStyle: { color: t.muted, fontSize: 9 }, axisLine: { lineStyle: { color: t.border } }, axisLabel: { color: t.muted, fontSize: 8 } })),
      parallel: { left: 30, right: 40, top: 64, bottom: 14 }, series: groups.map((g, i) => ({ type: "parallel", name: g, data: d.points.filter(p => p.group === g).map(p => [p.x, p.y, p.size, r1(p.y / p.x)]), lineStyle: { width: 1.2, opacity: 0.5, color: t.palette[i] } })) } }; } },
  { id: "network", label: "Network Graph", family: "Markets & network", shape: "flow", live: "network", use: "Group ownership: entities and joint ventures (force layout)", build: (d, t) => ({ option: { tooltip: {}, legend: { show: true, data: d.network.categories },
    series: [{ type: "graph", layout: "force", roam: true, draggable: true, force: { repulsion: 140, edgeLength: [40, 90] }, top: 36, categories: d.network.categories.map((name, i) => ({ name, itemStyle: { color: t.palette[i * 2] } })),
      data: d.network.nodes.map(n => ({ ...n, symbolSize: 8 + n.value / 4 })), links: d.network.links.map(l => ({ ...l, lineStyle: { width: 1 + l.value / 40, opacity: 0.5, color: t.muted } })), label: { show: true, position: "right", fontSize: 8, color: t.text }, emphasis: { focus: "adjacency" } }] } }) },
];

export const CHART_BY_ID: Record<string, ChartDef> = Object.fromEntries(CHARTS.map(c => [c.id, c]));
/** Types offered in the chart picker (series-shaped, render through seriesOption) */
export const PICKER_CHARTS = CHARTS.filter(c => c.picker && isSeriesType(c.id));
