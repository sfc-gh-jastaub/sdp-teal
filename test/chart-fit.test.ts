// Data-aware chart fit + axis scaling on live-shaped data. Run: npx tsx test/chart-fit.test.ts
import { fitChartType, unsuitableReason, recommendTypes } from "../src/lib/chart-fit";
import { adaptCard, adaptable } from "../src/lib/chart-adapt";
import { demoData } from "../src/lib/chart-gallery-data";
import { suggestTypes, chartIdeas, learnFormat } from "../src/lib/chart-suggest";
import { niceScale } from "../src/lib/nice-scale";
import { harmoniseSpark } from "../src/components/kpi-card";

let fail = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fail++; console.error("FAIL", msg); } else console.log("ok  ", msg); };
const rows = (n: number, f: (i: number) => Record<string, number>) => Array.from({ length: n }, (_, i) => ({ name: `R${i}`, ...f(i) }));

// Part-of-whole fit
ok(fitChartType("pie", { rows: rows(5, i => ({ v: i + 1 })), seriesNames: ["v"] }).type === "pie", "pie kept for 5 positive slices");
ok(fitChartType("pie", { rows: rows(5, i => ({ v: i - 2 })), seriesNames: ["v"] }).type === "horizontal-bar", "pie with negatives -> bars");
ok(fitChartType("donut", { rows: rows(18, i => ({ v: i + 1 })), seriesNames: ["v"] }).type === "horizontal-bar", "18-slice donut -> bars");
ok(fitChartType("sankey", { rows: rows(4, () => ({ a: 5, b: -2 })), seriesNames: ["a", "b"] }).type === "horizontal-bar", "sankey with negatives -> bars");
// Shape fit
ok(fitChartType("radar", { rows: rows(2, () => ({ v: 3 })), seriesNames: ["v"] }).type === "bar", "2-axis radar -> bars");
ok(fitChartType("scatter", { rows: rows(9, i => ({ v: i })), seriesNames: ["v"] }).type === "bar", "1-series scatter -> bars");
ok(fitChartType("line", { rows: rows(2, i => ({ v: i })), seriesNames: ["v"] }).type === "bar", "2-point line -> bars");
ok(fitChartType("line", { rows: rows(12, i => ({ v: i })), seriesNames: ["v"] }).type === "line", "12-month line kept");
ok(!fitChartType("line", { rows: rows(12, i => ({ v: i })), seriesNames: ["v"] }).reason, "no note when kept");

// Nice axis
const n1 = niceScale([34.7e9, 43.2e9])!;
const step = n1.ticks[1] - n1.ticks[0], mant = step / Math.pow(10, Math.floor(Math.log10(step)));
ok([1, 2, 2.5, 5].some(m => Math.abs(m - mant) < 1e-9) && n1.ticks.every((t, i) => !i || Math.abs(t - n1.ticks[i - 1] - step) < 1), `even 1/2/2.5/5 steps for 34.7B..43.2B -> ${n1.ticks.map(t => t / 1e9).join("/")}B`);
ok(n1.min <= 34.7e9 && n1.max >= 43.2e9, "domain covers data");
const n2 = niceScale([120, 950], true)!;
ok(n2.min === 0 && n2.max >= 950, "bars include zero");
const n3 = niceScale([-5, 12], true)!;
ok(n3.min < 0 && n3.ticks.includes(0), "mixed sign keeps zero tick");
ok(niceScale([]) === null, "empty -> null");
ok(niceScale([7, 7])!.ticks.length >= 2, "flat series still gets an axis");

// Sparkline harmonisation (mock history + live point)
const h = harmoniseSpark([21000, 21100, 21200, 21250, 21300, 73946]);
ok(Math.abs(h[4] - 73946) < 73946 * 0.01 && h[h.length - 1] === 73946, "out-of-scale history rescaled to live point");
ok(harmoniseSpark([10, 11, 12]).join() === "10,11,12", "in-scale history untouched");

// Picker hide/grey + best fit
const monthly2 = { rows: rows(12, i => ({ a: 100 + i, b: -5 + i })).map((r, i) => ({ ...r, name: `${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][i]} 26` })), seriesNames: ["a", "b"] };
ok(!!unsuitableReason("pie", monthly2) && /negative/i.test(unsuitableReason("pie", monthly2)!), "pie greyed with negative-values reason");
ok(unsuitableReason("line", monthly2) === undefined, "line suitable for monthly data");
ok(recommendTypes(monthly2)[0] === "line" && recommendTypes(monthly2).includes("combo-dual-axis"), "monthly 2-series best fit: line + combo");
const few = { rows: rows(4, i => ({ v: i + 1 })), seriesNames: ["v"] };
ok(recommendTypes(few).includes("column") && recommendTypes(few).includes("donut"), "4 positive categories best fit: column + donut");
ok(recommendTypes(few).every(t => !unsuitableReason(t, few)), "best-fit picks are never unsuitable");

const months = { rows: ["Jan 26","Feb 26","Mar 26","Apr 26","May 26","Jun 26","Jul 26"].map((n, i) => ({ name: n, a: 10 + i, b: 5 + i })), seriesNames: ["a", "b"] };
ok(!!unsuitableReason("sankey", months) && !!unsuitableReason("pie", months), "sankey/pie hidden on monthly series");
ok(!unsuitableReason("stacked-area", months) && !recommendTypes(months).includes("donut"), "trend types kept, no donut pick on months");

// Suggestions pane
const rev = { xKey: "name", rows: ["Jan 26","Feb 26","Mar 26","Apr 26","May 26","Jun 26","Jul 26"].map((n, i) => ({ name: n, Actuals: 40 + i, "AOP Target": 41 })), seriesNames: ["Actuals", "AOP Target"] };
const ideas = chartIdeas("Revenue", rev).map(i => i.key);
ok(ideas.includes("cumulative") && ideas.includes("variance"), "monthly actual+plan -> cumulative and variance ideas");
const v = chartIdeas("Revenue", rev).find(i => i.key === "variance")!;
ok(v.rows[0]["Actuals vs AOP Target"] === -1, "variance = actual - plan");
ok(v.rows.length === 7 && chartIdeas("R", { ...rev, rows: [...rev.rows, { name: "Aug 26", Actuals: null as any, "AOP Target": 41 }] }).find(i => i.key === "variance")!.rows.length === 7, "variance skips periods without actuals");
ok(!suggestTypes("line", rev).some(t => t.type === "stacked-area") && !chartIdeas("Revenue", rev).some(i => i.key === "share" || i.key === "mix"), "versions (Actual/AOP) never stacked or sliced");
const hc = { xKey: "name", rows: rev.rows.map((r, i) => ({ name: r.name, Headcount: 73000 + i, "Open Positions": 500 })), seriesNames: ["Headcount", "Open Positions"] };
ok(chartIdeas("Headcount", hc).length === 0, "balances (headcount) get no cumulative/share ideas");
const bridge = { xKey: "name", rows: ["Upstream","Downstream","Gas","Trading","Corporate","Elims","Other","Group"].map((n, i) => ({ name: n, v: 10 + i })), seriesNames: ["v"] };
ok(!suggestTypes("waterfall", bridge).some(t => t.type === "line") && chartIdeas("EBIT bridge", bridge, "waterfall").length === 0, "category bridge: no line, no ideas");
const lf = learnFormat(v => `USD ${(v / 1000).toFixed(1)}B`); ok(lf.fmtSrc === "USD #" && lf.fmtScale === 1e6, "learnFormat: USD M values -> B");
ok(!suggestTypes("line", rev).some(t => t.type === "line"), "current type not re-suggested");


// Card -> gallery adapter (all 3 phases)
const base = demoData();
const ar = adaptCard({ ...rev, rows: [...rev.rows, { name: "Aug 26", Actuals: null as any, "AOP Target": 41 }] }, "Revenue", base);
ok(adaptable("gauge", ar) && adaptable("bullet", ar) && ar.attainment!.pct > 100, "actual+plan -> gauge/bullet, attainment over actual periods only");
ok(!adaptable("treemap", ar) && !adaptable("sankey", ar), "versions never become hierarchy/flow");
const parts5 = { xKey: "name", rows: ["Jan 26","Feb 26","Mar 26","Apr 26","May 26","Jun 26","Jul 26","Aug 26","Sep 26","Oct 26","Nov 26","Dec 26"].map((n, i) => ({ name: n, Ops: 900 + i, Expl: 400, Trading: 200 + i })), seriesNames: ["Ops", "Expl", "Trading"] };
const ap = adaptCard(parts5, "OpEx by cost center", base);
ok(["treemap", "sankey", "boxplot", "scatter", "bump", "heatmap"].every(t => adaptable(t, ap)) && !adaptable("gauge", ap), "parts -> hierarchy, flow, dist, points, rank, matrix; no KPI without plan");
ok(!adaptable("candlestick", ap) && !adaptable("calendar-heatmap", ap), "daily/ohlc types are gallery-only");
ok(chartIdeas("Revenue", rev).some(i => i.type === "gauge") && chartIdeas("Revenue", rev).some(i => i.type === "bullet"), "suggestions include gauge + bullet for actual vs plan");
ok(adaptable("waterfall", adaptCard(bridge, "EBIT bridge", base)), "category series -> waterfall");

console.log(fail ? `\n${fail} FAILED` : "\nALL PASS");
process.exit(fail ? 1 : 0);
