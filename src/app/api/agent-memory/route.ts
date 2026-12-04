import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(`
      SELECT module_id AS dimension,
             COUNT(*) AS total,
             SUM(CASE WHEN user_action = 'ACCEPTED' THEN 1 ELSE 0 END) AS accepted,
             SUM(CASE WHEN user_action = 'REJECTED' THEN 1 ELSE 0 END) AS rejected,
             SUM(CASE WHEN user_action = 'PENDING' THEN 1 ELSE 0 END) AS pending,
             AVG(confidence_score) AS avg_confidence
      FROM SDP_INSUREME.PUBLIC.FACT_AI_AUDIT
      GROUP BY module_id
      ORDER BY module_id
    `);
    const memory = (rows || []).map((r: any) => ({
      dimension: r.DIMENSION || "unknown",
      total: r.TOTAL || 0,
      accepted: r.ACCEPTED || 0,
      rejected: r.REJECTED || 0,
      pending: r.PENDING || 0,
      avgConfidence: r.AVG_CONFIDENCE || 0,
    }));
    return ok(memory);
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
