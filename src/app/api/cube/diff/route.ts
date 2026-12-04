import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: NextRequest) {
  try {
    const sp = safeParams(req.nextUrl.searchParams);
    const versionA = sp.get("a") || "actuals";
    const versionB = sp.get("b") || "aop-fy26";
    const entity = sp.get("entity");
    const bu = sp.get("bu");

    let where = "";
    if (entity) where += ` AND a.entity = '${entity}'`;
    if (bu) where += ` AND a.bu = '${bu}'`;

    const sql = `
      SELECT
        COALESCE(a.account_code, b.account_code) AS account_code,
        COALESCE(a.period, b.period) AS period,
        a.amount AS value_a,
        b.amount AS value_b,
        COALESCE(b.amount, 0) - COALESCE(a.amount, 0) AS variance,
        CASE WHEN COALESCE(a.amount, 0) != 0
             THEN ROUND(((COALESCE(b.amount, 0) - a.amount) / ABS(a.amount)) * 100, 2)
             ELSE NULL END AS variance_pct
      FROM CUBE_FACT a
      FULL OUTER JOIN CUBE_FACT b
        ON a.account_code = b.account_code AND a.period = b.period
        AND a.entity = b.entity AND a.bu = b.bu
      WHERE a.version = '${versionA}' AND b.version = '${versionB}' ${where}
      ORDER BY ABS(COALESCE(b.amount, 0) - COALESCE(a.amount, 0)) DESC
      LIMIT 500
    `;

    const rows = await executeQuery<any[]>(sql);
    return NextResponse.json({
      status: "ok",
      data: rows ?? [],
      version_a: versionA,
      version_b: versionB,
    });
  } catch (err: any) {
    return NextResponse.json(
      { status: "error", message: err?.message || "Failed to compute version diff" },
      { status: 500 }
    );
  }
}

export const GET = withLineage(GET_impl);
