import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { safePeriod, CURRENT_FY } from "@/lib/version-time";

import { withLineage } from "@/lib/lineage";
// GET /api/time — TIME dimension (DIM_TIME): months, fiscal years, close month
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(
      `SELECT period, fiscal_year, quarter, month_num, month_label, is_closed
       FROM SDP_INSUREME.PUBLIC.DIM_TIME ORDER BY period`
    );
    const periods = rows.map(r => ({
      period: r.PERIOD,
      fiscalYear: Number(r.FISCAL_YEAR),
      quarter: r.QUARTER,
      monthNum: Number(r.MONTH_NUM),
      label: r.MONTH_LABEL,
      closed: r.IS_CLOSED === true,
    }));
    const years = [...new Set(periods.map(p => p.fiscalYear))];
    const closed = periods.filter(p => p.closed);
    const closePeriod = closed.length ? closed[closed.length - 1].period : null;
    return NextResponse.json({ status: "ok", periods, years, closePeriod, currentYear: CURRENT_FY });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

// PATCH /api/time — move the actuals close month { closePeriod: "YYYY-MM" }
async function PATCH_impl(req: NextRequest) {
  try {
    const { closePeriod } = await req.json();
    const p = safePeriod(closePeriod);
    if (!p) return NextResponse.json({ status: "error", message: "closePeriod must be YYYY-MM" }, { status: 400 });
    await executeQuery<any>(`UPDATE SDP_INSUREME.PUBLIC.DIM_TIME SET is_closed = (period <= '${p}')`);
    return NextResponse.json({ status: "ok", closePeriod: p });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const GET = withLineage(GET_impl);
export const PATCH = withLineage(PATCH_impl);
