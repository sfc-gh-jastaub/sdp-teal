import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(`
      SELECT sync_id, sync_type, connector_name, status, rows_processed,
             started_at, completed_at, error_message
      FROM SDP_INSUREME.PUBLIC.FACT_SYNC_HISTORY
      ORDER BY started_at DESC
      LIMIT 50
    `);
    const syncs = (rows || []).map((r: any) => ({
      syncId: r.SYNC_ID,
      syncType: r.SYNC_TYPE,
      connectorName: r.CONNECTOR_NAME,
      status: r.STATUS,
      rowsProcessed: r.ROWS_PROCESSED,
      startedAt: r.STARTED_AT,
      completedAt: r.COMPLETED_AT,
      errorMessage: r.ERROR_MESSAGE,
    }));
    return ok(syncs);
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
