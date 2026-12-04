import { NextRequest } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: NextRequest) {
  try {
    const dimension = safeParams(req.nextUrl.searchParams).get("dimension");
    let sql = `SELECT dimension_key, member_id, display_name, sort_order, is_active, parent_member_id
               FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER`;
    if (dimension) sql += ` WHERE dimension_key = '${dimension.replace(/'/g, "''")}'`;
    sql += ` ORDER BY dimension_key, sort_order, member_id`;
    const rows = await executeQuery<any>(sql);
    return ok((rows || []).map((r: any) => ({
      dimensionKey: r.DIMENSION_KEY, memberId: r.MEMBER_ID, displayName: r.DISPLAY_NAME,
      sortOrder: r.SORT_ORDER, isActive: r.IS_ACTIVE, parentMemberId: r.PARENT_MEMBER_ID,
    })));
  } catch (e) { return serverErr(e); }
}

async function POST_impl(req: NextRequest) {
  try {
    const { dimensionKey, memberId, displayName, parentMemberId } = await req.json();
    if (!dimensionKey || !memberId) return err("INVALID_INPUT", "dimensionKey and memberId required");
    const maxOrder = await executeQuery<any>(
      `SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER WHERE dimension_key = '${dimensionKey.replace(/'/g, "''")}'`
    );
    const nextOrder = maxOrder?.[0]?.NEXT_ORDER || 0;
    await executeQuery<any>(
      `INSERT INTO SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER (dimension_key, member_id, display_name, sort_order, parent_member_id, created_by)
       VALUES ('${dimensionKey.replace(/'/g, "''")}', '${memberId.replace(/'/g, "''")}', '${(displayName || memberId).replace(/'/g, "''")}', ${nextOrder}, ${parentMemberId ? `'${parentMemberId.replace(/'/g, "''")}'` : "NULL"}, CURRENT_USER())`
    );
    return ok({ dimensionKey, memberId, action: "added" });
  } catch (e) { return serverErr(e); }
}

async function PUT_impl(req: NextRequest) {
  try {
    const { dimensionKey, memberId, displayName, isActive, sortOrder } = await req.json();
    if (!dimensionKey || !memberId) return err("INVALID_INPUT", "dimensionKey and memberId required");
    const updates: string[] = [];
    if (displayName !== undefined) updates.push(`display_name = '${displayName.replace(/'/g, "''")}'`);
    if (isActive !== undefined) updates.push(`is_active = ${isActive ? "TRUE" : "FALSE"}`);
    if (sortOrder !== undefined) updates.push(`sort_order = ${sortOrder}`);
    if (updates.length === 0) return err("INVALID_INPUT", "No fields to update");
    await executeQuery<any>(
      `UPDATE SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER SET ${updates.join(", ")}
       WHERE dimension_key = '${dimensionKey.replace(/'/g, "''")}' AND member_id = '${memberId.replace(/'/g, "''")}'`
    );
    return ok({ dimensionKey, memberId, action: "updated" });
  } catch (e) { return serverErr(e); }
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
export const PUT = withLineage(PUT_impl);
