// SNOWCANVAS server: frame queries on the CANVAS secure views (data in place), write-back
// through FACT_OVERRIDE, and the lineage context used by "Why?". Server-only.
import { executeQuery } from "@/lib/snowflake";
import { fiscalPeriods, toFiscalOrder } from "../fiscal";
import { Frame, FrameConfig, Measure, Dim, MEASURES, VERSIONS, YEAR, SWITCH } from "./frames";
import { CONFIG } from "@/lib/industry-config-data";
const FCL = CONFIG.versions.find(v => v.type === "FORECAST")?.label ?? "Forecast";
const CY = CONFIG.fiscalYear.currentYear;

const DB = process.env.SNOWFLAKE_DATABASE || "SDP_INSUREME";
export const V = { plan: `${DB}.CANVAS.SV_PLAN`, ops: `${DB}.CANVAS.SV_OPS`, ml: `${DB}.CANVAS.SV_FORECAST` };
export const Q4 = ["2026-10", "2026-11", "2026-12"];
const CAL_LBL = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_LBL = toFiscalOrder(CAL_LBL);
export type Scenario = "base" | "up" | "down";

const KEY: Record<Dim, string> = {
  entity: "ENTITY", business_line: "BUSINESS_LINE", month: "PERIOD",
  quarter: "'Q' || CEIL(TO_NUMBER(RIGHT(PERIOD, 2)) / 3)",
};
type Pnl = { rev: number; cogs: number; opex: number; da: number; ship: number; masked?: boolean };
const blank = (): Pnl => ({ rev: 0, cogs: 0, opex: 0, da: 0, ship: 0 });
export function measureOf(p: Pnl, m: Measure): number | null {
  if (p.masked && m !== "shipments") return null;
  switch (m) {
    case "revenue": return p.rev; case "cogs": return p.cogs; case "opex": return p.opex; case "da": return p.da;
    case "gp": return p.rev - p.cogs; case "ebitda": return p.rev - p.cogs - p.opex; case "ebit": return p.rev - p.cogs - p.opex - p.da;
    case "shipments": return p.ship;
  }
}

function where(c: FrameConfig, binds: any[], alias = "") {
  const w = [`${alias}FISCAL_YEAR = ${YEAR}`];
  if (c.entity) { w.push(`${alias}ENTITY = ?`); binds.push(c.entity); }
  if (c.businessLine) { w.push(`${alias}BUSINESS_LINE = ?`); binds.push(c.businessLine); }
  return w.join(" AND ");
}

/** P&L base lines + shipments by (version, key). One plan query and one ops query, run in parallel. */
export async function pnlBy(c: FrameConfig, dim: Dim | null, versions: number[]): Promise<{ rows: Map<string, Pnl>; sql: string }> {
  const k = dim ? KEY[dim] : "'ALL'";
  const vs = versions.map(Number).filter(v => VERSIONS[v]).join(",") || "3";
  const b1: any[] = [], b2: any[] = [];
  const sqlPlan = `SELECT VERSION_ID AS V, ${k} AS K,
  SUM(IFF(MODULE = 'revenue', AMOUNT, 0)) AS REV, SUM(IFF(MODULE = 'cogs', AMOUNT, 0)) AS COGS,
  SUM(IFF(MODULE = 'opex', AMOUNT, 0)) AS OPEX, SUM(IFF(MODULE = 'da', AMOUNT, 0)) AS DA,
  COUNT_IF(AMOUNT IS NULL) AS MASKED
FROM ${V.plan} WHERE ${where(c, b1)} AND VERSION_ID IN (${vs}) AND MODULE IN ('revenue','cogs','opex','da') GROUP BY 1, 2`;
  const sqlOps = `SELECT VERSION_ID AS V, ${k} AS K, SUM(SHIPMENTS) AS SHIP FROM ${V.ops} WHERE ${where(c, b2)} AND VERSION_ID IN (${vs}) GROUP BY 1, 2`;
  const [plan, ops] = await Promise.all([executeQuery<any>(sqlPlan, b1), executeQuery<any>(sqlOps, b2).catch(() => [] as any[])]); // SV_OPS is optional (volume driver table)
  const rows = new Map<string, Pnl>();
  const at = (v: any, key: any) => { const id = `${v}|${key}`; if (!rows.has(id)) rows.set(id, blank()); return rows.get(id)!; };
  for (const r of plan) Object.assign(at(r.V, r.K), { rev: +r.REV || 0, cogs: +r.COGS || 0, opex: +r.OPEX || 0, da: +r.DA || 0, masked: Number(r.MASKED) > 0 });
  for (const r of ops) at(r.V, r.K).ship = +r.SHIP || 0;
  return { rows, sql: `${sqlPlan};\n${sqlOps}` };
}

/** ML volume ratios for Q4 2026: ML forecast (P10/P50/P90) ÷ Q3 Forecast shipments, per month. */
let mlCache: { at: number; p: Promise<Record<string, { p10: number; p50: number; p90: number }>> } | null = null;
export function mlRatios(_c: FrameConfig) {
  if (!mlCache || Date.now() - mlCache.at > 60_000) mlCache = { at: Date.now(), p: mlRatiosQuery().catch(() => ({})) }; // no ML forecast → ratio 1 (ML = forecast)
  return mlCache.p;
}
async function mlRatiosQuery() {
  // ML forecast is at network level; with an entity/business-line filter the network ratio is applied to the slice.
  const rows = await executeQuery<any>(`SELECT f.PERIOD, SUM(f.SHIPMENTS_P10) AS P10, SUM(f.SHIPMENTS_FORECAST) AS P50, SUM(f.SHIPMENTS_P90) AS P90,
  (SELECT SUM(o.SHIPMENTS) FROM ${V.ops} o WHERE o.VERSION_ID = 3 AND o.PERIOD = f.PERIOD) AS FC
FROM ${V.ml} f WHERE f.PERIOD IN ('${Q4.join("','")}') GROUP BY 1 ORDER BY 1`);
  return Object.fromEntries(rows.map(r => [r.PERIOD, { p10: +r.P10 / +r.FC, p50: +r.P50 / +r.FC, p90: +r.P90 / +r.FC }])) as Record<string, { p10: number; p50: number; p90: number }>;
}

/** Volume-driven Q4 delta of a measure for a volume ratio per month (revenue & cost of sales scale with shipments). */
function volDelta(month: Map<string, Pnl>, m: Measure, ratio: (p: string) => number) {
  let d = 0;
  for (const p of Q4) {
    const x = month.get(`3|${p}`); if (!x) continue; const r = ratio(p) - 1;
    const s: Pnl = { rev: x.rev * r, cogs: x.cogs * r, opex: 0, da: 0, ship: x.ship * r };
    d += measureOf(s, m) ?? 0;
  }
  return d;
}

const fyOf = (rows: Map<string, Pnl>, v: number, filter?: (k: string) => boolean) => {
  const t = blank(); let masked = false;
  rows.forEach((p, id) => { const [vv, k] = id.split("|"); if (+vv !== v || (filter && !filter(k))) return; t.rev += p.rev; t.cogs += p.cogs; t.opex += p.opex; t.da += p.da; t.ship += p.ship; masked ||= !!p.masked; });
  return { ...t, masked };
};

export async function frameData(f: Frame, ctx: { versionId: number; scenario: Scenario }): Promise<{ data: any; sql: string }> {
  const c = f.config, m: Measure = c.measure || "ebit";
  const scen = async () => {
    if (ctx.scenario === "base") return null;
    const r = await mlRatios(c); return (p: string) => (ctx.scenario === "up" ? r[p]?.p90 : r[p]?.p10) ?? 1;
  };
  switch (f.type) {
    case "KPI": {
      const [{ rows, sql }, r] = await Promise.all([pnlBy(c, "month", [1, 2, 3]), mlRatios(c)]);
      const ytd = (k: string) => k < SWITCH;
      const ac = measureOf(fyOf(rows, 1, ytd), m), buYtd = measureOf(fyOf(rows, 2, ytd), m);
      const bu = measureOf(fyOf(rows, 2), m), fc = measureOf(fyOf(rows, 3), m);
      const ml = fc == null ? null : fc + volDelta(rows, m, p => r[p]?.p50 ?? 1);
      const lo = fc == null ? null : fc + volDelta(rows, m, p => r[p]?.p10 ?? 1), hi = fc == null ? null : fc + volDelta(rows, m, p => r[p]?.p90 ?? 1);
      const spark = MONTH_LBL.map((_, i) => measureOf(rows.get(`3|${fiscalPeriods(YEAR)[i]}`) || blank(), m));
      return { data: { ac, buYtd, bu, fc, ml, mlLo: Math.min(lo ?? 0, hi ?? 0), mlHi: Math.max(lo ?? 0, hi ?? 0), spark, masked: ac == null }, sql: sql + `;\n-- ML band: ${V.ml} P10/P50/P90 ÷ FC shipments for ${Q4.join(", ")}` };
    }
    case "CHART": {
      const versions = c.versions?.length ? c.versions : [3, 2];
      const dim = c.dim || "month";
      const { rows, sql } = await pnlBy(c, dim, versions);
      const keys = [...new Set([...rows.keys()].map(id => id.split("|")[1]))].sort();
      const sf = await scen();
      return { data: { keys: dim === "month" ? keys.map(k => CAL_LBL[+k.slice(5) - 1]) : keys, series: versions.map(v => ({ name: VERSIONS[v], values: keys.map(k => {
        const p = rows.get(`${v}|${k}`); if (!p) return null;
        if (sf && v === 3 && Q4.includes(k)) { const r = sf(k) - 1; return measureOf({ ...p, rev: p.rev * (1 + r), cogs: p.cogs * (1 + r), ship: p.ship * (1 + r) }, m); }
        return measureOf(p, m);
      }) })) }, sql };
    }
    case "GRID": {
      const dim: Dim = c.dim === "entity" ? "entity" : "business_line";
      const b: any[] = [];
      const sql = `SELECT ${KEY[dim]} AS K, 'Q' || CEIL(TO_NUMBER(RIGHT(PERIOD, 2)) / 3) AS Q, VERSION_ID AS V,
  SUM(IFF(MODULE = 'revenue', AMOUNT, 0)) AS REV, SUM(IFF(MODULE = 'cogs', AMOUNT, 0)) AS COGS,
  SUM(IFF(MODULE = 'opex', AMOUNT, 0)) AS OPEX, SUM(IFF(MODULE = 'da', AMOUNT, 0)) AS DA, COUNT_IF(AMOUNT IS NULL) AS MASKED
FROM ${V.plan} WHERE ${where(c, b)} AND VERSION_ID IN (2, 3) AND MODULE IN ('revenue','cogs','opex','da') GROUP BY 1, 2, 3 ORDER BY 1, 2`;
      const rs = await executeQuery<any>(sql, b);
      const out: Record<string, any> = {};
      for (const r of rs) {
        const row = (out[r.K] ||= { key: r.K, q: {}, bu: 0, fc: 0 });
        const val = measureOf({ rev: +r.REV, cogs: +r.COGS, opex: +r.OPEX, da: +r.DA, ship: 0, masked: Number(r.MASKED) > 0 }, m);
        if (+r.V === 3) { row.q[r.Q] = val; row.fc = val == null ? null : (row.fc ?? 0) + val; } else row.bu = val == null ? null : (row.bu ?? 0) + val;
      }
      return { data: { dim, editable: ["revenue", "cogs", "opex"].includes(m), rows: Object.values(out) }, sql };
    }
    case "DRIVER_INPUT": {
      const { rows, sql } = await pnlBy(c, "month", [3]);
      const q4 = measureOf(fyOf(rows, 3, k => Q4.includes(k)), m), fy = measureOf(fyOf(rows, 3), m);
      const ov = await executeQuery<any>(`SELECT OVERRIDE_ID, PREVIOUS_VALUE, NEW_VALUE, RATIONALE, USER_ID, CREATED_AT FROM ${DB}.PUBLIC.FACT_OVERRIDE
WHERE SIGNAL_SOURCE = 'SNOWCANVAS' AND IS_ACTIVE = TRUE AND MODULE = ? AND DIM_PRIMARY = ? AND DIM_SECONDARY = ? ORDER BY CREATED_AT DESC LIMIT 5`, [m, c.entity || "ALL", c.businessLine || "ALL"]);
      return { data: { q4, fy, writable: ["revenue", "cogs", "opex"].includes(m), overrides: ov }, sql };
    }
    case "SCENARIO_COMPARE": {
      const [{ rows }, r] = await Promise.all([pnlBy(c, "month", [2, 3]), mlRatios(c)]);
      const b: any[] = [];
      const sqlB = `SELECT BUSINESS_LINE AS K, VERSION_ID AS V, SUM(REVENUE) AS REV, SUM(SHIPMENTS) AS SHIP FROM ${V.ops} WHERE ${where(c, b)} AND VERSION_ID IN (2, 3) GROUP BY 1, 2`;
      const bl = await executeQuery<any>(sqlB, b).catch(() => [] as any[]);
      const by: Record<string, any> = {};
      for (const x of bl) (by[x.K] ||= {})[x.V] = { rev: x.REV == null ? NaN : +x.REV, ship: +x.SHIP };
      let vol = 0, price = 0, bu = 0, fc = 0, masked = false;
      for (const k of Object.keys(by)) {
        const a = by[k][2], z = by[k][3]; if (!a || !z) continue;
        if (!Number.isFinite(a.rev) || !Number.isFinite(z.rev)) { masked = true; continue; }
        const pa = a.ship ? a.rev / a.ship : 0, pz = z.ship ? z.rev / z.ship : 0;
        vol += (z.ship - a.ship) * pa; price += (pz - pa) * z.ship; bu += a.rev; fc += z.rev;
      }
      const fcE = measureOf(fyOf(rows, 3), "ebit"), buE = measureOf(fyOf(rows, 2), "ebit");
      const sc = (k: "p10" | "p50" | "p90") => fcE == null ? null : fcE + volDelta(rows, "ebit", p => r[p]?.[k] ?? 1);
      return { data: { masked, bridge: masked ? null : { bu, vol, price, fc }, scenarios: [
        { name: "Budget", ebit: buE }, { name: "Down (ML P10)", ebit: sc("p10") }, { name: "Base (Q3 FC)", ebit: fcE }, { name: "Up (ML P90)", ebit: sc("p90") }] },
        sql: `${sqlB};\n-- EBIT scenarios: ${V.plan} FY${YEAR} + Q4 volume ratios from ${V.ml}` };
    }
    case "SANKEY": {
      const v = ctx.versionId === 2 ? 2 : 3;
      const { rows, sql } = await pnlBy(c, "month", [v]);
      let p = fyOf(rows, v);
      const sf = v === 3 ? await scen() : null;
      if (sf) { const d = (mm: Measure) => volDelta(rows, mm, sf); p = { ...p, rev: p.rev + d("revenue"), cogs: p.cogs + d("cogs") }; }
      return { data: { version: VERSIONS[v], masked: !!p.masked, rev: p.rev, cogs: p.cogs, opex: p.opex, da: p.da, ebit: p.rev - p.cogs - p.opex - p.da }, sql };
    }
    case "AI_INSIGHT": {
      const b: any[] = [];
      const sql = `SELECT ENTITY AS E, BUSINESS_LINE AS B, VERSION_ID AS V,
  SUM(IFF(MODULE = 'revenue', AMOUNT, 0)) AS REV, SUM(IFF(MODULE = 'cogs', AMOUNT, 0)) AS COGS,
  SUM(IFF(MODULE = 'opex', AMOUNT, 0)) AS OPEX, SUM(IFF(MODULE = 'da', AMOUNT, 0)) AS DA, COUNT_IF(AMOUNT IS NULL) AS MASKED
FROM ${V.plan} WHERE ${where(c, b)} AND VERSION_ID IN (2, 3) AND MODULE IN ('revenue','cogs','opex','da') GROUP BY 1, 2, 3`;
      const rs = await executeQuery<any>(sql, b);
      const cell: Record<string, any> = {};
      for (const r of rs) (cell[`${r.E}|${r.B}`] ||= { entity: r.E, bl: r.B })[+r.V] = measureOf({ rev: +r.REV, cogs: +r.COGS, opex: +r.OPEX, da: +r.DA, ship: 0, masked: Number(r.MASKED) > 0 }, m);
      const list = Object.values(cell).filter((x: any) => x[2] != null && x[3] != null).map((x: any) => ({ entity: x.entity, bl: x.bl, bu: x[2], fc: x[3], delta: x[3] - x[2] }));
      const mean = list.reduce((s, x) => s + x.delta, 0) / Math.max(1, list.length);
      const sd = Math.sqrt(list.reduce((s, x) => s + (x.delta - mean) ** 2, 0) / Math.max(1, list.length)) || 1;
      const top = list.map(x => ({ ...x, z: (x.delta - mean) / sd })).sort((a, z) => Math.abs(z.delta) - Math.abs(a.delta)).slice(0, 6);
      return { data: { masked: list.length === 0 && rs.length > 0, items: top, total: list.reduce((s, x) => s + x.delta, 0) }, sql };
    }
    case "NARRATIVE": return { data: { text: c.text || "" }, sql: "" };
  }
}

/** Driver write-back: scale the Q4 2026 Q3-Forecast rows of a base module, audited in FACT_OVERRIDE. */
export async function applyDriver(c: FrameConfig, pct: number, rationale: string) {
  const m = c.measure;
  if (!m || !["revenue", "cogs", "opex"].includes(m)) throw new Error("Only revenue, cost of sales and opex are writable");
  if (!Number.isFinite(pct) || Math.abs(pct) > 50) throw new Error("Driver must be between −50% and +50%");
  return scale(m, c.entity || "ALL", c.businessLine || "ALL", 1 + pct / 100, rationale || `SnowCanvas driver ${pct >= 0 ? "+" : ""}${pct}% on Q4 ${MEASURES[m].label}`);
}

/** Grid cell write-back: set the Q4 total of a member to a target value (proportional breakback). */
export async function setCell(c: FrameConfig, dim: Dim, key: string, target: number) {
  const m = c.measure;
  if (!m || !["revenue", "cogs", "opex"].includes(m)) throw new Error("Only revenue, cost of sales and opex are writable");
  const ent = dim === "entity" ? key : c.entity || "ALL", bl = dim === "business_line" ? key : c.businessLine || "ALL";
  const cur = await sliceTotal(m, ent, bl);
  if (!cur) throw new Error("No Q4 forecast rows for this cell");
  return scale(m, ent, bl, target / cur, `SnowCanvas grid edit: Q4 ${MEASURES[m].label} ${key} → ${Math.round(target)}`);
}

const sliceWhere = (ent: string, bl: string) =>
  `VERSION_ID = 3 AND MODULE = ? AND PERIOD IN ('${Q4.join("','")}')${ent !== "ALL" ? " AND DIM_PRIMARY = ?" : ""}${bl !== "ALL" ? " AND DIM_SECONDARY = ?" : ""}`;
const sliceBinds = (m: string, ent: string, bl: string) => [m, ...(ent !== "ALL" ? [ent] : []), ...(bl !== "ALL" ? [bl] : [])];
async function sliceTotal(m: string, ent: string, bl: string) {
  const r = await executeQuery<any>(`SELECT SUM(AMOUNT) AS S FROM ${DB}.PUBLIC.FACT_PLAN_ENTRY WHERE ${sliceWhere(ent, bl)}`, sliceBinds(m, ent, bl));
  return Number(r[0]?.S) || 0;
}

async function scale(m: string, ent: string, bl: string, factor: number, rationale: string) {
  if (!Number.isFinite(factor) || factor <= 0 || factor > 3) throw new Error("Change out of range");
  const t0 = Date.now();
  const before = await sliceTotal(m, ent, bl);
  await executeQuery(`UPDATE ${DB}.PUBLIC.FACT_PLAN_ENTRY SET AMOUNT = AMOUNT * ?, INPUT_METHOD = 'SNOWCANVAS', UPDATED_AT = CURRENT_TIMESTAMP() WHERE ${sliceWhere(ent, bl)}`, [factor, ...sliceBinds(m, ent, bl)]);
  if (m === "revenue") // keep the volume × price driver table reconciled with the plan
    await executeQuery(`UPDATE ${DB}.PUBLIC.FACT_AGENCY_MONTHLY SET REVENUE = REVENUE * ? WHERE VERSION_ID = 3 AND PERIOD IN ('${Q4.join("','")}')${ent !== "ALL" ? " AND LEGAL_ENTITY = ?" : ""}${bl !== "ALL" ? " AND BUSINESS_LINE = ?" : ""}`,
      [factor, ...(ent !== "ALL" ? [ent] : []), ...(bl !== "ALL" ? [bl] : [])]).catch(() => null);
  const after = before * factor;
  const id = "sc_ov_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await executeQuery(`INSERT INTO ${DB}.PUBLIC.FACT_OVERRIDE (OVERRIDE_ID, VERSION_ID, ACCOUNT_CODE, MODULE, DIM_PRIMARY, DIM_SECONDARY, DIM_TERTIARY, DIM_QUATERNARY, PERIOD,
  OVERRIDE_TYPE, PREVIOUS_VALUE, NEW_VALUE, CONFIDENCE, RATIONALE, SIGNAL_SOURCE, BREAKBACK_METHOD, SEVERITY, USER_ID, IS_ACTIVE, CREATED_AT)
  SELECT ?, 3, ?, ?, ?, ?, 'ALL', 'ALL', '2026-Q4', 'SNOWCANVAS_DRIVER', ?, ?, 1, ?, 'SNOWCANVAS', 'PROPORTIONAL', 'info', CURRENT_USER(), TRUE, CURRENT_TIMESTAMP()`,
    [id, `${m}:*`, m, ent, bl, before, after, rationale.slice(0, 500)]);
  await executeQuery(`INSERT INTO ${DB}.PUBLIC.FACT_PLAN_ENTRY_HISTORY (HISTORY_ID, ACCOUNT_CODE, MODULE, DIM_PRIMARY, PERIOD, AMOUNT_BEFORE, AMOUNT_AFTER, ACTION, INPUT_METHOD, CHANGED_BY, CHANGED_AT, CHANGE_REASON)
  SELECT ?, ?, ?, ?, '2026-Q4', ?, ?, 'SCALE', 'SNOWCANVAS', CURRENT_USER(), CURRENT_TIMESTAMP(), ?`, [id, `${m}:*`, m, ent, before, after, rationale.slice(0, 500)]).catch(() => null);
  return { overrideId: id, before, after, ms: Date.now() - t0 };
}

export async function undoOverride(id: string) {
  const r = await executeQuery<any>(`SELECT MODULE, DIM_PRIMARY, DIM_SECONDARY, PREVIOUS_VALUE, NEW_VALUE FROM ${DB}.PUBLIC.FACT_OVERRIDE WHERE OVERRIDE_ID = ? AND SIGNAL_SOURCE = 'SNOWCANVAS' AND IS_ACTIVE = TRUE`, [id]);
  const o = r[0]; if (!o) throw new Error("Override not found or already undone");
  const res = await scale(o.MODULE, o.DIM_PRIMARY, o.DIM_SECONDARY, Number(o.PREVIOUS_VALUE) / Number(o.NEW_VALUE), `Undo ${id}`);
  await executeQuery(`UPDATE ${DB}.PUBLIC.FACT_OVERRIDE SET IS_ACTIVE = FALSE WHERE OVERRIDE_ID IN (?, ?)`, [id, res.overrideId]);
  return res;
}

/** Lineage context for "Why?": calc chain, recent overrides on the slice and the GL accounts behind the actuals. */
export async function lineage(c: FrameConfig) {
  const m = c.measure || "ebit";
  const mods = m === "revenue" ? ["revenue"] : m === "cogs" ? ["cogs"] : m === "opex" ? ["opex"] : m === "da" ? ["da"] : m === "gp" ? ["revenue", "cogs"] : ["revenue", "cogs", "opex", "da"];
  const b: any[] = [];
  const gl = await executeQuery<any>(`SELECT STATEMENT_SECTION, ACCOUNT_CODE, ANY_VALUE(ACCOUNT_NAME) AS NAME, ROUND(SUM(AMOUNT)) AS AC_YTD
FROM ${DB}.CANVAS.SV_ACTUALS WHERE ${where(c, b)} GROUP BY 1, 2 ORDER BY ABS(SUM(AMOUNT)) DESC LIMIT 12`, b).catch(() => []);
  const ov = await executeQuery<any>(`SELECT MODULE, DIM_PRIMARY, DIM_SECONDARY, PERIOD, ROUND(PREVIOUS_VALUE) AS PREV, ROUND(NEW_VALUE) AS NEW, RATIONALE, USER_ID, CREATED_AT
FROM ${DB}.PUBLIC.FACT_OVERRIDE WHERE IS_ACTIVE = TRUE AND MODULE IN ('${mods.join("','")}') ORDER BY CREATED_AT DESC LIMIT 8`).catch(() => []);
  const chain = { revenue: "Revenue = Σ plan entries, module revenue (gross revenue + deductions)", cogs: "Cost of sales = Σ module cogs", opex: "Opex = Σ module opex",
    da: "D&A = Σ module da", gp: "Gross profit = Revenue − Cost of sales", ebitda: "EBITDA = Gross profit − Opex", ebit: "EBIT = EBITDA − D&A", shipments: "Shipments = Σ agency monthly shipments" }[m];
  return { chain, modules: mods, glActuals: gl, overrides: ov, actualsThrough: `closed months (${FCL})` };
}
