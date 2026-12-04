import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: NextRequest) {
  const sp = safeParams(req.nextUrl.searchParams);
  try {
    const account = sp.get("account");
    const dimPrimary = sp.get("dim_primary") || "ALL";
    const dimSecondary = sp.get("dim_secondary") || "ALL";
    const dimTertiary = sp.get("dim_tertiary") || "ALL";
    const dimQuaternary = sp.get("dim_quaternary") || "ALL";

    if (!account) {
      return NextResponse.json({ error: "account required" }, { status: 400 });
    }

    // Build dimension filters for GL actuals
    const conditions: string[] = [
      // GL actuals reconcile to the Actuals version only (exclude in-year YTD postings)
      `g.PERIOD IN (SELECT DISTINCT PERIOD FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY WHERE VERSION_ID = 1)`,
    ];
    if (dimPrimary !== "ALL") conditions.push(`g.DIM_PRIMARY = '${dimPrimary.replace(/'/g, "''")}'`);
    if (dimSecondary !== "ALL") conditions.push(`g.DIM_SECONDARY = '${dimSecondary.replace(/'/g, "''")}'`);
    if (dimTertiary !== "ALL") conditions.push(`g.DIM_TERTIARY = '${dimTertiary.replace(/'/g, "''")}'`);
    if (dimQuaternary !== "ALL") conditions.push(`g.DIM_QUATERNARY = '${dimQuaternary.replace(/'/g, "''")}'`);

    const dimWhere = conditions.length > 0 ? ` AND ${conditions.join(" AND ")}` : "";

    // Get GL accounts mapped to this plan account with aggregated totals
    const summaryRows = await executeQuery<any>(
      `SELECT g.GL_ACCOUNT_CODE, d.GL_ACCOUNT_NAME, d.GL_ACCOUNT_GROUP, d.SOURCE_SYSTEM,
              SUM(g.AMOUNT * m.MULTIPLIER) AS MAPPED_TOTAL,
              COUNT(*) AS ENTRY_COUNT
       FROM SDP_INSUREME.PUBLIC.FACT_GL_ACTUALS g
       JOIN SDP_INSUREME.PUBLIC.MAP_GL_TO_PLAN m
         ON m.GL_ACCOUNT_CODE = g.GL_ACCOUNT_CODE
         AND m.PLAN_ACCOUNT_CODE = '${account.replace(/'/g, "''")}'
         AND m.IS_ACTIVE = TRUE
       JOIN SDP_INSUREME.PUBLIC.DIM_GL_ACCOUNT d
         ON d.GL_ACCOUNT_CODE = g.GL_ACCOUNT_CODE
       WHERE 1=1 ${dimWhere}
       GROUP BY g.GL_ACCOUNT_CODE, d.GL_ACCOUNT_NAME, d.GL_ACCOUNT_GROUP, d.SOURCE_SYSTEM
       ORDER BY ABS(SUM(g.AMOUNT * m.MULTIPLIER)) DESC`
    );

    // Get entry-level detail (limited to 200 rows for performance)
    const entryRows = await executeQuery<any>(
      `SELECT g.GL_ENTRY_ID, g.GL_ACCOUNT_CODE, d.GL_ACCOUNT_NAME,
              g.PERIOD, g.DIM_PRIMARY, g.DIM_SECONDARY, g.DIM_TERTIARY,
              g.AMOUNT, g.AMOUNT * m.MULTIPLIER AS MAPPED_AMOUNT,
              g.CURRENCY, g.SOURCE_SYSTEM
       FROM SDP_INSUREME.PUBLIC.FACT_GL_ACTUALS g
       JOIN SDP_INSUREME.PUBLIC.MAP_GL_TO_PLAN m
         ON m.GL_ACCOUNT_CODE = g.GL_ACCOUNT_CODE
         AND m.PLAN_ACCOUNT_CODE = '${account.replace(/'/g, "''")}'
         AND m.IS_ACTIVE = TRUE
       JOIN SDP_INSUREME.PUBLIC.DIM_GL_ACCOUNT d
         ON d.GL_ACCOUNT_CODE = g.GL_ACCOUNT_CODE
       WHERE 1=1 ${dimWhere}
       ORDER BY g.PERIOD DESC, g.GL_ACCOUNT_CODE
       LIMIT 200`
    );

    const glAccounts = summaryRows.map((r: any) => ({
      glCode: r.GL_ACCOUNT_CODE,
      glName: r.GL_ACCOUNT_NAME,
      glGroup: r.GL_ACCOUNT_GROUP,
      sourceSystem: r.SOURCE_SYSTEM,
      amount: r.MAPPED_TOTAL,
      count: r.ENTRY_COUNT,
    }));

    const entries = entryRows.map((r: any) => ({
      id: r.GL_ENTRY_ID,
      glCode: r.GL_ACCOUNT_CODE,
      glName: r.GL_ACCOUNT_NAME,
      period: r.PERIOD,
      dimPrimary: r.DIM_PRIMARY,
      dimSecondary: r.DIM_SECONDARY,
      dimTertiary: r.DIM_TERTIARY,
      amount: r.AMOUNT,
      mappedAmount: r.MAPPED_AMOUNT,
      currency: r.CURRENCY,
      source: r.SOURCE_SYSTEM,
    }));

    if (glAccounts.length === 0 && entries.length === 0) {
      console.log("[API:gl-detail] No Snowflake data — returning mock GL accounts");
      return NextResponse.json({ glAccounts: buildMockGlAccounts(account), entries: [], planAccount: account, _empty: true });
    }

    return NextResponse.json({ glAccounts, entries, planAccount: account });
  } catch (err: any) {
    console.error("[API:gl-detail] Snowflake query failed, returning mock data:", err?.message);
    return NextResponse.json({ glAccounts: buildMockGlAccounts(sp.get("account") || ""), entries: [], planAccount: sp.get("account") || "", _empty: true });
  }
}

function buildMockGlAccounts(planAccount: string): { glCode: string; glName: string; glGroup: string; sourceSystem: string; amount: number; count: number }[] {
  const MOCK_MAP: Record<string, { glCode: string; glName: string; glGroup: string; share: number }[]> = {
    "rev-gross": [{ glCode: "4000", glName: "Revenue - Domestic", glGroup: "Revenue", share: 0.55 }, { glCode: "4010", glName: "Revenue - Export", glGroup: "Revenue", share: 0.30 }, { glCode: "4020", glName: "Revenue - Digital & Direct / DTC", glGroup: "Revenue", share: 0.15 }],
    "rev-ded": [{ glCode: "4100", glName: "Trade Discounts", glGroup: "Revenue Deductions", share: 0.60 }, { glCode: "4110", glName: "Returns & Allowances", glGroup: "Revenue Deductions", share: 0.40 }],
    "cogs-mat": [{ glCode: "5000", glName: "Direct Costs — Primary", glGroup: "COGS", share: 0.65 }, { glCode: "5010", glName: "Direct Costs — Secondary", glGroup: "COGS", share: 0.35 }],
    "cogs-lab": [{ glCode: "5100", glName: "Direct Labor", glGroup: "COGS", share: 0.80 }, { glCode: "5110", glName: "Overtime & Shift Premium", glGroup: "COGS", share: 0.20 }],
    "opex-sm": [{ glCode: "6000", glName: "Marketing Spend", glGroup: "OpEx", share: 0.50 }, { glCode: "6010", glName: "Sales Commissions", glGroup: "OpEx", share: 0.30 }, { glCode: "6020", glName: "Trade Events", glGroup: "OpEx", share: 0.20 }],
  };
  const entries = MOCK_MAP[planAccount] || [{ glCode: "9999", glName: `GL for ${planAccount}`, glGroup: "General", share: 1.0 }];
  return entries.map(e => ({ glCode: e.glCode, glName: e.glName, glGroup: e.glGroup, sourceSystem: "Mock (no GL tables)", amount: Math.round(1000000 * e.share), count: 12 }));
}

export const GET = withLineage(GET_impl);
