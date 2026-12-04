import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { sqlLiteral } from "@/lib/sql-safe";
import { parseVersionYear, vtWhere, safePeriod, periodRangeWhere, PLAN_VIEW } from "@/lib/version-time";

import { withLineage } from "@/lib/lineage";
// GET /api/coa/calc-values
// Returns account→amount map for a given version/entity/brand filter.
// Queries FACT_PLAN_ENTRY grouped by account_code, computes subtotals.

// version = "<id>@<year>" | "<id>" (+ year param) | legacy slug ("actuals", "aop-fy26" …)
// Optional period / from / to narrow the months inside the fiscal year.
async function GET_impl(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const vt = parseVersionYear(searchParams.get("version") ?? "actuals", searchParams.get("year"));
    if (!vt) {
      return NextResponse.json({ status: "ok", data: {} });
    }
    const entity = sqlLiteral((searchParams.get("entity") ?? "ALL").split(",")[0]);
    const brand = sqlLiteral((searchParams.get("brand") ?? "ALL").split(",")[0]);
    const period = safePeriod(searchParams.get("period"));

    const entityClause = entity === "ALL" ? "1=1" : `p.dim_primary = '${entity}'`;
    const brandClause = brand === "ALL" ? "1=1" : `p.dim_secondary = '${brand}'`;
    const periodClause = period
      ? `AND p.period = '${period}'`
      : `AND ${periodRangeWhere(searchParams.get("from"), searchParams.get("to"), "p")}`;

    const rows = await executeQuery<any>(`
      SELECT p.account_code, SUM(p.amount) AS total_amount
      FROM SDP_INSUREME.PUBLIC.${PLAN_VIEW} p
      WHERE ${vtWhere(vt, "p")}
        AND ${entityClause}
        AND ${brandClause}
        ${periodClause}
      GROUP BY p.account_code
    `);

    if (!rows || rows.length === 0) {
      return NextResponse.json({ status: "ok", data: {} });
    }

    // Account codes are already slug-format (rev-gross, cogs-mat, opex-rd, etc.)
    // Convention (matches /api/executive): revenue + cost leaves positive, rev-ded stored negative (contra-revenue).
    const data: Record<string, number> = {};
    for (const r of rows) {
      const code = r.ACCOUNT_CODE ?? r.account_code;
      const amount = Number(r.TOTAL_AMOUNT ?? r.total_amount ?? 0);
      data[code] = (data[code] || 0) + amount;
    }

    // Revenue: Gross Sales − Gross-to-Net Deductions
    data["rev"] = (data["rev-gross"] || 0) + (data["rev-ded"] || 0);

    // COGS subtotal
    data["cogs"] = (data["cogs-mat"] || 0) + (data["cogs-lab"] || 0) + (data["cogs-oh"] || 0);

    // Profitability
    data["gp"] = (data["rev"] || 0) - (data["cogs"] || 0);

    // OpEx subtotal
    data["opex-excl"] = (data["opex-sm"] || 0) + (data["opex-rd"] || 0) + (data["opex-ga"] || 0);

    // EBITDA / EBIT
    data["ebitda"] = (data["gp"] || 0) - (data["opex-excl"] || 0);
    data["da"] = (data["da-plants"] || 0) + (data["da-facilities"] || 0) + (data["da-tech"] || 0);
    data["ebit"] = (data["ebitda"] || 0) - (data["da"] || 0);

    // Non-operating + EBT + NI
    data["nonop"] = (data["nonop-ii"] || 0) - (data["nonop-ie"] || 0) + (data["nonop-oth"] || 0);
    data["ebt"] = (data["ebit"] || 0) + (data["nonop"] || 0);
    data["ni"] = (data["ebt"] || 0) - (data["tax"] || 0);

    // Margin percentages
    if (data["rev"] && data["rev"] !== 0) {
      data["gp-pct"] = (data["gp"] / data["rev"]) * 100;
      data["ebitda-pct"] = (data["ebitda"] / data["rev"]) * 100;
      data["ebit-pct"] = (data["ebit"] / data["rev"]) * 100;
      data["ni-pct"] = (data["ni"] / data["rev"]) * 100;
    }

    return NextResponse.json({ status: "ok", data });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const GET = withLineage(GET_impl);
