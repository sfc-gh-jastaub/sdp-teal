import { generateMockPeriodTrend } from "@/lib/report-mock";
import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";
import { periodRangeWhere } from "@/lib/version-time";
import { fyStartPeriod, fyEndPeriod } from "@/lib/fiscal";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: NextRequest) {
  try {
    const sp = safeParams(req.nextUrl.searchParams);
    const accountCode = sp.get("account_code") || "rev-gross";
    const versionId = sp.get("version_id") || "2";
    const dimPrimary = sp.get("dim_primary") || "ALL";
    const dimSecondary = sp.get("dim_secondary") || "ALL";
    const dimTertiary = sp.get("dim_tertiary") || "ALL";
    const dimQuaternary = sp.get("dim_quaternary") || "ALL";
    // TIME: optional year or explicit from/to month range
    const rawSp = req.nextUrl.searchParams;
    const yr = /^\d{4}$/.test(rawSp.get("year") || "") ? rawSp.get("year") : null;
    const range = periodRangeWhere(rawSp.get("from") ?? (yr ? fyStartPeriod(Number(yr)) : null), rawSp.get("to") ?? (yr ? fyEndPeriod(Number(yr)) : null));

    const dimPrimaryFilter = dimPrimary === "ALL" ? "" : `AND dim_primary = '${dimPrimary}'`;
    const dimSecondaryFilter = dimSecondary === "ALL" ? "" : `AND dim_secondary = '${dimSecondary}'`;
    const dimTertiaryFilter = dimTertiary === "ALL" ? "" : `AND dim_tertiary = '${dimTertiary}'`;
    const dimQuaternaryFilter = dimQuaternary === "ALL" ? "" : `AND dim_quaternary = '${dimQuaternary}'`;

    const planRows = await executeQuery(`
      SELECT period, SUM(amount) AS amount
      FROM SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED
      WHERE account_code = '${accountCode}'
        AND version_id = ${versionId}
        AND ${range}
        ${dimPrimaryFilter}
        ${dimSecondaryFilter}
        ${dimTertiaryFilter}
        ${dimQuaternaryFilter}
      GROUP BY period
      ORDER BY period
    `);
    if (!planRows || planRows.length === 0) {
      console.log("[REPORT:period-trend] Snowflake returned empty — using mock data");
      return NextResponse.json({ status: "ok", data: generateMockPeriodTrend(), _fallback: true });
    }

    const actualRows = await executeQuery(`
      SELECT period, SUM(mapped_amount) AS amount
      FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS
      WHERE plan_account_code = '${accountCode}'
        AND ${range}
        ${dimPrimary === "ALL" ? "" : `AND dim_primary = '${dimPrimary}'`}
        ${dimSecondary === "ALL" ? "" : `AND dim_secondary = '${dimSecondary}'`}
        ${dimTertiary === "ALL" ? "" : `AND dim_tertiary = '${dimTertiary}'`}
      GROUP BY period
      ORDER BY period
    `);

    const planMap: Record<string, number> = {};
    for (const r of planRows as any[]) planMap[r.PERIOD] = r.AMOUNT;

    const actualMap: Record<string, number> = {};
    for (const r of actualRows as any[]) actualMap[r.PERIOD] = r.AMOUNT;

    const allPeriods = [...new Set([...Object.keys(planMap), ...Object.keys(actualMap)])].sort();

    const data = allPeriods.map((period) => {
      const plan = planMap[period] ?? null;
      const actual = actualMap[period] ?? null;
      const delta = actual !== null && plan !== null ? actual - plan : null;
      const deltaPct = delta !== null && plan !== null && plan !== 0 ? (delta / Math.abs(plan)) * 100 : null;
      return { period, actual, plan, delta, deltaPct };
    });

    return NextResponse.json({ status: "ok", data });
  } catch (err: any) {
    console.error("[REPORT:period-trend] Snowflake error, using mock:", err?.message);
    return NextResponse.json({ status: "ok", data: generateMockPeriodTrend(), _fallback: true });
  }
}

export const GET = withLineage(GET_impl);
