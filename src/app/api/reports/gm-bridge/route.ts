import { generateMockGmBridge } from "@/lib/report-mock";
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
    const comparePeriod = sp.get("comparePeriod") || "";

    const periodFilter = viewMode === "PERIODIC"
      ? `= '${period}'`
      : viewMode === "YTD"
        ? `<= '${period}' AND p.period >= '${fyStartPeriod(fiscalYearOf(period))}'`
        : `BETWEEN '${fyStartPeriod(fiscalYearOf(period))}' AND '${fyEndPeriod(fiscalYearOf(period))}'`;

    const dimPrimaryWhere = dimPrimary !== "ALL" ? `AND p.dim_primary = '${dimPrimary}'` : "";
    const dimSecondaryWhere = dimSecondary !== "ALL" ? `AND p.dim_secondary = '${dimSecondary}'` : "";

    // Determine compare period (default: prior month)
    const cmpPeriod = comparePeriod || (() => {
      const [y, m] = period.split("-").map(Number);
      const cm = m === 1 ? 12 : m - 1;
      const cy = m === 1 ? y - 1 : y;
      return `${cy}-${String(cm).padStart(2, "0")}`;
    })();

    const cmpPeriodFilter = viewMode === "PERIODIC"
      ? `= '${cmpPeriod}'`
      : viewMode === "YTD"
        ? `<= '${cmpPeriod}' AND a.period >= SUBSTR('${cmpPeriod}', 1, 4) || '-01'`
        : `LIKE SUBSTR('${cmpPeriod}', 1, 4) || '%'`;

    const sql = `
      WITH current_actuals AS (
        SELECT a.plan_account_code AS account_code, SUM(a.mapped_amount) AS amount
        FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS a
        WHERE a.period ${periodFilter.replace(/p\./g, "a.")}
          ${dimPrimaryWhere.replace(/p\./g, "a.")}
          ${dimSecondaryWhere.replace(/p\./g, "a.")}
        GROUP BY a.plan_account_code
      ),
      compare_actuals AS (
        SELECT a.plan_account_code AS account_code, SUM(a.mapped_amount) AS amount
        FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS a
        WHERE a.period ${cmpPeriodFilter}
          ${dimPrimaryWhere.replace(/p\./g, "a.")}
          ${dimSecondaryWhere.replace(/p\./g, "a.")}
        GROUP BY a.plan_account_code
      ),
      plan_current AS (
        SELECT COALESCE(m.plan_account_code, p.account_code) AS account_code, SUM(p.amount) AS amount
        FROM SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED p
        LEFT JOIN SDP_INSUREME.PUBLIC.MAP_GL_TO_PLAN m ON p.account_code = m.gl_account_code
        WHERE p.version_id = ${versionId} AND p.period ${periodFilter}
          ${dimPrimaryWhere}
          ${dimSecondaryWhere}
        GROUP BY COALESCE(m.plan_account_code, p.account_code)
      )
      SELECT
        d.account_code,
        d.account_name,
        d.statement_section,
        d.sort_order,
        d.sign_convention,
        COALESCE(c.amount, 0) AS current_actual,
        COALESCE(cmp.amount, 0) AS compare_actual,
        COALESCE(pl.amount, 0) AS plan_amount
      FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT d
      LEFT JOIN current_actuals c ON c.account_code = d.account_code
      LEFT JOIN compare_actuals cmp ON cmp.account_code = d.account_code
      LEFT JOIN plan_current pl ON pl.account_code = d.account_code
      WHERE d.statement_section IN ('Revenue', 'COGS')
        AND d.is_leaf = TRUE
      ORDER BY d.sort_order
    `;

    const rows = await executeQuery(sql);
    if (!rows || rows.length === 0) {
      console.log("[REPORT:gm-bridge] Snowflake returned empty — using mock data");
      return NextResponse.json({ status: "ok", data: generateMockGmBridge(), _fallback: true });
    }

    const items = (rows as any[]).map((r) => ({
      accountCode: r.ACCOUNT_CODE,
      accountName: r.ACCOUNT_NAME,
      statementSection: r.STATEMENT_SECTION,
      sortOrder: r.SORT_ORDER,
      signConvention: r.SIGN_CONVENTION,
      currentActual: r.CURRENT_ACTUAL,
      compareActual: r.COMPARE_ACTUAL,
      planAmount: r.PLAN_AMOUNT,
    }));

    // Compute totals
    const revenue = items.filter((i) => i.statementSection === "Revenue");
    const cogs = items.filter((i) => i.statementSection === "COGS");
    const totalRevenue = revenue.reduce((s, i) => s + i.currentActual, 0);
    const totalCogs = cogs.reduce((s, i) => s + i.currentActual, 0);
    const grossProfit = totalRevenue + totalCogs; // COGS is negative

    const compareRevenue = revenue.reduce((s, i) => s + i.compareActual, 0);
    const compareCogs = cogs.reduce((s, i) => s + i.compareActual, 0);
    const compareGrossProfit = compareRevenue + compareCogs;

    return NextResponse.json({
      status: "ok",
      data: {
        items,
        summary: {
          totalRevenue,
          totalCogs,
          grossProfit,
          grossMarginPct: totalRevenue ? (grossProfit / totalRevenue) * 100 : 0,
          compareRevenue,
          compareCogs,
          compareGrossProfit,
          compareGrossMarginPct: compareRevenue ? (compareGrossProfit / compareRevenue) * 100 : 0,
        },
        currentPeriod: period,
        comparePeriod: cmpPeriod,
      },
    });
  } catch (err: any) {
    console.error("[REPORT:gm-bridge] Snowflake error, using mock:", err?.message);
    return NextResponse.json({ status: "ok", data: generateMockGmBridge(), _fallback: true });
  }
}

export const GET = withLineage(GET_impl);
