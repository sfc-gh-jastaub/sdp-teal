import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    // Aggregate AI audit stats
    const statsRows = await executeQuery<any>(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN user_action = 'ACCEPTED' THEN 1 ELSE 0 END) AS accepted,
         SUM(CASE WHEN user_action = 'REJECTED' THEN 1 ELSE 0 END) AS rejected,
         SUM(CASE WHEN user_action = 'MODIFIED' THEN 1 ELSE 0 END) AS modified,
         SUM(CASE WHEN user_action = 'EXPIRED' THEN 1 ELSE 0 END) AS expired,
         AVG(confidence_score) AS avg_confidence
       FROM SDP_INSUREME.PUBLIC.FACT_AI_AUDIT`
    );

    const s = statsRows?.[0] || {};
    const total = s.TOTAL || 0;
    const accepted = s.ACCEPTED || 0;

    // Accuracy by module (placeholder — needs actuals comparison)
    const moduleRows = await executeQuery<any>(
      `SELECT module_id, COUNT(*) AS cnt, AVG(confidence_score) AS avg_conf
       FROM SDP_INSUREME.PUBLIC.FACT_AI_AUDIT
       WHERE user_action = 'ACCEPTED'
       GROUP BY module_id ORDER BY module_id`
    );

    const accuracyByModule = (moduleRows || []).map((r: any) => ({
      module: r.MODULE_ID || "unknown",
      mape: (1 - (r.AVG_CONF || 0)) * 100,
      count: r.CNT || 0,
    }));

    return ok({
      totalSuggestions: total,
      accepted,
      rejected: s.REJECTED || 0,
      modified: s.MODIFIED || 0,
      expired: s.EXPIRED || 0,
      acceptanceRate: total > 0 ? accepted / total : 0,
      avgConfidence: s.AVG_CONFIDENCE || 0,
      accuracyByModule,
      accuracyOverTime: [],
      driftAlert: false,
      driftPct: 0,
    });
  } catch (e) { return serverErr(e); }
}

export const GET = withLineage(GET_impl);
