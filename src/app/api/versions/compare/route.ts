import { NextRequest } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";
import { parseVersionYear, vtWhere, PLAN_VIEW } from "@/lib/version-time";

import { withLineage } from "@/lib/lineage";
// GET /api/versions/compare?base=2@2026&compare=3@2026
// Compares two version × year columns per account and month-of-year.
async function GET_impl(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const base = parseVersionYear(sp.get("base"), sp.get("baseYear"));
    const compare = parseVersionYear(sp.get("compare"), sp.get("compareYear"));
    if (!base || !compare) return err("INVALID_INPUT", "base and compare versions required");

    const rows = await executeQuery<any>(
      `WITH b AS (SELECT account_code, RIGHT(period, 2) AS mm, SUM(amount) AS value
                  FROM SDP_INSUREME.PUBLIC.${PLAN_VIEW} WHERE ${vtWhere(base)} GROUP BY 1, 2),
            c AS (SELECT account_code, RIGHT(period, 2) AS mm, SUM(amount) AS value
                  FROM SDP_INSUREME.PUBLIC.${PLAN_VIEW} WHERE ${vtWhere(compare)} GROUP BY 1, 2)
       SELECT COALESCE(b.account_code, c.account_code) AS account_code,
              COALESCE(b.mm, c.mm) AS mm,
              COALESCE(b.value, 0) AS base_value,
              COALESCE(c.value, 0) AS compare_value,
              COALESCE(c.value, 0) - COALESCE(b.value, 0) AS delta,
              CASE WHEN COALESCE(b.value, 0) != 0 THEN (COALESCE(c.value, 0) - COALESCE(b.value, 0)) / ABS(b.value) * 100 ELSE 0 END AS delta_pct
       FROM b FULL OUTER JOIN c ON b.account_code = c.account_code AND b.mm = c.mm
       ORDER BY 1, 2`
    );

    return ok((rows || []).map((r: any) => ({
      accountCode: r.ACCOUNT_CODE, month: Number(r.MM),
      baseValue: r.BASE_VALUE, compareValue: r.COMPARE_VALUE,
      delta: r.DELTA, deltaPct: r.DELTA_PCT,
    })));
  } catch (e) { return serverErr(e); }
}

export const GET = withLineage(GET_impl);
