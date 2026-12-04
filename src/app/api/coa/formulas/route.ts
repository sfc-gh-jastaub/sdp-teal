import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
// GET  /api/coa/formulas  — list all DIM_ACCOUNT_FORMULA rows joined to DIM_ACCOUNT names
// POST /api/coa/formulas  — save/update a formula row

async function GET_impl() {
  try {
    const rows = await executeQuery<any>(`
      SELECT
        f.formula_id     AS "formulaId",
        f.account_code   AS "accountCode",
        COALESCE(a.account_name, f.account_code) AS "accountName",
        f.calc_type      AS "calcType",
        f.expression     AS "expression",
        f.time_operator  AS "timeOperator",
        f.alloc_basis    AS "allocBasis",
        f.sort_priority  AS "sortPriority",
        f.formula_source AS "formulaSource",
        f.ai_confidence  AS "aiConfidence",
        f.is_active      AS "isActive",
        f.updated_by     AS "updatedBy",
        f.updated_at     AS "updatedAt"
      FROM SDP_INSUREME.PUBLIC.FORMULA_DEF f
      LEFT JOIN SDP_INSUREME.PUBLIC.DIM_ACCOUNT a ON f.account_code = a.account_code
      WHERE f.is_active = TRUE
      ORDER BY f.sort_priority ASC, f.account_code ASC
    `);
    return NextResponse.json({ status: "ok", data: { items: rows, total: rows.length } });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

const CALC_TYPES = new Set(["INPUT", "FORMULA", "AGG", "ALLOCATION", "TIME"]);
const q = (v: unknown) => (v === undefined || v === null || v === "" ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
const num = (v: unknown, d: number) => (Number.isFinite(Number(v)) ? Number(v) : d);

async function POST_impl(request: Request) {
  try {
    const body = await request.json();
    const { accountCode, expression, timeOperator, allocBasis, sortPriority, formulaSource, aiConfidence } = body;
    if (!accountCode) {
      return NextResponse.json({ status: "error", message: "accountCode is required" }, { status: 400 });
    }

    // Carry forward attributes of the current active row (the editor only sends the expression)
    const current = (await executeQuery<any>(
      `SELECT calc_type, time_operator, alloc_basis, sort_priority FROM SDP_INSUREME.PUBLIC.FORMULA_DEF
       WHERE account_code = ${q(accountCode)} AND is_active = TRUE LIMIT 1`
    ))[0] || {};
    const calcType = String(body.calcType || current.CALC_TYPE || (expression ? "FORMULA" : "INPUT")).toUpperCase();
    if (!CALC_TYPES.has(calcType)) {
      return NextResponse.json({ status: "error", message: `Invalid calcType ${calcType}` }, { status: 400 });
    }

    // Upsert: deactivate existing, insert new version
    const formulaId = `F-${accountCode}-${Date.now()}`;
    await executeQuery(`
      UPDATE SDP_INSUREME.PUBLIC.FORMULA_DEF
      SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP()
      WHERE account_code = ${q(accountCode)} AND is_active = TRUE
    `);
    await executeQuery(`
      INSERT INTO SDP_INSUREME.PUBLIC.FORMULA_DEF
        (formula_id, account_code, calc_type, expression, time_operator, alloc_basis,
         sort_priority, formula_source, ai_confidence, is_active, updated_by, updated_at)
      VALUES (
        ${q(formulaId)}, ${q(accountCode)}, ${q(calcType)}, ${q(expression)},
        ${q(timeOperator ?? current.TIME_OPERATOR)}, ${q(allocBasis ?? current.ALLOC_BASIS)},
        ${num(sortPriority ?? current.SORT_PRIORITY, 0)}, ${q(formulaSource || "MANUAL")},
        ${aiConfidence === undefined || aiConfidence === null ? "NULL" : num(aiConfidence, 0)},
        TRUE, CURRENT_USER(), CURRENT_TIMESTAMP()
      )
    `);

    return NextResponse.json({ status: "ok", data: { formulaId, calcType } });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
