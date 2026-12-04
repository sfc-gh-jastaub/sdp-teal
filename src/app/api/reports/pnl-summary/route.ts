import { generateMockPnlSummary } from "@/lib/report-mock";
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
    const dimTertiary = sp.get("dimTertiary") || "ALL";
    const dimQuaternary = sp.get("dimQuaternary") || "ALL";

    const periodFilter = viewMode === "PERIODIC"
      ? `= '${period}'`
      : viewMode === "YTD"
        ? `<= '${period}' AND p.period >= '${fyStartPeriod(fiscalYearOf(period))}'`
        : `BETWEEN '${fyStartPeriod(fiscalYearOf(period))}' AND '${fyEndPeriod(fiscalYearOf(period))}'`;

    const dimPrimaryWhere = dimPrimary !== "ALL" ? `AND p.dim_primary = '${dimPrimary}'` : "";
    const dimSecondaryWhere = dimSecondary !== "ALL" ? `AND p.dim_secondary = '${dimSecondary}'` : "";
    const dimTertiaryWhere = dimTertiary !== "ALL" ? `AND p.dim_tertiary = '${dimTertiary}'` : "";
    const dimQuaternaryWhere = dimQuaternary !== "ALL" ? `AND p.dim_quaternary = '${dimQuaternary}'` : "";

    const ytdPeriodFilter = `<= '${period}' AND period >= '${fyStartPeriod(fiscalYearOf(period))}'`;

    const sql = `
      WITH plan_data AS (
        SELECT COALESCE(m.plan_account_code, p.account_code) AS account_code, SUM(p.amount) AS plan_amount
        FROM SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED p
        LEFT JOIN SDP_INSUREME.PUBLIC.MAP_GL_TO_PLAN m ON p.account_code = m.gl_account_code
        WHERE p.version_id = ${versionId}
          AND p.period ${periodFilter}
          ${dimPrimaryWhere}
          ${dimSecondaryWhere}
          ${dimTertiaryWhere}
          ${dimQuaternaryWhere}
        GROUP BY 1
      ),
      actual_data AS (
        SELECT a.plan_account_code AS account_code, SUM(a.mapped_amount) AS actual_amount
        FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS a
        WHERE a.period ${periodFilter}
          ${dimPrimaryWhere.replace(/p\./g, "a.")}
          ${dimSecondaryWhere.replace(/p\./g, "a.")}
          ${dimTertiaryWhere.replace(/p\./g, "a.")}
          ${dimQuaternaryWhere.replace(/p\./g, "a.")}
        GROUP BY a.plan_account_code
      ),
      ytd_plan AS (
        SELECT COALESCE(m.plan_account_code, p.account_code) AS account_code, SUM(p.amount) AS ytd_plan_amount
        FROM SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED p
        LEFT JOIN SDP_INSUREME.PUBLIC.MAP_GL_TO_PLAN m ON p.account_code = m.gl_account_code
        WHERE p.version_id = ${versionId}
          AND p.period ${ytdPeriodFilter}
          ${dimPrimaryWhere}
          ${dimSecondaryWhere}
          ${dimTertiaryWhere}
          ${dimQuaternaryWhere}
        GROUP BY 1
      ),
      ytd_actual AS (
        SELECT a.plan_account_code AS account_code, SUM(a.mapped_amount) AS ytd_actual_amount
        FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS a
        WHERE a.period ${ytdPeriodFilter}
          ${dimPrimaryWhere.replace(/p\./g, "a.")}
          ${dimSecondaryWhere.replace(/p\./g, "a.")}
          ${dimTertiaryWhere.replace(/p\./g, "a.")}
          ${dimQuaternaryWhere.replace(/p\./g, "a.")}
        GROUP BY a.plan_account_code
      )
      SELECT
        d.account_code,
        d.account_name,
        d.statement_section,
        d.parent_account_code,
        d.is_leaf,
        d.sign_convention,
        d.sort_order,
        COALESCE(a.actual_amount, 0) AS actual,
        COALESCE(p.plan_amount, 0) AS plan,
        COALESCE(a.actual_amount, 0) - COALESCE(p.plan_amount, 0) AS delta,
        CASE WHEN COALESCE(p.plan_amount, 0) != 0
          THEN ((COALESCE(a.actual_amount, 0) - COALESCE(p.plan_amount, 0)) / ABS(p.plan_amount)) * 100
          ELSE 0
        END AS delta_pct,
        COALESCE(ya.ytd_actual_amount, 0) AS ytd_actual,
        COALESCE(yp.ytd_plan_amount, 0) AS ytd_plan,
        CASE WHEN COALESCE(yp.ytd_plan_amount, 0) != 0
          THEN ((COALESCE(ya.ytd_actual_amount, 0) - COALESCE(yp.ytd_plan_amount, 0)) / ABS(yp.ytd_plan_amount)) * 100
          ELSE 0
        END AS ytd_delta_pct
      FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT d
      LEFT JOIN plan_data p ON p.account_code = d.account_code
      LEFT JOIN actual_data a ON a.account_code = d.account_code
      LEFT JOIN ytd_plan yp ON yp.account_code = d.account_code
      LEFT JOIN ytd_actual ya ON ya.account_code = d.account_code
      WHERE d.account_type = 'IS'
      ORDER BY d.sort_order
    `;

    const rows = await executeQuery(sql);

    // If Snowflake returns no data (tables empty or don't exist yet), use mock data from statement-cube
    if (!rows || rows.length === 0) {
      console.log("[REPORT:pnl-summary] No Snowflake data — using statement-cube mock data");
      return NextResponse.json({ status: "ok", data: generateMockPnlSummary(), _fallback: true });
    }

    // Sparkline: monthly forecast trend per leaf account (last 6 months up to selected period)
    const dimPlanFilter = [dimPrimaryWhere, dimSecondaryWhere, dimTertiaryWhere, dimQuaternaryWhere].join("\n          ");
    const sparkSql = `
      SELECT p.account_code, p.period, SUM(p.amount) AS amount
      FROM SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED p
      WHERE p.version_id = ${versionId}
        AND p.period <= '${period}'
        AND p.period >= '${fyStartPeriod(fiscalYearOf(period))}'
        ${dimPlanFilter}
      GROUP BY p.account_code, p.period
      ORDER BY p.account_code, p.period
    `;
    const sparkRows = await executeQuery(sparkSql);

    const sparkMap: Record<string, number[]> = {};
    for (const r of sparkRows as any[]) {
      const ac = r.ACCOUNT_CODE;
      if (!sparkMap[ac]) sparkMap[ac] = [];
      sparkMap[ac].push(r.AMOUNT || 0);
    }

    const rawData = rows.map((r: any) => ({
      accountCode: r.ACCOUNT_CODE,
      accountName: r.ACCOUNT_NAME,
      statementSection: r.STATEMENT_SECTION,
      parentAccountCode: r.PARENT_ACCOUNT_CODE,
      isLeaf: r.IS_LEAF,
      signConvention: r.SIGN_CONVENTION,
      sortOrder: r.SORT_ORDER,
      actual: r.ACTUAL || 0,
      plan: r.PLAN || 0,
      delta: r.DELTA || 0,
      deltaPct: r.DELTA_PCT || 0,
      ytdActual: r.YTD_ACTUAL || 0,
      ytdPlan: r.YTD_PLAN || 0,
      ytdDeltaPct: r.YTD_DELTA_PCT || 0,
      sparkline: sparkMap[r.ACCOUNT_CODE] || [],
    }));

    // Aggregate parent rows from their children
    const byCode = new Map(rawData.map((r: any) => [r.accountCode, r]));
    for (const row of rawData) {
      if (row.parentAccountCode && byCode.has(row.parentAccountCode)) {
        const parent = byCode.get(row.parentAccountCode)!;
        parent.actual += row.actual;
        parent.plan += row.plan;
      }
    }
    // Compute calculated subtotals: Gross Profit = Net Revenue + COGS
    const nr = byCode.get("1000"), cogs = byCode.get("2000"), gp = byCode.get("2500");
    const opex = byCode.get("3000"), ebitda = byCode.get("3500"), da = byCode.get("3600");
    const ebit = byCode.get("3700"), nonop = byCode.get("3800"), ebt = byCode.get("3900");
    const tax = byCode.get("3910"), ni = byCode.get("3920");
    if (gp && nr && cogs) { gp.actual = nr.actual + cogs.actual; gp.plan = nr.plan + cogs.plan; }
    if (ebitda && gp && opex) { ebitda.actual = gp.actual + opex.actual; ebitda.plan = gp.plan + opex.plan; }
    if (da) { const d34 = byCode.get("3400"); if (d34) { da.actual = d34.actual; da.plan = d34.plan; } }
    if (ebit && ebitda && da) { ebit.actual = ebitda.actual - da.actual; ebit.plan = ebitda.plan - da.plan; }
    if (ebt && ebit && nonop) { ebt.actual = ebit.actual + nonop.actual; ebt.plan = ebit.plan + nonop.plan; }
    if (ni && ebt && tax) { ni.actual = ebt.actual + tax.actual; ni.plan = ebt.plan + tax.plan; }

    // Recompute delta and pct for all rows
    const data = rawData.map((r: any) => {
      r.delta = r.actual - r.plan;
      r.deltaPct = r.plan !== 0 ? ((r.actual - r.plan) / Math.abs(r.plan)) * 100 : 0;
      // YTD: aggregate for parents too
      if (!r.isLeaf && r.parentAccountCode === null) {
        r.ytdActual = 0; r.ytdPlan = 0;
        for (const child of rawData) {
          if (child.parentAccountCode === r.accountCode) {
            r.ytdActual += child.ytdActual;
            r.ytdPlan += child.ytdPlan;
          }
        }
      }
      // Recalculate ytd for calculated subtotals
      return r;
    });
    // YTD for calculated rows
    if (gp && nr && cogs) { gp.ytdActual = nr.ytdActual + cogs.ytdActual; gp.ytdPlan = nr.ytdPlan + cogs.ytdPlan; }
    if (ebitda && gp && opex) { ebitda.ytdActual = gp.ytdActual + opex.ytdActual; ebitda.ytdPlan = gp.ytdPlan + opex.ytdPlan; }
    if (da) { const d34 = byCode.get("3400"); if (d34) { da.ytdActual = d34.ytdActual; da.ytdPlan = d34.ytdPlan; } }
    if (ebit && ebitda && da) { ebit.ytdActual = ebitda.ytdActual - da.ytdActual; ebit.ytdPlan = ebitda.ytdPlan - da.ytdPlan; }
    if (ebt && ebit && nonop) { ebt.ytdActual = ebit.ytdActual + nonop.ytdActual; ebt.ytdPlan = ebit.ytdPlan + nonop.ytdPlan; }
    if (ni && ebt && tax) { ni.ytdActual = ebt.ytdActual + tax.ytdActual; ni.ytdPlan = ebt.ytdPlan + tax.ytdPlan; }
    for (const r of data) {
      r.ytdDeltaPct = r.ytdPlan !== 0 ? ((r.ytdActual - r.ytdPlan) / Math.abs(r.ytdPlan)) * 100 : 0;
    }

    return NextResponse.json({ status: "ok", data });
  } catch (err: any) {
    console.error("[REPORT:pnl-summary] Snowflake error, using mock:", err?.message);
    return NextResponse.json({ status: "ok", data: generateMockPnlSummary(), _fallback: true });
  }
}

export const GET = withLineage(GET_impl);
