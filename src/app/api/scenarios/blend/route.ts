import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { blend_name, weights, account_codes, periods } = body;

    if (!weights || !Array.isArray(weights) || weights.length === 0) {
      return NextResponse.json({ status: "error", message: "Weights required" }, { status: 400 });
    }

    const total = weights.reduce((s: number, w: any) => s + (w.weight || 0), 0);
    if (Math.abs(total - 1.0) > 0.01) {
      return NextResponse.json(
        { status: "error", message: `Weights must sum to 1.0 (got ${total.toFixed(4)})` },
        { status: 400 }
      );
    }

    // Build a CTE with the scenario weights
    const weightRows = weights
      .map((w: any) => `SELECT '${w.scenario_id}' AS scenario_id, ${w.weight} AS weight`)
      .join(" UNION ALL ");

    let where = "";
    if (account_codes?.length) {
      where += ` AND cf.account_code IN (${account_codes.map((a: string) => `'${a}'`).join(",")})`;
    }
    if (periods?.length) {
      where += ` AND cf.period IN (${periods.map((p: string) => `'${p}'`).join(",")})`;
    }

    const sql = `
      WITH blend_weights AS (${weightRows})
      SELECT cf.account_code, cf.period,
             SUM(cf.amount * bw.weight) AS blended_value
      FROM CUBE_FACT cf
      JOIN blend_weights bw ON cf.version = bw.scenario_id
      WHERE 1=1 ${where}
      GROUP BY cf.account_code, cf.period
      ORDER BY cf.account_code, cf.period
    `;

    const rows = await executeQuery<any[]>(sql);
    return NextResponse.json({
      status: "ok",
      data: rows ?? [],
      blend_name: blend_name || "Untitled Blend",
      weight_count: weights.length,
    });
  } catch (err: any) {
    return NextResponse.json(
      { status: "error", message: err?.message || "Blend computation failed" },
      { status: 500 }
    );
  }
}

export const POST = withLineage(POST_impl);
