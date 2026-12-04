// ═══════════════════════════════════════════════════════════════════════
// SDP v3 — Declarative Calculation Engine (client-side)
// Dependency-free recursive descent parser + DAG + topo sort + evaluator.
// Grammar: [ACC_CODE], literals, +/-/*, parens, SUM(), LAG(), CUMULATE(), RATIO(), IIF()
// ═══════════════════════════════════════════════════════════════════════

// ─── TYPES ────────────────────────────────────────────────────────────

export type CalcType = "INPUT" | "AGG" | "FORMULA" | "ALLOCATION" | "TIME";
export type TimeOperator = "LAG" | "CUMULATE" | "OPENING_CLOSING";
export type CertaintyType = "deterministic" | "probabilistic" | "hybrid";

export interface ConfidenceInterval {
  level: number;
  low: number;
  mid: number;
  high: number;
}

export interface FormulaRow {
  formulaId: string;
  accountCode: string;
  calcType: CalcType;
  expression: string | null;
  timeOperator: TimeOperator | null;
  allocBasis: string | null;
  sortPriority: number;
  formulaSource: "MANUAL" | "AI_SUGGESTED" | "AI_CONFIRMED";
  aiConfidence: number | null;
  isActive: boolean;
  certaintyType?: CertaintyType;
  confidenceInterval?: ConfidenceInterval | null;
}

export type ExprNode =
  | { type: "ref"; code: string }
  | { type: "num"; value: number }
  | { type: "binop"; op: "+" | "-" | "*" | "/"; left: ExprNode; right: ExprNode }
  | { type: "unary"; op: "-"; operand: ExprNode }
  | { type: "sum"; args: ExprNode[] }
  | { type: "lag"; ref: ExprNode; n: number }
  | { type: "cumulate"; ref: ExprNode }
  | { type: "ratio"; driver: ExprNode }
  | { type: "iif"; cond: ExprNode; then: ExprNode; else: ExprNode };

export interface ParseResult {
  ast: ExprNode | null;
  refs: string[];
  error: string | null;
}

// ─── TOKENIZER ────────────────────────────────────────────────────────

type Token =
  | { type: "REF"; code: string }
  | { type: "NUM"; value: number }
  | { type: "OP"; op: string }
  | { type: "LPAREN" }
  | { type: "RPAREN" }
  | { type: "COMMA" }
  | { type: "IDENT"; name: string }
  | { type: "EOF" };

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === "[") {
      const end = src.indexOf("]", i);
      if (end === -1) throw new Error(`Unclosed '[' at position ${i}`);
      tokens.push({ type: "REF", code: src.slice(i + 1, end) });
      i = end + 1; continue;
    }
    if (ch === "(") { tokens.push({ type: "LPAREN" }); i++; continue; }
    if (ch === ")") { tokens.push({ type: "RPAREN" }); i++; continue; }
    if (ch === ",") { tokens.push({ type: "COMMA" }); i++; continue; }
    if ("+-*/".includes(ch)) { tokens.push({ type: "OP", op: ch }); i++; continue; }
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      let num = "";
      while (i < src.length && /[0-9.]/.test(src[i])) num += src[i++];
      tokens.push({ type: "NUM", value: parseFloat(num) });
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let id = "";
      while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) id += src[i++];
      // Consume hyphens followed by alphanumerics (bare account codes like opex-sm or rev-gross)
      while (i < src.length && src[i] === "-" && i + 1 < src.length && /[A-Za-z0-9]/.test(src[i + 1])) {
        id += src[i++]; // hyphen
        while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) id += src[i++];
      }
      const upper = id.toUpperCase();
      const FUNCTIONS = new Set(["SUM", "LAG", "CUMULATE", "RATIO", "IIF", "PREV"]);
      if (FUNCTIONS.has(upper)) {
        tokens.push({ type: "IDENT", name: upper });
      } else {
        tokens.push({ type: "REF", code: id });
      }
      continue;
    }
    throw new Error(`Unexpected character '${ch}' at position ${i}`);
  }
  tokens.push({ type: "EOF" });
  return tokens;
}

// ─── PARSER ───────────────────────────────────────────────────────────

class Parser {
  private tokens: Token[];
  private pos = 0;

  constructor(src: string) {
    this.tokens = tokenize(src);
  }

  private peek(): Token { return this.tokens[this.pos]; }
  private advance(): Token { return this.tokens[this.pos++]; }
  private expect(type: string): Token {
    const t = this.peek();
    if (t.type !== type) throw new Error(`Expected ${type}, got ${t.type}`);
    return this.advance();
  }

  parseExpr(): ExprNode {
    let left = this.parseTerm();
    while (this.peek().type === "OP" && "+-".includes((this.peek() as any).op)) {
      const op = (this.advance() as any).op as "+" | "-";
      const right = this.parseTerm();
      left = { type: "binop", op, left, right };
    }
    return left;
  }

  private parseTerm(): ExprNode {
    let left = this.parseUnary();
    while (this.peek().type === "OP" && "*/".includes((this.peek() as any).op)) {
      const op = (this.advance() as any).op as "*" | "/";
      const right = this.parseUnary();
      left = { type: "binop", op, left, right };
    }
    return left;
  }

  private parseUnary(): ExprNode {
    if (this.peek().type === "OP" && (this.peek() as any).op === "-") {
      this.advance();
      return { type: "unary", op: "-", operand: this.parsePrimary() };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): ExprNode {
    const t = this.peek();
    if (t.type === "REF") {
      this.advance();
      return { type: "ref", code: t.code };
    }
    if (t.type === "NUM") {
      this.advance();
      return { type: "num", value: t.value };
    }
    if (t.type === "LPAREN") {
      this.advance();
      const inner = this.parseExpr();
      this.expect("RPAREN");
      return inner;
    }
    if (t.type === "IDENT") {
      const name = t.name;
      this.advance();
      this.expect("LPAREN");
      if (name === "SUM") {
        const args: ExprNode[] = [this.parseExpr()];
        while (this.peek().type === "COMMA") { this.advance(); args.push(this.parseExpr()); }
        this.expect("RPAREN");
        return { type: "sum", args };
      }
      if (name === "LAG") {
        const ref = this.parseExpr();
        this.expect("COMMA");
        const nTok = this.advance() as any;
        if (nTok.type !== "NUM") throw new Error("LAG second argument must be integer");
        this.expect("RPAREN");
        return { type: "lag", ref, n: Math.round(nTok.value) };
      }
      if (name === "CUMULATE") {
        const ref = this.parseExpr();
        this.expect("RPAREN");
        return { type: "cumulate", ref };
      }
      if (name === "RATIO") {
        const driver = this.parseExpr();
        this.expect("RPAREN");
        return { type: "ratio", driver };
      }
      if (name === "IIF") {
        const cond = this.parseExpr();
        this.expect("COMMA");
        const thenE = this.parseExpr();
        this.expect("COMMA");
        const elseE = this.parseExpr();
        this.expect("RPAREN");
        return { type: "iif", cond, then: thenE, else: elseE };
      }
      throw new Error(`Unknown function: ${name}`);
    }
    throw new Error(`Unexpected token: ${JSON.stringify(t)}`);
  }
}

// ─── PUBLIC: parseExpression ──────────────────────────────────────────

export function parseExpression(expr: string): ParseResult {
  try {
    const parser = new Parser(expr);
    const ast = parser.parseExpr();
    const refs = extractRefs(ast);
    return { ast, refs, error: null };
  } catch (err: any) {
    return { ast: null, refs: [], error: err.message ?? String(err) };
  }
}

// ─── EXTRACT REFS ─────────────────────────────────────────────────────

export function extractRefs(node: ExprNode): string[] {
  const refs = new Set<string>();
  function walk(n: ExprNode) {
    if (n.type === "ref")     { refs.add(n.code); return; }
    if (n.type === "num")     return;
    if (n.type === "binop")   { walk(n.left); walk(n.right); return; }
    if (n.type === "unary")   { walk(n.operand); return; }
    if (n.type === "sum")     { n.args.forEach(walk); return; }
    if (n.type === "lag")     { walk(n.ref); return; }
    if (n.type === "cumulate"){ walk(n.ref); return; }
    if (n.type === "ratio")   { walk(n.driver); return; }
    if (n.type === "iif")     { walk(n.cond); walk(n.then); walk(n.else); return; }
  }
  walk(node);
  return [...refs];
}

// ─── DEPENDENCY GRAPH ─────────────────────────────────────────────────

export function buildDependencyGraph(formulas: FormulaRow[]): Map<string, string[]> {
  const graph = new Map<string, string[]>();
  for (const f of formulas) {
    if (!f.isActive) continue;
    const deps: string[] = [];
    if (f.expression) {
      const result = parseExpression(f.expression);
      if (!result.error) deps.push(...result.refs);
    }
    graph.set(f.accountCode, deps);
  }
  return graph;
}

// ─── TOPO SORT ────────────────────────────────────────────────────────
// Returns tier groups in evaluation order, or cycle paths if circular.

export interface TopoResult {
  tiers: string[][];        // tier[0] = no deps, tier[N] = depends on tier N-1
  order: string[];          // flat ordered list
  cycles: string[][];       // non-empty = blocking error
}

export function topoSort(graph: Map<string, string[]>): TopoResult {
  const allNodes = new Set(graph.keys());
  // Add referenced codes as implicit nodes (may be GL/INPUT leaves not in formulas)
  for (const deps of graph.values()) deps.forEach(d => allNodes.add(d));

  const inDegree = new Map<string, number>();
  const downstream = new Map<string, Set<string>>();

  for (const node of allNodes) {
    inDegree.set(node, 0);
    downstream.set(node, new Set());
  }
  for (const [node, deps] of graph) {
    for (const dep of deps) {
      inDegree.set(node, (inDegree.get(node) ?? 0) + 1);
      downstream.get(dep)?.add(node);
    }
  }

  const tiers: string[][] = [];
  const processed = new Set<string>();
  let tier = [...allNodes].filter(n => (inDegree.get(n) ?? 0) === 0);

  while (tier.length > 0) {
    tiers.push(tier);
    tier.forEach(n => processed.add(n));
    const next: string[] = [];
    for (const node of tier) {
      for (const child of downstream.get(node) ?? []) {
        const newDeg = (inDegree.get(child) ?? 0) - 1;
        inDegree.set(child, newDeg);
        if (newDeg === 0 && !processed.has(child)) next.push(child);
      }
    }
    tier = next;
  }

  // Any remaining unprocessed nodes are in cycles
  const cycles: string[][] = [];
  const cycleNodes = [...allNodes].filter(n => !processed.has(n));
  if (cycleNodes.length > 0) {
    // Simple cycle detection: walk each unprocessed node
    for (const start of cycleNodes) {
      const path: string[] = [];
      const visited = new Set<string>();
      function walk(node: string): boolean {
        if (visited.has(node)) { path.push(node); return true; }
        visited.add(node);
        path.push(node);
        for (const dep of graph.get(node) ?? []) {
          if (walk(dep)) return true;
        }
        path.pop();
        return false;
      }
      walk(start);
      if (path.length > 0) cycles.push(path);
    }
  }

  return { tiers, order: tiers.flat(), cycles };
}

// ─── EVALUATOR ────────────────────────────────────────────────────────
// Computes a numeric result given a snapshot of account→value.
// LAG/CUMULATE require the caller to provide prior-period values in `lag` map.

export function evaluate(
  node: ExprNode,
  values: Map<string, number>,
  lagValues?: Map<string, number>,  // prior period values for LAG/CUMULATE
  parentTotal?: number              // for RATIO — the parent account total
): number {
  switch (node.type) {
    case "ref":
      return values.get(node.code) ?? 0;
    case "num":
      return node.value;
    case "binop": {
      const l = evaluate(node.left, values, lagValues, parentTotal);
      const r = evaluate(node.right, values, lagValues, parentTotal);
      if (node.op === "+") return l + r;
      if (node.op === "-") return l - r;
      if (node.op === "*") return l * r;
      if (node.op === "/") return r !== 0 ? l / r : 0;
      return 0;
    }
    case "unary":
      return -evaluate(node.operand, values, lagValues, parentTotal);
    case "sum":
      return node.args.reduce((acc, a) => acc + evaluate(a, values, lagValues, parentTotal), 0);
    case "lag": {
      const code = node.ref.type === "ref" ? node.ref.code : null;
      if (code && lagValues) return lagValues.get(code) ?? 0;
      return 0;
    }
    case "cumulate": {
      const code = node.ref.type === "ref" ? node.ref.code : null;
      // Caller must provide cumulative sum as a LAG pre-computation
      if (code && lagValues) return (lagValues.get(`${code}__cumulate`) ?? 0) + (values.get(code) ?? 0);
      return values.get(code ?? "") ?? 0;
    }
    case "ratio": {
      const driverVal = evaluate(node.driver, values, lagValues, parentTotal);
      if (parentTotal === undefined || parentTotal === 0) return 0;
      return driverVal / parentTotal;
    }
    case "iif": {
      const cond = evaluate(node.cond, values, lagValues, parentTotal);
      return cond !== 0 ? evaluate(node.then, values, lagValues, parentTotal)
                        : evaluate(node.else, values, lagValues, parentTotal);
    }
  }
}

// ─── EVALUATE ALL FORMULAS IN TOPO ORDER ─────────────────────────────
// Given an initial snapshot (leaf INPUT values) and the formula set,
// returns a completed map of all account→computed values.

export function evaluateAll(
  formulas: FormulaRow[],
  inputs: Map<string, number>,
  lagValues?: Map<string, number>
): Map<string, number> {
  const graph = buildDependencyGraph(formulas);
  const { order, cycles } = topoSort(graph);

  if (cycles.length > 0) {
    throw new Error(`Circular dependency detected: ${cycles.map(c => c.join(" → ")).join("; ")}`);
  }

  const values = new Map<string, number>(inputs);
  const formulaMap = new Map(formulas.map(f => [f.accountCode, f]));

  for (const code of order) {
    const formula = formulaMap.get(code);
    if (!formula || !formula.isActive || formula.calcType === "INPUT") continue;

    if (formula.expression) {
      const { ast, error } = parseExpression(formula.expression);
      if (ast && !error) {
        const result = evaluate(ast, values, lagValues);
        values.set(code, result);
      }
    } else if (formula.calcType === "AGG") {
      // AGG without expression: sum all DIM_ACCOUNT children (caller must pre-compute)
      // Here we just leave the value as-is (provided by caller from GL/plan)
    }
  }

  return values;
}

// ─── EVALUATE ALL WITH LINEAGE ────────────────────────────────────────
// Same as evaluateAll() but captures formula + inputs + result for audit trail.
// evaluateAll() is kept as a fast path for non-audit scenarios.

export interface CalcLineageEntry {
  account_code: string;
  formula_used: string;
  input_values: Record<string, number>;
  result: number;
  tier: number;
  triggered_by: string | null;
}

export function evaluateAllWithLineage(
  formulas: FormulaRow[],
  inputs: Map<string, number>,
  lagValues?: Map<string, number>,
  triggeredBy?: string
): { values: Map<string, number>; lineage: CalcLineageEntry[] } {
  const graph = buildDependencyGraph(formulas);
  const { order, cycles, tiers } = topoSort(graph);
  if (cycles.length > 0) throw new Error(`Circular dependency: ${cycles.map(c => c.join(" → ")).join("; ")}`);

  const values = new Map<string, number>(inputs);
  const formulaMap = new Map(formulas.map(f => [f.accountCode, f]));
  const lineage: CalcLineageEntry[] = [];

  const tierMap = new Map<string, number>();
  tiers.forEach((tier, i) => tier.forEach(code => tierMap.set(code, i)));

  for (const code of order) {
    const formula = formulaMap.get(code);
    if (!formula || !formula.isActive || formula.calcType === "INPUT") continue;
    if (formula.expression) {
      const { ast, refs, error } = parseExpression(formula.expression);
      if (ast && !error) {
        const inputSnapshot: Record<string, number> = {};
        for (const ref of refs) {
          inputSnapshot[ref] = values.get(ref) ?? 0;
        }
        const result = evaluate(ast, values, lagValues);
        values.set(code, result);
        lineage.push({
          account_code: code,
          formula_used: formula.expression,
          input_values: inputSnapshot,
          result,
          tier: tierMap.get(code) ?? 0,
          triggered_by: triggeredBy ?? null,
        });
      }
    }
  }
  return { values, lineage };
}

// ─── VALIDATE FORMULA ─────────────────────────────────────────────────
// Validates expression syntax + ref existence.

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  refs: string[];
  tier: number | null;
}

export function validateFormula(
  expression: string,
  knownAccounts: Set<string>,
  existingFormulas: FormulaRow[]
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const { ast, refs, error } = parseExpression(expression);
  if (error) {
    return { valid: false, errors: [`Parse error: ${error}`], warnings: [], refs: [], tier: null };
  }

  // Check all refs exist
  for (const ref of refs) {
    if (!knownAccounts.has(ref)) {
      errors.push(`Unknown account reference: [${ref}]`);
    }
  }

  if (errors.length > 0) return { valid: false, errors, warnings, refs, tier: null };

  // Compute tier via topo sort
  const tempGraph = buildDependencyGraph(existingFormulas);
  const { tiers, cycles } = topoSort(tempGraph);
  if (cycles.length > 0) {
    errors.push(`Circular dependency: ${cycles[0].join(" → ")}`);
    return { valid: false, errors, warnings, refs, tier: null };
  }

  // Find max tier of dependencies
  const tierMap = new Map<string, number>();
  tiers.forEach((tier, i) => tier.forEach(c => tierMap.set(c, i)));
  const maxDepTier = refs.reduce((max, r) => Math.max(max, tierMap.get(r) ?? 0), 0);

  return { valid: true, errors, warnings, refs, tier: maxDepTier + 1 };
}

// ─── CERTAINTY CLASSIFICATION ─────────────────────────────────────────

export function classifyCertainty(
  row: FormulaRow,
  upstreamTypes: CertaintyType[],
): CertaintyType {
  if (row.formulaSource === "AI_SUGGESTED" || row.formulaSource === "AI_CONFIRMED") {
    if (row.aiConfidence !== null && row.aiConfidence < 1.0) return "probabilistic";
  }
  if (row.calcType === "FORMULA" || row.calcType === "AGG") {
    if (upstreamTypes.some(t => t === "probabilistic" || t === "hybrid")) return "hybrid";
  }
  return "deterministic";
}

export function classifyAllCertainty(
  formulas: FormulaRow[],
  graph: Map<string, string[]>,
): Map<string, CertaintyType> {
  const result = new Map<string, CertaintyType>();
  const { tiers } = topoSort(graph);
  for (const tier of tiers) {
    for (const code of tier) {
      const row = formulas.find(f => f.accountCode === code && f.isActive);
      if (!row) { result.set(code, "deterministic"); continue; }
      const upCodes = graph.get(code) ?? [];
      const upTypes = upCodes.map(c => result.get(c) ?? "deterministic");
      const ct = classifyCertainty(row, upTypes);
      result.set(code, ct);
    }
  }
  return result;
}

export function propagateCI(
  value: number,
  upstreamCIs: (ConfidenceInterval | null)[],
): ConfidenceInterval | null {
  const valid = upstreamCIs.filter(Boolean) as ConfidenceInterval[];
  if (valid.length === 0) return null;
  const ranges = valid.map(ci => ci.high - ci.low);
  const propagated = Math.sqrt(ranges.reduce((s, r) => s + r * r, 0));
  return { level: valid[0].level, low: value - propagated / 2, mid: value, high: value + propagated / 2 };
}
