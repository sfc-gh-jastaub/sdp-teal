import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: NextRequest) {
  try {
    const params = safeParams(req.nextUrl.searchParams);
    const from = params.get("from");
    const to = params.get("to");
    const rateType = params.get("rateType");

    let sql = `SELECT rate_id, from_currency, to_currency, rate_type_id, period_key,
                      rate, inverse_rate, source, loaded_at, loaded_by
               FROM SDP_INSUREME.PUBLIC.FACT_FX_RATE WHERE 1=1`;

    if (from) sql += ` AND from_currency = '${from.replace(/'/g, "''")}'`;
    if (to) sql += ` AND to_currency = '${to.replace(/'/g, "''")}'`;
    if (rateType) sql += ` AND rate_type_id = '${rateType.replace(/'/g, "''")}'`;
    sql += ` ORDER BY from_currency, to_currency, rate_type_id, period_key`;

    const rows = await executeQuery<any>(sql);
    const rates = rows.map((r: any) => ({
      rate_id: r.RATE_ID,
      from_currency: r.FROM_CURRENCY,
      to_currency: r.TO_CURRENCY,
      rate_type_id: r.RATE_TYPE_ID,
      period_key: r.PERIOD_KEY,
      rate: r.RATE,
      inverse_rate: r.INVERSE_RATE,
      source: r.SOURCE,
      loaded_at: r.LOADED_AT,
      loaded_by: r.LOADED_BY,
    }));

    return ok(rates);
  } catch (e) {
    return serverErr(e);
  }
}

async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();

    if (!body.rates || !Array.isArray(body.rates)) {
      return err("INVALID_INPUT", "Request body must contain a 'rates' array");
    }

    let inserted = 0;
    for (const r of body.rates) {
      if (!r.fromCurrency || !r.toCurrency || !r.rateTypeId || !r.periodKey || r.rate == null) {
        continue;
      }
      const rateId = `${r.fromCurrency}_${r.toCurrency}_${r.rateTypeId}_${r.periodKey}`;
      const inverseRate = r.rate !== 0 ? (1 / r.rate) : 0;
      const source = (r.source || "MANUAL").replace(/'/g, "''");

      await executeQuery<any>(
        `MERGE INTO SDP_INSUREME.PUBLIC.FACT_FX_RATE AS t
         USING (SELECT '${rateId}' AS rid) AS s ON t.rate_id = s.rid
         WHEN MATCHED THEN UPDATE SET rate = ${r.rate}, inverse_rate = ${inverseRate},
           source = '${source}', loaded_at = CURRENT_TIMESTAMP(), loaded_by = CURRENT_USER()
         WHEN NOT MATCHED THEN INSERT (rate_id, from_currency, to_currency, rate_type_id, period_key, rate, inverse_rate, source)
           VALUES ('${rateId}', '${r.fromCurrency}', '${r.toCurrency}', '${r.rateTypeId}', '${r.periodKey}', ${r.rate}, ${inverseRate}, '${source}')`
      );
      inserted++;
    }

    return ok({ inserted, total: body.rates.length });
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
