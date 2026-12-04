import { CURRENT_FY, firstOpenPeriod } from "../version-time";
import { DEFAULT_CLOSE_PERIOD } from "../fiscal";
import { CONFIG } from "@/lib/industry-config-data";
const FCL = CONFIG.versions.find(v => v.type === "FORECAST")?.label ?? "Forecast";
const CY = CONFIG.fiscalYear.currentYear;
// SNOWCANVAS frame registry — shared by the canvas editor, the frame-data route and
// Prompt-to-Canvas validation. Frames are scoped live queries on the CANVAS secure views.

export type FrameType = "GRID" | "CHART" | "KPI" | "DRIVER_INPUT" | "SCENARIO_COMPARE" | "NARRATIVE" | "AI_INSIGHT" | "SANKEY";
export type Measure = "revenue" | "cogs" | "gp" | "opex" | "ebitda" | "da" | "ebit" | "shipments";
export type Dim = "entity" | "business_line" | "month" | "quarter";

export type FrameConfig = {
  measure?: Measure;
  dim?: Dim;
  entity?: string;          // filter: legal entity
  businessLine?: string;    // filter: business line
  versions?: number[];      // 1 = Actuals, 2 = Budget, 3 = Q3 Forecast
  chart?: "bar" | "line" | "stacked";
  text?: string;            // NARRATIVE body (user-editable)
  pct?: number;             // DRIVER_INPUT: last applied % change
};
export type Frame = { id: string; type: FrameType; title: string; x: number; y: number; w: number; h: number; config: FrameConfig };
export type FrameLink = { source: string; target: string; type: "FILTER" | "DRIVER" | "DRILL" };
export type Canvas = { id: string; name: string; persona?: string; versionId: number; prompt?: string; frames: Frame[]; links: FrameLink[] };

export const YEAR = CURRENT_FY;
export const SWITCH = firstOpenPeriod(DEFAULT_CLOSE_PERIOD);   // forecast switchover: AC before, FC from here
export const VERSIONS: Record<number, string> = { 1: "Actuals", 2: "Budget", 3: FCL };
export const MEASURES: Record<Measure, { label: string; cost?: boolean; unit?: "eur" | "count" }> = {
  revenue: { label: "Revenue" }, cogs: { label: "Cost of sales", cost: true }, gp: { label: "Gross profit" },
  opex: { label: "Operating expenses", cost: true }, ebitda: { label: "EBITDA" }, da: { label: "D&A", cost: true },
  ebit: { label: "EBIT" }, shipments: { label: "Shipments", unit: "count" },
};
export const DIMS: Record<Dim, string> = { entity: "Legal entity", business_line: "Business line", month: "Month", quarter: "Quarter" };

export const FRAME_TYPES: Record<FrameType, { label: string; w: number; h: number; hint: string }> = {
  KPI: { label: "KPI tile", w: 3, h: 4, hint: "Actual vs plan vs ML forecast" },
  CHART: { label: "Chart", w: 6, h: 8, hint: "Measure by dimension and version" },
  GRID: { label: "Planning grid", w: 6, h: 8, hint: "Editable grid with write-back" },
  DRIVER_INPUT: { label: "Driver input", w: 3, h: 6, hint: "% driver → override → recalc" },
  SCENARIO_COMPARE: { label: "Scenario compare", w: 6, h: 8, hint: "Base / up / down + V×P bridge" },
  NARRATIVE: { label: "Narrative", w: 6, h: 6, hint: "Cortex commentary, editable" },
  AI_INSIGHT: { label: "AI insight", w: 6, h: 6, hint: "Variance outliers and drivers" },
  SANKEY: { label: "Sankey", w: 6, h: 8, hint: "Revenue → costs → EBIT flow" },
};

const MEASURE_IDS = Object.keys(MEASURES) as Measure[];
const DIM_IDS = Object.keys(DIMS) as Dim[];
const TYPE_IDS = Object.keys(FRAME_TYPES) as FrameType[];
export const uid = (p = "f") => p + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** Validate/normalise an untrusted frame (Prompt-to-Canvas output, saved JSON). Returns null when unusable. */
export function sanitizeFrame(f: any): Frame | null {
  if (!f || !TYPE_IDS.includes(f.type)) return null;
  const t = FRAME_TYPES[f.type as FrameType];
  const c = f.config || {};
  const int = (v: any, lo: number, hi: number, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const config: FrameConfig = {};
  if (MEASURE_IDS.includes(c.measure)) config.measure = c.measure;
  if (DIM_IDS.includes(c.dim)) config.dim = c.dim;
  if (typeof c.entity === "string" && c.entity) config.entity = c.entity.slice(0, 80);
  if (typeof c.businessLine === "string" && c.businessLine) config.businessLine = c.businessLine.slice(0, 80);
  if (Array.isArray(c.versions)) config.versions = c.versions.map(Number).filter((v: number) => VERSIONS[v]).slice(0, 3);
  if (["bar", "line", "stacked"].includes(c.chart)) config.chart = c.chart;
  if (typeof c.text === "string") config.text = c.text.slice(0, 4000);
  if (Number.isFinite(Number(c.pct))) config.pct = Number(c.pct);
  if (["KPI", "CHART", "GRID", "DRIVER_INPUT"].includes(f.type) && !config.measure) config.measure = f.type === "DRIVER_INPUT" ? "revenue" : "ebit";
  if (["CHART", "GRID"].includes(f.type) && !config.dim) config.dim = f.type === "GRID" ? "business_line" : "month";
  const w = int(f.w, 2, 12, t.w);
  return {
    id: typeof f.id === "string" && /^[a-z0-9_]{3,40}$/i.test(f.id) ? f.id : uid(),
    type: f.type, title: String(f.title || t.label).slice(0, 120),
    x: int(f.x, 0, 12 - w, 0), y: int(f.y, 0, 200, 0), w, h: int(f.h, 3, 24, t.h), config,
  };
}

/** Pack frames left→right, top→bottom on the 12-column grid (used after Prompt-to-Canvas). */
export function pack(frames: Frame[]): Frame[] {
  let x = 0, y = 0, rowH = 0;
  return frames.map(f => {
    if (x + f.w > 12) { x = 0; y += rowH; rowH = 0; }
    const out = { ...f, x, y };
    x += f.w; rowH = Math.max(rowH, f.h);
    return out;
  });
}

const F = (type: FrameType, title: string, config: FrameConfig = {}, w?: number, h?: number) =>
  sanitizeFrame({ type, title, config, w: w ?? FRAME_TYPES[type].w, h: h ?? FRAME_TYPES[type].h })!;

/** Persona starter canvases (from persona specs: what each leader decides on). */
export const PERSONA_CANVASES: { id: string; persona: string; name: string; build: () => Frame[] }[] = [
  { id: "cfo", persona: "CFO", name: "CFO — FY2026 landing & EBIT gap", build: () => [
    F("KPI", "Revenue FY2026", { measure: "revenue" }), F("KPI", "EBIT FY2026", { measure: "ebit" }),
    F("KPI", "Gross profit FY2026", { measure: "gp" }), F("KPI", "Shipments FY2026", { measure: "shipments" }),
    F("SCENARIO_COMPARE", "EBIT scenarios & V×P revenue bridge", { measure: "revenue" }),
    F("SANKEY", `Where FY${CY} revenue goes (${FCL})`, {}),
    F("CHART", "EBIT by month — AC/FC vs Budget", { measure: "ebit", dim: "month", versions: [3, 2], chart: "line" }),
    F("NARRATIVE", "Variance commentary", {}),
    F("DRIVER_INPUT", "Q4 revenue driver", { measure: "revenue" }), F("AI_INSIGHT", "Variance outliers", { measure: "ebit" }, 9),
  ] },
  { id: "coo", persona: "COO", name: "COO — volume, cost to serve & network", build: () => [
    F("KPI", "Shipments FY2026", { measure: "shipments" }), F("KPI", "Cost of sales FY2026", { measure: "cogs" }),
    F("KPI", "Opex FY2026", { measure: "opex" }), F("KPI", "EBITDA FY2026", { measure: "ebitda" }),
    F("CHART", "Cost of sales by business line", { measure: "cogs", dim: "business_line", versions: [3, 2] }),
    F("GRID", "Cost of sales plan — business line × quarter", { measure: "cogs", dim: "business_line" }),
    F("DRIVER_INPUT", "Q4 cost driver", { measure: "cogs" }), F("AI_INSIGHT", "Cost outliers", { measure: "cogs" }, 9),
  ] },
  { id: "cco", persona: "CCO", name: "CCO — revenue growth & mix", build: () => [
    F("KPI", "Revenue FY2026", { measure: "revenue" }), F("KPI", "Shipments FY2026", { measure: "shipments" }),
    F("KPI", "Gross profit FY2026", { measure: "gp" }), F("KPI", "EBIT FY2026", { measure: "ebit" }),
    F("SCENARIO_COMPARE", "Revenue V×P bridge Budget → Forecast", { measure: "revenue" }),
    F("CHART", "Revenue by business line", { measure: "revenue", dim: "business_line", versions: [3, 2, 1] }),
    F("GRID", "Revenue plan — entity × quarter", { measure: "revenue", dim: "entity" }),
    F("DRIVER_INPUT", "Q4 revenue driver", { measure: "revenue" }), F("NARRATIVE", "Commercial commentary", {}, 9),
  ] },
  { id: "chro", persona: "CHRO", name: "CHRO — people cost in opex", build: () => [
    F("KPI", "Opex FY2026", { measure: "opex" }), F("KPI", "EBITDA FY2026", { measure: "ebitda" }),
    F("KPI", "Revenue FY2026", { measure: "revenue" }), F("KPI", "Shipments FY2026", { measure: "shipments" }),
    F("CHART", "Opex by entity", { measure: "opex", dim: "entity", versions: [3, 2] }),
    F("GRID", "Opex plan — entity × quarter", { measure: "opex", dim: "entity" }),
    F("DRIVER_INPUT", "Q4 opex driver", { measure: "opex" }), F("NARRATIVE", "People cost commentary", {}, 9),
  ] },
  { id: "cmo", persona: "CMO", name: "CMO — segment & lane growth", build: () => [
    F("KPI", "Revenue FY2026", { measure: "revenue" }), F("KPI", "Gross profit FY2026", { measure: "gp" }),
    F("KPI", "Shipments FY2026", { measure: "shipments" }), F("KPI", "EBIT FY2026", { measure: "ebit" }),
    F("CHART", "Revenue by quarter", { measure: "revenue", dim: "quarter", versions: [3, 2, 1] }),
    F("SANKEY", "Revenue to EBIT flow", {}), F("NARRATIVE", "Growth commentary", {}, 12),
  ] },
];

export function starterCanvas(id: string): Canvas | null {
  const p = PERSONA_CANVASES.find(x => x.id === id);
  return p ? { id: p.id, name: p.name, persona: p.persona, versionId: 3, frames: pack(p.build()), links: [] } : null;
}

/** Plain-language description of the frame grammar for Prompt-to-Canvas. */
export const FRAME_GRAMMAR = `Frame types: ${TYPE_IDS.map(t => `${t} (${FRAME_TYPES[t].hint})`).join("; ")}.
config.measure one of: ${MEASURE_IDS.join(", ")}. config.dim one of: ${DIM_IDS.join(", ")}.
config.versions: array of 1 (Actuals), 2 (Budget), 3 (Q3 Forecast). config.chart: bar | line | stacked.
Optional filters config.entity (legal entity name) and config.businessLine. Width w in 12-column units (KPI 3, charts 6, narrative 6-12), height h in rows of 40px (KPI 4, charts 8).`;
