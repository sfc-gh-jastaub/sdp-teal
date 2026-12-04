import { generateMockKpiScorecard } from "@/lib/report-mock";
import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";
import { fiscalYearOf, fyStartPeriod, fyEndPeriod, FY_START_MONTH, fiscalQuarterKey, fiscalPeriods } from "@/lib/fiscal";
import { DEFAULT_CLOSE_PERIOD } from "@/lib/fiscal";

import { withLineage } from "@/lib/lineage";
// Account codes are the config slugs used by FACT_PLAN_ENTRY / V_MAPPED_ACTUALS.
// D&A is stored only at leaf level (da-*) and rolled up to "da" below.
const ACCT = { revGross: "rev-gross", revDed: "rev-ded", cogsMat: "cogs-mat", cogsLab: "cogs-lab", cogsOh: "cogs-oh", sm: "opex-sm", pd: "opex-rd", ga: "opex-ga", da: "da", ii: "nonop-ii", ie: "nonop-ie", oth: "nonop-oth", tax: "tax" };
const DA_LEAVES = ["da-plants", "da-facilities", "da-tech"];
const ALL_IS_LEAF = [...Object.values(ACCT).filter(c => c !== ACCT.da), ...DA_LEAVES];
const IN_LIST = (codes: string[]) => codes.map(c => `'${c}'`).join(",");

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
      WITH plan_data AS (
        SELECT COALESCE(m.plan_account_code, p.account_code) AS account_code, p.period, SUM(p.amount) AS plan_amount
        FROM SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED p
        LEFT JOIN SDP_INSUREME.PUBLIC.MAP_GL_TO_PLAN m ON p.account_code = m.gl_account_code
        WHERE p.version_id = ${versionId}
          AND p.period BETWEEN '${fyStartPeriod(Number(periodYear))}' AND '${fyEndPeriod(Number(periodYear))}'
          ${dimFilter("p")}
        GROUP BY COALESCE(m.plan_account_code, p.account_code), p.period
      ),
      actual_data AS (
        SELECT a.plan_account_code AS account_code, a.period, SUM(a.mapped_amount) AS actual_amount
        FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS a
        WHERE a.period BETWEEN '${fyStartPeriod(Number(periodYear))}' AND '${fyEndPeriod(Number(periodYear))}'
          ${dimFilterActuals("a")}
        GROUP BY a.plan_account_code, a.period
      ),
      combined AS (
        SELECT
          COALESCE(p.account_code, a.account_code) AS account_code,
          COALESCE(p.period, a.period) AS period,
          COALESCE(a.actual_amount, 0) AS actual_amount,
          COALESCE(p.plan_amount, 0) AS plan_amount
        FROM plan_data p
        FULL OUTER JOIN actual_data a
          ON p.account_code = a.account_code AND p.period = a.period
      ),
      account_labels AS (
        SELECT account_code, account_name, sort_order
        FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT
        WHERE account_code IN (${IN_LIST(ALL_IS_LEAF)})
      )
      SELECT
        c.account_code,
        COALESCE(al.account_name, c.account_code) AS account_name,
        COALESCE(al.sort_order, 999) AS sort_order,
        c.period,
        c.actual_amount,
        c.plan_amount
      FROM combined c
      LEFT JOIN account_labels al ON c.account_code = al.account_code
      WHERE c.account_code IN (${IN_LIST(ALL_IS_LEAF)})
      ORDER BY c.account_code, c.period
    `;

    const rows = await executeQuery(sql);
    if (!rows || rows.length === 0) {
      console.log("[REPORT:kpi-scorecard] Snowflake returned empty — using mock data");
      return NextResponse.json({ status: "ok", data: { kpis: [] }, _fallback: true });
    }

    // Build period-level aggregates per account code
    type PeriodData = { actual: number; plan: number };
    const acctPeriods: Record<string, Record<string, PeriodData>> = {};
    const acctNames: Record<string, string> = {};

    for (const r of rows as any[]) {
      const ac = DA_LEAVES.includes(r.ACCOUNT_CODE) ? ACCT.da : r.ACCOUNT_CODE;
      const p = r.PERIOD;
      if (!acctPeriods[ac]) acctPeriods[ac] = {};
      if (!acctPeriods[ac][p]) acctPeriods[ac][p] = { actual: 0, plan: 0 };
      acctPeriods[ac][p].actual += r.ACTUAL_AMOUNT || 0;
      acctPeriods[ac][p].plan += r.PLAN_AMOUNT || 0;
      acctNames[ac] = r.ACCOUNT_NAME;
    }

    // Derive summary KPIs by summing leaf accounts
    const getVal = (acct: string, p: string, field: "actual" | "plan") =>
      acctPeriods[acct]?.[p]?.[field] || 0;

    const sumAccts = (accts: string[], p: string, field: "actual" | "plan") =>
      accts.reduce((s, a) => s + getVal(a, p, field), 0);

    const REV_ACCTS = [ACCT.revGross, ACCT.revDed];
    const COGS_ACCTS = [ACCT.cogsMat, ACCT.cogsLab, ACCT.cogsOh];
    const OPEX_ACCTS = [ACCT.sm, ACCT.pd, ACCT.ga];
    const ALL_IS = [...REV_ACCTS, ...COGS_ACCTS, ...OPEX_ACCTS, ACCT.da, ACCT.ii, ACCT.ie, ACCT.oth, ACCT.tax];

    const allPeriods = [...new Set((rows as any[]).map(r => r.PERIOD))].sort();

    const buildKpi = (label: string, calcActual: (p: string) => number, calcPlan: (p: string) => number, isExpense: boolean) => {
      const periodActual = calcActual(period);
      const periodPlan = calcPlan(period);
      let ytdActual = 0;
      let ytdPlan = 0;
      const sparkline: number[] = [];

      for (const p of allPeriods) {
        const pMonth = parseInt(p.slice(5, 7));
        const a = calcActual(p);
        if (pMonth <= periodMonth) {
          ytdActual += a;
          ytdPlan += calcPlan(p);
        }
        sparkline.push(a);
      }

      const delta = periodActual - periodPlan;
      const deltaPct = periodPlan !== 0 ? ((delta / Math.abs(periodPlan)) * 100) : 0;
      const ytdDeltaPct = ytdPlan !== 0 ? (((ytdActual - ytdPlan) / Math.abs(ytdPlan)) * 100) : 0;

      return { label, periodActual, periodPlan, delta, deltaPct, ytdActual, ytdPlan, ytdDeltaPct, sparkline, isExpense };
    };

    const kpis = [
      buildKpi("Net Revenue", p => sumAccts(REV_ACCTS, p, "actual"), p => sumAccts(REV_ACCTS, p, "plan"), false),
      buildKpi("Gross Profit", p => sumAccts(REV_ACCTS, p, "actual") + sumAccts(COGS_ACCTS, p, "actual"), p => sumAccts(REV_ACCTS, p, "plan") + sumAccts(COGS_ACCTS, p, "plan"), false),
      buildKpi("EBIT", p => sumAccts([...REV_ACCTS, ...COGS_ACCTS, ...OPEX_ACCTS, "da"], p, "actual"), p => sumAccts([...REV_ACCTS, ...COGS_ACCTS, ...OPEX_ACCTS, "da"], p, "plan"), false),
      buildKpi("Net Income", p => sumAccts(ALL_IS, p, "actual"), p => sumAccts(ALL_IS, p, "plan"), false),
      buildKpi("Total OpEx", p => sumAccts(OPEX_ACCTS, p, "actual"), p => sumAccts(OPEX_ACCTS, p, "plan"), true),
      buildKpi("Total COGS", p => sumAccts(COGS_ACCTS, p, "actual"), p => sumAccts(COGS_ACCTS, p, "plan"), true),
    ];

    return NextResponse.json({ status: "ok", data: { kpis } });
  } catch (err: any) {
    console.error("[REPORT:kpi-scorecard] Snowflake error, using mock:", err?.message);
    return NextResponse.json({ status: "ok", data: generateMockKpiScorecard(), _fallback: true });
  }
}

export const GET = withLineage(GET_impl);
