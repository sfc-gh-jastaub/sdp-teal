import { niceScale } from "./nice-scale";
// Series-shaped ECharts option builder (x categories + named series). Shared by the Chart Gallery
// and MultiChart, so every type offered in the chart picker renders identically on report pages.
import type { ChartTheme } from "@/components/charts/echart";

export interface SeriesInput { x: string[]; series: { name: string; values: (number | null)[]; color?: string }[] }

export const SERIES_TYPES = [
  "column", "clustered-column", "bar", "clustered-bar", "lollipop", "dot-plot", "dumbbell", "slope", "pictorial-bar", "polar-bar",
  "line", "smooth-line", "step-line", "area", "stacked-area", "stacked-area-100", "theme-river", "bump", "annotated-line",
  "pie", "donut", "rose", "half-donut", "stacked-column", "stacked-column-100", "funnel", "radar", "heatmap",
  "combo-dual-axis", "cumulative-ytd", "overlap-columns",
] as const;
export type SeriesType = typeof SERIES_TYPES[number];
export const isSeriesType = (id: string): id is SeriesType => (SERIES_TYPES as readonly string[]).includes(id);

const n = (v: number | null | undefined) => (typeof v === "number" && isFinite(v) ? v : 0);
const r1 = (v: number) => Math.round(v * 10) / 10;
export const axisStyle = (t: ChartTheme) => ({
  axisLine: { lineStyle: { color: t.border } }, axisTick: { show: false },
  axisLabel: { color: t.muted, fontSize: 9, hideOverlap: true }, splitLine: { lineStyle: { color: t.grid } },
});
export const GRID = { left: 8, right: 14, top: 28, bottom: 8, containLabel: true };
export const cat = (t: ChartTheme, data: string[], extra: any = {}) => ({ type: "category", data, ...axisStyle(t), splitLine: { show: false }, ...extra });
export const val = (t: ChartTheme, extra: any = {}) => ({ type: "value", ...axisStyle(t), ...extra });
const tipAxis = { tooltip: { trigger: "axis" } };
const color = (s: SeriesInput["series"][number], t: ChartTheme, i: number) => s.color || t.palette[i % t.palette.length];
const total = (s: SeriesInput["series"][number]) => r1(s.values.reduce<number>((a, v) => a + n(v), 0));

/** Slices: one series over many categories → categories; else one slice per series total */
function slices(s: SeriesInput) {
  return s.series.length === 1
    ? s.x.map((name, i) => ({ name, value: n(s.series[0].values[i]) }))
    : s.series.map(se => ({ name: se.name, value: total(se) }));
}

export function rankSeries(s: SeriesInput): SeriesInput {
  const ranks = s.series.map(() => [] as number[]);
  s.x.forEach((_, xi) => s.series.map((se, si) => ({ si, v: n(se.values[xi]) })).sort((a, b) => b.v - a.v).forEach((o, k) => ranks[o.si].push(k + 1)));
  return { x: s.x, series: s.series.map((se, i) => ({ ...se, values: ranks[i] })) };
}

export function seriesOption(type: SeriesType, s: SeriesInput, t: ChartTheme): any {
  const S = s.series, X = s.x;
  const lines = (extra: (i: number) => any = () => ({})) => S.map((se, i) => ({ type: "line", name: se.name, data: se.values, showSymbol: X.length <= 12, symbolSize: 5, lineStyle: { width: 2 }, itemStyle: { color: color(se, t, i) }, ...extra(i) }));
  const bars = (extra: (i: number) => any = () => ({})) => S.map((se, i) => ({ type: "bar", name: se.name, data: se.values, barMaxWidth: 26, itemStyle: { color: color(se, t, i), borderRadius: [2, 2, 0, 0] }, ...extra(i) }));
  const pct = () => S.map(se => ({ ...se, values: se.values.map((v, xi) => { const tot = S.reduce((a, o) => a + Math.abs(n(o.values[xi])), 0); return tot ? r1(Math.abs(n(v)) / tot * 100) : 0; }) }));
  const cart = (series: any[], horizontal = false, yExtra: any = {}) => ({
    ...tipAxis, legend: { show: S.length > 1 }, grid: GRID,
    xAxis: horizontal ? val(t) : cat(t, X), yAxis: horizontal ? cat(t, X, { inverse: true }) : val(t, yExtra), series,
  });

  switch (type) {
    case "line": return cart(lines());
    case "smooth-line": return cart(lines(() => ({ smooth: true })));
    case "step-line": return cart(lines(() => ({ step: "middle" })));
    case "area": return cart(lines(() => ({ areaStyle: { opacity: 0.18 } })));
    case "stacked-area": return cart(lines(() => ({ stack: "a", areaStyle: { opacity: 0.55 }, showSymbol: false })));
    case "stacked-area-100": { const P = pct(); return cart(P.map((se, i) => ({ type: "line", name: se.name, data: se.values, stack: "a", areaStyle: { opacity: 0.6 }, showSymbol: false, itemStyle: { color: color(se, t, i) } })), false, { max: 100, axisLabel: { color: t.muted, fontSize: 9, formatter: "{value}%" } }); }
    case "annotated-line": return cart(lines(i => i ? {} : {
      markPoint: { symbolSize: 34, label: { fontSize: 8 }, data: [{ type: "max", name: "Max" }, { type: "min", name: "Min" }] },
      markLine: { symbol: "none", lineStyle: { type: "dashed", color: t.muted }, label: { fontSize: 8, color: t.muted }, data: [{ type: "average", name: "Avg" }] },
    }));
    case "column": return cart(bars().slice(0, 1));
    case "clustered-column": return cart(bars());
    case "stacked-column": return cart(bars(() => ({ stack: "s", itemStyle: undefined })).map((b, i) => ({ ...b, itemStyle: { color: color(S[i], t, i) } })));
    case "stacked-column-100": { const P = pct(); return cart(P.map((se, i) => ({ type: "bar", name: se.name, data: se.values, stack: "s", barMaxWidth: 30, itemStyle: { color: color(se, t, i) } })), false, { max: 100, axisLabel: { color: t.muted, fontSize: 9, formatter: "{value}%" } }); }
    case "bar": return cart(bars(() => ({ itemStyle: { borderRadius: [0, 2, 2, 0], color: t.palette[0] } })).slice(0, 1), true);
    case "clustered-bar": return cart(bars(i => ({ itemStyle: { borderRadius: [0, 2, 2, 0], color: color(S[i], t, i) } })), true);
    case "lollipop": return cart([
      { type: "bar", data: S[0].values, barWidth: 2, itemStyle: { color: t.muted }, tooltip: { show: false } },
      { type: "scatter", name: S[0].name, data: S[0].values, symbolSize: 11, itemStyle: { color: t.palette[0] } },
    ], true);
    case "dot-plot": return cart(S.map((se, i) => ({ type: "scatter", name: se.name, data: se.values, symbolSize: 10, itemStyle: { color: color(se, t, i) } })), true);
    case "dumbbell": {
      const [a, b] = [S[0], S[1] || S[0]];
      return { ...cart([
        { type: "custom", name: "range", renderItem: (_: any, api: any) => { const p1 = api.coord([api.value(0), api.value(1)]), p2 = api.coord([api.value(2), api.value(1)]); return { type: "line", shape: { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1] }, style: { stroke: t.muted, lineWidth: 3 } }; },
          encode: { x: [0, 2], y: 1 }, data: X.map((_, i) => [n(a.values[i]), i, n(b.values[i])]), tooltip: { show: false }, z: 1 },
        { type: "scatter", name: a.name, data: a.values.map((v, i) => [n(v), i]), symbolSize: 11, itemStyle: { color: t.palette[0] }, z: 2 },
        { type: "scatter", name: b.name, data: b.values.map((v, i) => [n(v), i]), symbolSize: 11, itemStyle: { color: t.palette[4] }, z: 2 },
      ], true), xAxis: val(t, { scale: true }), legend: { show: true, data: [a.name, b.name] } };
    }
    case "slope": return {
      tooltip: { trigger: "item" }, grid: { ...GRID, left: 70, right: 70 },
      xAxis: cat(t, [X[0], X[X.length - 1]], { boundaryGap: false, axisLabel: { color: t.text, fontSize: 10, fontWeight: 600 } }), yAxis: val(t, { scale: true, show: false }),
      series: S.map((se, i) => ({ type: "line", name: se.name, data: [n(se.values[0]), n(se.values[se.values.length - 1])], symbolSize: 8, lineStyle: { width: 2 }, itemStyle: { color: color(se, t, i) },
        label: { show: true, fontSize: 9, color: t.muted, position: "right", formatter: (p: any) => p.dataIndex ? `${p.value} ${se.name.slice(0, 12)}` : "" } })),
      labelLayout: { hideOverlap: true },
    };
    case "pictorial-bar": return { ...cart([{ type: "pictorialBar", name: S[0].name, data: S[0].values, symbol: "roundRect", symbolRepeat: true, symbolSize: ["70%", 6], symbolMargin: 2, itemStyle: { color: t.palette[0] } }]), legend: { show: false } };
    case "polar-bar": return {
      tooltip: {}, legend: { show: S.length > 1 }, polar: { radius: ["12%", "78%"] },
      angleAxis: { type: "category", data: X, axisLabel: { color: t.muted, fontSize: 8 }, axisLine: { lineStyle: { color: t.border } } },
      radiusAxis: { axisLabel: { show: false }, splitLine: { lineStyle: { color: t.grid } }, axisLine: { show: false } },
      series: S.map((se, i) => ({ type: "bar", name: se.name, data: se.values, coordinateSystem: "polar", stack: "p", itemStyle: { color: color(se, t, i) } })),
    };
    case "theme-river": return {
      tooltip: { trigger: "axis" }, legend: { show: true },
      singleAxis: { type: "value", min: 0, max: X.length - 1, top: 28, bottom: 18, left: 12, right: 12, ...axisStyle(t), axisLabel: { color: t.muted, fontSize: 9, formatter: (v: number) => X[v] ?? "" } },
      series: [{ type: "themeRiver", data: S.flatMap(se => se.values.map((v, i) => [i, n(v), se.name])), label: { show: false }, emphasis: { focus: "self" } }],
    };
    case "bump": {
      const R = rankSeries(s);
      return { ...cart(R.series.map((se, i) => ({ type: "line", name: se.name, data: se.values, smooth: 0.3, symbolSize: 9, lineStyle: { width: 3 }, itemStyle: { color: color(S[i], t, i) },
        endLabel: { show: true, formatter: se.name.slice(0, 14), fontSize: 9, color: t.muted } }))), grid: { ...GRID, right: 90 },
        yAxis: val(t, { inverse: true, min: 1, max: S.length, interval: 1, name: "Rank", nameTextStyle: { color: t.muted, fontSize: 9 } }), legend: { show: false } };
    }
    case "pie": case "donut": case "rose": case "half-donut": {
      const data = slices(s);
      const pie: any = { type: "pie", data, radius: type === "pie" ? "68%" : type === "rose" ? ["14%", "72%"] : ["44%", "70%"], center: ["50%", type === "half-donut" ? "70%" : "54%"],
        itemStyle: { borderColor: t.card, borderWidth: 2, borderRadius: type === "pie" ? 0 : 4 }, label: { color: t.muted, fontSize: 9 }, labelLine: { length: 6, length2: 6 } };
      if (type === "rose") pie.roseType = "area";
      if (type === "half-donut") { pie.startAngle = 180; pie.endAngle = 360; pie.radius = ["70%", "112%"]; pie.label = { show: false }; }
      return { tooltip: { trigger: "item", formatter: "{b}: {c} ({d}%)" }, legend: { show: type === "half-donut", bottom: 0, top: undefined }, series: [pie] };
    }
    case "funnel": {
      const data = slices(s).sort((a, b) => b.value - a.value);
      return { tooltip: { trigger: "item" }, legend: { show: false }, series: [{ type: "funnel", data, left: "10%", width: "80%", top: 10, bottom: 10, gap: 2, label: { color: "#fff", fontSize: 9, position: "inside" }, itemStyle: { borderWidth: 0 } }] };
    }
    case "radar": {
      const max = niceScale(S.flatMap(se => se.values.map(n)), true)?.max || 1;
      return { tooltip: {}, legend: { show: S.length > 1 },
        radar: { indicator: X.map(name => ({ name: name.slice(0, 14), max })), radius: "62%", center: ["50%", "56%"], axisName: { color: t.muted, fontSize: 9 }, splitLine: { lineStyle: { color: t.grid } }, splitArea: { show: false }, axisLine: { lineStyle: { color: t.grid } } },
        series: [{ type: "radar", data: S.map((se, i) => ({ name: se.name, value: se.values.map(n), itemStyle: { color: color(se, t, i) }, areaStyle: { opacity: 0.12 } })) }] };
    }
    case "heatmap": {
      const data = S.flatMap((se, yi) => se.values.map((v, xi) => [xi, yi, n(v)]));
      const vals = data.map(d => d[2] as number);
      return { tooltip: { position: "top" }, grid: { ...GRID, bottom: 36 }, xAxis: cat(t, X, { splitArea: { show: false } }), yAxis: cat(t, S.map(se => se.name)),
        visualMap: { min: Math.min(...vals), max: Math.max(...vals), calculable: false, orient: "horizontal", left: "center", bottom: 0, itemHeight: 90, itemWidth: 8, textStyle: { color: t.muted, fontSize: 8 }, inRange: { color: [t.dark ? "#0B2540" : "#EAF3FB", t.palette[0]] } },
        series: [{ type: "heatmap", data, label: { show: X.length * S.length <= 48, fontSize: 8 }, itemStyle: { borderColor: t.card, borderWidth: 1 } }] };
    }
    case "combo-dual-axis": {
      const [a, b] = [S[0], S[1] || S[0]];
      // Rounded bounds on both axes so alignTicks produces readable labels on live data.
      const na = niceScale(a.values.map(n), true), nb = niceScale(b.values.map(n), true);
      const bounds = (q: ReturnType<typeof niceScale>) => q ? { min: q.min, max: q.max } : {};
      return { ...tipAxis, legend: { show: true }, grid: GRID, xAxis: cat(t, X), yAxis: [val(t, bounds(na)), val(t, { ...bounds(nb), splitLine: { show: false } })],
        series: [{ type: "bar", name: a.name, data: a.values, barMaxWidth: 24, itemStyle: { color: t.palette[0], borderRadius: [2, 2, 0, 0] } },
          { type: "line", name: b.name, data: b.values, yAxisIndex: 1, smooth: true, symbolSize: 6, itemStyle: { color: t.palette[4] }, lineStyle: { width: 2.5 } }] };
    }
    case "cumulative-ytd": {
      const cum = (v: (number | null)[]) => { let a = 0; return v.map(x => (a = r1(a + n(x)))); };
      const act = cum(S[0].values), tot = act[act.length - 1] || 0;
      const plan = S[1] ? cum(S[1].values) : X.map((_, i) => r1(tot * 1.03 * (i + 1) / X.length));
      return { ...cart([
        { type: "line", name: `${S[0].name} (cum.)`, data: act, areaStyle: { opacity: 0.15 }, symbolSize: 5, itemStyle: { color: t.palette[0] }, lineStyle: { width: 2.5 } },
        { type: "line", name: S[1] ? `${S[1].name} (cum.)` : "Plan (cum.)", data: plan, symbol: "none", lineStyle: { type: "dashed", width: 2, color: t.muted }, itemStyle: { color: t.muted } },
      ]), legend: { show: true } };
    }
    case "overlap-columns": {
      const [a, b] = [S[0], S[1] || S[0]];
      return { ...cart([
        { type: "bar", name: b.name, data: b.values, barWidth: "56%", itemStyle: { color: "transparent", borderColor: t.text, borderWidth: 1.2 }, z: 1 },
        { type: "bar", name: a.name, data: a.values, barWidth: "34%", barGap: "-80%", itemStyle: { color: t.palette[0] }, z: 2 },
      ]), legend: { show: true } };
    }
  }
}
