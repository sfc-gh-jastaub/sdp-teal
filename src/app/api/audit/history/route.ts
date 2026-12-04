import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(`
      SELECT audit_id, module, action, account_code, period,
             previous_value, new_value, delta, user_name, timestamp
      FROM SDP_INSUREME.PUBLIC.FACT_AUDIT_TRAIL
      ORDER BY timestamp DESC
      LIMIT 50
    `);
    const history = (rows || []).map((r: any) => ({
      auditId: r.AUDIT_ID,
      module: r.MODULE,
      action: r.ACTION,
      accountCode: r.ACCOUNT_CODE,
      period: r.PERIOD,
      previousValue: r.PREVIOUS_VALUE,
      newValue: r.NEW_VALUE,
      delta: r.DELTA,
      userName: r.USER_NAME,
      timestamp: r.TIMESTAMP,
    }));
    return ok(history);
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
