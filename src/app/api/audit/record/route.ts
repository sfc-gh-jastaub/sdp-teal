import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { lineage, run_id, version, entity, bu, module, user_id } = body;

    if (!lineage || !Array.isArray(lineage) || lineage.length === 0) {
      return NextResponse.json({ status: "error", message: "No lineage entries" }, { status: 400 });
    }

    const logRunId = run_id || `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const insertValues = lineage.map((entry: any) => `(
      '${crypto.randomUUID()}', '${logRunId}', CURRENT_TIMESTAMP(), 'FORMULA_CALC',
      '${entry.account_code}',
      ${entity ? `'${entity}'` : "NULL"},
      ${bu ? `'${bu}'` : "NULL"},
      ${entry.period ? `'${entry.period}'` : "NULL"},
      ${version ? `'${version}'` : "NULL"},
      ${entry.previous_value ?? "NULL"},
      ${entry.result},
      '${(entry.formula_used || "").replace(/'/g, "''")}',
      PARSE_JSON('${JSON.stringify(entry.input_values || {}).replace(/'/g, "''")}'),
      ${entry.triggered_by ? `'${entry.triggered_by}'` : "NULL"},
      ${user_id ? `'${user_id}'` : "NULL"},
      ${module ? `'${module}'` : "NULL"}
    )`).join(",\n");

    const sql = `INSERT INTO CALC_AUDIT_LOG
      (log_id, run_id, timestamp, event_type, account_code, entity, bu, period,
       version, previous_value, new_value, formula_used, input_values, triggered_by,
       user_id, module)
      VALUES ${insertValues}`;

    await executeQuery(sql);
    return NextResponse.json({ status: "ok", run_id: logRunId, entries: lineage.length });
  } catch (err: any) {
    return NextResponse.json({ status: "ok", run_id: null, entries: 0 });
  }
}

export const POST = withLineage(POST_impl);
