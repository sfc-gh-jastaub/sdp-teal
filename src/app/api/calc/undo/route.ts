import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { dependsOn } from "@/lib/calc-studio-engine";

import { withLineage } from "@/lib/lineage";
// POST /api/calc/undo — Revert a calc change using the change log entry
async function POST_impl(req: NextRequest) {
  try {
    const { changeId } = await req.json();
    if (!changeId) {
      return NextResponse.json({ status: "error", message: "changeId is required" }, { status: 400 });
    }

    // Fetch the change log entry
    const logEntry = await executeQuery<any>(
      `SELECT change_id, calc_id, account_code, before_expression, after_expression, before_version, after_version
       FROM SDP_INSUREME.PUBLIC.CALC_CHANGE_LOG
       WHERE change_id = '${String(changeId).replace(/'/g, "''")}'`
    );

    if (logEntry.length === 0) {
      return NextResponse.json({ status: "error", message: "Change not found" }, { status: 404 });
    }

    const entry = logEntry[0];
    const calcId = entry.CALC_ID;
    const accountCode = entry.ACCOUNT_CODE;
    const beforeExpr = entry.BEFORE_EXPRESSION;
    const beforeVersion = entry.BEFORE_VERSION;

    if (!beforeExpr) {
      // This was a new definition — delete it
      await executeQuery(
        `DELETE FROM SDP_INSUREME.PUBLIC.DIM_CALC_DEFINITION
         WHERE calc_id = '${calcId.replace(/'/g, "''")}'`
      );
    } else {
      // Revert to the before expression — dependencies are derived from the formula itself
      const deps = dependsOn(beforeExpr).filter(d => d !== accountCode);

      await executeQuery(
        `UPDATE SDP_INSUREME.PUBLIC.DIM_CALC_DEFINITION
         SET expression = '${beforeExpr.replace(/'/g, "''")}',
             depends_on = PARSE_JSON('${JSON.stringify(deps).replace(/'/g, "''")}'),
             calc_version = calc_version + 1,
             rationale = 'Reverted change ${changeId}',
             updated_by = CURRENT_USER(),
             updated_at = CURRENT_TIMESTAMP()
         WHERE calc_id = '${calcId.replace(/'/g, "''")}'`
      );
    }

    // Mark the change log entry as reverted by inserting a revert entry
    const { randomUUID } = await import("crypto");
    const revertId = randomUUID();
    const currentVersion = entry.AFTER_VERSION;
    const revertVersion = currentVersion + 1;

    await executeQuery(
      `INSERT INTO SDP_INSUREME.PUBLIC.CALC_CHANGE_LOG (change_id, calc_id, account_code, nl_prompt, before_expression, after_expression, before_version, after_version, applied_by, applied_at)
       VALUES ('${revertId}', '${calcId.replace(/'/g, "''")}', '${accountCode.replace(/'/g, "''")}', 'UNDO: Reverted change ${changeId}', '${(entry.AFTER_EXPRESSION || "").replace(/'/g, "''")}', ${beforeExpr ? `'${beforeExpr.replace(/'/g, "''")}'` : 'NULL'}, ${currentVersion}, ${revertVersion}, CURRENT_USER(), CURRENT_TIMESTAMP())`
    );

    return NextResponse.json({
      status: "ok",
      revertId,
      accountCode,
      revertedTo: beforeExpr || "(deleted)",
    });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const POST = withLineage(POST_impl);
