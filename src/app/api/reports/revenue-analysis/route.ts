import { generateMockRevenueAnalysis } from "@/lib/report-mock";
import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";
import { fiscalYearOf, fyStartPeriod, fyEndPeriod, FY_START_MONTH, fiscalQuarterKey, fiscalPeriods } from "@/lib/fiscal";
import { DEFAULT_CLOSE_PERIOD } from "@/lib/fiscal";

import { withLineage } from "@/lib/lineage";
async function GET_impl(request: NextRequest) {
  try {
    const sp = safeParams(request.nextUrl.searchParams);
    const versionId = sp.get("versionId") || "2";
    const period = sp.get("period") || DEFAULT_CLOSE_PERIOD;
    const viewMode = sp.get("viewMode") || "PERIODIC";
    const dimPrimary = sp.get("dimPrimary") || "ALL";
    const dimSecondary = sp.get("dimSecondary") || "ALL";

    const periodFilter = viewMode === "PERIODIC"
      ? `= '${period}'`
      : viewMode === "YTD"
        ? `<= '${period}' AND period >= '${fyStartPeriod(fiscalYearOf(period))}'`
        : `BETWEEN '${fyStartPeriod(fiscalYearOf(period))}' AND '${fyEndPeriod(fiscalYearOf(period))}'`;

    const dimPrimaryWhere = dimPrimary !== "ALL" ? `AND dim_primary = '${dimPrimary}'` : "";
    const dimSecondaryWhere = dimSecondary !== "ALL" ? `AND dim_secondary = '${dimSecondary}'` : "";

    // Revenue accounts filter
    const revenueFilter = `
      account_code IN (
        SELECT account_code FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT
        WHERE statement_section = 'Revenue'
      )
    `;

    // Section A: Revenue by Entity (dim_primary)
    const sqlByEntity = `
      WITH plan_ent AS (
        SELECT dim_primary AS member, SUM(amount) AS plan_amount
        FROM SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED
        WHERE version_id = ${versionId} AND period ${periodFilter}
          AND ${revenueFilter} ${dimSecondaryWhere}
        GROUP BY dim_primary
      ),
      actual_ent AS (
        SELECT dim_primary AS member, SUM(mapped_amount) AS actual_amount
        FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS
        WHERE period ${periodFilter}
          AND plan_account_code IN (SELECT account_code FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT WHERE statement_section = 'Revenue')
          ${dimSecondaryWhere}
        GROUP BY dim_primary
      ),
      sparkline_ent AS (
        SELECT dim_primary AS member, period, SUM(mapped_amount) AS amt
        FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS
        WHERE period >= DATEADD(MONTH, -5, TO_DATE('${period}' || '-01'))::VARCHAR(7)
          AND period <= '${period}'
          AND plan_account_code IN (SELECT account_code FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT WHERE statement_section = 'Revenue')
          ${dimSecondaryWhere}
        GROUP BY dim_primary, period
      )
      SELECT
        COALESCE(p.member, a.member) AS member,
        COALESCE(a.actual_amount, 0) AS actual,
        COALESCE(p.plan_amount, 0) AS plan,
        COALESCE(a.actual_amount, 0) - COALESCE(p.plan_amount, 0) AS delta,
        CASE WHEN COALESCE(p.plan_amount, 0) != 0
          THEN ((COALESCE(a.actual_amount, 0) - COALESCE(p.plan_amount, 0)) / ABS(p.plan_amount)) * 100
          ELSE 0 END AS delta_pct,
        COALESCE(a.actual_amount, 0) AS share_value
      FROM plan_ent p
      FULL OUTER JOIN actual_ent a ON p.member = a.member
      ORDER BY COALESCE(a.actual_amount, 0) DESC
    `;

    // Section B: Revenue by Brand (dim_secondary)
    const sqlByBrand = `
      WITH plan_brand AS (
        SELECT dim_secondary AS member, SUM(amount) AS plan_amount
        FROM SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED
        WHERE version_id = ${versionId} AND period ${periodFilter}
          AND ${revenueFilter} ${dimPrimaryWhere}
        GROUP BY dim_secondary
      ),
      actual_brand AS (
        SELECT dim_secondary AS member, SUM(mapped_amount) AS actual_amount
        FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS
        WHERE period ${periodFilter}
          AND plan_account_code IN (SELECT account_code FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT WHERE statement_section = 'Revenue')
          ${dimPrimaryWhere}
        GROUP BY dim_secondary
      )
      SELECT
        COALESCE(p.member, a.member) AS member,
        COALESCE(a.actual_amount, 0) AS actual,
        COALESCE(p.plan_amount, 0) AS plan,
        COALESCE(a.actual_amount, 0) - COALESCE(p.plan_amount, 0) AS delta,
        CASE WHEN COALESCE(p.plan_amount, 0) != 0
          THEN ((COALESCE(a.actual_amount, 0) - COALESCE(p.plan_amount, 0)) / ABS(p.plan_amount)) * 100
          ELSE 0 END AS delta_pct,
        COALESCE(a.actual_amount, 0) AS share_value
      FROM plan_brand p
      FULL OUTER JOIN actual_brand a ON p.member = a.member
      ORDER BY COALESCE(a.actual_amount, 0) DESC
    `;

    // Sparkline data for entities
    const sqlSparkEntity = `
      SELECT dim_primary AS member, period, SUM(mapped_amount) AS amt
      FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS
      WHERE period <= '${period}'
        AND period >= '${fyStartPeriod(fiscalYearOf(period))}'
        AND plan_account_code IN (SELECT account_code FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT WHERE statement_section = 'Revenue')
        ${dimSecondaryWhere}
      GROUP BY dim_primary, period
      ORDER BY dim_primary, period
    `;

    // Sparkline data for brands
    const sqlSparkBrand = `
      SELECT dim_secondary AS member, period, SUM(mapped_amount) AS amt
      FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS
      WHERE period <= '${period}'
        AND period >= '${fyStartPeriod(fiscalYearOf(period))}'
        AND plan_account_code IN (SELECT account_code FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT WHERE statement_section = 'Revenue')
        ${dimPrimaryWhere}
      GROUP BY dim_secondary, period
      ORDER BY dim_secondary, period
    `;

    const [entityRows, brandRows, sparkEntityRows, sparkBrandRows] = await Promise.all([
      executeQuery(sqlByEntity),
      executeQuery(sqlByBrand),
      executeQuery(sqlSparkEntity),
      executeQuery(sqlSparkBrand),
    ]);

    if ((!entityRows || entityRows.length === 0) && (!brandRows || brandRows.length === 0)) {
      console.log("[REPORT:revenue-analysis] Snowflake returned empty — using mock data");
      return NextResponse.json({ status: "ok", data: generateMockRevenueAnalysis(), _fallback: true });
    }

    const totalActualEntity = entityRows.reduce((s: number, r: any) => s + (r.ACTUAL || 0), 0);
    const totalActualBrand = brandRows.reduce((s: number, r: any) => s + (r.ACTUAL || 0), 0);

    // Build sparkline maps
    const sparkEntityMap: Record<string, number[]> = {};
    for (const r of sparkEntityRows as any[]) {
      if (!sparkEntityMap[r.MEMBER]) sparkEntityMap[r.MEMBER] = [];
      sparkEntityMap[r.MEMBER].push(r.AMT || 0);
    }
    const sparkBrandMap: Record<string, number[]> = {};
    for (const r of sparkBrandRows as any[]) {
      if (!sparkBrandMap[r.MEMBER]) sparkBrandMap[r.MEMBER] = [];
      sparkBrandMap[r.MEMBER].push(r.AMT || 0);
    }

    const byEntity = (entityRows as any[]).map((r) => ({
      member: r.MEMBER,
      actual: r.ACTUAL,
      plan: r.PLAN,
      delta: r.DELTA,
      deltaPct: r.DELTA_PCT,
      sharePct: totalActualEntity ? (r.ACTUAL / totalActualEntity) * 100 : 0,
      sparkline: sparkEntityMap[r.MEMBER] || [],
    }));

    const byBrand = (brandRows as any[]).map((r) => ({
      member: r.MEMBER,
      actual: r.ACTUAL,
      plan: r.PLAN,
      delta: r.DELTA,
      deltaPct: r.DELTA_PCT,
      sharePct: totalActualBrand ? (r.ACTUAL / totalActualBrand) * 100 : 0,
      sparkline: sparkBrandMap[r.MEMBER] || [],
    }));

    return NextResponse.json({ status: "ok", data: { byEntity, byBrand } });
  } catch (err: any) {
    console.error("[REPORT:revenue-analysis] Snowflake error, using mock:", err?.message);
    return NextResponse.json({ status: "ok", data: generateMockRevenueAnalysis(), _fallback: true });
  }
}

export const GET = withLineage(GET_impl);
