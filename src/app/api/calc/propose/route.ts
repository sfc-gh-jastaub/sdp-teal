import { NextRequest, NextResponse } from "next/server";
import { aiComplete, extractJson, filterWhere, loadModel, valuesByVersion } from "@/lib/calc-studio-data";
import { CONFIG } from "@/lib/industry-config-data";
import { CURRENCY_CODE } from "@/lib/planning-constants";
import { describe, isRatioExpr, rollupPath, usersOf } from "@/lib/calc-studio-engine";

import { withLineage } from "@/lib/lineage";
// POST /api/calc/propose — natural-language Review / Redefine / Add.
// The LLM only PROPOSES (a narrative or a formula). Every number it may cite comes from a fact table
// computed deterministically in Snowflake, and every number in its answer is fact-checked against it.
type Intent = "review" | "redefine" | "add";

async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const prompt = String(body.prompt || "").slice(0, 4000);
    const accountCode = String(body.accountCode || "");
    const intent: Intent = ["review", "redefine", "add"].includes(body.intent) ? body.intent : "redefine";
    const history = (Array.isArray(body.history) ? body.history : []).slice(-6)
      .filter((h: any) => h && (h.role === "user" || h.role === "assistant"))
      .map((h: any) => ({ role: h.role, content: String(h.content || "").slice(0, 4000) }));
    if (!prompt) return NextResponse.json({ status: "error", message: "prompt is required" }, { status: 400 });

    const m = await loadModel(filterWhere({ ...(body.filters || {}), period: "" }));
    const vals = valuesByVersion(m.defs, m.leaf);
    const name = (c: string) => m.accounts[c]?.name || c;
    const order = Object.fromEntries(Object.values(m.accounts).map(a => [a.code, a.sort ?? 9999]));
    const codes = [...new Set([...Object.keys(m.accounts), ...Object.keys(m.defs)])].sort((a, b) => (order[a] ?? 9999) - (order[b] ?? 9999));

    // ---- Deterministic fact table (USD millions / %) ----
    const facts: { value: number; pct: boolean }[] = [];
    const M = (v: number) => (v / 1e6).toFixed(1);
    const lines = codes.filter(c => vals[1][c] !== undefined || vals[3][c] !== undefined).map(c => {
      const r = isRatioExpr(m.defs[c]);
      const [a, b, f] = [vals[1][c] || 0, vals[2][c] || 0, vals[3][c] || 0];
      if (r) {
        facts.push(...[a, b, f, f - b, f - a].map(value => ({ value, pct: true })));
        return `${c} | ${name(c)} | ${m.defs[c]} | ${a.toFixed(1)}% | ${b.toFixed(1)}% | ${f.toFixed(1)}% | ${(f - b).toFixed(1)}pp | ${(f - a).toFixed(1)}pp`;
      }
      facts.push(...[a, b, f, f - b, f - a, b - a].map(value => ({ value, pct: false })));
      for (const [x, y] of [[f, b], [f, a], [b, a]]) if (y) facts.push({ value: ((x - y) / Math.abs(y)) * 100, pct: true });
      return `${c} | ${name(c)} | ${m.defs[c] || "INPUT"} | ${M(a)} | ${M(b)} | ${M(f)} | ${M(f - b)} | ${M(f - a)}`;
    });

    const target = accountCode && (m.accounts[accountCode] || m.defs[accountCode]) ? accountCode : "";
    const ctx = target ? [
      `FOCUS ACCOUNT: ${target} — ${name(target)}`,
      `Formula: ${m.defs[target] || "INPUT (leaf)"} — ${describe(target, m.defs[target], Object.fromEntries(codes.map(c => [c, name(c)])))}`,
      `Rolls up into: ${rollupPath(target, m.defs, order).map(name).join(" → ") || "(top of statement)"}`,
      `Used by ratios: ${usersOf(target, m.defs).filter(u => u.ratio).map(u => name(u.code)).join(", ") || "none"}`,
    ].join("\n") : "FOCUS ACCOUNT: none selected";

    const VN: Record<number, string> = Object.fromEntries(CONFIG.versions.filter(v => v.id <= 3).map(v => [v.id, v.label]));
    const common = `You are the Calc Studio agent of an EPM planning platform running on Snowflake for ${CONFIG.company.full}.
You help finance users review and change calculation logic in plain business language — they never need to learn a formula language.
SIGN CONVENTION: revenues stored POSITIVE, sales deductions (rev-ded) NEGATIVE, costs/expenses (COGS, OpEx, D&A, tax, interest expense) POSITIVE.
EXPRESSION SYNTAX: SUM(a, b, -c) adds a and b and subtracts c; weights allowed as SUM(a, -0.5*b); ratio KPIs use "a / b * 100". Use account codes only.

FACTS (deterministic, computed in Snowflake; amounts in ${CURRENCY_CODE} millions; A=${VN[1]}, B=${VN[2]}, F=${VN[3]}):
code | name | formula | A | B | F | F-B | F-A
${lines.join("\n")}

${ctx}

GROUNDING RULES (strict):
- Only cite numbers that appear in FACTS or are simple, shown arithmetic on them. Never invent figures, rates or benchmarks.
- When citing amounts use the format "USD 1,234.5M" or "USD 1.23B"; percentages as "31.3%".
- Only reference account codes from FACTS, unless you are explicitly creating new accounts.`;

    const system = intent === "review"
      ? `${common}

TASK: answer the user's question as an experienced FP&A controller: a concise narrative (markdown, short paragraphs or bullets) explaining the logic and the numbers, drivers of variance and the path to EBITDA / Net Income where relevant.
Respond with ONLY JSON: {"answer": "<markdown>", "cited_accounts": ["<code>", ...], "follow_ups": ["<next question or change request>", "...", "..."]}`
      : `${common}

TASK: ${intent === "add" ? "ADD a new calculated line (or KPI) to the model" : "REDEFINE the calculation logic"} as requested.
RULES:
1. Keep operands on the same statement as the target unless explicitly asked.
2. A new cost line is a NEW positive input: subtract it with "-code". New codes follow the kebab-case pattern of their section (e.g. "cogs-warranty").
3. Every code you reference that is not in FACTS must be listed in new_accounts (kind "leaf" for new inputs; kind "calc" for the new target when adding).
4. For ADD, account_code is the NEW code and must also be in new_accounts with kind "calc".
5. plain_english explains the resulting formula to a CFO in one sentence; narrative explains business impact citing FACTS (3-5 sentences); risks lists downstream/reporting implications (e.g. covenant EBITDA, margin KPIs, comparability with prior year).
Respond with ONLY JSON:
{"account_code": "<code>", "account_name": "<name>", "statement_section": "<section>", "new_expression": "<formula>", "plain_english": "<sentence>", "rationale": "<why>", "narrative": "<impact narrative>", "risks": ["..."], "new_accounts": [{"account_code": "...", "account_name": "...", "statement_section": "...", "kind": "leaf|calc"}], "follow_ups": ["...", "..."]}`;

    const text = await aiComplete(system, [...history, { role: "user", content: prompt }], intent === "review" ? 1800 : 2200);
    const out = extractJson(text);
    if (!out) return NextResponse.json({ status: "error", message: "The AI response could not be parsed — please rephrase.", raw: text.slice(0, 500) }, { status: 502 });

    if (intent !== "review") {
      out.new_accounts = (Array.isArray(out.new_accounts) ? out.new_accounts : []).filter((a: any) => a?.account_code && !m.accounts[a.account_code]);
      out.account_code = String(out.account_code || target || "");
      out.current_expression = m.defs[out.account_code] || null;
      out.current_plain_english = m.defs[out.account_code] ? describe(out.account_code, m.defs[out.account_code], Object.fromEntries(codes.map(c => [c, name(c)]))) : null;
      out.new_plain_english_engine = describe(out.account_code, out.new_expression, { ...Object.fromEntries(codes.map(c => [c, name(c)])), ...Object.fromEntries(out.new_accounts.map((a: any) => [a.account_code, a.account_name])) });
    }
    const narrative = intent === "review" ? String(out.answer || "") : `${out.narrative || ""} ${out.rationale || ""}`;
    return NextResponse.json({ status: "ok", intent, result: out, factCheck: factCheck(narrative, facts) });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

/** Every figure in the AI text is matched against the deterministic fact table. */
function factCheck(text: string, facts: { value: number; pct: boolean }[]) {
  const verified: string[] = [], unverified: string[] = [];
  const re = /(?:EUR\s*)?([-−+]?\d{1,3}(?:,\d{3})*(?:\.\d+)?|[-−+]?\d+(?:\.\d+)?)\s*(B|bn|M|m|K|%|pp)(?![a-z])/g;
  let mt: RegExpExecArray | null;
  const seen = new Set<string>();
  while ((mt = re.exec(text))) {
    const token = mt[0].trim();
    if (seen.has(token)) continue; seen.add(token);
    const numStr = mt[1].replace(/,/g, "").replace("−", "-");
    const n = parseFloat(numStr);
    const dec = (numStr.split(".")[1] || "").length;
    const unit = mt[2];
    const pct = unit === "%" || unit === "pp";
    const mult = unit === "B" || unit === "bn" ? 1e9 : unit === "M" || unit === "m" ? 1e6 : unit === "K" ? 1e3 : 1;
    const v = n * mult;
    const tol = 0.5 * Math.pow(10, -dec) * mult * 1.02 + (pct ? 0.051 : 0);
    const ok = facts.some(f => f.pct === pct && (Math.abs(Math.abs(f.value) - Math.abs(v)) <= tol));
    (ok ? verified : unverified).push(token);
  }
  return { verified, unverified, total: verified.length + unverified.length };
}

export const POST = withLineage(POST_impl);
