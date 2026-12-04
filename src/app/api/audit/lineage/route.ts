import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
async function GET_impl(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const accountCode = searchParams.get("account_code");
    const period = searchParams.get("period");
    const version = searchParams.get("version") || "actuals";
    const runId = searchParams.get("run_id");
    const limit = parseInt(searchParams.get("limit") || "100");

    // Query 1: CALC_AUDIT_LOG (formula engine history)
    const where: string[] = [];
    if (accountCode) where.push(`account_code = '${accountCode}'`);
    if (period) where.push(`period = '${period}'`);
    if (version) where.push(`version = '${version}'`);
    if (runId) where.push(`run_id = '${runId}'`);
    const whereClause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

    let calcRows: any[] = [];
    try {
      const sql = `
        SELECT log_id, run_id, timestamp, event_type, account_code,
               entity, bu, period, version, previous_value, new_value,
               formula_used, input_values, triggered_by, user_id, module
        FROM CALC_AUDIT_LOG
        ${whereClause}
        ORDER BY timestamp DESC
        LIMIT ${Math.min(limit, 500)}
      `;
      calcRows = await executeQuery<any[]>(sql) ?? [];
    } catch { /* CALC_AUDIT_LOG may not exist */ }

    // Query 2: FACT_OVERRIDE (override persistence history)
    let overrideRows: any[] = [];
    try {
      const oConds: string[] = [];
      if (accountCode) oConds.push(`ACCOUNT_CODE = '${accountCode}'`);
      if (period) oConds.push(`PERIOD = '${period}'`);
      const oWhere = oConds.length > 0 ? `WHERE ${oConds.join(" AND ")}` : "";
      const oSql = `
        SELECT OVERRIDE_ID AS LOG_ID, NULL AS RUN_ID,
               CREATED_AT AS TIMESTAMP,
               OVERRIDE_TYPE AS EVENT_TYPE,
               ACCOUNT_CODE, DIM_PRIMARY AS ENTITY, DIM_SECONDARY AS BU,
               PERIOD, CAST(VERSION_ID AS VARCHAR) AS VERSION,
               PREVIOUS_VALUE, NEW_VALUE,
               BREAKBACK_METHOD AS FORMULA_USED,
               NULL AS INPUT_VALUES,
               PARENT_OVERRIDE_ID AS TRIGGERED_BY,
               USER_ID, MODULE,
               CONFIDENCE, RATIONALE, SIGNAL_SOURCE, SEVERITY, PROPOSAL_ID
        FROM SDP_INSUREME.PUBLIC.FACT_OVERRIDE
        ${oWhere}
        ORDER BY CREATED_AT DESC
        LIMIT ${Math.min(limit, 500)}
      `;
      overrideRows = await executeQuery<any[]>(oSql) ?? [];
    } catch { /* FACT_OVERRIDE may not exist yet */ }

    // Merge both sources — calc engine first, then overrides
    const data = [
      ...calcRows.map(row => ({
        ...row,
        INPUT_VALUES: row.INPUT_VALUES
          ? (typeof row.INPUT_VALUES === "string" ? JSON.parse(row.INPUT_VALUES) : row.INPUT_VALUES)
          : null,
        _source: "calc_engine",
      })),
      ...overrideRows.map(row => ({
        ...row,
        INPUT_VALUES: null,
        _source: "override",
      })),
    ].sort((a, b) => {
      const tA = a.TIMESTAMP ? new Date(a.TIMESTAMP).getTime() : 0;
      const tB = b.TIMESTAMP ? new Date(b.TIMESTAMP).getTime() : 0;
      return tB - tA;
    }).slice(0, limit);

    return NextResponse.json({ status: "ok", data });
  } catch (err: any) {
    return NextResponse.json(
      { status: "error", message: err?.message || "Failed to query audit history" },
      { status: 500 }
    );
  }
}

export const GET = withLineage(GET_impl);
