import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
// POST /api/coa/ai-suggest-formulas
// Calls Cortex COMPLETE to suggest FORMULA expressions for accounts without formulas.
// Writes AI_SUGGESTED rows to DIM_ACCOUNT_FORMULA.

async function POST_impl(request: Request) {
  try {
    const { accountCodes } = await request.json() as { accountCodes?: string[] };

    // Load accounts that need formulas suggested (INPUT accounts that should be derived)
    const candidateQuery = accountCodes && accountCodes.length > 0
      ? `AND a.account_code IN (${accountCodes.map(c => `'${c}'`).join(",")})`
      : `AND a.is_leaf = FALSE`;

    const candidates = await executeQuery<any>(`
      SELECT a.account_code, a.account_name, a.account_type, a.statement_section,
             a.is_leaf, a.parent_account_code
      FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT a
      LEFT JOIN SDP_INSUREME.PUBLIC.DIM_ACCOUNT_FORMULA f
        ON a.account_code = f.account_code AND f.is_active = TRUE AND f.calc_type != 'INPUT'
      WHERE f.formula_id IS NULL
        AND a.is_active = TRUE
        AND a.account_type NOT IN ('STAT')
        ${candidateQuery}
      LIMIT 20
    `);

    if (candidates.length === 0) {
      return NextResponse.json({
        status: "ok",
        data: { suggestions: [], count: 0, message: "All accounts already have formulas." }
      });
    }

    // Load existing formulas as context
    const existingFormulas = await executeQuery<any>(`
      SELECT f.account_code, a.account_name, f.calc_type, f.expression
      FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT_FORMULA f
      JOIN SDP_INSUREME.PUBLIC.DIM_ACCOUNT a ON f.account_code = a.account_code
      WHERE f.is_active = TRUE LIMIT 30
    `);

    const prompt = `You are an expert FP&A accountant and financial model designer.

You are working with a company finance model (Prudential, ~USD 20B revenue, 6 business units, 6 legal entities).

EXISTING FORMULAS (for context):
${existingFormulas.map((f: any) => `${f.ACCOUNT_CODE ?? f.account_code}: ${f.ACCOUNT_NAME ?? f.account_name} → ${f.CALC_TYPE ?? f.calc_type}${f.EXPRESSION ? ` = ${f.EXPRESSION}` : ''}`).join('\n')}

STAT DRIVER ACCOUNTS AVAILABLE:
[STAT-001]=Units Sold, [STAT-002]=ASP (price/case), [STAT-003]=Deductions%, 
[STAT-004]=DSO, [STAT-005]=DIO, [STAT-006]=DPO, [STAT-007]=CapEx Intensity%, 
[STAT-008]=Tax Rate, [STAT-009]=Depreciation Rate, [STAT-010]=Interest Rate

ACCOUNTS NEEDING FORMULAS:
${candidates.map((c: any) => `${c.ACCOUNT_CODE ?? c.account_code}: ${c.ACCOUNT_NAME ?? c.account_name} (${c.ACCOUNT_TYPE ?? c.account_type}/${c.STATEMENT_SECTION ?? c.statement_section})`).join('\n')}

For each account, suggest:
1. calc_type: INPUT | AGG | FORMULA | TIME
2. expression: use [account_code] syntax for references
3. confidence: 0.0-1.0
4. reasoning: brief explanation

Respond as a JSON array ONLY (no markdown):
[{"account_code":"...","calc_type":"...","expression":"...","confidence":0.9,"reasoning":"..."}]`;

    const aiResult = await executeQuery<any>(`
      SELECT SNOWFLAKE.CORTEX.COMPLETE('mistral-large', '${prompt.replace(/'/g, "''")}') AS suggestions
    `);

    const rawText = aiResult[0]?.SUGGESTIONS ?? aiResult[0]?.suggestions ?? "[]";
    let suggestions: any[] = [];

    try {
      const jsonMatch = rawText.match(/\[[\s\S]*\]/);
      if (jsonMatch) suggestions = JSON.parse(jsonMatch[0]);
    } catch {
      return NextResponse.json({
        status: "error",
        message: `AI response could not be parsed: ${rawText.slice(0, 200)}`
      }, { status: 500 });
    }

    // Write AI_SUGGESTED rows
    let written = 0;
    for (const s of suggestions) {
      if (!s.account_code || !s.calc_type) continue;
      try {
        await executeQuery(`
          INSERT INTO SDP_INSUREME.PUBLIC.DIM_ACCOUNT_FORMULA
            (formula_id, account_code, calc_type, expression, sort_priority,
             formula_source, ai_confidence, notes, is_active)
          VALUES (
            'AI-${s.account_code}-${Date.now()}',
            '${s.account_code}',
            '${s.calc_type}',
            ${s.expression ? `'${String(s.expression).replace(/'/g, "''")}'` : "NULL"},
            0,
            'AI_SUGGESTED',
            ${s.confidence ?? 0.7},
            '${(s.reasoning ?? "").replace(/'/g, "''")}',
            TRUE
          )
        `);
        written++;
      } catch {
        // Skip if account doesn't exist
      }
    }

    return NextResponse.json({
      status: "ok",
      data: {
        suggestions,
        count: written,
        rawText: rawText.slice(0, 500),
      },
    });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const POST = withLineage(POST_impl);
