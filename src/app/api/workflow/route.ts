import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(`
      SELECT c.chain_id, c.chain_name, c.entity_id, c.module_id, c.is_active,
             (SELECT COUNT(*) FROM SDP_INSUREME.PUBLIC.DIM_APPROVAL_STEP s WHERE s.chain_id = c.chain_id) AS step_count
      FROM SDP_INSUREME.PUBLIC.DIM_APPROVAL_CHAIN c
      ORDER BY c.chain_name
    `);
    const items = (rows || []).map((r: any) => ({
      chainId: r.CHAIN_ID,
      chainName: r.CHAIN_NAME,
      entityId: r.ENTITY_ID,
      moduleId: r.MODULE_ID,
      isActive: r.IS_ACTIVE,
      stepCount: r.STEP_COUNT,
    }));
    return ok(items);
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
