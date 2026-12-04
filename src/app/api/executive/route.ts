import { executeQuery } from "@/lib/snowflake";
import { CURRENT_FY, PLAN_VIEW } from "@/lib/version-time";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    // Total revenue by version (current reforecast = version 3)
    const revRows = await executeQuery<any>(`
      SELECT
        SUM(CASE WHEN account_code LIKE 'rev-%' AND version_id = 3 AND fiscal_year = ${CURRENT_FY} THEN amount ELSE 0 END) AS total_net_revenue,
        SUM(CASE WHEN account_code LIKE 'rev-%' AND version_id = 2 AND fiscal_year = ${CURRENT_FY} THEN amount ELSE 0 END) AS aop_revenue,
        SUM(CASE WHEN account_code LIKE 'rev-%' AND version_id = 1 AND fiscal_year = ${CURRENT_FY - 1} THEN amount ELSE 0 END) AS prior_revenue,
        SUM(CASE WHEN account_code LIKE 'cogs-%' AND version_id = 3 AND fiscal_year = ${CURRENT_FY} THEN amount ELSE 0 END) AS total_cogs,
        SUM(CASE WHEN account_code LIKE 'opex-%' AND version_id = 3 AND fiscal_year = ${CURRENT_FY} THEN amount ELSE 0 END) AS total_opex,
        SUM(CASE WHEN account_code LIKE 'da-%' AND version_id = 3 AND fiscal_year = ${CURRENT_FY} THEN amount ELSE 0 END) AS total_da
      FROM SDP_INSUREME.PUBLIC.${PLAN_VIEW}
      WHERE module IN ('revenue','cogs','opex','da')
        AND dim_primary != 'ALL'
    `);

    const r = revRows?.[0] || {};
    const rev = r.TOTAL_NET_REVENUE || 0;
    const aop = r.AOP_REVENUE || 0;
    const prior = r.PRIOR_REVENUE || 0;
    const cogs = r.TOTAL_COGS || 0;
    const opex = r.TOTAL_OPEX || 0;
    const da = r.TOTAL_DA || 0;
    const gp = rev - cogs;
    const ebit = gp - opex - da;

    // Monthly trend for current version
    const trendRows = await executeQuery<any>(`
      SELECT period, SUM(amount) AS net_revenue
      FROM SDP_INSUREME.PUBLIC.${PLAN_VIEW}
      WHERE version_id = 3 AND fiscal_year = ${CURRENT_FY} AND module = 'revenue' AND account_code LIKE 'rev-%'
        AND dim_primary != 'ALL'
      GROUP BY period ORDER BY period
    `);

    const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    const monthly_trend = (trendRows || []).map((row: any) => {
      const m = parseInt(row.PERIOD?.split("-")[1] || "0", 10);
      return { month: monthNames[m - 1] || row.PERIOD, net_revenue: Math.round(row.NET_REVENUE / 1e6) };
    });

    return ok({
      total_net_revenue: Math.round(rev / 1e6),
      organic_growth_pct: prior > 0 ? parseFloat(((rev / prior - 1) * 100).toFixed(1)) : 0,
      gross_margin_pct: rev > 0 ? parseFloat(((gp / rev) * 100).toFixed(1)) : 0,
      ebit_margin_pct: rev > 0 ? parseFloat(((ebit / rev) * 100).toFixed(1)) : 0,
      aop_delta_pct: aop > 0 ? parseFloat(((rev / aop - 1) * 100).toFixed(1)) : 0,
      monthly_trend,
    });
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
