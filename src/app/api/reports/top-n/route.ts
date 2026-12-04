import { generateMockTopN } from "@/lib/report-mock";
import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";
import { DEFAULT_CLOSE_PERIOD } from "@/lib/fiscal";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: NextRequest) {
  try {
    const sp = safeParams(req.nextUrl.searchParams);
    const accountCode = sp.get("account_code") || "rev-gross";
    const versionId = sp.get("version_id") || "2";
    const period = sp.get("period") || DEFAULT_CLOSE_PERIOD;
    const n = parseInt(sp.get("n") || "10");
    const dimPrimary = sp.get("dim_primary") || "ALL";
    const dimTertiary = sp.get("dim_tertiary") || "ALL";
    const dimQuaternary = sp.get("dim_quaternary") || "ALL";

    const dimPrimaryFilterPlan = dimPrimary === "ALL" ? "" : `AND p.dim_primary = '${dimPrimary}'`;
    const dimTertiaryFilterPlan = dimTertiary === "ALL" ? "" : `AND p.dim_tertiary = '${dimTertiary}'`;
    const dimQuaternaryFilterPlan = dimQuaternary === "ALL" ? "" : `AND p.dim_quaternary = '${dimQuaternary}'`;
    const dimPrimaryFilterAct = dimPrimary === "ALL" ? "" : `AND a.dim_primary = '${dimPrimary}'`;
    const dimTertiaryFilterAct = dimTertiary === "ALL" ? "" : `AND a.dim_tertiary = '${dimTertiary}'`;

    const rows = await executeQuery(`
      WITH actuals AS (
        SELECT a.dim_secondary AS member, SUM(a.mapped_amount) AS actual_amount
        FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS a
        WHERE a.plan_account_code = '${accountCode}'
          AND a.period = '${period}'
          ${dimPrimaryFilterAct}
          ${dimTertiaryFilterAct}
        GROUP BY a.dim_secondary
      ),
      plan AS (
        SELECT p.dim_secondary AS member, SUM(p.amount) AS plan_amount
        FROM SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED p
        WHERE p.account_code = '${accountCode}'
          AND p.version_id = ${versionId}
          AND p.period = '${period}'
          ${dimPrimaryFilterPlan}
          ${dimTertiaryFilterPlan}
          ${dimQuaternaryFilterPlan}
        GROUP BY p.dim_secondary
      ),
      combined AS (
        SELECT
          COALESCE(actuals.member, plan.member) AS member,
          COALESCE(actuals.actual_amount, 0) AS actual_amount,
          COALESCE(plan.plan_amount, 0) AS plan_amount
        FROM actuals
        FULL OUTER JOIN plan ON actuals.member = plan.member
      ),
      total AS (
        SELECT SUM(actual_amount) AS total_actual FROM combined
      )
      SELECT
        c.member,
        c.actual_amount,
        c.plan_amount,
        c.actual_amount - c.plan_amount AS delta,
        CASE WHEN c.plan_amount != 0 THEN ((c.actual_amount - c.plan_amount) / ABS(c.plan_amount)) * 100 ELSE NULL END AS delta_pct,
        CASE WHEN t.total_actual != 0 THEN (c.actual_amount / t.total_actual) * 100 ELSE 0 END AS share_pct
      FROM combined c
      CROSS JOIN total t
      ORDER BY c.actual_amount DESC
      LIMIT ${n}
    `);
    if (!rows || rows.length === 0) {
      console.log("[REPORT:top-n] Snowflake returned empty — using mock data");
      return NextResponse.json({ status: "ok", data: generateMockTopN(), _fallback: true });
    }

    const data = (rows as any[]).map((r, i) => ({
      rank: i + 1,
      member: r.MEMBER,
      actual: r.ACTUAL_AMOUNT,
      plan: r.PLAN_AMOUNT,
      delta: r.DELTA,
      deltaPct: r.DELTA_PCT,
      sharePct: r.SHARE_PCT,
    }));

    return NextResponse.json({ status: "ok", data });
  } catch (err: any) {
    console.error("[REPORT:top-n] Snowflake error, using mock:", err?.message);
    return NextResponse.json({ status: "ok", data: generateMockTopN(), _fallback: true });
  }
}

export const GET = withLineage(GET_impl);
