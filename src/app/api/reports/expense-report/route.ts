import { generateMockExpenseReport } from "@/lib/report-mock";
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
      if (dimQuaternary !== "ALL") s += ` AND ${alias}.dim_quaternary = '${dimQuaternary}'`;
      return s;
    };
    const dimFilterActuals = (alias: string) => {
      let s = "";
      if (dimPrimary !== "ALL") s += ` AND ${alias}.dim_primary = '${dimPrimary}'`;
      if (dimSecondary !== "ALL") s += ` AND ${alias}.dim_secondary = '${dimSecondary}'`;
      if (dimTertiary !== "ALL") s += ` AND ${alias}.dim_tertiary = '${dimTertiary}'`;
      return s;
    };

    const sql = `
      WITH opex_accounts AS (
        SELECT account_code, account_name, sort_order
        FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT
        WHERE statement_section = 'Operating Expenses' AND is_leaf = TRUE
      ),
      plan_data AS (
        SELECT COALESCE(m.plan_account_code, p.account_code) AS account_code, p.dim_secondary, p.period, SUM(p.amount) AS plan_amount
        FROM SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED p
        LEFT JOIN SDP_INSUREME.PUBLIC.MAP_GL_TO_PLAN m ON p.account_code = m.gl_account_code
        WHERE p.version_id = ${versionId}
          AND COALESCE(m.plan_account_code, p.account_code) IN (SELECT account_code FROM opex_accounts)
          AND p.period BETWEEN '${fyStartPeriod(Number(periodYear))}' AND '${fyEndPeriod(Number(periodYear))}'
          ${dimFilter("p")}
        GROUP BY COALESCE(m.plan_account_code, p.account_code), p.dim_secondary, p.period
      ),
      actual_data AS (
        SELECT a.plan_account_code AS account_code, a.dim_secondary, a.period, SUM(a.mapped_amount) AS actual_amount
        FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS a
        WHERE a.plan_account_code IN (SELECT account_code FROM opex_accounts)
          AND a.period BETWEEN '${fyStartPeriod(Number(periodYear))}' AND '${fyEndPeriod(Number(periodYear))}'
          ${dimFilterActuals("a")}
        GROUP BY a.plan_account_code, a.dim_secondary, a.period
      ),
      combined AS (
        SELECT
          COALESCE(p.account_code, a.account_code) AS account_code,
          COALESCE(p.dim_secondary, a.dim_secondary) AS dim_secondary,
          COALESCE(p.period, a.period) AS period,
          COALESCE(a.actual_amount, 0) AS actual_amount,
          COALESCE(p.plan_amount, 0) AS plan_amount
        FROM plan_data p
        FULL OUTER JOIN actual_data a
          ON p.account_code = a.account_code AND p.dim_secondary = a.dim_secondary AND p.period = a.period
      )
      SELECT
        c.account_code,
        oa.account_name,
        oa.sort_order,
        c.dim_secondary,
        c.period,
        c.actual_amount,
        c.plan_amount
      FROM combined c
      JOIN opex_accounts oa ON c.account_code = oa.account_code
      ORDER BY oa.sort_order, c.dim_secondary, c.period
    `;

    const rows = await executeQuery(sql);
    if (!rows || rows.length === 0) {
      console.log("[REPORT:expense-report] Snowflake returned empty — using mock data");
      return NextResponse.json({ status: "ok", data: { summary: [], byDimSecondary: [] }, _fallback: true });
    }

    // Aggregate into summary by account + dim_secondary
    const accountMap: Record<string, any> = {};
    const dimSecondaryBreakdown: Record<string, { actual: number; plan: number }> = {};

    for (const r of rows as any[]) {
      const key = r.ACCOUNT_CODE;
      if (!accountMap[key]) {
        accountMap[key] = {
          accountCode: r.ACCOUNT_CODE,
          accountName: r.ACCOUNT_NAME,
          sortOrder: r.SORT_ORDER,
          periodActual: 0,
          periodPlan: 0,
          ytdActual: 0,
          ytdPlan: 0,
        };
      }
      const rowMonth = parseInt((r.PERIOD || "").slice(5, 7));
      if (r.PERIOD === period) {
        accountMap[key].periodActual += r.ACTUAL_AMOUNT || 0;
        accountMap[key].periodPlan += r.PLAN_AMOUNT || 0;
      }
      if (rowMonth <= periodMonth) {
        accountMap[key].ytdActual += r.ACTUAL_AMOUNT || 0;
        accountMap[key].ytdPlan += r.PLAN_AMOUNT || 0;
      }

      // dim_secondary breakdown (period only)
      if (r.PERIOD === period && r.DIM_SECONDARY) {
        const ds = r.DIM_SECONDARY;
        if (!dimSecondaryBreakdown[ds]) dimSecondaryBreakdown[ds] = { actual: 0, plan: 0 };
        dimSecondaryBreakdown[ds].actual += r.ACTUAL_AMOUNT || 0;
        dimSecondaryBreakdown[ds].plan += r.PLAN_AMOUNT || 0;
      }
    }

    const summary = Object.values(accountMap).sort((a: any, b: any) => a.sortOrder - b.sortOrder);
    const byDimSecondary = Object.entries(dimSecondaryBreakdown).map(([name, vals]) => ({
      name,
      actual: vals.actual,
      plan: vals.plan,
    }));

    return NextResponse.json({ status: "ok", data: { summary, byDimSecondary } });
  } catch (err: any) {
    console.error("[REPORT:expense-report] Snowflake error, using mock:", err?.message);
    return NextResponse.json({ status: "ok", data: generateMockExpenseReport(), _fallback: true });
  }
}

export const GET = withLineage(GET_impl);
