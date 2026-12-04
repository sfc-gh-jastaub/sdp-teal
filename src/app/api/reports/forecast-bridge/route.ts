import { generateMockForecastBridge } from "@/lib/report-mock";
import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";
import { DEFAULT_CLOSE_PERIOD } from "@/lib/fiscal";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: NextRequest) {
  try {
    const sp = safeParams(req.nextUrl.searchParams);
    const accountCode = sp.get("account_code") || "rev-gross";
    const period = sp.get("period") || DEFAULT_CLOSE_PERIOD;
    const dimPrimary = sp.get("dim_primary") || "ALL";
    const dimSecondary = sp.get("dim_secondary") || "ALL";
    const dimTertiary = sp.get("dim_tertiary") || "ALL";
    const dimQuaternary = sp.get("dim_quaternary") || "ALL";

    const dimPrimaryFilter = dimPrimary === "ALL" ? "" : `AND p.dim_primary = '${dimPrimary}'`;
    const dimSecondaryFilter = dimSecondary === "ALL" ? "" : `AND p.dim_secondary = '${dimSecondary}'`;
    const dimTertiaryFilter = dimTertiary === "ALL" ? "" : `AND p.dim_tertiary = '${dimTertiary}'`;
    const dimQuaternaryFilter = dimQuaternary === "ALL" ? "" : `AND p.dim_quaternary = '${dimQuaternary}'`;

    const rows = await executeQuery(`
      SELECT
        v.version_id,
        v.version_name,
        v.version_type,
        SUM(p.amount) AS amount
      FROM SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION v
      JOIN SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED p
        ON p.version_id = v.version_id
      WHERE p.account_code = '${accountCode}'
        AND p.period = '${period}'
        ${dimPrimaryFilter}
        ${dimSecondaryFilter}
        ${dimTertiaryFilter}
        ${dimQuaternaryFilter}
      GROUP BY v.version_id, v.version_name, v.version_type
      ORDER BY v.version_id
    `);

    const data = (rows as any[]).map((r, i, arr) => {
      const amount = r.AMOUNT;
      const priorAmount = i > 0 ? arr[i - 1].AMOUNT : null;
      const delta = priorAmount !== null ? amount - priorAmount : null;
      const deltaPct = delta !== null && priorAmount !== null && priorAmount !== 0
        ? (delta / Math.abs(priorAmount)) * 100
        : null;
      return {
        versionId: r.VERSION_ID,
        versionName: r.VERSION_NAME,
        versionType: r.VERSION_TYPE,
        amount,
        delta,
        deltaPct,
      };
    });

    return NextResponse.json({ status: "ok", data });
  } catch (err: any) {
    console.error("[REPORT:forecast-bridge] Snowflake error, using mock:", err?.message);
    return NextResponse.json({ status: "ok", data: generateMockForecastBridge(), _fallback: true });
  }
}

export const GET = withLineage(GET_impl);
