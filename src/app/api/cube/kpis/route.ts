import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const version = searchParams.get("version") || "actuals";
    const entities = searchParams.get("entities")?.split(",").filter(Boolean) || [];
    const bus = searchParams.get("bus")?.split(",").filter(Boolean) || [];
    const categories = searchParams.get("categories")?.split(",").filter(Boolean) || [];
    const channels = searchParams.get("channels")?.split(",").filter(Boolean) || [];

    const where: string[] = [`version = '${version}'`];
    if (entities.length > 0) where.push(`entity IN (${entities.map(e => `'${e}'`).join(",")})`);
    if (bus.length > 0) where.push(`bu IN (${bus.map(b => `'${b}'`).join(",")})`);
    if (categories.length > 0) where.push(`category IN (${categories.map(c => `'${c}'`).join(",")})`);
    if (channels.length > 0) where.push(`channel IN (${channels.map(c => `'${c}'`).join(",")})`);

    const sql = `
      SELECT
        SUM(CASE WHEN account_code = 'revenue' THEN amount ELSE 0 END) AS total_revenue,
        SUM(CASE WHEN account_code = 'cases' THEN amount ELSE 0 END) AS total_cases,
        SUM(CASE WHEN account_code = 'cogs' THEN amount ELSE 0 END) AS total_cogs,
        SUM(CASE WHEN account_code = 'grossProfit' THEN amount ELSE 0 END) AS total_gross_profit,
        SUM(CASE WHEN account_code = 'opex' THEN amount ELSE 0 END) AS total_opex,
        SUM(CASE WHEN account_code = 'headcount' THEN amount ELSE 0 END) AS total_headcount
      FROM CUBE_FACT
      WHERE ${where.join(" AND ")}
    `;

    const rows = await executeQuery<any>(sql);
    const row = rows?.[0] || {};

    const totalRevenue = parseFloat(row.TOTAL_REVENUE || row.total_revenue || 0);
    const totalCases = parseFloat(row.TOTAL_CASES || row.total_cases || 0);
    const totalCOGS = parseFloat(row.TOTAL_COGS || row.total_cogs || 0);
    const totalGrossProfit = parseFloat(row.TOTAL_GROSS_PROFIT || row.total_gross_profit || 0);
    const totalOpEx = parseFloat(row.TOTAL_OPEX || row.total_opex || 0);
    const totalHeadcount = parseFloat(row.TOTAL_HEADCOUNT || row.total_headcount || 0);

    const avgUnitPrice = totalCases > 0 ? Math.round(totalRevenue / totalCases * 100) / 100 : 0;
    const grossMarginPct = totalRevenue > 0 ? Math.round(totalGrossProfit / totalRevenue * 1000) / 10 : 0;
    const ebit = totalGrossProfit - totalOpEx;
    const ebitMarginPct = totalRevenue > 0 ? Math.round(ebit / totalRevenue * 1000) / 10 : 0;

    return ok({
        totalRevenue,
        totalCases,
        avgUnitPrice,
        grossMarginPct,
        ebitMarginPct,
        totalHeadcount,
        totalCOGS,
        totalOpEx,
        totalGrossProfit,
      });
  } catch (err: any) {
    return serverErr(err);
  }
}

export const GET = withLineage(GET_impl);
