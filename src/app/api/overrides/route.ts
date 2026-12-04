import { NextRequest, NextResponse } from "next/server";
import { safeParams } from "@/lib/sql-safe";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
const TABLE = "SDP_INSUREME.PUBLIC.FACT_OVERRIDE";

// GET /api/overrides?version_id=3&module=revenue&account_code=rev-gross&...
async function GET_impl(req: NextRequest) {
  try {
    const p = safeParams(req.nextUrl.searchParams);
    const versionId = p.get("version_id") || "3";
    const module = p.get("module") || "revenue";

    const conditions = [`VERSION_ID = ${parseInt(versionId)}`, `MODULE = '${module}'`, `IS_ACTIVE = TRUE`];
    const dimPrimary = p.get("dim_primary");
    if (dimPrimary && dimPrimary !== "ALL") conditions.push(`(DIM_PRIMARY = '${dimPrimary}' OR DIM_PRIMARY = 'ALL')`);
    const dimSecondary = p.get("dim_secondary");
    if (dimSecondary && dimSecondary !== "ALL") conditions.push(`(DIM_SECONDARY = '${dimSecondary}' OR DIM_SECONDARY = 'ALL')`);
    const accountCode = p.get("account_code");
    if (accountCode) conditions.push(`ACCOUNT_CODE = '${accountCode}'`);

    const sql = `
      SELECT OVERRIDE_ID, VERSION_ID, ACCOUNT_CODE, MODULE,
             DIM_PRIMARY, DIM_SECONDARY, DIM_TERTIARY, DIM_QUATERNARY,
             PERIOD, OVERRIDE_TYPE, PREVIOUS_VALUE, NEW_VALUE,
             CONFIDENCE, RATIONALE, SIGNAL_SOURCE, PROPOSAL_ID,
             BREAKBACK_METHOD, PARENT_OVERRIDE_ID, SEVERITY,
             USER_ID, CREATED_AT
      FROM ${TABLE}
      WHERE ${conditions.join(" AND ")}
      ORDER BY CREATED_AT DESC
    `;
    const rows = await executeQuery<any>(sql);
    return NextResponse.json({ status: "ok", data: rows });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

// POST /api/overrides — write one or more overrides
async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { overrides } = body as { overrides: OverrideInput[] };
    if (!overrides?.length) {
      return NextResponse.json({ status: "error", message: "No overrides provided" }, { status: 400 });
    }

    const results: string[] = [];
    for (const o of overrides) {
      const esc = (v: string | null | undefined) => v ? `'${v.replace(/'/g, "''")}'` : "NULL";
      const num = (v: number | null | undefined) => v != null ? String(v) : "NULL";

      const sql = `
        INSERT INTO ${TABLE}
          (VERSION_ID, ACCOUNT_CODE, MODULE, DIM_PRIMARY, DIM_SECONDARY, DIM_TERTIARY, DIM_QUATERNARY,
           PERIOD, OVERRIDE_TYPE, PREVIOUS_VALUE, NEW_VALUE,
           CONFIDENCE, RATIONALE, SIGNAL_SOURCE, PROPOSAL_ID,
           BREAKBACK_METHOD, PARENT_OVERRIDE_ID, SEVERITY, USER_ID)
        VALUES
          (${o.version_id}, ${esc(o.account_code)}, ${esc(o.module)},
           ${esc(o.dim_primary || "ALL")}, ${esc(o.dim_secondary || "ALL")},
           ${esc(o.dim_tertiary || "ALL")}, ${esc(o.dim_quaternary || "ALL")},
           ${esc(o.period)}, ${esc(o.override_type)},
           ${num(o.previous_value)}, ${num(o.new_value)},
           ${num(o.confidence)}, ${esc(o.rationale)}, ${esc(o.signal_source)}, ${esc(o.proposal_id)},
           ${esc(o.breakback_method)}, ${esc(o.parent_override_id)}, ${esc(o.severity)},
           ${esc(o.user_id || "JASTAUB")})
      `;
      await executeQuery(sql);
      results.push(o.account_code);
    }
    return NextResponse.json({ status: "ok", applied: results.length, accounts: results });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

// DELETE /api/overrides — soft-delete (rollback) an override
async function DELETE_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { override_id, user_id } = body;
    if (!override_id) {
      return NextResponse.json({ status: "error", message: "override_id required" }, { status: 400 });
    }

    // Soft delete the override
    await executeQuery(`UPDATE ${TABLE} SET IS_ACTIVE = FALSE WHERE OVERRIDE_ID = '${override_id}'`);

    // Also deactivate any child breakback entries
    await executeQuery(`UPDATE ${TABLE} SET IS_ACTIVE = FALSE WHERE PARENT_OVERRIDE_ID = '${override_id}'`);

    return NextResponse.json({ status: "ok", rolled_back: override_id });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

interface OverrideInput {
  version_id: number;
  account_code: string;
  module: string;
  dim_primary?: string;
  dim_secondary?: string;
  dim_tertiary?: string;
  dim_quaternary?: string;
  period: string;
  override_type: "AI_CLUSTER" | "AI_CELL" | "ANOMALY" | "HUMAN_MANUAL" | "HUMAN_BREAKBACK";
  previous_value?: number;
  new_value: number;
  confidence?: number;
  rationale?: string;
  signal_source?: string;
  proposal_id?: string;
  breakback_method?: string;
  parent_override_id?: string;
  severity?: string;
  user_id?: string;
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
export const DELETE = withLineage(DELETE_impl);
