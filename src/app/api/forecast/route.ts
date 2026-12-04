import { executeQuery } from "@/lib/snowflake";
import { CURRENT_FY, PLAN_VIEW } from "@/lib/version-time";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(`
      SELECT p.period,
             SUM(p.amount) AS value
      FROM SDP_INSUREME.PUBLIC.${PLAN_VIEW} p
      WHERE p.version_id = 3 AND p.fiscal_year = ${CURRENT_FY} AND p.module = 'revenue' AND p.account_code LIKE 'rev-%'
        AND p.dim_primary != 'ALL'
      GROUP BY p.period ORDER BY p.period
    `);
    const forecast = (rows || []).map((r: any) => {
      const val = Math.round((r.VALUE || 0) / 1e6);
      return {
        month: r.PERIOD,
        value: val,
        lower: Math.round(val * 0.93),
        upper: Math.round(val * 1.07),
      };
    });
    return ok({ forecast });
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
