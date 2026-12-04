import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { validateFormula, buildDependencyGraph, topoSort } from "@/lib/calc-engine";
import type { FormulaRow } from "@/lib/calc-engine";

import { withLineage } from "@/lib/lineage";
// POST /api/coa/formulas/validate
// Body: { accountCode, expression, calcType }
// Returns: { valid, errors, warnings, refs, tier, downstreamCount }

async function POST_impl(request: Request) {
  try {
    const { accountCode, expression, calcType } = await request.json();

    if (!expression) {
      return NextResponse.json({
        status: "ok",
        data: { valid: true, errors: [], warnings: [], refs: [], tier: 0, downstreamCount: 0 },
      });
    }

    // Load existing formulas and all known account codes
    const [formulas, accounts] = await Promise.all([
      executeQuery<any>(`
        SELECT formula_id, account_code, calc_type, expression, time_operator,
               alloc_basis, sort_priority, formula_source, ai_confidence, is_active
        FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT_FORMULA WHERE is_active = TRUE
      `),
      executeQuery<any>(`SELECT account_code FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT WHERE is_active = TRUE`),
    ]);

    const knownAccounts = new Set<string>(accounts.map((a: any) => a.ACCOUNT_CODE ?? a.account_code));
    const formulaRows: FormulaRow[] = formulas.map((f: any) => ({
      formulaId: f.FORMULA_ID ?? f.formula_id,
      accountCode: f.ACCOUNT_CODE ?? f.account_code,
      calcType: f.CALC_TYPE ?? f.calc_type,
      expression: f.EXPRESSION ?? f.expression,
      timeOperator: f.TIME_OPERATOR ?? f.time_operator,
      allocBasis: f.ALLOC_BASIS ?? f.alloc_basis,
      sortPriority: f.SORT_PRIORITY ?? f.sort_priority ?? 0,
      formulaSource: f.FORMULA_SOURCE ?? f.formula_source ?? "MANUAL",
      aiConfidence: f.AI_CONFIDENCE ?? f.ai_confidence ?? null,
      isActive: true,
    }));

    const result = validateFormula(expression, knownAccounts, formulaRows);

    // Count downstream dependents
    const downstreamCount = formulaRows.filter(f =>
      f.expression?.includes(`[${accountCode}]`)
    ).length;

    return NextResponse.json({
      status: "ok",
      data: { ...result, downstreamCount },
    });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const POST = withLineage(POST_impl);
