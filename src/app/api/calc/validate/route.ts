import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
// POST /api/calc/validate — Validate a proposed calc change
async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const accountCode = String(body.accountCode || "");
    const newExpression = String(body.newExpression || "");
    const newDependencies = Array.isArray(body.newDependencies) ? body.newDependencies.map(String) : [];
    const newLeafAccounts = Array.isArray(body.newLeafAccounts) ? body.newLeafAccounts : [];
    // Build set of proposed new account codes (will be created on apply)
    const proposedNewCodes = new Set(newLeafAccounts.map((a: any) => String(a?.account_code || "")));

    if (!accountCode || !newExpression) {
      return NextResponse.json({ status: "error", message: "accountCode and newExpression are required" }, { status: 400 });
    }

    const errors: string[] = [];
    const warnings: string[] = [];

    // 1. Validate all referenced account codes exist
    const allAccounts = await executeQuery<any>(
      `SELECT account_code FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT WHERE is_active = TRUE`
    );
    const validCodes = new Set(allAccounts.map((a: any) => a.ACCOUNT_CODE));

    for (const dep of (newDependencies || [])) {
      if (!validCodes.has(dep) && !proposedNewCodes.has(dep)) {
        errors.push(`Dependency '${dep}' is not a valid account code`);
      }
    }

    // 2. Check for circular dependencies
    const allCalcs = await executeQuery<any>(
      `SELECT account_code, depends_on FROM SDP_INSUREME.PUBLIC.DIM_CALC_DEFINITION WHERE is_active = TRUE`
    );
    const depGraph: Record<string, string[]> = {};
    for (const c of allCalcs) {
      depGraph[c.ACCOUNT_CODE] = Array.isArray(c.DEPENDS_ON) ? c.DEPENDS_ON : [];
    }
    // Temporarily add the proposed change
    depGraph[accountCode] = newDependencies || [];

    const visited = new Set<string>();
    const stack = new Set<string>();
    function hasCycle(node: string): boolean {
      if (stack.has(node)) return true;
      if (visited.has(node)) return false;
      visited.add(node);
      stack.add(node);
      for (const dep of (depGraph[node] || [])) {
        if (hasCycle(dep)) return true;
      }
      stack.delete(node);
      return false;
    }
    if (hasCycle(accountCode)) {
      errors.push(`Circular dependency detected: ${accountCode} would depend on itself (directly or transitively)`);
    }

    // 3. Count downstream dependents
    let downstreamCount = 0;
    for (const c of allCalcs) {
      const deps: string[] = Array.isArray(c.DEPENDS_ON) ? c.DEPENDS_ON : [];
      if (deps.includes(accountCode) && c.ACCOUNT_CODE !== accountCode) {
        downstreamCount++;
      }
    }

    // 4. Check expression syntax (basic validation)
    const exprTokens = newExpression.match(/\d{4}/g) || [];
    for (const token of exprTokens) {
      if (!validCodes.has(token) && !proposedNewCodes.has(token) && !["SUM("].some(fn => newExpression.includes(fn + token))) {
        if (token.length === 4 && /^\d+$/.test(token)) {
          warnings.push(`Token '${token}' in expression may reference a non-existent account code`);
        }
      }
    }

    // 5. Check BS balance invariant (if applicable)
    const acctInfo = await executeQuery<any>(
      `SELECT account_type, statement_section FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT WHERE account_code = '${accountCode.replace(/'/g, "''")}'`
    );
    const invariants: Record<string, boolean> = {};
    if (acctInfo[0]?.ACCOUNT_TYPE === "BS") {
      invariants["bs_balance"] = true; // Will be validated on apply via scratch clone
      warnings.push("BS change: Total Assets = Total L&E invariant will be validated on apply");
    }
    if (acctInfo[0]?.ACCOUNT_TYPE === "IS") {
      invariants["is_ties"] = true;
    }

    const valid = errors.length === 0;
    return NextResponse.json({
      status: "ok",
      valid,
      errors,
      warnings,
      invariants,
      downstreamCount,
    });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const POST = withLineage(POST_impl);
