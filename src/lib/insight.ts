// ═══════════════════════════════════════════════════════════════
// INSIGHT ANSWER — one answer model for Ask Cortex Analyst and every page agent.
// Grounded (page-content / agent-chat patterns) and live (Cortex Agent
// DATA_AGENT_RUN) answers are both normalised into InsightAnswer so the same
// <InsightAnswerView> renders charts, tables, SQL, reasoning and actions.
// Client-safe: no server imports.
// ═══════════════════════════════════════════════════════════════

export type InsightChartType = "bar" | "line" | "area" | "horizontal-bar" | "stacked-bar" | "pie" | "waterfall";

export interface InsightSeries { key: string; label: string }

export interface InsightChart {
  type: InsightChartType;
  title?: string;
  xKey: string;
  series: InsightSeries[];
  data: Record<string, string | number | null>[];
  unit?: string;            // e.g. "USD M", "%"
}

export interface InsightHighlight { label: string; value: string; delta?: string; direction?: "up" | "down" | "neutral" }

export interface InsightStep {
  kind: "think" | "semantic" | "sql" | "chart" | "skill" | "answer";
  label: string;
  detail?: string;
}

export interface InsightAnswer {
  narrative: string;
  highlights?: InsightHighlight[];
  table?: { headers: string[]; rows: (string | number)[][] } | null;
  chart?: InsightChart | null;
  sql?: string;
  steps?: InsightStep[];
  followUps?: string[];
  source: "grounded" | "live" | "fallback";
  sources?: string[];       // semantic view / tables the answer is grounded on
  elapsedMs?: number;
  proposal?: boolean;
  /** Editorial lead (optional): one headline figure + subtitle, 3–4 bullets. Derived from narrative when absent. */
  headline?: { value: string; subtitle?: string; tone?: "blue" | "gold" | "red" | "green" | "ink" };
  bullets?: string[];
}

// ─── Legacy shapes → InsightAnswer ─────────────────────────────
export interface LegacyAnalyst {
  narrative?: string; answer?: string;
  highlights?: InsightHighlight[];
  table?: { headers: string[]; rows: (string | number)[][] } | null;
  chartType?: "bar" | "line" | null;
  chartData?: { label: string; value: number }[] | null;
  chart?: InsightChart | null;
  sql?: string; followUps?: string[]; steps?: InsightStep[]; sources?: string[];
  source?: InsightAnswer["source"];
}

export function fromLegacyAnalyst(a: LegacyAnalyst, unit?: string): InsightAnswer {
  let chart: InsightChart | null = a.chart ?? null;
  if (!chart && a.chartType && a.chartData?.length) {
    chart = { type: a.chartType, xKey: "label", series: [{ key: "value", label: unit || "Value" }], data: a.chartData, unit };
  }
  return {
    narrative: a.narrative || a.answer || "",
    highlights: a.highlights, table: a.table ?? null, chart, sql: a.sql,
    steps: a.steps, followUps: a.followUps, sources: a.sources, source: a.source || "grounded",
  };
}

/** Grounded (verified) answer → InsightAnswer with a trust trace + sources parsed from its SQL. */
export function groundedInsight(a: LegacyAnalyst, opts?: { unit?: string; agentName?: string }): InsightAnswer {
  const ans = fromLegacyAnalyst(a, opts?.unit);
  const tables = a.sql ? [...new Set([...a.sql.matchAll(/\b(?:FROM|JOIN)\s+([A-Z0-9_$.]+)/gi)].map(m => m[1]))] : [];
  ans.sources = a.sources ?? tables;
  ans.steps = a.steps ?? [
    { kind: "semantic", label: "Matched a verified question on the finance semantic model", detail: opts?.agentName ? `Answered by ${opts.agentName}` : undefined },
    ...(a.sql ? [{ kind: "sql" as const, label: `Verified SQL on ${tables.map(t => t.split(".").pop()).join(", ") || "the semantic view"}` }] : []),
    ...(ans.chart ? [{ kind: "chart" as const, label: "Rendered chart and KPI highlights" }] : []),
    { kind: "answer", label: "Figures tie to the seeded planning cube and module pages" },
  ];
  return ans;
}

/** Page-agent chart ({chartType,label,data,xKey,yKey}) → InsightChart; extra numeric keys become series. */
export function fromChatChart(c: { chartType: string; label: string; data: Record<string, unknown>[]; xKey: string; yKey: string } | null | undefined): InsightChart | null {
  if (!c || !c.data?.length) return null;
  const numeric = Object.keys(c.data[0]).filter(k => k !== c.xKey && typeof c.data[0][k] === "number");
  const keys = [c.yKey, ...numeric.filter(k => k !== c.yKey)];
  const unitMatch = c.label.match(/\(([^)]+)\)\s*$/);
  return {
    type: (["bar", "line", "area", "horizontal-bar", "pie"].includes(c.chartType) ? c.chartType : "bar") as InsightChartType,
    title: c.label.replace(/\s*\([^)]+\)\s*$/, ""),
    xKey: c.xKey,
    series: keys.map(k => ({ key: k, label: prettyKey(k === "value" && keys.length > 1 ? "forecast" : k) })),
    data: c.data as InsightChart["data"],
    unit: unitMatch?.[1],
  };
}

// ─── Result set → table + auto chart ──────────────────────────
export function prettyKey(k: string): string {
  return k.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, m => m.toUpperCase()).replace(/\bUsd\b/g, "USD").replace(/\bId\b/g, "ID");
}

function magnitude(values: number[]): { div: number; suffix: string } {
  const max = Math.max(0, ...values.map(v => Math.abs(v)));
  if (max >= 1e9) return { div: 1e9, suffix: "B" };
  if (max >= 1e6) return { div: 1e6, suffix: "M" };
  if (max >= 1e4) return { div: 1e3, suffix: "K" };
  return { div: 1, suffix: "" };
}

export function fmtNum(v: number, digits = 1): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toFixed(digits)}B`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(digits)}M`;
  if (a >= 1e4) return `${(v / 1e3).toFixed(digits)}K`;
  return Number.isInteger(v) ? v.toLocaleString() : v.toFixed(digits);
}

export interface ResultColumn { name: string; type: string }

/** Build table + best-guess chart from a Snowflake result set (jsonv2 rowType/data). */
export function fromResultSet(cols: ResultColumn[], rows: (string | null)[][], hint?: { type?: InsightChartType; title?: string }): { table: InsightAnswer["table"]; chart: InsightChart | null } {
  const isNum = cols.map(c => ["fixed", "real", "number", "float", "decimal"].includes(c.type.toLowerCase()));
  const parsed = rows.slice(0, 500).map(r => r.map((v, i) => (isNum[i] && v != null ? Number(v) : v ?? "")));
  const table = {
    headers: cols.map(c => prettyKey(c.name)),
    rows: parsed.map(r => r.map((v, i) => (isNum[i] && typeof v === "number" ? fmtNum(v) : String(v)))),
  };
  const textIdx = cols.map((_, i) => i).filter(i => !isNum[i]);
  const numIdx = cols.map((_, i) => i).filter(i => isNum[i]);
  if (!numIdx.length || !textIdx.length || parsed.length < 2) return { table, chart: null };

  const allNums = parsed.flatMap(r => numIdx.map(i => Number(r[i]) || 0));
  const { div, suffix } = magnitude(allNums);
  const scaleV = (v: unknown) => Math.round((Number(v) || 0) / div * 100) / 100;
  const x = textIdx[0];
  let chart: InsightChart;

  // Two dimensions + one measure with few members → pivot second dimension into series
  if (textIdx.length >= 2 && numIdx.length === 1) {
    const s = textIdx[1];
    const members = [...new Set(parsed.map(r => String(r[s])))];
    if (members.length <= 8) {
      const byX = new Map<string, Record<string, string | number | null>>();
      for (const r of parsed) {
        const k = String(r[x]);
        if (!byX.has(k)) byX.set(k, { [cols[x].name]: k });
        byX.get(k)![String(r[s])] = scaleV(r[numIdx[0]]);
      }
      chart = { type: hint?.type || "bar", title: hint?.title, xKey: cols[x].name, series: members.map(m => ({ key: m, label: m })), data: [...byX.values()], unit: suffix };
      return { table, chart: finalize(chart, cols[x].name) };
    }
  }
  chart = {
    type: hint?.type || "bar", title: hint?.title, xKey: cols[x].name,
    series: numIdx.slice(0, 4).map(i => ({ key: cols[i].name, label: prettyKey(cols[i].name) })),
    data: parsed.map(r => Object.fromEntries([[cols[x].name, String(r[x])], ...numIdx.slice(0, 4).map(i => [cols[i].name, scaleV(r[i])])])),
    unit: suffix,
  };
  return { table, chart: finalize(chart, cols[x].name) };
}

function finalize(chart: InsightChart, xName: string): InsightChart {
  // Time-like x axis → line; long labels → horizontal bars
  if (!chart.type || chart.type === "bar") {
    const labels = chart.data.map(d => String(d[xName] ?? ""));
    if (/month|period|date|quarter|year|week/i.test(xName) && chart.data.length > 3) chart.type = "line";
    else if (labels.some(l => l.length > 18) && chart.series.length === 1) chart.type = "horizontal-bar";
  }
  return chart;
}

/** Vega-Lite spec from Cortex Agent data_to_chart → InsightChart (Recharts-renderable). */
export function fromVegaLite(specText: string): InsightChart | null {
  try {
    const spec = JSON.parse(specText);
    const layer = spec.layer?.[0] ?? spec;
    const values: Record<string, unknown>[] = spec.data?.values || layer.data?.values || [];
    const enc = layer.encoding || {};
    const markRaw = typeof layer.mark === "string" ? layer.mark : layer.mark?.type;
    const xF: string | undefined = enc.x?.field; const yF: string | undefined = enc.y?.field;
    const colorF: string | undefined = enc.color?.field || enc.xOffset?.field;
    if (!values.length) return null;
    if (markRaw === "arc") {
      const lab = enc.color?.field, val = enc.theta?.field;
      if (!lab || !val) return null;
      const { div, suffix } = magnitude(values.map(v => Number(v[val]) || 0));
      return { type: "pie", title: spec.title?.text ?? spec.title, xKey: lab, series: [{ key: val, label: prettyKey(val) }], data: values.map(v => ({ [lab]: String(v[lab]), [val]: Math.round((Number(v[val]) || 0) / div * 100) / 100 })), unit: suffix };
    }
    // horizontal when y is nominal and x quantitative
    const horizontal = enc.y?.type === "nominal" && enc.x?.type === "quantitative";
    const dimF = horizontal ? yF : xF; const measF = horizontal ? xF : yF;
    if (!dimF || !measF) return null;
    const { div, suffix } = magnitude(values.map(v => Number(v[measF]) || 0));
    const sc = (v: unknown) => Math.round((Number(v) || 0) / div * 100) / 100;
    const type: InsightChartType = horizontal ? "horizontal-bar" : markRaw === "line" ? "line" : markRaw === "area" ? "area" : "bar";
    const title = typeof spec.title === "string" ? spec.title : spec.title?.text;
    if (colorF && colorF !== dimF) {
      const members = [...new Set(values.map(v => String(v[colorF])))];
      const byX = new Map<string, Record<string, string | number | null>>();
      for (const v of values) {
        const k = String(v[dimF]);
        if (!byX.has(k)) byX.set(k, { [dimF]: k });
        byX.get(k)![String(v[colorF])] = sc(v[measF]);
      }
      return { type: type === "horizontal-bar" && members.length > 1 ? "bar" : type, title, xKey: dimF, series: members.map(m => ({ key: m, label: m })), data: [...byX.values()], unit: suffix };
    }
    return { type, title, xKey: dimF, series: [{ key: measF, label: prettyKey(measF) }], data: values.map(v => ({ [dimF]: String(v[dimF]), [measF]: sc(v[measF]) })), unit: suffix };
  } catch {
    return null;
  }
}

/** CSV export of an answer's table (or chart data when no table). */
export function insightToCsv(a: InsightAnswer): string {
  const esc = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  if (a.table?.headers?.length) return [a.table.headers, ...a.table.rows].map(r => r.map(esc).join(",")).join("\n");
  if (a.chart) {
    const keys = [a.chart.xKey, ...a.chart.series.map(s => s.key)];
    return [keys, ...a.chart.data.map(d => keys.map(k => d[k]))].map(r => r.map(esc).join(",")).join("\n");
  }
  return "";
}

// ─── Insight Board (pinned answers, localStorage) ─────────────
export interface PinnedInsight { id: string; question: string; answer: InsightAnswer; pinnedAt: number }
const PIN_KEY = "sdp_insight_board_v1";
export function getPinnedInsights(): PinnedInsight[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(PIN_KEY) || "[]"); } catch { return []; }
}
export function pinInsight(question: string, answer: InsightAnswer): PinnedInsight {
  const p: PinnedInsight = { id: `pin-${Date.now()}`, question, answer, pinnedAt: Date.now() };
  const all = [p, ...getPinnedInsights()].slice(0, 24);
  localStorage.setItem(PIN_KEY, JSON.stringify(all));
  window.dispatchEvent(new Event("sdp-insights-changed"));
  return p;
}
export function unpinInsight(id: string): void {
  localStorage.setItem(PIN_KEY, JSON.stringify(getPinnedInsights().filter(p => p.id !== id)));
  window.dispatchEvent(new Event("sdp-insights-changed"));
}
