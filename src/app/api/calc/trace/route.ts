import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { aggregation, filterWhere, loadModel, PLAN_TABLE, valuesByVersion } from "@/lib/calc-studio-data";
import { lineageSql, parseExpression } from "@/lib/calc-studio-engine";

import { withLineage } from "@/lib/lineage";
// POST /api/calc/trace — recompute one account directly in Snowflake SQL and reconcile with the engine
async function POST_impl(req: NextRequest) {
  try {
    const { code, filters = {} } = await req.json();
    if (!code) return NextResponse.json({ status: "error", message: "code is required" }, { status: 400 });
    const where = filterWhere(filters);
    const m = await loadModel(where);
    const engine = valuesByVersion(m.defs, m.leaf);
    const p = parseExpression(m.defs[code]);
    const sql = lineageSql(code, m.defs, PLAN_TABLE, where, aggregation(m.accounts));

    const sqlValues: Record<number, number> = {};
    if (sql) for (const r of await executeQuery<any>(sql)) sqlValues[Number(r.VERSION_ID)] = Number(r.VALUE) || 0;

    const recon = [1, 2, 3].map(v => {
      const e = engine[v]?.[code] ?? 0, s = sqlValues[v] ?? 0;
      return { version: v, engine: e, sql: s, ok: Math.abs(e - s) <= Math.max(1, Math.abs(e) * 1e-9) };
    });
    const terms = p.kind === "sum"
      ? p.terms.map(t => ({ code: t.code, coef: t.coef, values: [1, 2, 3].map(v => engine[v]?.[t.code] ?? 0) }))
      : p.kind === "ratio"
        ? [{ code: p.num, coef: 1, role: "numerator", values: [1, 2, 3].map(v => engine[v]?.[p.num] ?? 0) },
           { code: p.den, coef: 1, role: "denominator", values: [1, 2, 3].map(v => engine[v]?.[p.den] ?? 0) }]
        : [];
    return NextResponse.json({ status: "ok", code, kind: p.kind, sql, recon, terms, scale: p.kind === "ratio" ? p.scale : 1, rows: m.counts[code] || 0 });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const POST = withLineage(POST_impl);
