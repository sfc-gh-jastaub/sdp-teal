import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";
import { parseVersionYear, vtWhere, PLAN_VIEW, CURRENT_FY, type VersionYear } from "@/lib/version-time";
import { CONFIG } from "@/lib/industry-config-data";
import { REVENUE_LABEL } from "@/lib/planning-constants";

import { withLineage } from "@/lib/lineage";
// Account display labels come from the IS hierarchy so driver names match the customer COA
const lbl = (id: string, fb: string) => CONFIG.coa.is.find(a => a.id === id)?.label ?? fb;
const pctOf = (id: string, fb: string) => `${lbl(id, fb)} (% of ${REVENUE_LABEL})`;

// Driver rates derived from FACT_PLAN_ENTRY for the selected version.
// Costs are stored positive; rev-ded is negative.
type Leaf = Record<string, number>;
type DriverDef = { name: string; calc: (v: Leaf, a: Leaf) => number | null; fmt: "pct" | "x" };

const sum = (v: Leaf, ...codes: string[]) => codes.reduce((t, c) => t + (v[c] || 0), 0);
const net = (v: Leaf) => sum(v, "rev-gross", "rev-ded");
const ebt = (v: Leaf) => net(v) - sum(v, "cogs-mat", "cogs-lab", "cogs-oh", "opex-sm", "opex-rd", "opex-ga", "da-plants", "da-facilities", "da-tech")
  + sum(v, "nonop-ii", "nonop-oth") - (v["nonop-ie"] || 0);
const ratio = (n: number, d: number) => (d ? n / d : null);

const ACCOUNT_DRIVERS: Record<string, DriverDef[]> = {
  "rev-gross": [{ name: "Gross Sales Growth vs Actuals", calc: (v, a) => ratio((v["rev-gross"] || 0) - (a["rev-gross"] || 0), a["rev-gross"] || 0), fmt: "pct" }],
  "rev-ded": [{ name: "Sales Deduction Rate (rebates & bonuses)", calc: v => ratio(-(v["rev-ded"] || 0), v["rev-gross"] || 0), fmt: "pct" }],
  "cogs-mat": [{ name: pctOf("cogs-mat", "Material Costs"), calc: v => ratio(v["cogs-mat"] || 0, net(v)), fmt: "pct" }],
  "cogs-lab": [{ name: pctOf("cogs-lab", "Direct Labour"), calc: v => ratio(v["cogs-lab"] || 0, net(v)), fmt: "pct" }],
  "cogs-oh": [{ name: pctOf("cogs-oh", "Overheads"), calc: v => ratio(v["cogs-oh"] || 0, net(v)), fmt: "pct" }],
  "opex-sm": [{ name: pctOf("opex-sm", "Selling & Marketing"), calc: v => ratio(v["opex-sm"] || 0, net(v)), fmt: "pct" }],
  "opex-rd": [{ name: pctOf("opex-rd", "R&D"), calc: v => ratio(v["opex-rd"] || 0, net(v)), fmt: "pct" }],
  "opex-ga": [{ name: pctOf("opex-ga", "Administration"), calc: v => ratio(v["opex-ga"] || 0, net(v)), fmt: "pct" }],
  "da-plants": [{ name: "Depreciation Rate (% of Gross PP&E)", calc: v => ratio(v["da-plants"] || 0, v["bs-ppe-gross"] || 0), fmt: "pct" }],
  "tax": [{ name: "Effective Tax Rate", calc: v => ratio(v["tax"] || 0, ebt(v)), fmt: "pct" }],
  "cf-capex": [{ name: `CapEx Intensity (% of ${REVENUE_LABEL})`, calc: v => ratio(-(v["cf-capex"] || 0), net(v)), fmt: "pct" }],
};

async function leafTotals(vt: VersionYear, where: string): Promise<Leaf> {
  const rows = await executeQuery<any>(
    `SELECT ACCOUNT_CODE, SUM(AMOUNT) AS TOTAL FROM SDP_INSUREME.PUBLIC.${PLAN_VIEW}
     WHERE ${vtWhere(vt)}${where} GROUP BY ACCOUNT_CODE`
  );
  const out: Leaf = {};
  for (const r of rows) out[r.ACCOUNT_CODE] = Number(r.TOTAL) || 0;
  return out;
}

async function GET_impl(req: NextRequest) {
  try {
    const sp = safeParams(req.nextUrl.searchParams);
    const account = sp.get("account") || "";
    const vt = parseVersionYear(sp.get("version") || "3", sp.get("year")) ?? { versionId: 3, year: CURRENT_FY };
    const period = sp.get("period") || "";
    const defs = ACCOUNT_DRIVERS[account] || [];
    if (!account || defs.length === 0) return NextResponse.json({ status: "ok", drivers: [] });

    const conditions: string[] = [];
    for (const [param, col] of [["dim_primary", "DIM_PRIMARY"], ["dim_secondary", "DIM_SECONDARY"], ["dim_tertiary", "DIM_TERTIARY"], ["dim_quaternary", "DIM_QUATERNARY"]]) {
      const val = sp.get(param) || "ALL";
      if (val !== "ALL") conditions.push(`${col} = '${val.replace(/'/g, "''")}'`);
    }
    if (period) conditions.push(`PERIOD = '${period.replace(/'/g, "''")}'`);
    const where = conditions.length ? ` AND ${conditions.join(" AND ")}` : "";

    // Reference = Actuals of the prior fiscal year (or of the same month when a period is pinned)
    const refYear = period ? Number(period.slice(0, 4)) : vt.year - 1;
    const [v, a] = await Promise.all([leafTotals(vt, where), leafTotals({ versionId: 1, year: refYear }, where)]);
    const drivers = defs
      .map((d, i) => ({ d, i, val: d.calc(v, a) }))
      .filter(x => x.val !== null && Number.isFinite(x.val))
      .map(({ d, i, val }) => ({
        code: `DRV-${account}-${i + 1}`,
        name: d.name,
        value: val as number,
        formatted: d.fmt === "pct" ? `${((val as number) * 100).toFixed(1)}%` : `${(val as number).toFixed(2)}x`,
        entries: 0,
      }));

    const calcRows = await executeQuery<any>(
      `SELECT EXPRESSION, RATIONALE FROM SDP_INSUREME.PUBLIC.DIM_CALC_DEFINITION
       WHERE ACCOUNT_CODE = '${account.replace(/'/g, "''")}' AND IS_ACTIVE = TRUE LIMIT 1`
    );
    const formula = calcRows.length ? calcRows[0].RATIONALE || calcRows[0].EXPRESSION : null;
    return NextResponse.json({ status: "ok", drivers, formula });
  } catch (err: any) {
    console.error("[API:drivers] query failed:", err?.message);
    return NextResponse.json({ status: "ok", drivers: [], formula: null, _empty: true });
  }
}

export const GET = withLineage(GET_impl);
