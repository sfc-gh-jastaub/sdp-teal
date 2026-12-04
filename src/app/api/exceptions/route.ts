import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(`
      SELECT anomaly_id, account_code, dim_primary, period,
             actual_amount, expected_amount, anomaly_score, direction
      FROM SDP_INSUREME.PUBLIC.FACT_VARIANCE_ANOMALY
      WHERE is_anomaly = TRUE
      ORDER BY anomaly_score DESC
      LIMIT 20
    `);
    const exceptions = (rows || []).map((r: any) => ({
      id: r.ANOMALY_ID,
      accountCode: r.ACCOUNT_CODE,
      entity: r.DIM_PRIMARY,
      period: r.PERIOD,
      actual: r.ACTUAL_AMOUNT,
      expected: r.EXPECTED_AMOUNT,
      score: r.ANOMALY_SCORE,
      direction: r.DIRECTION,
      deviation: r.EXPECTED_AMOUNT ? ((r.ACTUAL_AMOUNT - r.EXPECTED_AMOUNT) / Math.abs(r.EXPECTED_AMOUNT) * 100).toFixed(1) : 0,
    }));
    return ok(exceptions);
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
