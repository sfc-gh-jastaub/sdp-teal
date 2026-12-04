import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(
      `SELECT config_version_id, version_number, change_summary, changed_by, changed_at, is_current, change_type
       FROM SDP_INSUREME.PUBLIC.FACT_CONFIG_VERSION ORDER BY version_number DESC`
    );
    return ok((rows || []).map((r: any) => ({
      configVersionId: r.CONFIG_VERSION_ID, versionNumber: r.VERSION_NUMBER,
      changeSummary: r.CHANGE_SUMMARY, changedBy: r.CHANGED_BY, changedAt: r.CHANGED_AT,
      isCurrent: r.IS_CURRENT, changeType: r.CHANGE_TYPE,
    })));
  } catch (e) { return serverErr(e); }
}

export const GET = withLineage(GET_impl);
