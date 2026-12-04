import { NextRequest } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: NextRequest) {
  try {
    const userId = safeParams(req.nextUrl.searchParams).get("userId");
    let sql = `SELECT user_id, entity_id, access_level, granted_by, granted_at
               FROM SDP_INSUREME.PUBLIC.FACT_USER_ENTITY_ACCESS`;
    if (userId) sql += ` WHERE user_id = '${userId.replace(/'/g, "''")}'`;
    sql += ` ORDER BY user_id, entity_id`;

    const rows = await executeQuery<any>(sql);
    const access = (rows || []).map((r: any) => ({
      userId: r.USER_ID,
      entityId: r.ENTITY_ID,
      accessLevel: r.ACCESS_LEVEL,
      grantedBy: r.GRANTED_BY,
      grantedAt: r.GRANTED_AT,
    }));
    return ok(access);
  } catch (e) {
    return serverErr(e);
  }
}

async function PUT_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { grants } = body; // Array of { userId, entityId, accessLevel }
    if (!grants || !Array.isArray(grants)) {
      return err("INVALID_INPUT", "grants array is required");
    }

    let updated = 0;
    for (const g of grants) {
      if (!g.userId || !g.entityId || !g.accessLevel) continue;
      if (g.accessLevel === "NONE") {
        await executeQuery<any>(
          `DELETE FROM SDP_INSUREME.PUBLIC.FACT_USER_ENTITY_ACCESS
           WHERE user_id = '${g.userId.replace(/'/g, "''")}' AND entity_id = '${g.entityId.replace(/'/g, "''")}'`
        );
      } else {
        await executeQuery<any>(
          `MERGE INTO SDP_INSUREME.PUBLIC.FACT_USER_ENTITY_ACCESS AS t
           USING (SELECT '${g.userId.replace(/'/g, "''")}' AS uid, '${g.entityId.replace(/'/g, "''")}' AS eid) AS s
           ON t.user_id = s.uid AND t.entity_id = s.eid
           WHEN MATCHED THEN UPDATE SET access_level = '${g.accessLevel}', granted_by = CURRENT_USER(), granted_at = CURRENT_TIMESTAMP()
           WHEN NOT MATCHED THEN INSERT (user_id, entity_id, access_level, granted_by)
             VALUES (s.uid, s.eid, '${g.accessLevel}', CURRENT_USER())`
        );
      }
      updated++;
    }
    return ok({ updated });
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
export const PUT = withLineage(PUT_impl);
