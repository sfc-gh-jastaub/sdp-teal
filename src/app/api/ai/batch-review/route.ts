import { NextRequest } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function POST_impl(req: NextRequest) {
  try {
    const { auditIds, action, reason } = await req.json();
    if (!auditIds || !Array.isArray(auditIds) || auditIds.length === 0) {
      return err("INVALID_INPUT", "auditIds array is required");
    }
    if (!["ACCEPTED", "REJECTED", "MODIFIED"].includes(action)) {
      return err("INVALID_INPUT", "action must be ACCEPTED, REJECTED, or MODIFIED");
    }

    let updated = 0;
    for (const id of auditIds) {
      await executeQuery<any>(
        `UPDATE SDP_INSUREME.PUBLIC.FACT_AI_AUDIT
         SET user_action = '${action}',
             user_action_by = CURRENT_USER(),
             user_action_at = CURRENT_TIMESTAMP()
             ${reason ? `, user_rejection_reason = '${reason.replace(/'/g, "''")}'` : ""}
         WHERE audit_id = '${id.replace(/'/g, "''")}' AND user_action = 'PENDING'`
      );
      updated++;
    }

    return ok({ updated, action, total: auditIds.length });
  } catch (e) { return serverErr(e); }
}

export const POST = withLineage(POST_impl);
