import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { aggregation, filterWhere, loadModel, PLAN_TABLE, valuesByVersion } from "@/lib/calc-studio-data";
import { downstreamClosure, isRatioExpr, lineageSql, validateExpression, type Check } from "@/lib/calc-studio-engine";

import { withLineage } from "@/lib/lineage";
// POST /api/calc/backtest — deterministic proof of a candidate formula BEFORE it is applied:
// validation checks, before/after on Actuals, Budget and Forecast for every affected line,
// and an independent recomputation of the candidate in Snowflake SQL.
async function POST_impl(req: NextRequest) {
  try {
    const { target, expression, newAccounts = [], filters = {} } = await req.json();
    if (!target || !expression) return NextResponse.json({ status: "error", message: "target and expression are required" }, { status: 400 });
    // Full-year comparison across versions: versions cover different fiscal years, so drop the period filter
    const where = filterWhere({ ...filters, period: "" });
    const m = await loadModel(where);
    const newCodes: string[] = (newAccounts as any[]).map(a => String(a?.account_code || "")).filter(Boolean);
    const accounts = { ...m.accounts };
    for (const a of newAccounts as any[]) if (a?.account_code && !accounts[a.account_code]) {
      accounts[a.account_code] = { code: a.account_code, name: a.account_name || a.account_code, type: accounts[target]?.type, section: a.statement_section, isLeaf: a.kind !== "calc", sign: a.sign };
    }
    const isNewTarget = !m.defs[target] && !m.accounts[target];

    const checks: Check[] = validateExpression(target, expression, m.defs, accounts, newCodes, valuesByVersion(m.defs, m.leaf)[1]);
    const emptyLeaves = newCodes.filter(c => c !== target);
    if (emptyLeaves.length) checks.push({ id: "data", label: "Data coverage", status: "warn", detail: `New input line(s) ${emptyLeaves.join(", ")} have no plan data yet — they evaluate to 0 until planned` });
    else checks.push({ id: "data", label: "Data coverage", status: "pass", detail: "All operands are backed by plan / actuals data" });

    const after: Record<string, string> = { ...m.defs, [String(target)]: String(expression) };
    const before = valuesByVersion(m.defs, m.leaf);
    const afterV = valuesByVersion(after, m.leaf);
    const affected = [target, ...downstreamClosure(target, after)]
      .sort((a, b) => (accounts[a]?.sort ?? 9999) - (accounts[b]?.sort ?? 9999));
    const rows = affected.map(c => ({
      code: c, name: accounts[c]?.name || c, ratio: isRatioExpr(after[c]),
      before: [1, 2, 3].map(v => (isNewTarget && c === target) ? null : before[v]?.[c] ?? 0),
      after: [1, 2, 3].map(v => afterV[v]?.[c] ?? 0),
    }));

    // Independent proof: the candidate recomputed straight from FACT_PLAN_ENTRY in Snowflake
    let proof: any = null;
    const sql = lineageSql(target, after, PLAN_TABLE, where, aggregation(m.accounts));
    if (sql && !checks.some(c => c.status === "fail")) {
      const res: Record<number, number> = {};
      for (const r of await executeQuery<any>(sql)) res[Number(r.VERSION_ID)] = Number(r.VALUE) || 0;
      const ok = [1, 2, 3].every(v => Math.abs((res[v] ?? 0) - (afterV[v]?.[target] ?? 0)) <= Math.max(1, Math.abs(afterV[v]?.[target] ?? 0) * 1e-9));
      proof = { sql, values: [1, 2, 3].map(v => res[v] ?? 0), ok };
      checks.push({ id: "proof", label: "Independent SQL proof", status: ok ? "pass" : "fail", detail: ok ? "Snowflake SQL recomputation matches the engine on all 3 versions" : "SQL recomputation differs from the engine" });
    }

    const valid = !checks.some(c => c.status === "fail");
    return NextResponse.json({ status: "ok", valid, checks, rows, proof, downstreamCount: affected.length - 1 });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const POST = withLineage(POST_impl);
