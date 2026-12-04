// Server-side report cube: one Snowflake read that feeds every report in the Reports section.
// Values are normalised to P&L contribution (income +, cost −) so lines can be summed directly.
import { executeQuery } from "@/lib/snowflake";
import { DB } from "@/lib/calc-studio-data";
import { fiscalYearOf, fyStartPeriod, fyEndPeriod, FY_START_MONTH, fiscalQuarterKey, fiscalPeriods } from "@/lib/fiscal";

export type Scen = "AC" | "BU" | "FC" | "PY" | "CX";
export const SCENS: Scen[] = ["AC", "BU", "FC", "PY", "CX"];

export interface CubeMeta {
  year: number;
  lastActualMonth: number;           // 1..12, 0 when no actuals in year
  entities: string[];
  categories: string[];
  accounts: { code: string; name: string }[];
  versions: { BU: string; FC: string; PY: string; AC: string; CX: string };
  /** Volume-grain dimension members (revenue & COGS are planned at this grain) */
  productLines: string[]; regions: string[]; brands: string[];
  filter: GrainFilter;
  /** True when a Product Line / Brand filter is active: lines below gross margin are
   *  allocated by gross-sales share (OpEx, D&A, financial result, tax are planned at entity grain). */
  allocated: boolean;
  generatedAt: string;
}

/** cx = free comparison series: any version × fiscal year (slot CX) */
export interface GrainFilter { pl?: string | null; rg?: string | null; br?: string | null; cx?: { id: number; year: number } | null }

/** Fact row: [account, entity, category, month(1..12), AC, BU, FC, PY, CX] */
export type Fact = [number, number, number, number, number, number, number, number, number];

export interface Cube { meta: CubeMeta; facts: Fact[] }

const cache = new Map<string, { at: number; cube: Cube }>();
const TTL = 60_000;
const lit = (v: string) => `'${v.replace(/'/g, "''")}'`;

// Market practice: volume-driven lines (revenue, COGS) carry the full product/market grain;
// everything below gross margin is planned at Entity × Category and allocated for reporting.
const VOLUME_MODULES = "('revenue', 'cogs')";
const ALLOC_DRIVER = "rev-gross";

export async function loadCube(year: number, f: GrainFilter = {}): Promise<Cube> {
  const cx = f.cx && Number.isInteger(f.cx.id) && Number.isInteger(f.cx.year) ? f.cx : null;
  const key = `${year}|${f.pl || ""}|${f.rg || ""}|${f.br || ""}|${cx ? `${cx.id}@${cx.year}` : ""}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.cube;

  const py = year - 1;
  const versions = await executeQuery<any>(`SELECT version_id, version_name, version_type FROM ${DB}.FACT_PLAN_VERSION`);
  const bu = versions.find(r => r.VERSION_TYPE === "TARGET");
  const fc = versions.find(r => r.VERSION_TYPE === "FORECAST") || bu;
  const acId = Number(versions.find(r => String(r.VERSION_TYPE).startsWith("ACTUAL"))?.VERSION_ID ?? 1);
  const buId = Number(bu?.VERSION_ID ?? 2), fcId = Number(fc?.VERSION_ID ?? buId);

  // Region applies to every row; Product Line / Brand only exist on volume lines
  const rgWhere = f.rg ? `AND p.dim_quaternary = ${lit(f.rg)}` : "";
  const inGrain = [f.pl ? `p.dim_tertiary = ${lit(f.pl)}` : "", f.br ? `p.dim_5 = ${lit(f.br)}` : ""].filter(Boolean).join(" AND ") || "TRUE";
  const allocated = !!(f.pl || f.br);

  const [rows, accts, members] = await Promise.all([
    executeQuery<any>(`
      WITH sgn AS (SELECT account_code, sign_convention FROM ${DB}.DIM_ACCOUNT),
      base AS (
        SELECT COALESCE(m.plan_account_code, p.account_code) AS acct, p.module, p.dim_primary AS ent, p.dim_secondary AS cat,
               (MOD(TO_NUMBER(SUBSTR(p.period, 6, 2)) - ${FY_START_MONTH} + 12, 12) + 1) AS m,
               sl.scen, p.amount, IFF(${inGrain}, 1, 0) AS keep
        FROM ${DB}.V_PLAN_COMPOSED p LEFT JOIN ${DB}.MAP_GL_TO_PLAN m ON p.account_code = m.gl_account_code
        JOIN (SELECT 'AC' AS scen, ${acId} AS vid, ${year} AS yr UNION ALL SELECT 'PY', ${acId}, ${py}
              UNION ALL SELECT 'BU', ${buId}, ${year} UNION ALL SELECT 'FC', ${fcId}, ${year}
              ${cx ? `UNION ALL SELECT 'CX', ${cx.id}, ${cx.year}` : ""}) sl
          ON p.version_id = sl.vid AND p.fiscal_year = sl.yr
        WHERE p.module NOT IN ('balance-sheet', 'cash-flow') ${rgWhere}),
      shr AS (   -- allocation key: filtered gross sales / total gross sales per entity × category × month × scenario
        SELECT ent, cat, m, scen, SUM(amount * keep) / NULLIF(SUM(amount), 0) AS share
        FROM base WHERE acct = '${ALLOC_DRIVER}' GROUP BY 1,2,3,4),
      v AS (
        SELECT b.acct, b.ent, b.cat, b.m, b.scen,
               SUM(IFF(b.module IN ${VOLUME_MODULES}, b.amount * b.keep, b.amount * ${allocated ? "COALESCE(s.share, 0)" : "1"})) AS amt
        FROM base b LEFT JOIN shr s ON s.ent = b.ent AND s.cat = b.cat AND s.m = b.m AND s.scen = b.scen
        GROUP BY 1,2,3,4,5),
      pv AS (
        SELECT acct, ent, cat, m,
               SUM(IFF(scen = 'AC', amt, 0)) AS ac, SUM(IFF(scen = 'BU', amt, 0)) AS bu,
               SUM(IFF(scen = 'FC', amt, 0)) AS fc, SUM(IFF(scen = 'PY', amt, 0)) AS py,
               SUM(IFF(scen = 'CX', amt, 0)) AS cx
        FROM v GROUP BY 1,2,3,4)
      SELECT pv.acct, pv.ent, pv.cat, pv.m, pv.ac, pv.bu, pv.fc, pv.py, pv.cx, s.sign_convention AS sc,
             MAX(IFF(pv.ac <> 0, pv.m, 0)) OVER () AS last_m
      FROM pv LEFT JOIN sgn s ON s.account_code = pv.acct`),
    executeQuery<any>(`SELECT account_code, account_name FROM ${DB}.DIM_ACCOUNT`),
    executeQuery<any>(`
      SELECT 'pl' AS d, dim_tertiary AS v FROM ${DB}.FACT_PLAN_ENTRY WHERE module IN ${VOLUME_MODULES} AND dim_tertiary <> 'ALL'
      UNION SELECT 'rg', dim_quaternary FROM ${DB}.FACT_PLAN_ENTRY WHERE dim_quaternary <> 'ALL'
      UNION SELECT 'br', dim_5 FROM ${DB}.FACT_PLAN_ENTRY WHERE module IN ${VOLUME_MODULES} AND dim_5 <> 'ALL'`),
  ]);
  const mem = (d: string) => members.filter(r => r.D === d).map(r => String(r.V)).sort();

  const idx = <T,>(list: T[]) => { const m = new Map<T, number>(); list.forEach((v, i) => m.set(v, i)); return m; };
  const entities = [...new Set(rows.map(r => String(r.ENT)))].sort();
  const categories = [...new Set(rows.map(r => String(r.CAT)))].sort();
  const acctCodes = [...new Set(rows.map(r => String(r.ACCT)))].sort();
  const eI = idx(entities), cI = idx(categories), aI = idx(acctCodes);
  const nameOf = new Map(accts.map(r => [String(r.ACCOUNT_CODE), String(r.ACCOUNT_NAME)]));

  // Credit accounts are stored signed; debit (cost) accounts are stored as positive cost.
  const contrib = (v: number, sc: string) => sc === "credit" ? v : -Math.abs(v);
  const facts: Fact[] = rows.map(r => {
    const sc = String(r.SC || "debit");
    return [aI.get(String(r.ACCT))!, eI.get(String(r.ENT))!, cI.get(String(r.CAT))!, Number(r.M),
      contrib(Number(r.AC), sc), contrib(Number(r.BU), sc), contrib(Number(r.FC), sc), contrib(Number(r.PY), sc), contrib(Number(r.CX), sc)];
  });
  const lastActualMonth = Number(rows[0]?.LAST_M ?? 0);

  const vName = (id: number) => String(versions.find(r => Number(r.VERSION_ID) === id)?.VERSION_NAME ?? id);

  const cube: Cube = {
    meta: {
      year, lastActualMonth, entities, categories,
      accounts: acctCodes.map(code => ({ code, name: nameOf.get(code) || code })),
      versions: { BU: `${vName(buId)} FY${year}`, FC: `${vName(fcId)} FY${year}`, PY: `Actuals FY${py}`, AC: `Actuals FY${year}`,
        CX: cx ? `${vName(cx.id)} FY${cx.year}` : "" },
      productLines: mem("pl"), regions: mem("rg"), brands: mem("br"), filter: f, allocated,
      generatedAt: new Date().toISOString(),
    },
    facts,
  };
  cache.set(key, { at: Date.now(), cube });
  return cube;
}
