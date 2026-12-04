import { NextRequest } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: NextRequest) {
  try {
    const status = safeParams(req.nextUrl.searchParams).get("status");
    let sql = `SELECT audit_id, version_id, entity_id, module_id, account_id, period_key,
                      current_value, suggested_value, suggestion_type,
                      confidence_score, confidence_band, rationale_text,
                      model_name, user_action, generated_at
               FROM SDP_INSUREME.PUBLIC.FACT_AI_AUDIT`;
    if (status) sql += ` WHERE user_action = '${status.replace(/'/g, "''")}'`;
    sql += ` ORDER BY generated_at DESC LIMIT 200`;

    const rows = await executeQuery<any>(sql);
    return ok((rows || []).map((r: any) => ({
      auditId: r.AUDIT_ID, versionId: r.VERSION_ID, entityId: r.ENTITY_ID,
      moduleId: r.MODULE_ID, accountId: r.ACCOUNT_ID, periodKey: r.PERIOD_KEY,
      currentValue: r.CURRENT_VALUE, suggestedValue: r.SUGGESTED_VALUE,
      suggestionType: r.SUGGESTION_TYPE, confidenceScore: r.CONFIDENCE_SCORE,
      confidenceBand: r.CONFIDENCE_BAND, rationale: r.RATIONALE_TEXT,
      modelName: r.MODEL_NAME, userAction: r.USER_ACTION, generatedAt: r.GENERATED_AT,
    })));
  } catch (e) { return serverErr(e); }
}

export const GET = withLineage(GET_impl);
