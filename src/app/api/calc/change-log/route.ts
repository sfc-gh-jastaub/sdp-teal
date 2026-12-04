import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
// GET /api/calc/change-log — Fetch change history
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(
      `SELECT change_id, calc_id, account_code, nl_prompt, before_expression, after_expression,
              before_version, after_version, validation_result, applied_by, applied_at
       FROM SDP_INSUREME.PUBLIC.CALC_CHANGE_LOG
       ORDER BY applied_at DESC
       LIMIT 100`
    );

    const changes = rows.map(r => ({
      changeId: r.CHANGE_ID,
      calcId: r.CALC_ID,
      accountCode: r.ACCOUNT_CODE,
      nlPrompt: r.NL_PROMPT,
      beforeExpression: r.BEFORE_EXPRESSION,
      afterExpression: r.AFTER_EXPRESSION,
      beforeVersion: r.BEFORE_VERSION,
      afterVersion: r.AFTER_VERSION,
      appliedBy: r.APPLIED_BY,
      appliedAt: r.APPLIED_AT,
      validation: typeof r.VALIDATION_RESULT === "string" ? safeJson(r.VALIDATION_RESULT) : r.VALIDATION_RESULT ?? null,
    }));

    return NextResponse.json({ status: "ok", changes });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

function safeJson(s: string) { try { return JSON.parse(s); } catch { return null; } }

export const GET = withLineage(GET_impl);
