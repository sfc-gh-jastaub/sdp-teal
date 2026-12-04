import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(`
      SELECT model_name,
             COUNT(*) AS total_suggestions,
             SUM(CASE WHEN user_action = 'ACCEPTED' THEN 1 ELSE 0 END) AS accepted,
             SUM(CASE WHEN user_action = 'REJECTED' THEN 1 ELSE 0 END) AS rejected,
             AVG(confidence_score) AS avg_confidence,
             MAX(generated_at) AS last_run
      FROM SDP_INSUREME.PUBLIC.FACT_AI_AUDIT
      GROUP BY model_name
      ORDER BY model_name
    `);
    const models = (rows || []).map((r: any) => ({
      modelName: r.MODEL_NAME || "Cortex AI",
      totalSuggestions: r.TOTAL_SUGGESTIONS || 0,
      accepted: r.ACCEPTED || 0,
      rejected: r.REJECTED || 0,
      avgConfidence: r.AVG_CONFIDENCE || 0,
      lastRun: r.LAST_RUN,
    }));
    return ok(models);
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
