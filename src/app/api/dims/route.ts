import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
// GET /api/dims — Fetch dimension members from Snowflake
async function GET_impl(req: NextRequest) {
  try {
    const sp = safeParams(req.nextUrl.searchParams);
    const dimension = sp.get("dimension"); // optional filter

    let sql = `SELECT dimension_name, member_code, member_name, parent_member_id, level_number, is_active
               FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER WHERE is_active = TRUE`;
    if (dimension) sql += ` AND dimension_name = '${dimension.replace(/'/g, "''")}'`;
    sql += ` ORDER BY dimension_name, level_number, member_code`;

    const rows = await executeQuery<any>(sql);
    const members = rows.map(r => ({
      dimension: r.DIMENSION_NAME,
      code: r.MEMBER_CODE,
      name: r.MEMBER_NAME,
      parent: r.PARENT_MEMBER_ID || null,
      level: r.LEVEL_NUMBER,
      breakbackEnabled: true,
    }));

    // Also fetch accounts
    const accounts = await executeQuery<any>(
      `SELECT account_code, account_name, account_type, statement_section, sign_convention, breakback_enabled
       FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT WHERE is_active = TRUE ORDER BY account_code`
    );
    const acctList = accounts.map(r => ({
      code: r.ACCOUNT_CODE,
      name: r.ACCOUNT_NAME,
      type: r.ACCOUNT_TYPE,
      section: r.STATEMENT_SECTION,
      signConvention: r.SIGN_CONVENTION,
      breakbackEnabled: r.BREAKBACK_ENABLED,
    }));

    return NextResponse.json({ status: "ok", members, accounts: acctList });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

// POST /api/dims — Add or update dimension member
async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { dimension, code, name, parent, breakbackEnabled } = body;

    if (!dimension || !code || !name) {
      return NextResponse.json({ status: "error", message: "dimension, code, name required" }, { status: 400 });
    }

    await executeQuery<any>(
      `MERGE INTO SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER AS t
       USING (SELECT '${dimension}' AS dn, '${code}' AS mc) AS s
       ON t.dimension_name = s.dn AND t.member_code = s.mc
       WHEN MATCHED THEN UPDATE SET member_name = '${name.replace(/'/g, "''")}', parent_member_id = ${parent ? `'${parent}'` : 'NULL'}
       WHEN NOT MATCHED THEN INSERT (member_id, dimension_name, member_code, member_name, parent_member_id, level_number, is_active)
         VALUES (UUID_STRING(), '${dimension}', '${code}', '${name.replace(/'/g, "''")}', ${parent ? `'${parent}'` : 'NULL'}, ${parent ? 1 : 0}, TRUE)`
    );

    return NextResponse.json({ status: "ok" });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

// DELETE /api/dims — Soft-delete dimension member
async function DELETE_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { dimension, code } = body;

    await executeQuery<any>(
      `UPDATE SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER SET is_active = FALSE WHERE dimension_name = '${dimension}' AND member_code = '${code}'`
    );

    return NextResponse.json({ status: "ok" });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
export const DELETE = withLineage(DELETE_impl);
