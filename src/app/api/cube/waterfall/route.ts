import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: NextRequest) {
  try {
    const sp = safeParams(req.nextUrl.searchParams);
    const metric = sp.get("metric") || "revenue";
    const version = sp.get("version") || "actuals";
    const groupBy = sp.get("group_by") || "bu";
    const period = sp.get("period");

    const validGroupBy = ["bu", "entity", "category", "channel"];
    if (!validGroupBy.includes(groupBy)) {
      return NextResponse.json(
        { status: "error", message: `Invalid group_by: ${groupBy}` },
        { status: 400 }
      );
    }

    let periodFilter = "";
    if (period) periodFilter = `AND period = '${period}'`;

    const sql = `
      WITH bridge_steps AS (
        SELECT
          ${groupBy} AS step_label,
          SUM(amount) AS step_value
        FROM CUBE_FACT
        WHERE version = '${version}'
          AND account_code = '${metric}'
          ${periodFilter}
        GROUP BY ${groupBy}
        ORDER BY SUM(amount) DESC
      ),
      with_running AS (
        SELECT
          step_label,
          step_value,
          SUM(step_value) OVER (
            ORDER BY step_value DESC
            ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
          ) AS running_total,
          CASE WHEN step_value >= 0 THEN 'positive' ELSE 'negative' END AS step_type,
          ROW_NUMBER() OVER (ORDER BY step_value DESC) AS sort_order
        FROM bridge_steps
      )
      SELECT step_label, step_value, running_total, step_type, sort_order
      FROM with_running

      UNION ALL

      SELECT
        'Total' AS step_label,
        SUM(step_value) AS step_value,
        SUM(step_value) AS running_total,
        'total' AS step_type,
        (SELECT COUNT(*) + 1 FROM bridge_steps) AS sort_order
      FROM bridge_steps

      ORDER BY sort_order
    `;

    const rows = await executeQuery<any[]>(sql);
    return NextResponse.json({ status: "ok", data: rows ?? [] });
  } catch (err: any) {
    return NextResponse.json(
      { status: "error", message: err?.message || "Failed to compute waterfall" },
      { status: 500 }
    );
  }
}

export const GET = withLineage(GET_impl);
