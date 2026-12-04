import { NextRequest } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { versionId, targetCurrency, entityCurrencyMap, translationRules,
            pivotCurrency, enableCTA, ctaEquityAccount, enableRevaluation, revalPnLAccount } = body;

    if (!versionId || !targetCurrency) {
      return err("INVALID_INPUT", "versionId and targetCurrency are required");
    }

    const result = await executeQuery<any>(
      `CALL SDP_INSUREME.PUBLIC.PROC_TRANSLATE_CURRENCY(
        '${versionId.replace(/'/g, "''")}',
        '${targetCurrency.replace(/'/g, "''")}',
        PARSE_JSON('${JSON.stringify(entityCurrencyMap || {}).replace(/'/g, "\\'")}'),
        PARSE_JSON('${JSON.stringify(translationRules || {}).replace(/'/g, "\\'")}'),
        '${(pivotCurrency || "USD").replace(/'/g, "''")}',
        ${enableCTA ? 'TRUE' : 'FALSE'},
        '${(ctaEquityAccount || "").replace(/'/g, "''")}',
        ${enableRevaluation ? 'TRUE' : 'FALSE'},
        '${(revalPnLAccount || "").replace(/'/g, "''")}'
      )`
    );

    return ok(result);
  } catch (e) {
    return serverErr(e);
  }
}

export const POST = withLineage(POST_impl);
