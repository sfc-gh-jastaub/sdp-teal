import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";
import { parseVersionYear, vtWhere, PLAN_VIEW, CURRENT_FY } from "@/lib/version-time";
import { IS_ACCOUNTS, BS_ACCOUNTS, CF_ACCOUNTS, queryStatements } from "@/lib/statement-cube";

import { withLineage } from "@/lib/lineage";
// Dimension codes are passed through directly — FACT_PLAN_ENTRY uses the same
// MEMBER_CODE values that the dimension dropdowns send.

// Map numeric plan codes to slug codes (FACT_PLAN_ENTRY uses numeric, graph uses slugs)
const NUMERIC_TO_SLUG: Record<string, string> = {
  "1100": "rev-gross",
  "1200": "rev-ded",
  "2100": "cogs-mat",
  "2200": "cogs-lab",
  "2300": "cogs-oh",
  "3100": "opex-sm",
  "3200": "opex-rd",
  "3300": "opex-ga",
  "3400": "da",
  "4100": "nonop-ii",
  "4200": "nonop-ie",
  "4300": "nonop-oth",
  "5100": "tax",
  // BS
  "6100": "bs-cash",
  "6200": "bs-ar",
  "7100": "bs-inv",
  // CF
  "8100": "cf-capex",
  "8200": "cf-disposals",
  "9100": "cf-debt",
  "9200": "cf-equity",
};

async function GET_impl(req: NextRequest) {
  try {
    const sp = safeParams(req.nextUrl.searchParams);
    const version = sp.get("version") || "3";
    const dimPrimary = sp.get("dim_primary") || "ALL";
    const dimSecondary = sp.get("dim_secondary") || "ALL";
    const dimTertiary = sp.get("dim_tertiary") || "ALL";
    const dimQuaternary = sp.get("dim_quaternary") || "ALL";
    const period = sp.get("period") || "";

    const dim5 = sp.get("dim_5") || "ALL";

    // Build WHERE clause. FACT_PLAN_ENTRY holds leaf members only (no 'ALL' rollup rows),
    // so 'ALL' means "no filter" and the SUM aggregates across members.
    const vt = parseVersionYear(version, sp.get("year")) ?? { versionId: 3, year: CURRENT_FY };
    const versionId = vt.versionId;
    const conditions: string[] = [vtWhere(vt)];
    const dimFilters: [string, string][] = [["DIM_PRIMARY", dimPrimary], ["DIM_SECONDARY", dimSecondary], ["DIM_TERTIARY", dimTertiary], ["DIM_QUATERNARY", dimQuaternary], ["DIM_5", dim5]];
    for (const [col, val] of dimFilters) {
      if (val && val !== "ALL") conditions.push(`${col} = '${val.replace(/'/g, "''")}'`);
    }
    if (period) conditions.push(`PERIOD = '${period.replace(/'/g, "''")}'`);

    const where = conditions.join(" AND ");
    console.log(`[VALUES] WHERE: ${where}`);

    // Get leaf values + dominant input method from plan entries
    let rows: any[] = [];
    try {
      rows = await executeQuery<any>(
        `SELECT ACCOUNT_CODE, SUM(AMOUNT) AS TOTAL,
                MODE(INPUT_METHOD) AS DOM_METHOD
         FROM SDP_INSUREME.PUBLIC.${PLAN_VIEW}
         WHERE ${where}
         GROUP BY ACCOUNT_CODE`
      );
    } catch { /* FACT_PLAN_ENTRY may not exist */ }

    const leafValues: Record<string, number> = {};
    const inputMethods: Record<string, string> = {};
    for (const r of rows) {
      leafValues[r.ACCOUNT_CODE] = r.TOTAL;
      inputMethods[r.ACCOUNT_CODE] = r.DOM_METHOD || "SEED";
      const slug = NUMERIC_TO_SLUG[r.ACCOUNT_CODE];
      if (slug) {
        leafValues[slug] = (leafValues[slug] || 0) + r.TOTAL;
        inputMethods[slug] = r.DOM_METHOD || "SEED";
      }
    }

    // Also get values from V_CALCULATED_STATEMENT (slug-based accounts with actuals)
    const stmtConditions: string[] = [vtWhere(vt)];
    if (dimPrimary !== "ALL") stmtConditions.push(`DIM_PRIMARY = '${dimPrimary.replace(/'/g, "''")}'`);
    if (dimSecondary !== "ALL") stmtConditions.push(`DIM_SECONDARY = '${dimSecondary.replace(/'/g, "''")}'`);
    if (dimTertiary !== "ALL") stmtConditions.push(`DIM_TERTIARY = '${dimTertiary.replace(/'/g, "''")}'`);
    if (period) stmtConditions.push(`PERIOD = '${period.replace(/'/g, "''")}'`);
    const stmtWhere = stmtConditions.length > 0 ? `WHERE ${stmtConditions.join(" AND ")}` : "";

    let stmtRows: any[] = [];
    try {
      stmtRows = await executeQuery<any>(
        `SELECT ACCOUNT_CODE, SUM(AMOUNT) AS TOTAL
         FROM SDP_INSUREME.PUBLIC.V_CALCULATED_STATEMENT
         ${stmtWhere}
         GROUP BY ACCOUNT_CODE`
      );
    } catch { /* V_CALCULATED_STATEMENT may not exist */ }

    for (const r of stmtRows) {
      if (!leafValues[r.ACCOUNT_CODE]) {
        leafValues[r.ACCOUNT_CODE] = r.TOTAL;
      }
    }

    // Get calc definitions to compute calculated accounts
    let calcRows: any[] = [];
    try {
      calcRows = await executeQuery<any>(
        `SELECT ACCOUNT_CODE, EXPRESSION, DEPENDS_ON, RATIONALE
         FROM SDP_INSUREME.PUBLIC.DIM_CALC_DEFINITION
         WHERE IS_ACTIVE = TRUE`
      );
    } catch { /* DIM_CALC_DEFINITION may not exist */ }

    // If all Snowflake queries returned empty, use mock data
    if (rows.length === 0 && stmtRows.length === 0 && calcRows.length === 0) {
      console.log("[API:values] All Snowflake queries empty — using statement-cube mock values");
      return buildMockValues();
    }

    // Build driver formulas map (accounts with non-trivial expressions)
    const driverFormulas: Record<string, string> = {};
    for (const r of calcRows) {
      if (r.RATIONALE && r.EXPRESSION && r.EXPRESSION !== "LEAF" && r.EXPRESSION !== "CALC") {
        driverFormulas[r.ACCOUNT_CODE] = r.RATIONALE;
        const slug = NUMERIC_TO_SLUG[r.ACCOUNT_CODE];
        if (slug) driverFormulas[slug] = r.RATIONALE;
      }
      // Mark calculated accounts as FORMULA method
      if (!inputMethods[r.ACCOUNT_CODE] && r.EXPRESSION && !["LEAF","CALC"].includes(r.EXPRESSION)) {
        inputMethods[r.ACCOUNT_CODE] = "FORMULA";
        const slug = NUMERIC_TO_SLUG[r.ACCOUNT_CODE];
        if (slug && !inputMethods[slug]) inputMethods[slug] = "FORMULA";
      }
    }

    // Recursive evaluation of calculated accounts
    const calcDefs = new Map(calcRows.map((r: any) => [r.ACCOUNT_CODE, { expression: r.EXPRESSION, dependsOn: r.DEPENDS_ON || [] }]));
    const computed: Record<string, number> = { ...leafValues };
    // Calculated accounts always come from their definition, never a preloaded value
    for (const code of calcDefs.keys()) delete computed[code];
    const evaluated = new Set<string>();

    const evaluate = (code: string): number => {
      if (computed[code] !== undefined) return computed[code];
      if (evaluated.has(code)) return 0;
      evaluated.add(code);

      const def = calcDefs.get(code);
      if (!def) return 0;

      const expr = def.expression.trim();
      if (expr === "LEAF" || expr === "CALC") return computed[code] || 0;

      // Handle SUM(...)
      const sumMatch = expr.match(/^SUM\((.+)\)$/i);
      if (sumMatch) {
        const deps = sumMatch[1].split(",").map((s: string) => s.trim());
        let total = 0;
        for (const dep of deps) {
          if (dep.startsWith("-")) {
            total -= evaluate(dep.slice(1));
          } else {
            total += evaluate(dep);
          }
        }
        computed[code] = total;
        return total;
      }

      // Handle ratio KPIs: a / b * 100
      const ratioMatch = expr.match(/^([\w-]+)\s*\/\s*([\w-]+)(\s*\*\s*100)?$/);
      if (ratioMatch) {
        const den = evaluate(ratioMatch[2]);
        const val = den ? (evaluate(ratioMatch[1]) / den) * (ratioMatch[3] ? 100 : 1) : 0;
        computed[code] = val;
        return val;
      }

      // Handle arithmetic: a + b - c
      const deps: string[] = def.dependsOn || [];
      let total = 0;
      for (const dep of deps) {
        const val = evaluate(dep);
        const minusPattern = new RegExp(`-\\s*${dep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
        if (minusPattern.test(expr)) {
          total -= Math.abs(val);
        } else {
          total += val;
        }
      }
      computed[code] = total;
      return total;
    };

    // Evaluate all calc definitions
    for (const [code] of calcDefs) {
      evaluate(code);
    }

    return NextResponse.json({ status: "ok", values: computed, inputMethods, driverFormulas });
  } catch (err: any) {
    console.error("[API:values] Snowflake query failed, returning mock values:", err?.message);
    return buildMockValues();
  }
}

function buildMockValues(): NextResponse {
  // queryStatements returns { accountId: totalAmount } aggregated across entities/brands
  const stmtValues = queryStatements({ entities: ["ALL"], brands: ["ALL"], version: "actuals" });
  const allAccounts = [...IS_ACCOUNTS, ...BS_ACCOUNTS, ...CF_ACCOUNTS].filter(a => !a.isPct);
  const values: Record<string, number> = {};
  const inputMethods: Record<string, string> = {};

  // Populate leaf values from statement-cube
  for (const acct of allAccounts) {
    if (stmtValues[acct.id] !== undefined) {
      values[acct.id] = stmtValues[acct.id];
      inputMethods[acct.id] = acct.isGroup ? "FORMULA" : "SEED";
    }
  }

  // Compute any group accounts not yet valued from their children
  const evaluate = (acctId: string): number => {
    if (values[acctId] !== undefined) return values[acctId];
    const acct = allAccounts.find(a => a.id === acctId);
    if (!acct?.children?.length) return 0;
    let total = 0;
    for (const childId of acct.children) {
      total += evaluate(childId);
    }
    values[acctId] = total;
    inputMethods[acctId] = "FORMULA";
    return total;
  };

  for (const acct of allAccounts) {
    if (acct.isGroup && values[acct.id] === undefined) evaluate(acct.id);
  }

  return NextResponse.json({ status: "ok", values, inputMethods, driverFormulas: {}, _empty: true });
}

export const GET = withLineage(GET_impl);
