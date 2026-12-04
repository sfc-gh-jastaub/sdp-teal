import { executeQuery } from "@/lib/snowflake";
import { CURRENT_FY, PLAN_VIEW } from "@/lib/version-time";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    // Revenue target vs actual for finance gate
    const rows = await executeQuery<any>(`
      SELECT
        SUM(CASE WHEN version_id = 2 AND fiscal_year = ${CURRENT_FY} AND module = 'revenue' THEN amount ELSE 0 END) AS aop_revenue,
        SUM(CASE WHEN version_id = 3 AND fiscal_year = ${CURRENT_FY} AND module = 'revenue' THEN amount ELSE 0 END) AS forecast_revenue,
        SUM(CASE WHEN version_id = 2 AND fiscal_year = ${CURRENT_FY} AND module = 'opex' THEN amount ELSE 0 END) AS aop_opex,
        SUM(CASE WHEN version_id = 3 AND fiscal_year = ${CURRENT_FY} AND module = 'opex' THEN amount ELSE 0 END) AS forecast_opex
      FROM SDP_INSUREME.PUBLIC.${PLAN_VIEW}
      WHERE dim_primary != 'ALL'
    `);
    const r = rows?.[0] || {};
    const rev = (r.FORECAST_REVENUE || 0) / 1e6;
    const aopRev = (r.AOP_REVENUE || 0) / 1e6;
    const opex = (r.FORECAST_OPEX || 0) / 1e6;

    return ok({
      forecastRevenue: Math.round(rev),
      aopRevenue: Math.round(aopRev),
      forecastOpex: Math.round(opex),
      revenueGap: Math.round(rev - aopRev),
      rdTarget: Math.round(rev * 0.14),
      boardTarget: Math.round(rev * 0.15),
      rdIntensity: rev > 0 ? parseFloat((opex / rev * 100).toFixed(1)) : 0,
    });
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
