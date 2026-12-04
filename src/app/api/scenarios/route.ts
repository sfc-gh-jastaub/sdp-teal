import { executeQuery } from "@/lib/snowflake";
import { CURRENT_FY, PLAN_VIEW } from "@/lib/version-time";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(`
      SELECT v.version_id, v.version_name, v.version_type, v.is_locked, v.is_current,
             v.switchover_period, v.created_at,
             COALESCE(SUM(p.amount), 0) AS total_amount,
             COUNT(DISTINCT p.period) AS period_count
      FROM SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION v
      LEFT JOIN SDP_INSUREME.PUBLIC.${PLAN_VIEW} p ON v.version_id = p.version_id AND p.module = 'revenue' AND p.fiscal_year = ${CURRENT_FY}
      GROUP BY v.version_id, v.version_name, v.version_type, v.is_locked, v.is_current, v.switchover_period, v.created_at
      ORDER BY v.version_id
    `);
    const versions = (rows || []).map((r: any) => ({
      id: r.VERSION_ID,
      name: r.VERSION_NAME,
      type: r.VERSION_TYPE,
      locked: r.IS_LOCKED,
      current: r.IS_CURRENT,
      switchoverPeriod: r.SWITCHOVER_PERIOD,
      totalAmount: r.TOTAL_AMOUNT,
      periodCount: r.PERIOD_COUNT,
      createdAt: r.CREATED_AT,
    }));
    return ok(versions);
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
