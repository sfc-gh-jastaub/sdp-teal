import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: NextRequest) {
  try {
    const sp = safeParams(req.nextUrl.searchParams);
    const module = sp.get("module") || "";
    const accountCode = sp.get("account_code") || "";
    const period = sp.get("period") || "";

    let where = "WHERE is_active = TRUE";
    if (module) where += ` AND module = '${module}'`;
    if (accountCode) where += ` AND account_code = '${accountCode}'`;
    if (period) where += ` AND period = '${period}'`;

    const rows = await executeQuery(`SELECT * FROM SDP_INSUREME.PUBLIC.FACT_CELL_COMMENT ${where} ORDER BY created_at DESC LIMIT 100`);
    return NextResponse.json({ status: "ok", data: rows });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const id = `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await executeQuery(`
      INSERT INTO SDP_INSUREME.PUBLIC.FACT_CELL_COMMENT (comment_id, module, account_code, period, version_id, dim_primary, dim_secondary, comment_text, parent_id)
      VALUES ('${id}', '${body.module}', '${body.account_code}', '${body.period}', ${body.version_id || 0}, '${body.dim_primary || "ALL"}', '${body.dim_secondary || "ALL"}', '${body.comment_text?.replace(/'/g, "''")}', ${body.parent_id ? `'${body.parent_id}'` : "NULL"})
    `);
    return NextResponse.json({ status: "ok", data: { id } });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
