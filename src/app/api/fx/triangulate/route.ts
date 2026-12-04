import { NextRequest } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { fromCurrency, toCurrency, rateType, period, pivotCurrency } = body;

    if (!fromCurrency || !toCurrency || !rateType || !period) {
      return err("INVALID_INPUT", "fromCurrency, toCurrency, rateType, and period are required");
    }

    const result = await executeQuery<any>(
      `CALL SDP_INSUREME.PUBLIC.PROC_GET_FX_RATE(
        '${fromCurrency.replace(/'/g, "''")}',
        '${toCurrency.replace(/'/g, "''")}',
        '${rateType.replace(/'/g, "''")}',
        '${period.replace(/'/g, "''")}',
        '${(pivotCurrency || "USD").replace(/'/g, "''")}'
      )`
    );

    return ok(result);
  } catch (e) {
    return serverErr(e);
  }
}

export const POST = withLineage(POST_impl);
