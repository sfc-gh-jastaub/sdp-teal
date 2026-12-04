import { NextRequest } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(
      `SELECT u.user_id, u.display_name, u.email, u.role_id, u.is_active, u.last_login_at,
              r.role_name
       FROM SDP_INSUREME.PUBLIC.DIM_USER u
       LEFT JOIN SDP_INSUREME.PUBLIC.DIM_ROLE r ON u.role_id = r.role_id
       ORDER BY u.display_name`
    );
    const users = (rows || []).map((r: any) => ({
      userId: r.USER_ID,
      displayName: r.DISPLAY_NAME,
      email: r.EMAIL,
      roleId: r.ROLE_ID,
      roleName: r.ROLE_NAME,
      isActive: r.IS_ACTIVE,
      lastLoginAt: r.LAST_LOGIN_AT,
    }));
    return ok(users);
  } catch (e) {
    return serverErr(e);
  }
}

async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, displayName, email, roleId } = body;
    if (!userId || !roleId) return err("INVALID_INPUT", "userId and roleId are required");

    await executeQuery<any>(
      `MERGE INTO SDP_INSUREME.PUBLIC.DIM_USER AS t
       USING (SELECT '${userId.replace(/'/g, "''")}' AS uid) AS s ON t.user_id = s.uid
       WHEN MATCHED THEN UPDATE SET display_name = '${(displayName || "").replace(/'/g, "''")}',
         email = '${(email || "").replace(/'/g, "''")}', role_id = '${roleId}'
       WHEN NOT MATCHED THEN INSERT (user_id, display_name, email, role_id)
         VALUES ('${userId.replace(/'/g, "''")}', '${(displayName || "").replace(/'/g, "''")}',
                 '${(email || "").replace(/'/g, "''")}', '${roleId}')`
    );
    return ok({ userId, action: "upserted" });
  } catch (e) {
    return serverErr(e);
  }
}

async function PUT_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, isActive } = body;
    if (!userId) return err("INVALID_INPUT", "userId is required");

    await executeQuery<any>(
      `UPDATE SDP_INSUREME.PUBLIC.DIM_USER SET is_active = ${isActive ? "TRUE" : "FALSE"}
       WHERE user_id = '${userId.replace(/'/g, "''")}'`
    );
    return ok({ userId, isActive });
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
export const PUT = withLineage(PUT_impl);
