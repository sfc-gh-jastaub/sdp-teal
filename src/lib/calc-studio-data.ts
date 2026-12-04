import { executeQuery } from "@/lib/snowflake";
import { sqlLiteral } from "@/lib/sql-safe";
import { CONFIG } from "@/lib/industry-config-data";
import { evaluateAll, type AccountMeta, type DefMap } from "@/lib/calc-studio-engine";

export const DB = "SDP_INSUREME.PUBLIC";
const FACT_TABLE = `${DB}.FACT_PLAN_ENTRY`;
/** Read source: forecast versions are composed with actuals for their closed months (same as V_PLAN_COMPOSED). */
export const PLAN_TABLE = `(SELECT VERSION_ID, ACCOUNT_CODE, DIM_PRIMARY, DIM_SECONDARY, DIM_TERTIARY, DIM_QUATERNARY, DIM_5, PERIOD, AMOUNT, INPUT_METHOD FROM ${FACT_TABLE}
  UNION ALL
  SELECT f.VERSION_ID, a.ACCOUNT_CODE, a.DIM_PRIMARY, a.DIM_SECONDARY, a.DIM_TERTIARY, a.DIM_QUATERNARY, a.DIM_5, a.PERIOD, a.AMOUNT, a.INPUT_METHOD
  FROM ${FACT_TABLE} a JOIN (SELECT VERSION_ID, MIN(PERIOD) AS FIRST_FC FROM ${FACT_TABLE} WHERE VERSION_ID NOT IN (1, 2) GROUP BY VERSION_ID) f
    ON a.VERSION_ID = 1 AND a.PERIOD < f.FIRST_FC AND LEFT(a.PERIOD, 4) = LEFT(f.FIRST_FC, 4))`;
/** Fiscal year shown when no period is selected (the cube is year-free: Version × Time). */
export const CALC_FY = String(CONFIG.fiscalYear?.currentYear ?? new Date().getFullYear());
export const VERSION_IDS = [1, 2, 3] as const;
export const OPENING_CODES = ["cf-beg-cash"];

/** Period-aggregation semantics for lineage SQL: BS = closing balance, opening cash = first period. */
export function aggregation(accounts: Record<string, AccountMeta>) {
  return {
    closing: Object.values(accounts).filter(a => a.type === "BS").map(a => a.code),
    opening: OPENING_CODES,
  };
}

export const esc = (v: string) => sqlLiteral(String(v));
export const FILTER_KEYS = ["dim_primary", "dim_secondary", "dim_tertiary", "dim_quaternary", "dim_5", "period"] as const;

/**
 * Dimension filter from RAW (unescaped) query/body params — escaping happens here.
 * FACT_PLAN_ENTRY holds leaf members only, so 'ALL' = no filter.
 */
export function filterWhere(p: Record<string, string | null | undefined>): string {
  const conds: string[] = [];
  const map: [string, string][] = [["dim_primary", "DIM_PRIMARY"], ["dim_secondary", "DIM_SECONDARY"], ["dim_tertiary", "DIM_TERTIARY"], ["dim_quaternary", "DIM_QUATERNARY"], ["dim_5", "DIM_5"]];
  for (const [k, col] of map) { const v = p[k]; if (v && v !== "ALL" && v.length <= 200) conds.push(`${col} = '${esc(v)}'`); }
  if (p.period && /^\d{4}-\d{2}$/.test(p.period)) conds.push(`PERIOD = '${esc(p.period)}'`);
  else if (p.period && /^\d{4}-Q[1-4]$/.test(p.period)) { const q = Number(p.period.slice(-1)); conds.push(`PERIOD BETWEEN '${p.period.slice(0, 4)}-${String(q * 3 - 2).padStart(2, "0")}' AND '${p.period.slice(0, 4)}-${String(q * 3).padStart(2, "0")}'`); }
  else conds.push(`LEFT(PERIOD, 4) = '${esc(p.period && /^\d{4}$/.test(p.period) ? p.period : CALC_FY)}'`);
  return conds.join(" AND ");
}

export type CalcDefRow = { code: string; expression: string; version: number; rationale: string; updatedBy: string; updatedAt: string; calcId: string };

export async function loadModel(where: string) {
  const [defRows, acctRows, leafRows] = await Promise.all([
    executeQuery<any>(`SELECT calc_id, account_code, expression, calc_version, rationale, updated_by, updated_at FROM ${DB}.DIM_CALC_DEFINITION WHERE is_active = TRUE`),
    executeQuery<any>(`SELECT account_code, account_name, account_type, statement_section, is_leaf, sign_convention, sort_order FROM ${DB}.DIM_ACCOUNT WHERE is_active = TRUE`),
    executeQuery<any>(`WITH p AS (
                         SELECT VERSION_ID, ACCOUNT_CODE, PERIOD, SUM(AMOUNT) AS AMT, MODE(INPUT_METHOD) AS METHOD, COUNT(*) AS N
                         FROM ${PLAN_TABLE} WHERE ${where} GROUP BY VERSION_ID, ACCOUNT_CODE, PERIOD)
                       SELECT p.VERSION_ID, p.ACCOUNT_CODE,
                              -- balances are stocks: closing period; opening cash: first period; flows: sum
                              CASE WHEN ANY_VALUE(a.ACCOUNT_TYPE) = 'BS' THEN MAX_BY(p.AMT, p.PERIOD)
                                   WHEN p.ACCOUNT_CODE IN (${OPENING_CODES.map(c => `'${c}'`).join(",")}) THEN MIN_BY(p.AMT, p.PERIOD)
                                   ELSE SUM(p.AMT) END AS TOTAL,
                              MODE(p.METHOD) AS METHOD, SUM(p.N) AS N
                       FROM p LEFT JOIN ${DB}.DIM_ACCOUNT a ON a.ACCOUNT_CODE = p.ACCOUNT_CODE
                       GROUP BY p.VERSION_ID, p.ACCOUNT_CODE`),
  ]);
  const defs: DefMap = {};
  const defMeta: Record<string, CalcDefRow> = {};
  for (const r of defRows) {
    defs[r.ACCOUNT_CODE] = r.EXPRESSION;
    defMeta[r.ACCOUNT_CODE] = { code: r.ACCOUNT_CODE, expression: r.EXPRESSION, version: r.CALC_VERSION, rationale: r.RATIONALE || "", updatedBy: r.UPDATED_BY || "", updatedAt: r.UPDATED_AT || "", calcId: r.CALC_ID };
  }
  const accounts: Record<string, AccountMeta> = {};
  for (const r of acctRows) accounts[r.ACCOUNT_CODE] = { code: r.ACCOUNT_CODE, name: r.ACCOUNT_NAME, type: r.ACCOUNT_TYPE, section: r.STATEMENT_SECTION, isLeaf: r.IS_LEAF, sign: r.SIGN_CONVENTION, sort: r.SORT_ORDER };
  const leaf: Record<number, Record<string, number>> = { 1: {}, 2: {}, 3: {} };
  const methods: Record<number, Record<string, string>> = { 1: {}, 2: {}, 3: {} };
  const counts: Record<string, number> = {};
  for (const r of leafRows) {
    const v = Number(r.VERSION_ID);
    (leaf[v] ||= {})[r.ACCOUNT_CODE] = Number(r.TOTAL) || 0;
    (methods[v] ||= {})[r.ACCOUNT_CODE] = r.METHOD || "SEED";
    counts[r.ACCOUNT_CODE] = (counts[r.ACCOUNT_CODE] || 0) + Number(r.N);
  }
  return { defs, defMeta, accounts, leaf, methods, counts };
}

export function valuesByVersion(defs: DefMap, leaf: Record<number, Record<string, number>>) {
  const out: Record<number, Record<string, number>> = {};
  for (const v of VERSION_IDS) {
    // Calculated accounts always come from their definition, never a stored value
    const base = { ...(leaf[v] || {}) };
    for (const c of Object.keys(defs)) if (!/^(LEAF|CALC)$/i.test(defs[c] || "")) delete base[c];
    out[v] = evaluateAll(defs, base);
  }
  return out;
}

export const rawFilters = (sp: URLSearchParams) => Object.fromEntries(FILTER_KEYS.map(k => [k, sp.get(k)]));

/** AI_COMPLETE helper: returns the model text (JSON envelope or raw string). */
export async function aiComplete(system: string, messages: { role: string; content: string }[], maxTokens = 2500): Promise<string> {
  const payload = JSON.stringify([{ role: "system", content: system }, ...messages]);
  const opts = JSON.stringify({ temperature: 0.1, max_tokens: maxTokens });
  const rows = await executeQuery<any>(
    `SELECT AI_COMPLETE('claude-sonnet-4-5', PARSE_JSON('${sqlLiteral(payload)}'), PARSE_JSON('${sqlLiteral(opts)}')) AS R`
  );
  let r: any = rows[0]?.R;
  if (typeof r === "string") { try { r = JSON.parse(r); } catch { return r; } }
  if (r && typeof r === "object") return r.choices?.[0]?.messages ?? r.choices?.[0]?.message?.content ?? JSON.stringify(r);
  return String(r ?? "");
}

/** Extract the first JSON object from model text (strips markdown fences). */
export function extractJson(text: string): any {
  const t = text.replace(/```(?:json)?/g, "").trim();
  try { return JSON.parse(t); } catch { /* not pure JSON */ }
  const s = t.indexOf("{"), e = t.lastIndexOf("}");
  if (s >= 0 && e > s) { try { return JSON.parse(t.slice(s, e + 1)); } catch { /* fall through */ } }
  return null;
}
