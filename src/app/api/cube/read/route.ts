import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";
import { safePeriod } from "@/lib/version-time";

import { withLineage } from "@/lib/lineage";
// GET /api/cube/read — Fetch an aggregated slice with switchover-aware composite reads
// Version semantics (versions are year-free; TIME is a separate dimension):
//   ACTUALS  (1 Actuals)     → closed months from V_MAPPED_ACTUALS (GL)
//   TARGET   (2 Budget)      → FACT_PLAN_ENTRY for every budgeted year
//   FORECAST (3 Q3 Forecast) → months < switchover from V_MAPPED_ACTUALS, >= switchover from FACT_PLAN_ENTRY
// Optional from / to (YYYY-MM) restrict the returned months.
async function GET_impl(req: NextRequest) {
  try {
    const sp = safeParams(req.nextUrl.searchParams);
    const version_id = parseInt(sp.get("version_id") || "3");
    const module = sp.get("module") || "revenue";
    const account_code = sp.get("account_code") || "rev-gross";
    const dim_primary = sp.get("dim_primary") || "ALL";
    const dim_secondary = sp.get("dim_secondary") || "ALL";
    const dim_tertiary = sp.get("dim_tertiary") || "ALL";
    const dim_quaternary = sp.get("dim_quaternary") || "ALL";
    const group_by = sp.get("group_by") || "dim_secondary";
    const from = safePeriod(req.nextUrl.searchParams.get("from"));
    const to = safePeriod(req.nextUrl.searchParams.get("to"));
    const inRange = (p: string) => (!from || p >= from) && (!to || p <= to);

    // Fetch version metadata for switchover
    const versionRows = await executeQuery<any>(
      `SELECT version_type, switchover_period, is_locked FROM SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION WHERE version_id = ${version_id}`
    );
    const version = versionRows[0];
    if (!version) {
      return NextResponse.json({ status: "error", message: `Version ${version_id} not found` }, { status: 404 });
    }
    const versionType = version.VERSION_TYPE; // ACTUALS, BASELINE, FORECAST
    const switchover = version.SWITCHOVER_PERIOD; // e.g. '2026-08' or null
    const isLocked = version.IS_LOCKED;

    // Decide data source(s)
    let planRows: any[] = [];
    let actualsRows: any[] = [];

    if (versionType === "ACTUALS") {
      // Pure actuals from GL view
      actualsRows = await fetchActuals(module, account_code, dim_primary, dim_secondary, dim_tertiary, group_by);
    } else if (versionType === "BASELINE") {
      // Pure plan data
      planRows = await fetchPlan(version_id, module, account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, group_by);
    } else if (versionType === "FORECAST" && switchover) {
      // Composite: actuals before switchover + plan from switchover onward
      actualsRows = await fetchActuals(module, account_code, dim_primary, dim_secondary, dim_tertiary, group_by);
      planRows = await fetchPlan(version_id, module, account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, group_by);
    } else {
      // Fallback: just plan data
      planRows = await fetchPlan(version_id, module, account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, group_by);
    }

    // Merge results, applying switchover logic
    const rowMap: Record<string, Record<string, number>> = {};
    const rowMethods: Record<string, Record<string, string>> = {};
    const rowSources: Record<string, Record<string, "actuals" | "plan">> = {};
    const periods = new Set<string>();

    // Process actuals (for ACTUALS version or pre-switchover periods of FORECAST)
    for (const r of actualsRows) {
      const key = r[group_by.toUpperCase()] || r.GROUP_KEY || "";
      const period = r.PERIOD;
      if (!inRange(period)) continue;
      // For FORECAST type, only include actuals before switchover
      if (versionType === "FORECAST" && switchover && period >= switchover) continue;
      if (!rowMap[key]) { rowMap[key] = {}; rowMethods[key] = {}; rowSources[key] = {}; }
      rowMap[key][period] = (rowMap[key][period] || 0) + (r.MAPPED_AMOUNT || r.AMOUNT || 0);
      rowMethods[key][period] = "ACTUAL";
      rowSources[key][period] = "actuals";
      periods.add(period);
    }

    // Process plan entries (for BASELINE/FORECAST from switchover onward)
    for (const r of planRows) {
      const key = r[group_by.toUpperCase()] || "";
      const period = r.PERIOD;
      if (!inRange(period)) continue;
      // For FORECAST type, only include plan from switchover onward
      if (versionType === "FORECAST" && switchover && period < switchover) continue;
      if (!rowMap[key]) { rowMap[key] = {}; rowMethods[key] = {}; rowSources[key] = {}; }
      rowMap[key][period] = (rowMap[key][period] || 0) + (r.AMOUNT || 0);
      rowMethods[key][period] = r.METHODS || "SEED";
      rowSources[key][period] = "plan";
      periods.add(period);
    }

    // Get member labels
    const memberLabels: Record<string, string> = {};
    if (Object.keys(rowMap).length > 0) {
      const labelRows = await executeQuery<any>(`
        SELECT member_code, member_name FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER
        WHERE dimension_name = '${group_by}' AND is_active = TRUE
      `);
      for (const lr of labelRows) memberLabels[lr.MEMBER_CODE] = lr.MEMBER_NAME;
    }

    // Determine if base-level view
    const isBase = (dim_primary !== "ALL" || group_by === "dim_primary") &&
                   (dim_secondary !== "ALL" || group_by === "dim_secondary") &&
                   (dim_tertiary !== "ALL" || group_by === "dim_tertiary") &&
                   (dim_quaternary !== "ALL" || group_by === "dim_quaternary");

    const sortedPeriods = [...periods].sort();
    const cubeRows = Object.entries(rowMap).map(([key, values]) => ({
      key, label: memberLabels[key] || key, values, isBase,
      inputMethods: rowMethods[key] || {},
      sources: rowSources[key] || {},
    }));

    // Totals
    const total: Record<string, number> = {};
    for (const p of sortedPeriods) {
      total[p] = cubeRows.reduce((s, r) => s + (r.values[p] || 0), 0);
    }

    return NextResponse.json({
      status: "ok",
      data: {
        rows: cubeRows, total, periods: sortedPeriods,
        metadata: {
          version_id, module, account_code, group_by, isBase, isLocked,
          switchover, versionType,
        },
      },
    });
  } catch (err: any) {
    console.error("[cube/read]", err.message);
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

// --- Helper: fetch from V_MAPPED_ACTUALS ---
async function fetchActuals(
  module: string, account_code: string,
  dim_primary: string, dim_secondary: string, dim_tertiary: string,
  group_by: string
) {
  const where: string[] = [`plan_account_code = '${account_code}'`];
  if (dim_primary !== "ALL" && group_by !== "dim_primary") where.push(`dim_primary = '${dim_primary}'`);
  if (dim_secondary !== "ALL" && group_by !== "dim_secondary") where.push(`dim_secondary = '${dim_secondary}'`);
  if (dim_tertiary !== "ALL" && group_by !== "dim_tertiary") where.push(`dim_tertiary = '${dim_tertiary}'`);

  const sql = `
    SELECT ${group_by} AS ${group_by.toUpperCase()}, period, SUM(mapped_amount) AS MAPPED_AMOUNT
    FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS
    WHERE ${where.join(" AND ")}
    GROUP BY ${group_by}, period
    ORDER BY ${group_by}, period
  `;
  return executeQuery<any>(sql);
}

// --- Helper: fetch from FACT_PLAN_ENTRY ---
async function fetchPlan(
  version_id: number, module: string, account_code: string,
  dim_primary: string, dim_secondary: string, dim_tertiary: string, dim_quaternary: string,
  group_by: string
) {
  const where: string[] = [
    `version_id = ${version_id}`,
    `module = '${module}'`,
    `account_code = '${account_code}'`,
  ];
  if (dim_primary !== "ALL" && group_by !== "dim_primary") where.push(`dim_primary = '${dim_primary}'`);
  if (dim_secondary !== "ALL" && group_by !== "dim_secondary") where.push(`dim_secondary = '${dim_secondary}'`);
  if (dim_tertiary !== "ALL" && group_by !== "dim_tertiary") where.push(`dim_tertiary = '${dim_tertiary}'`);
  if (dim_quaternary !== "ALL" && group_by !== "dim_quaternary") where.push(`dim_quaternary = '${dim_quaternary}'`);

  const sql = `
    SELECT ${group_by}, period, SUM(amount) AS AMOUNT,
           LISTAGG(DISTINCT input_method, ',') AS METHODS
    FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY
    WHERE ${where.join(" AND ")}
    GROUP BY ${group_by}, period
    ORDER BY ${group_by}, period
  `;
  return executeQuery<any>(sql);
}

export const GET = withLineage(GET_impl);
