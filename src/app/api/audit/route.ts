import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";
import { CURRENCY_CODE } from "@/lib/planning-constants";

import { withLineage } from "@/lib/lineage";
async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const id = `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await executeQuery(`
      INSERT INTO SDP_INSUREME.PUBLIC.FACT_AUDIT_TRAIL
        (audit_id, module, action, account_code, period, version_id, dim_primary, dim_secondary, previous_value, new_value, delta, currency, change_source, session_id, metadata)
      SELECT '${id}', '${body.module || ""}', '${body.action || "CELL_EDIT"}', '${body.account_code || ""}', '${body.period || ""}',
        ${body.version_id || 0}, '${body.dim_primary || "ALL"}', '${body.dim_secondary || "ALL"}',
        ${body.previous_value || 0}, ${body.new_value || 0}, ${body.delta || 0}, '${body.currency || CURRENCY_CODE}',
        '${body.change_source || "MANUAL"}', '${body.session_id || ""}',
        ${body.metadata ? `PARSE_JSON('${JSON.stringify(body.metadata).replace(/'/g, "''")}')` : "NULL"}
    `);
    return NextResponse.json({ status: "ok", data: { id } });
  } catch (err: any) {
    return NextResponse.json({ status: "ok", data: { id: null } });
  }
}

async function GET_impl(req: NextRequest) {
  try {
    const sp = safeParams(req.nextUrl.searchParams);
    const module = sp.get("module") || "";
    const accountCode = sp.get("account_code") || "";
    const period = sp.get("period") || "";

    let where = "WHERE 1=1";
    if (module) where += ` AND module = '${module}'`;
    if (accountCode) where += ` AND account_code = '${accountCode}'`;
    if (period) where += ` AND period = '${period}'`;

    const rows = await executeQuery(`SELECT * FROM SDP_INSUREME.PUBLIC.FACT_AUDIT_TRAIL ${where} ORDER BY timestamp DESC LIMIT 200`);
    return NextResponse.json({ status: "ok", data: rows });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
