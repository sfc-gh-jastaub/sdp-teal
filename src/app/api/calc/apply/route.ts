import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { randomUUID } from "crypto";
import { DB, esc, filterWhere, loadModel, valuesByVersion } from "@/lib/calc-studio-data";
import { dependsOn, validateExpression } from "@/lib/calc-studio-engine";

import { withLineage } from "@/lib/lineage";
// POST /api/calc/apply — persist a calc change. Validation is re-run server-side (never trusted from the
// client) and DEPENDS_ON is derived from the expression so lineage can't drift from the formula.
async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const accountCode = String(body.accountCode || "").trim();
    const newExpression = String(body.newExpression || "").trim();
    const rationale = String(body.rationale || "").slice(0, 4000);
    const nlPrompt = String(body.nlPrompt || "").slice(0, 4000);
    const newAccounts: any[] = (Array.isArray(body.newAccounts) ? body.newAccounts : Array.isArray(body.newLeafAccounts) ? body.newLeafAccounts : [])
      .filter((a: any) => a?.account_code && /^[a-z0-9][a-z0-9-]*$/i.test(a.account_code));
    if (!accountCode || !newExpression || !/^[a-z0-9][a-z0-9-]*$/i.test(accountCode)) {
      return NextResponse.json({ status: "error", message: "accountCode and newExpression are required" }, { status: 400 });
    }

    const m = await loadModel(filterWhere({}));
    const accounts = { ...m.accounts };
    for (const a of newAccounts) if (!accounts[a.account_code]) accounts[a.account_code] = { code: a.account_code, name: a.account_name || a.account_code, type: accounts[accountCode]?.type };
    const checks = validateExpression(accountCode, newExpression, m.defs, accounts, newAccounts.map(a => a.account_code), valuesByVersion(m.defs, m.leaf)[1]);
    const failed = checks.filter(c => c.status === "fail");
    if (failed.length) return NextResponse.json({ status: "error", message: `Validation failed: ${failed.map(f => f.detail).join("; ")}`, checks }, { status: 422 });

    const deps = dependsOn(newExpression);
    const currentDef = m.defMeta[accountCode];
    const beforeExpr = currentDef?.expression || null;
    const beforeVersion = currentDef?.version || 0;
    const newVersion = beforeVersion + 1;
    const calcId = currentDef?.calcId || `CALC-${accountCode}`;
    const changeId = randomUUID();
    const parentType = m.accounts[accountCode]?.type || m.accounts[deps[0]]?.type || "IS";

    // 1. New accounts (inputs and/or the new calculated target)
    for (const a of newAccounts) {
      const isCalc = a.kind === "calc" || a.account_code === accountCode;
      await executeQuery(
        `INSERT INTO ${DB}.DIM_ACCOUNT (account_code, account_name, account_type, statement_section, is_leaf, sign_convention, sort_order, breakback_enabled, is_active)
         SELECT '${esc(a.account_code)}', '${esc(a.account_name || a.account_code)}', '${esc(parentType)}', '${esc(a.statement_section || "Custom")}', ${isCalc ? "FALSE" : "TRUE"},
                '${isCalc ? "credit" : "debit"}', ${Number.isFinite(Number(m.accounts[deps[0]]?.sort)) ? Number(m.accounts[deps[0]]?.sort) : 99}, FALSE, TRUE
         WHERE NOT EXISTS (SELECT 1 FROM ${DB}.DIM_ACCOUNT WHERE account_code = '${esc(a.account_code)}')`
      );
    }

    // 2. Upsert DIM_CALC_DEFINITION
    const depsJson = esc(JSON.stringify(deps));
    if (currentDef) {
      await executeQuery(
        `UPDATE ${DB}.DIM_CALC_DEFINITION
         SET expression = '${esc(newExpression)}', depends_on = PARSE_JSON('${depsJson}'), calc_version = ${newVersion},
             rationale = '${esc(rationale)}', updated_by = CURRENT_USER(), updated_at = CURRENT_TIMESTAMP()
         WHERE calc_id = '${esc(calcId)}'`
      );
    } else {
      const section = m.accounts[accountCode]?.type || parentType;
      await executeQuery(
        `INSERT INTO ${DB}.DIM_CALC_DEFINITION (calc_id, account_code, expression, depends_on, statement_section, calc_version, rationale, is_active, sort_order, updated_by, updated_at)
         SELECT '${esc(calcId)}', '${esc(accountCode)}', '${esc(newExpression)}', PARSE_JSON('${depsJson}'), '${esc(section)}', ${newVersion}, '${esc(rationale)}', TRUE,
                ${Number.isFinite(Number(m.accounts[deps[0]]?.sort)) ? Number(m.accounts[deps[0]]?.sort) * 10 + 5 : 999}, CURRENT_USER(), CURRENT_TIMESTAMP()`
      );
    }

    // 3. Audit trail: NL request, before/after and the deterministic validation evidence
    const evidence = esc(JSON.stringify({ checks, proof: body.proof ?? null, factCheck: body.factCheck ?? null }));
    await executeQuery(
      `INSERT INTO ${DB}.CALC_CHANGE_LOG (change_id, calc_id, account_code, nl_prompt, before_expression, after_expression, before_version, after_version, validation_result, applied_by, applied_at)
       SELECT '${changeId}', '${esc(calcId)}', '${esc(accountCode)}', '${esc(nlPrompt)}', ${beforeExpr ? `'${esc(beforeExpr)}'` : "NULL"}, '${esc(newExpression)}',
              ${beforeVersion}, ${newVersion}, PARSE_JSON('${evidence}'), CURRENT_USER(), CURRENT_TIMESTAMP()`
    );

    return NextResponse.json({ status: "ok", changeId, calcId, accountCode, beforeVersion, afterVersion: newVersion, beforeExpression: beforeExpr, afterExpression: newExpression, dependsOn: deps });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const POST = withLineage(POST_impl);
