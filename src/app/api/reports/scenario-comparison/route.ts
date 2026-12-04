import { generateMockScenarioComparison } from "@/lib/report-mock";
import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";
import { DEFAULT_CLOSE_PERIOD } from "@/lib/fiscal";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: NextRequest) {
  try {
    const sp = safeParams(req.nextUrl.searchParams);
    const versionIds = sp.get("version_ids") || "1,2";
    const period = sp.get("period") || DEFAULT_CLOSE_PERIOD;
    const dimPrimary = sp.get("dim_primary") || "ALL";
    const dimSecondary = sp.get("dim_secondary") || "ALL";
    const dimTertiary = sp.get("dim_tertiary") || "ALL";
    const dimQuaternary = sp.get("dim_quaternary") || "ALL";

    const ids = versionIds.split(",").map((v) => parseInt(v.trim())).filter(Boolean);
    if (ids.length === 0) return NextResponse.json({ status: "error", message: "No version_ids" }, { status: 400 });

    const idList = ids.join(",");
    const dimPrimaryFilter = dimPrimary === "ALL" ? "" : `AND p.dim_primary = '${dimPrimary}'`;
    const dimSecondaryFilter = dimSecondary === "ALL" ? "" : `AND p.dim_secondary = '${dimSecondary}'`;
    const dimTertiaryFilter = dimTertiary === "ALL" ? "" : `AND p.dim_tertiary = '${dimTertiary}'`;
    const dimQuaternaryFilter = dimQuaternary === "ALL" ? "" : `AND p.dim_quaternary = '${dimQuaternary}'`;

    const rows = await executeQuery(`
      WITH plan_data AS (
        SELECT COALESCE(m.plan_account_code, p.account_code) AS account_code, p.version_id, SUM(p.amount) AS amount
        FROM SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED p
        LEFT JOIN SDP_INSUREME.PUBLIC.MAP_GL_TO_PLAN m ON p.account_code = m.gl_account_code
        WHERE p.version_id IN (${idList})
          AND p.period = '${period}'
          ${dimPrimaryFilter}
          ${dimSecondaryFilter}
          ${dimTertiaryFilter}
          ${dimQuaternaryFilter}
        GROUP BY COALESCE(m.plan_account_code, p.account_code), p.version_id
      )
      SELECT
        a.account_code,
        a.account_name,
        a.sort_order,
        a.sign_convention,
        pd.version_id,
        pd.amount
      FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT a
      JOIN plan_data pd ON pd.account_code = a.account_code
      WHERE a.account_type = 'IS'
        AND a.is_leaf = TRUE
      ORDER BY a.sort_order, pd.version_id
    `);
    if (!rows || rows.length === 0) {
      console.log("[REPORT:scenario-comparison] Snowflake returned empty — using mock data");
      return NextResponse.json({ status: "ok", data: generateMockScenarioComparison(), _fallback: true });
    }

    const versionRows = await executeQuery(`
      SELECT version_id, version_name
      FROM SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION
      WHERE version_id IN (${idList})
      ORDER BY version_id
    `);

    const versions = versionRows.map((r: any) => ({ id: r.VERSION_ID, name: r.VERSION_NAME }));

    const accountMap: Record<string, any> = {};
    for (const r of rows as any[]) {
      const key = r.ACCOUNT_CODE;
      if (!accountMap[key]) {
        accountMap[key] = {
          accountCode: r.ACCOUNT_CODE,
          accountName: r.ACCOUNT_NAME,
          sortOrder: r.SORT_ORDER,
          signConvention: r.SIGN_CONVENTION,
          amounts: {},
        };
      }
      accountMap[key].amounts[r.VERSION_ID] = r.AMOUNT;
    }

    const accounts = Object.values(accountMap).sort((a: any, b: any) => a.sortOrder - b.sortOrder);

    return NextResponse.json({ status: "ok", data: { versions, accounts } });
  } catch (err: any) {
    console.error("[REPORT:scenario-comparison] Snowflake error, using mock:", err?.message);
    return NextResponse.json({ status: "ok", data: generateMockScenarioComparison(), _fallback: true });
  }
}

export const GET = withLineage(GET_impl);
