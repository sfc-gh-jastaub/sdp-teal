import { CONFIG as _CCY_CFG } from "./industry-config-data";
// Deterministic calculation engine shared by the API routes and the Calc Studio UI.
// Grammar (account codes are kebab-case slugs):
//   SUM(a, b, -c, 0.5*d)      signed / weighted sum
//   a + b - c                 same as SUM
//   a / b [* 100]             ratio KPI
//   LEAF | CALC               input account (value comes from the plan / GL)

export type Term = { code: string; coef: number };
export type Parsed =
  | { kind: "sum"; terms: Term[] }
  | { kind: "ratio"; num: string; den: string; scale: number }
  | { kind: "leaf" }
  | { kind: "invalid"; error: string };

export type DefMap = Record<string, string>; // accountCode -> expression

const CODE = /^[a-z0-9][a-z0-9-]*$/i;

function parseTerm(raw: string): Term | string {
  let s = raw.trim().replace(/\s+/g, "");
  if (!s) return "empty operand";
  let sign = 1;
  while (s.startsWith("-") || s.startsWith("+")) { if (s[0] === "-") sign = -sign; s = s.slice(1); }
  let coef = 1;
  const m = s.match(/^(\d+(?:\.\d+)?)\*(.+)$/) || s.match(/^(.+)\*(\d+(?:\.\d+)?)$/);
  if (m) {
    const [a, b] = [m[1], m[2]];
    if (/^\d/.test(a)) { coef = parseFloat(a); s = b; } else { coef = parseFloat(b); s = a; }
  }
  if (!CODE.test(s)) return `"${raw.trim()}" is not an account code`;
  return { code: s, coef: sign * coef };
}

export function parseExpression(expr: string | null | undefined): Parsed {
  const e = (expr || "").trim();
  if (!e || /^(LEAF|CALC)$/i.test(e)) return { kind: "leaf" };
  const ratio = e.match(/^\(?\s*([a-z0-9][a-z0-9-]*)\s*\/\s*([a-z0-9][a-z0-9-]*)\s*\)?\s*(?:\*\s*(\d+(?:\.\d+)?))?$/i);
  if (ratio) return { kind: "ratio", num: ratio[1], den: ratio[2], scale: ratio[3] ? parseFloat(ratio[3]) : 1 };
  const sum = e.match(/^SUM\s*\((.*)\)$/i);
  const parts = sum ? sum[1].split(",") : splitArithmetic(e);
  if (!parts) return { kind: "invalid", error: "Unsupported syntax — use SUM(a, -b) or a / b * 100" };
  const terms: Term[] = [];
  for (const p of parts) {
    const t = parseTerm(p);
    if (typeof t === "string") return { kind: "invalid", error: t };
    terms.push(t);
  }
  return terms.length ? { kind: "sum", terms } : { kind: "invalid", error: "No operands" };
}

// "a + b - c" -> ["a", "+b", "-c"]; codes contain hyphens, so operators need surrounding spaces
function splitArithmetic(e: string): string[] | null {
  if (/[()/]/.test(e)) return null;
  const tokens = e.split(/\s+([+-])\s+/);
  const out = [tokens[0]];
  for (let i = 1; i < tokens.length; i += 2) out.push(`${tokens[i]}${tokens[i + 1] ?? ""}`);
  return out;
}

export function operands(p: Parsed): string[] {
  if (p.kind === "sum") return [...new Set(p.terms.map(t => t.code))];
  if (p.kind === "ratio") return [p.num, p.den];
  return [];
}

/** DEPENDS_ON is always derived from the expression, never stored independently. */
export const dependsOn = (expr: string) => operands(parseExpression(expr));

export const isRatioExpr = (expr?: string) => parseExpression(expr).kind === "ratio";

export function evaluateAll(defs: DefMap, leaf: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  const parsed = Object.fromEntries(Object.entries(defs).map(([c, e]) => [c, parseExpression(e)]));
  const visiting = new Set<string>();
  const ev = (code: string): number => {
    if (out[code] !== undefined) return out[code];
    const p = parsed[code];
    if (!p || p.kind === "leaf" || p.kind === "invalid") return (out[code] = leaf[code] || 0);
    if (visiting.has(code)) return 0; // cycle guard — reported by validate()
    visiting.add(code);
    let v = 0;
    if (p.kind === "sum") v = p.terms.reduce((t, x) => t + x.coef * ev(x.code), 0);
    else { const d = ev(p.den); v = d ? (ev(p.num) / d) * p.scale : 0; }
    visiting.delete(code);
    return (out[code] = v);
  };
  for (const c of Object.keys(leaf)) ev(c);
  for (const c of Object.keys(defs)) ev(c);
  return out;
}

/** Flatten a sum-type account to signed leaf coefficients (null if a ratio is involved). */
export function expandToLeaves(code: string, defs: DefMap, seen = new Set<string>()): Record<string, number> | null {
  const p = parseExpression(defs[code]);
  if (p.kind === "leaf" || p.kind === "invalid") return { [code]: 1 };
  if (p.kind === "ratio" || seen.has(code)) return null;
  seen.add(code);
  const out: Record<string, number> = {};
  for (const t of p.terms) {
    const sub = expandToLeaves(t.code, defs, new Set(seen));
    if (!sub) return null;
    for (const [k, v] of Object.entries(sub)) out[k] = (out[k] || 0) + t.coef * v;
  }
  for (const k of Object.keys(out)) if (Math.abs(out[k]) < 1e-12) delete out[k];
  return out;
}

/** Accounts that directly reference `code`. */
export function usersOf(code: string, defs: DefMap): { code: string; ratio: boolean }[] {
  return Object.entries(defs)
    .filter(([c, e]) => c !== code && operands(parseExpression(e)).includes(code))
    .map(([c, e]) => ({ code: c, ratio: isRatioExpr(e) }));
}

/** All accounts transitively affected by a change to `code` (excluding itself). */
export function downstreamClosure(code: string, defs: DefMap): string[] {
  const out = new Set<string>();
  const walk = (c: string) => { for (const u of usersOf(c, defs)) if (!out.has(u.code)) { out.add(u.code); walk(u.code); } };
  walk(code);
  out.delete(code);
  return [...out];
}

/**
 * Roll-up path from `code` to the top of its statement: follow the first non-ratio
 * user (by sort order) at each step — Net Sales → Gross Profit → EBITDA → EBIT → EBT → Net Income.
 */
export function rollupPath(code: string, defs: DefMap, order: Record<string, number> = {}): string[] {
  const path: string[] = [];
  const seen = new Set([code]);
  let cur = code;
  for (;;) {
    const next = usersOf(cur, defs)
      .filter(u => !u.ratio && !seen.has(u.code))
      .sort((a, b) => (order[a.code] ?? 9999) - (order[b.code] ?? 9999))[0];
    if (!next) break;
    path.push(next.code); seen.add(next.code); cur = next.code;
  }
  return path;
}

export function wouldCycle(target: string, expr: string, defs: DefMap): string | null {
  const next = { ...defs, [target]: expr };
  const stack = new Set<string>();
  const done = new Set<string>();
  const dfs = (c: string, trail: string[]): string | null => {
    if (stack.has(c)) return [...trail, c].join(" → ");
    if (done.has(c)) return null;
    stack.add(c);
    for (const o of operands(parseExpression(next[c]))) { const r = dfs(o, [...trail, c]); if (r) return r; }
    stack.delete(c); done.add(c);
    return null;
  };
  return dfs(target, []);
}

export type AccountMeta = { code: string; name: string; section?: string; type?: string; isLeaf?: boolean; sign?: string; sort?: number };
export type Check = { id: string; label: string; status: "pass" | "warn" | "fail"; detail: string };

/** Deterministic validation — no LLM involved. */
export function validateExpression(
  target: string, expr: string, defs: DefMap, accounts: Record<string, AccountMeta>,
  newCodes: string[] = [], actuals: Record<string, number> = {},
): Check[] {
  const checks: Check[] = [];
  const p = parseExpression(expr);
  checks.push(p.kind === "invalid"
    ? { id: "syntax", label: "Syntax", status: "fail", detail: p.error }
    : { id: "syntax", label: "Syntax", status: "pass", detail: p.kind === "ratio" ? "Ratio KPI" : p.kind === "sum" ? `Signed sum of ${p.terms.length} operand(s)` : "Input account" });
  if (p.kind === "invalid") return checks;

  const ops = operands(p);
  const known = new Set([...Object.keys(accounts), ...newCodes]);
  const unknown = ops.filter(o => !known.has(o));
  checks.push(unknown.length
    ? { id: "accounts", label: "Accounts exist", status: "fail", detail: `Unknown account(s): ${unknown.join(", ")}` }
    : { id: "accounts", label: "Accounts exist", status: "pass", detail: `${ops.length} operand(s) found in the chart of accounts${newCodes.length ? ` (${newCodes.length} new)` : ""}` });

  const cyc = ops.includes(target) ? `${target} → ${target}` : wouldCycle(target, expr, defs);
  checks.push(cyc
    ? { id: "cycle", label: "No circular reference", status: "fail", detail: `Cycle: ${cyc}` }
    : { id: "cycle", label: "No circular reference", status: "pass", detail: "Dependency graph remains acyclic" });

  if (p.kind === "sum") {
    const ratios = p.terms.filter(t => isRatioExpr(defs[t.code]) || /-pct$/.test(t.code)).map(t => t.code);
    checks.push(ratios.length
      ? { id: "units", label: "Unit consistency", status: "fail", detail: `Cannot add % KPIs to currency amounts: ${ratios.join(", ")}` }
      : { id: "units", label: "Unit consistency", status: "pass", detail: "All operands are currency amounts" });

    const tgtSign = accounts[target]?.sign;
    const suspicious = p.terms.filter(t => {
      const a = accounts[t.code];
      return tgtSign === "credit" && a?.sign === "debit" && t.coef > 0 && (actuals[t.code] ?? 0) > 0 && a?.type !== "CF";
    }).map(t => accounts[t.code]?.name || t.code);
    checks.push(suspicious.length
      ? { id: "sign", label: "Sign convention", status: "warn", detail: `Cost account(s) stored positive are ADDED to a profit/revenue line: ${suspicious.join(", ")}` }
      : { id: "sign", label: "Sign convention", status: "pass", detail: "Costs subtracted, revenues added (checked against stored actuals)" });

    const tgtType = accounts[target]?.type;
    const cross = tgtType ? p.terms.filter(t => accounts[t.code]?.type && accounts[t.code]?.type !== tgtType).map(t => t.code) : [];
    checks.push(cross.length
      ? { id: "statement", label: "Same statement", status: "warn", detail: `Cross-statement operands: ${cross.join(", ")}` }
      : { id: "statement", label: "Same statement", status: "pass", detail: `All operands on the ${tgtType || "same"} statement` });
  } else if (p.kind === "ratio") {
    checks.push({ id: "units", label: "Unit consistency", status: "pass", detail: `Ratio${p.scale === 100 ? " expressed in %" : ""}` });
  }
  return checks;
}

export function describe(code: string, expr: string | undefined, names: Record<string, string>): string {
  const p = parseExpression(expr);
  const n = (c: string) => names[c] || c;
  if (p.kind === "leaf") return `${n(code)} is an input line — its value comes from the plan entries (or GL actuals) at the lowest level.`;
  if (p.kind === "invalid") return `The formula of ${n(code)} cannot be parsed: ${p.error}.`;
  if (p.kind === "ratio") return `${n(code)} is ${n(p.num)} divided by ${n(p.den)}${p.scale === 100 ? ", expressed as a percentage" : ""}.`;
  const plus = p.terms.filter(t => t.coef > 0), minus = p.terms.filter(t => t.coef < 0);
  const fmt = (t: Term) => `${Math.abs(t.coef) !== 1 ? `${+(Math.abs(t.coef) * 100).toFixed(2)}% of ` : ""}${n(t.code)}`;
  const list = (ts: Term[]) => ts.length <= 1 ? ts.map(fmt).join("") : `${ts.slice(0, -1).map(fmt).join(", ")} and ${fmt(ts[ts.length - 1])}`;
  if (!plus.length) return `${n(code)} is the negative of ${list(minus)}.`;
  return `${n(code)} is ${list(plus)}${minus.length ? `, less ${list(minus)}` : ""}.`;
}

/**
 * Build the Snowflake SQL that recomputes an account straight from FACT_PLAN_ENTRY.
 * `agg` marks stock accounts: closing = last period balance, opening = first period balance.
 */
export function lineageSql(code: string, defs: DefMap, table: string, where: string, agg?: { closing: string[]; opening: string[] }): string | null {
  const p = parseExpression(defs[code]);
  const used = new Set<string>();
  const leafSum = (c: string): string | null => {
    const coefs = expandToLeaves(c, defs);
    if (!coefs) return null;
    Object.keys(coefs).forEach(k => used.add(k));
    const cases = Object.entries(coefs).map(([k, v]) => `      WHEN '${k.replace(/'/g, "''")}' THEN ${v}`).join("\n");
    return `SUM(AMOUNT * CASE ACCOUNT_CODE\n${cases}\n      ELSE 0 END)`;
  };
  let select: string | null;
  if (p.kind === "ratio") {
    const a = leafSum(p.num), b = leafSum(p.den);
    select = a && b ? `${a}\n  / NULLIF(${b}, 0) * ${p.scale}` : null;
  } else select = leafSum(code);
  if (!select) return null;
  const closing = (agg?.closing || []).filter(c => used.has(c));
  const opening = (agg?.opening || []).filter(c => used.has(c));
  if (!closing.length && !opening.length) {
    return `SELECT VERSION_ID,\n  ${select} AS VALUE\nFROM ${table}\nWHERE ${where}\nGROUP BY VERSION_ID\nORDER BY VERSION_ID`;
  }
  const list = (cs: string[]) => cs.map(c => `'${c.replace(/'/g, "''")}'`).join(", ");
  return `WITH p AS (\n  SELECT VERSION_ID, ACCOUNT_CODE, PERIOD, SUM(AMOUNT) AS AMOUNT\n  FROM ${table}\n  WHERE ${where}\n  GROUP BY VERSION_ID, ACCOUNT_CODE, PERIOD\n), l AS (\n  -- balances are stocks: take the closing (or opening) period, flows are summed\n  SELECT VERSION_ID, ACCOUNT_CODE,\n    CASE${closing.length ? `\n      WHEN ACCOUNT_CODE IN (${list(closing)}) THEN MAX_BY(AMOUNT, PERIOD)` : ""}${opening.length ? `\n      WHEN ACCOUNT_CODE IN (${list(opening)}) THEN MIN_BY(AMOUNT, PERIOD)` : ""}\n      ELSE SUM(AMOUNT) END AS AMOUNT\n  FROM p GROUP BY VERSION_ID, ACCOUNT_CODE\n)\nSELECT VERSION_ID,\n  ${select} AS VALUE\nFROM l\nGROUP BY VERSION_ID\nORDER BY VERSION_ID`;
}

export function formatValue(v: number | undefined, ratio: boolean, ccy = _CCY_CFG.currency.code): string {
  if (v === undefined || v === null || !Number.isFinite(v)) return "—";
  if (ratio) return `${v.toFixed(1)}%`;
  const a = Math.abs(v);
  const s = a >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : a >= 1e6 ? `${(v / 1e6).toFixed(0)}M` : a >= 1e3 ? `${(v / 1e3).toFixed(0)}K` : v.toFixed(0);
  return `${ccy} ${s}`;
}
