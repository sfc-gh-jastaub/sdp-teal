import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any[]>(
      `SELECT scenario_id, assumption_name, assumption_value, assumption_unit, dimension_filter
       FROM SCENARIO_DEF
       ORDER BY scenario_id, assumption_name`
    );
    return NextResponse.json({ status: "ok", data: rows ?? [] });
  } catch (err: any) {
    return NextResponse.json(
      { status: "error", message: err?.message || "Failed to list scenarios" },
      { status: 500 }
    );
  }
}

export const GET = withLineage(GET_impl);
