import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { parseExpression, evaluateAll } from "@/lib/calc-engine";
import type { FormulaRow } from "@/lib/calc-engine";
import { sqlLiteral } from "@/lib/sql-safe";

import { withLineage } from "@/lib/lineage";
// POST /api/coa/formulas/recalc-preview
// Computes a preview of changed values without writing to DB.
// Body: { proposedFormula: FormulaRow, period?: string, entity?: string, brand?: string }

async function POST_impl(request: Request) {
  try {
    const { proposedFormula, period, entity, brand } = await request.json();
    const targetPeriod = /^\d{4}-\d{2}$/.test(String(period ?? "")) ? String(period) : "2025-12";
    const targetEntity = sqlLiteral(String(entity ?? "ALL"));
    const targetBrand = sqlLiteral(String(brand ?? "ALL"));

    // Load current formulas
    const formulas = await executeQuery<any>(`
      SELECT formula_id, account_code, calc_type, expression, time_operator,
             alloc_basis, sort_priority, formula_source, ai_confidence, is_active
      FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT_FORMULA WHERE is_active = TRUE
    `);

    const baseFormulas: FormulaRow[] = formulas.map((f: any) => ({
      formulaId:     f.FORMULA_ID ?? f.formula_id,
      accountCode:   f.ACCOUNT_CODE ?? f.account_code,
      calcType:      f.CALC_TYPE ?? f.calc_type,
      expression:    f.EXPRESSION ?? f.expression,
      timeOperator:  f.TIME_OPERATOR ?? f.time_operator,
      allocBasis:    f.ALLOC_BASIS ?? f.alloc_basis,
      sortPriority:  f.SORT_PRIORITY ?? f.sort_priority ?? 0,
      formulaSource: f.FORMULA_SOURCE ?? f.formula_source ?? "MANUAL",
      aiConfidence:  f.AI_CONFIDENCE ?? f.ai_confidence ?? null,
      isActive:      true,
    }));

    // Load seed values from V_CALCULATED_STATEMENT for this slice
    const slice = await executeQuery<any>(`
      SELECT account_code, SUM(amount) AS amount
      FROM SDP_INSUREME.PUBLIC.V_CALCULATED_STATEMENT
      WHERE period = '${targetPeriod}'
        AND (dim_primary = '${targetEntity}' OR '${targetEntity}' = 'ALL')
        AND (dim_secondary = '${targetBrand}' OR '${targetBrand}' = 'ALL')
      GROUP BY account_code
    `);

    const inputs = new Map<string, number>(
      slice.map((r: any) => [r.ACCOUNT_CODE ?? r.account_code, r.AMOUNT ?? r.amount ?? 0])
    );

    // Compute BEFORE values (current formulas)
    const before = evaluateAll(baseFormulas, inputs);

    // Apply proposed formula override
    const proposedFormulas = baseFormulas
      .filter(f => f.accountCode !== proposedFormula.accountCode)
      .concat([{ ...proposedFormula, isActive: true }]);

    const after = evaluateAll(proposedFormulas, inputs);

    // Build delta: only accounts that changed
    const deltas: Array<{ accountCode: string; before: number; after: number; delta: number; pct: number }> = [];
    for (const [code, afterVal] of after.entries()) {
      const beforeVal = before.get(code) ?? 0;
      const delta = afterVal - beforeVal;
      if (Math.abs(delta) > 0.01) {
        const pct = beforeVal !== 0 ? Math.round(delta / Math.abs(beforeVal) * 1000) / 10 : 0;
        deltas.push({ accountCode: code, before: beforeVal, after: afterVal, delta, pct });
      }
    }

    return NextResponse.json({
      status: "ok",
      data: {
        period: targetPeriod,
        entity: targetEntity,
        brand: targetBrand,
        deltas: deltas.slice(0, 50),  // cap at 50 rows for preview
        inputsUsed: inputs.size,
        formulaCount: proposedFormulas.length,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const POST = withLineage(POST_impl);
