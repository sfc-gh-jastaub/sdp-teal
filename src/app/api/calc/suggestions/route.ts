import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { CONFIG } from "@/lib/industry-config-data";
import { DB, filterWhere, loadModel, rawFilters, valuesByVersion } from "@/lib/calc-studio-data";
import { dependsOn, formatValue, isRatioExpr, operands, parseExpression, usersOf } from "@/lib/calc-studio-engine";
import { REVENUE_LABEL } from "@/lib/planning-constants";
import { withLineage } from "@/lib/lineage";
const FCL = CONFIG.versions.find(v => v.type === "FORECAST")?.label ?? "Forecast";
const CY = CONFIG.fiscalYear.currentYear;

type Finding = { id: string; severity: "error" | "warn" | "info"; category: string; account: string; title: string; detail: string; intent: "review" | "redefine" | "add"; prompt: string };

// GET /api/calc/suggestions — deterministic model-integrity findings; each one carries a ready NL prompt
async function GET_impl(req: NextRequest) {
  try {
    const f = rawFilters(req.nextUrl.searchParams);
    const m = await loadModel(filterWhere({ ...f, period: "" }));
    const vals = valuesByVersion(m.defs, m.leaf);
    const name = (c: string) => m.accounts[c]?.name || c;
    const out: Finding[] = [];
    const VN: Record<number, string> = Object.fromEntries(CONFIG.versions.filter(v => v.id <= 3).map(v => [v.id, v.label]));

    // 1. Balance sheet must balance
    if (m.defs["bs-assets"] && m.defs["bs-liab-eq"]) for (const v of [1, 2, 3]) {
      const a = vals[v]["bs-assets"] || 0, l = vals[v]["bs-liab-eq"] || 0;
      if (a && Math.abs(a - l) > Math.abs(a) * 0.005) out.push({ id: `bal-${v}`, severity: "error", category: "Integrity", account: "bs-assets",
        title: `Balance sheet out of balance — ${VN[v]}`, detail: `Total Assets ${formatValue(a, false)} vs Liabilities & Equity ${formatValue(l, false)} (gap ${formatValue(a - l, false)}).`,
        intent: "review", prompt: `Explain why Total Assets and Total Liabilities & Equity differ by ${formatValue(a - l, false)} in ${VN[v]} and which lines drive the gap.` });
    }
    // 2. Cross-statement ties (cash-flow add-backs must equal the P&L)
    for (const [cf, is] of [["cf-ni", "ni"], ["cf-da", "da"]]) {
      const a = vals[1][cf], b = vals[1][is];
      if (a !== undefined && b !== undefined && b && Math.abs(a - b) > Math.abs(b) * 0.005) out.push({ id: `tie-${cf}`, severity: "warn", category: "Integrity", account: cf,
        title: `${name(cf)} does not tie to ${name(is)}`, detail: `Actuals: ${formatValue(a, false)} on the cash flow vs ${formatValue(b, false)} on the P&L.`,
        intent: "redefine", prompt: `Make ${name(cf)} (${cf}) equal to ${name(is)} (${is}) from the income statement instead of a separately planned input.` });
    }
    // 3. Referenced inputs without any data
    const referenced = new Set(Object.values(m.defs).flatMap(e => operands(parseExpression(e))));
    for (const c of referenced) if (!m.defs[c] && !m.counts[c]) {
      const user = usersOf(c, m.defs)[0]?.code || c;
      out.push({ id: `nodata-${c}`, severity: "warn", category: "Coverage", account: c, title: `${name(c)} has no plan data`,
        detail: `Referenced by ${name(user)} but evaluates to 0 in every version.`, intent: "review",
        prompt: `${name(c)} (${c}) has no data. Should it stay in the ${name(user)} formula, and how should it be planned (driver, % of another line, or ML forecast)?` });
    }
    // 4. Stored dependency metadata must match the formula
    const stored = await executeQuery<any>(`SELECT account_code, depends_on FROM ${DB}.DIM_CALC_DEFINITION WHERE is_active = TRUE`);
    for (const r of stored) {
      const want = dependsOn(r.EXPRESSION || m.defs[r.ACCOUNT_CODE] || "").sort().join(",");
      const have = ((typeof r.DEPENDS_ON === "string" ? JSON.parse(r.DEPENDS_ON || "[]") : r.DEPENDS_ON) || []).slice().sort().join(",");
      if (want !== have) out.push({ id: `deps-${r.ACCOUNT_CODE}`, severity: "error", category: "Integrity", account: r.ACCOUNT_CODE,
        title: `Lineage metadata out of sync — ${name(r.ACCOUNT_CODE)}`, detail: `Formula uses [${want}] but stored dependencies are [${have || "none"}]. Re-apply the formula to repair.`,
        intent: "redefine", prompt: `Keep the ${name(r.ACCOUNT_CODE)} formula as it is (${m.defs[r.ACCOUNT_CODE]}) and re-apply it so lineage is repaired.` });
    }
    // 5. Unused leaf accounts in the chart of accounts
    for (const a of Object.values(m.accounts)) if (a.isLeaf && !referenced.has(a.code) && !m.defs[a.code] && m.counts[a.code]) {
      out.push({ id: `orphan-${a.code}`, severity: "info", category: "Structure", account: a.code, title: `${a.name} is not rolled up`,
        detail: `Has ${m.counts[a.code]} plan rows but no formula uses it — its value never reaches a subtotal.`, intent: "redefine",
        prompt: `Roll ${a.name} (${a.code}) into the appropriate subtotal.` });
    }
    // 6. Key subtotals without a margin KPI
    const ratioOf = new Set(Object.entries(m.defs).filter(([, e]) => isRatioExpr(e)).map(([, e]) => operands(parseExpression(e))[0]));
    for (const c of ["cogs", "opex-excl", "ebt"]) if (m.defs[c] && !ratioOf.has(c)) out.push({ id: `kpi-${c}`, severity: "info", category: "Structure", account: c,
      title: `Add ${name(c)} % of ${REVENUE_LABEL}`, detail: `${name(c)} has no ratio KPI — common in EPM reporting packs.`, intent: "add",
      prompt: `Add a new KPI "${name(c)} % of ${REVENUE_LABEL}" = ${c} / rev * 100.` });
    // 7. Biggest forecast-vs-budget movers among inputs (insight prompts)
    const movers = Object.keys(m.leaf[3] || {}).filter(c => !m.defs[c] && m.accounts[c]?.type === "IS")
      .map(c => ({ c, d: (m.leaf[3][c] || 0) - (m.leaf[2]?.[c] || 0) })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 2);
    for (const { c, d } of movers) out.push({ id: `mover-${c}`, severity: "info", category: "Insight", account: c,
      title: `${name(c)} moved ${formatValue(d, false)} vs Budget`, detail: `Largest ${FCL} vs Budget movement among P&L inputs.`, intent: "review",
      prompt: `Explain the ${formatValue(d, false)} movement in ${name(c)} between Budget and ${FCL} and its impact through to EBITDA and Net Income.` });

    const rank = { error: 0, warn: 1, info: 2 };
    out.sort((a, b) => rank[a.severity] - rank[b.severity]);
    return NextResponse.json({ status: "ok", findings: out });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const GET = withLineage(GET_impl);
