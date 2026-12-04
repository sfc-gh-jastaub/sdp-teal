import { NextRequest, NextResponse } from "next/server";
import { executeQuery, mergePlanEntries } from "@/lib/snowflake";
import { sqlLiteral } from "@/lib/sql-safe";
import { parseVersionYear } from "@/lib/version-time";
import { fiscalYearOf, fyStartPeriod, fyEndPeriod, FY_START_MONTH, fiscalQuarterKey, fiscalPeriods } from "@/lib/fiscal";

import { withLineage } from "@/lib/lineage";
// GET /api/plan-data — read committed plan entries from Snowflake
async function GET_impl(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const module = sqlLiteral(searchParams.get("module") || "revenue");
  const vt = parseVersionYear(searchParams.get("version") || "2", searchParams.get("year"));
  const version = String(vt?.versionId ?? 2);
  const yearClause = searchParams.get("year") ? `AND period BETWEEN '${fyStartPeriod(Number(vt?.year))}' AND '${fyEndPeriod(Number(vt?.year))}'` : "";
  const dimPrimary = sqlLiteral(searchParams.get("dim_primary") || "ALL");
  const dimSecondary = sqlLiteral(searchParams.get("dim_secondary") || "ALL");
  const dimTertiary = sqlLiteral(searchParams.get("dim_tertiary") || "ALL");
  const dimQuaternary = sqlLiteral(searchParams.get("dim_quaternary") || "ALL");

  try {
    const rows = await executeQuery(`
      SELECT account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, period, amount, input_method
      FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY
      WHERE version_id = ${version}
        AND module = '${module}'
        ${yearClause}
        ${dimPrimary !== "ALL" ? `AND dim_primary = '${dimPrimary}'` : ""}
        ${dimSecondary !== "ALL" ? `AND dim_secondary = '${dimSecondary}'` : ""}
        ${dimTertiary !== "ALL" ? `AND dim_tertiary = '${dimTertiary}'` : ""}
        ${dimQuaternary !== "ALL" ? `AND dim_quaternary = '${dimQuaternary}'` : ""}
      ORDER BY account_code, dim_primary, dim_secondary, period
    `);

    return NextResponse.json({ status: "ok", data: rows, module, version });
  } catch (err: any) {
    console.error("[plan-data GET]", err.message);
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

// POST /api/plan-data — legacy single-entry save (kept for backward compat)
async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    if (body.entries && Array.isArray(body.entries)) {
      const count = await mergePlanEntries(body.entries);
      return NextResponse.json({ status: "ok", data: { updated: count } });
    }
    return NextResponse.json({ status: "error", message: "No entries provided" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
