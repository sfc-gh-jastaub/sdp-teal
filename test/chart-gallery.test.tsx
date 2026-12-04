// Chart Gallery render smoke test — every registry type must produce a real rendered chart.
// ECharts options are rendered with the server-side SVG renderer; custom visuals with React SSR.
// Also renders every picker type through seriesOption with report-style data, light and dark theme,
// and the live-cube adapter with a synthetic cube. Run: npx tsx test/chart-gallery.test.tsx
import * as echarts from "echarts";
import { renderToStaticMarkup } from "react-dom/server";
import { CHARTS, PICKER_CHARTS, FAMILIES } from "../src/lib/chart-registry";
import { demoData, liveFromCube, liveExtended } from "../src/lib/chart-gallery-data";
import { seriesOption, SERIES_TYPES } from "../src/lib/chart-series-option";
import type { ChartTheme } from "../src/components/charts/echart";

const theme = (dark: boolean): ChartTheme => ({
  palette: ["#1E5FA0", "#4A87CF", "#29B5E8", "#2D9A6B", "#F59E0B", "#8B5CF6", "#EF4444", "#14B8A6", "#7BAFD4", "#EC4899", "#6B7280", "#84CC16"],
  text: dark ? "#E5E7EB" : "#111827", muted: "#6B7280", grid: "rgba(0,0,0,0.07)", card: dark ? "#0F172A" : "#FFFFFF", border: "#E5E7EB", pos: "#16A34A", neg: "#DC2626", dark,
});

const fails: string[] = [];
function renderOption(id: string, option: any) {
  const c = echarts.init(null as any, undefined, { renderer: "svg", ssr: true, width: 600, height: 300 });
  try {
    c.setOption({ color: theme(false).palette, ...option }, true);
    const svg = c.renderToSVGString();
    const marks = (svg.match(/<(path|rect|circle|polygon|polyline|line|text)\b/g) || []).length;
    if (marks < 8) fails.push(`${id}: only ${marks} SVG marks rendered`);
  } catch (e: any) { fails.push(`${id}: ${e.message}`); } finally { c.dispose(); }
}

// Synthetic report cube (same fact layout as /api/reports/cube) to exercise the live adapter
const accts = ["rev-gross", "rev-ded", "cogs-mat", "opex-sm", "da-plants", "nonop-ie", "tax"];
const sign = [1, -1, -1, -1, -1, -1, -1], mag = [10, 0.5, 5, 0.6, 0.5, 0.1, 1.6];
const facts: number[][] = [];
for (let a = 0; a < accts.length; a++) for (let e = 0; e < 3; e++) for (let c = 0; c < 2; c++) for (let m = 1; m <= 12; m++) {
  const v = sign[a] * mag[a] * 1e9 * (1 + e * 0.2 + c * 0.1);
  facts.push([a, e, c, m, m <= 9 ? v : 0, v * 1.02, v * 0.99, v * 0.95, 0]);
}
const live = liveFromCube({ meta: { lastActualMonth: 9, entities: ["Co A", "Co B", "Co C"], categories: ["Asset X", "Asset Y"], accounts: accts.map(code => ({ code })) }, facts }, demoData());

// Registry invariants
if (CHARTS.length < 84) fails.push(`registry has ${CHARTS.length} types, expected >= 84`);
const ids = CHARTS.map(c => c.id);
if (new Set(ids).size !== ids.length) fails.push("duplicate chart ids");
for (const f of FAMILIES) if (!CHARTS.some(c => c.family === f)) fails.push(`family without charts: ${f}`);
// Extended datasets come from /api/charts/extended (Snowflake tables), overlaid by liveExtended
const ext = liveExtended({ daily: [["2026-01-01", 3], ["2026-01-02", 5]], ohlc: [{ date: "2026-07-01", o: 72, h: 73, l: 71, c: 72.5 }], network: [{ source: "Group", target: "Entity A", value: 100, type: "Entity" }, { source: "Entity A", target: "JV", value: 50, type: "Partner" }] }, live);
for (const c of CHARTS) if (c.live && !(c.live in ext.live)) fails.push(`${c.id}: live dataset '${c.live}' not produced by liveFromCube/liveExtended`);
for (const id of ["calendar-heatmap", "candlestick", "network", "org-chart"]) { const def = CHARTS.find(c => c.id === id)!; try { def.build(ext, theme(false), 300); } catch (e: any) { fails.push(`${id} fails on extended live data: ${e.message}`); } }

let rendered = 0;
for (const [label, data] of [["demo", demoData()], ["live", live]] as const) {
  for (const dark of [false, true]) {
    for (const c of CHARTS) {
      const id = `${c.id} [${label}${dark ? ",dark" : ""}]`;
      try {
        const b = c.build(data, theme(dark), 260);
        if ("option" in b) renderOption(id, b.option);
        else { const html = renderToStaticMarkup(b.node as any); if (html.length < 200) fails.push(`${id}: custom visual rendered only ${html.length} chars`); }
        rendered++;
      } catch (e: any) { fails.push(`${id}: build threw ${e.message}`); }
    }
  }
}

// Picker path: report-style rows (3 series × 6 categories, with a null) for every series type
const input = { x: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"], series: [
  { name: "Actual", values: [10, 12, null, 14, 15, 13] }, { name: "Budget", values: [11, 11, 12, 13, 14, 14] }, { name: "Prior Year", values: [9, 10, 11, 12, 12, 12] }] };
for (const t of SERIES_TYPES) { renderOption(`picker:${t}`, seriesOption(t, input, theme(false))); renderOption(`picker1:${t}`, seriesOption(t, { x: input.x, series: [input.series[1]] }, theme(true))); rendered += 2; }
for (const p of PICKER_CHARTS) if (!(SERIES_TYPES as readonly string[]).includes(p.id)) fails.push(`picker chart ${p.id} has no seriesOption builder`);

console.log(`Chart Gallery: ${CHARTS.length} types, ${PICKER_CHARTS.length} picker types, ${rendered} renders, ${Object.keys(live.live).length} live datasets`);
if (fails.length) { console.error(`FAILED (${fails.length}):\n  ${fails.join("\n  ")}`); process.exit(1); }
console.log("PASS — every chart type rendered (demo + live, light + dark) and every picker type rendered");
