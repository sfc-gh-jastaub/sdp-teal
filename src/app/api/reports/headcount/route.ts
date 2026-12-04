import { generateMockHeadcount } from "@/lib/report-mock";
import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";
import { fiscalYearOf, fyStartPeriod, fyEndPeriod, FY_START_MONTH, fiscalQuarterKey, fiscalPeriods } from "@/lib/fiscal";
import { DEFAULT_CLOSE_PERIOD } from "@/lib/fiscal";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: NextRequest) {
  try {
    const sp = safeParams(req.nextUrl.searchParams);
    const versionId = sp.get("versionId") || "2";
    const period = sp.get("period") || DEFAULT_CLOSE_PERIOD;
    const dimPrimary = sp.get("dimPrimary") || "ALL";
    const dimSecondary = sp.get("dimSecondary") || "ALL";
    const dimTertiary = sp.get("dimTertiary") || "ALL";
    const dimQuaternary = sp.get("dimQuaternary") || "ALL";

    const periodYear = String(fiscalYearOf(period));
    const periodMonth = parseInt(period.slice(5, 7));

    const dimFilter = (alias: string) => {
      let s = "";
      if (dimPrimary !== "ALL") s += ` AND ${alias}.dim_primary = '${dimPrimary}'`;
      if (dimSecondary !== "ALL") s += ` AND ${alias}.dim_secondary = '${dimSecondary}'`;
      if (dimTertiary !== "ALL") s += ` AND ${alias}.dim_tertiary = '${dimTertiary}'`;
      return s;
    };
    const dimFilterActuals = (alias: string) => {
      let s = "";
      if (dimPrimary !== "ALL") s += ` AND ${alias}.dim_primary = '${dimPrimary}'`;
      if (dimSecondary !== "ALL") s += ` AND ${alias}.dim_secondary = '${dimSecondary}'`;
      if (dimTertiary !== "ALL") s += ` AND ${alias}.dim_tertiary = '${dimTertiary}'`;
      return s;
    };

    // Derive FTE from revenue: revenue / 1M * 160
    const sql = `
      WITH revenue_plan AS (
        SELECT p.period, p.dim_secondary, SUM(p.amount) AS plan_revenue
        FROM SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED p
        WHERE p.version_id = ${versionId}
          AND p.account_code IN (SELECT account_code FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT WHERE statement_section = 'Revenue' AND is_leaf = TRUE)
          AND p.period BETWEEN '${fyStartPeriod(Number(periodYear))}' AND '${fyEndPeriod(Number(periodYear))}'
          ${dimFilter("p")}
        GROUP BY p.period, p.dim_secondary
      ),
      revenue_actual AS (
        SELECT a.period, a.dim_secondary, SUM(a.mapped_amount) AS actual_revenue
        FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS a
        WHERE a.plan_account_code IN (SELECT account_code FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT WHERE statement_section = 'Revenue' AND is_leaf = TRUE)
          AND a.period BETWEEN '${fyStartPeriod(Number(periodYear))}' AND '${fyEndPeriod(Number(periodYear))}'
          ${dimFilterActuals("a")}
        GROUP BY a.period, a.dim_secondary
      )
      SELECT
        COALESCE(rp.period, ra.period) AS period,
        COALESCE(rp.dim_secondary, ra.dim_secondary) AS dim_secondary,
        COALESCE(rp.plan_revenue, 0) AS plan_revenue,
        COALESCE(ra.actual_revenue, 0) AS actual_revenue
      FROM revenue_plan rp
      FULL OUTER JOIN revenue_actual ra
        ON rp.period = ra.period AND rp.dim_secondary = ra.dim_secondary
      ORDER BY period, dim_secondary
    `;

    const rows = await executeQuery(sql);
    if (!rows || rows.length === 0) {
      console.log("[REPORT:headcount] Snowflake returned empty — using mock data");
      return NextResponse.json({ status: "ok", data: { kpis: { totalFte: 0, fteVsPlanPct: 0, costPerFte: 0, openPositions: 0 }, trend: [], byDimension: [] }, _fallback: true });
    }

    const FTE_FACTOR = 160 / 1000000;
    const COST_PER_FTE = 85000;

    // Trend by period
    const trendMap: Record<string, { planFte: number; actualFte: number }> = {};
    const dimMap: Record<string, { planFte: number; actualFte: number }> = {};
    let totalPlanFte = 0;
    let totalActualFte = 0;

    for (const r of rows as any[]) {
      const p = r.PERIOD;
      const rowMonth = parseInt((p || "").slice(5, 7));
      const planFte = (r.PLAN_REVENUE || 0) * FTE_FACTOR;
      const actualFte = (r.ACTUAL_REVENUE || 0) * FTE_FACTOR;

      if (!trendMap[p]) trendMap[p] = { planFte: 0, actualFte: 0 };
      trendMap[p].planFte += planFte;
      trendMap[p].actualFte += actualFte;

      if (p === period) {
        const ds = r.DIM_SECONDARY || "Unassigned";
        if (!dimMap[ds]) dimMap[ds] = { planFte: 0, actualFte: 0 };
        dimMap[ds].planFte += planFte;
        dimMap[ds].actualFte += actualFte;
        totalPlanFte += planFte;
        totalActualFte += actualFte;
      }
    }

    const trend = Object.entries(trendMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([period, vals]) => ({ period, planFte: Math.round(vals.planFte), actualFte: Math.round(vals.actualFte) }));

    const byDimension = Object.entries(dimMap).map(([name, vals]) => ({
      name,
      planFte: Math.round(vals.planFte),
      actualFte: Math.round(vals.actualFte),
    }));

    const kpis = {
      totalFte: Math.round(totalActualFte),
      fteVsPlanPct: totalPlanFte > 0 ? ((totalActualFte / totalPlanFte) * 100).toFixed(1) : "0.0",
      costPerFte: COST_PER_FTE,
      openPositions: Math.max(0, Math.round(totalPlanFte - totalActualFte)),
    };

    return NextResponse.json({ status: "ok", data: { kpis, trend, byDimension } });
  } catch (err: any) {
    console.error("[REPORT:headcount] Snowflake error, using mock:", err?.message);
    return NextResponse.json({ status: "ok", data: generateMockHeadcount(), _fallback: true });
  }
}

export const GET = withLineage(GET_impl);
