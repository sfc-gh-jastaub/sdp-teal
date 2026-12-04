// ═══════════════════════════════════════════════════════════════
// v5.0 W3: DCE v4 — Client-Side Incremental Recalculation
// Extends the v3 calc engine with dirty-flag propagation and
// selective recalculation. Falls back to full recalc when >50%
// of cells are dirty or circular dependencies are detected.
// ═══════════════════════════════════════════════════════════════

import {
  type FormulaRow,
  parseExpression,
  buildDependencyGraph,
  topoSort,
  evaluate,
} from "../calc-engine";

export interface DirtyPropagationResult {
  dirtyAccounts: Set<string>;
  totalFormulas: number;
  dirtyCount: number;
  dirtyPct: number;
  usedFullRecalc: boolean;
}

export function propagateDirty(
  changedAccountCode: string,
  formulas: FormulaRow[]
): DirtyPropagationResult {
  const graph = buildDependencyGraph(formulas);
  const totalFormulas = formulas.filter((f) => f.calcType !== "INPUT").length;

  // Build reverse graph: who depends on this account?
  const reverseDeps = new Map<string, Set<string>>();
  for (const [account, deps] of graph.entries()) {
    for (const dep of deps) {
      if (!reverseDeps.has(dep)) reverseDeps.set(dep, new Set());
      reverseDeps.get(dep)!.add(account);
    }
  }

  // BFS from changed account through reverse graph
  const dirtyAccounts = new Set<string>();
  const queue = [changedAccountCode];
  dirtyAccounts.add(changedAccountCode);

  while (queue.length > 0) {
    const current = queue.shift()!;
    const downstream = reverseDeps.get(current);
    if (!downstream) continue;
    for (const dep of downstream) {
      if (!dirtyAccounts.has(dep)) {
        dirtyAccounts.add(dep);
        queue.push(dep);
      }
    }
  }

  const dirtyCount = dirtyAccounts.size;
  const dirtyPct = totalFormulas > 0 ? (dirtyCount / totalFormulas) * 100 : 0;

  // Fallback threshold: if >50% dirty, full recalc is cheaper
  const usedFullRecalc = dirtyPct > 50;

  return {
    dirtyAccounts,
    totalFormulas,
    dirtyCount,
    dirtyPct,
    usedFullRecalc,
  };
}

export interface IncrementalRecalcResult {
  values: Map<string, number>;
  computed: string[];
  skipped: string[];
  usedFullRecalc: boolean;
  lineage: IncrementalLineageEntry[];
}

export interface IncrementalLineageEntry {
  accountCode: string;
  formulaUsed: string;
  result: number;
  wasDirty: boolean;
}

export function evaluateIncremental(
  formulas: FormulaRow[],
  currentValues: Map<string, number>,
  dirtyAccounts: Set<string>,
  lagValues?: Map<string, number>
): IncrementalRecalcResult {
  const graph = buildDependencyGraph(formulas);
  const { order, cycles } = topoSort(graph);

  // If cycles detected, fall back to full recalc
  if (cycles.length > 0) {
    return fullRecalc(formulas, currentValues, lagValues);
  }

  // If >50% dirty, fall back to full recalc
  const formulaAccounts = formulas.filter((f) => f.calcType !== "INPUT");
  if (dirtyAccounts.size > formulaAccounts.length * 0.5) {
    return fullRecalc(formulas, currentValues, lagValues);
  }

  const values = new Map(currentValues);
  const computed: string[] = [];
  const skipped: string[] = [];
  const lineage: IncrementalLineageEntry[] = [];
  const formulaMap = new Map(formulas.map((f) => [f.accountCode, f]));

  for (const accountCode of order) {
    const formula = formulaMap.get(accountCode);
    if (!formula || formula.calcType === "INPUT") continue;

    // Check if any input is dirty
    const deps = graph.get(accountCode) || [];
    const hasDirtyInput = deps.some((d) => dirtyAccounts.has(d)) || dirtyAccounts.has(accountCode);

    if (!hasDirtyInput) {
      skipped.push(accountCode);
      continue;
    }

    // Parse and evaluate
    if (!formula.expression) continue;
    const parsed = parseExpression(formula.expression);
    if (!parsed.ast) continue;

    const result = evaluate(parsed.ast, values, lagValues);
    values.set(accountCode, result);
    dirtyAccounts.add(accountCode); // propagate dirty downstream
    computed.push(accountCode);
    lineage.push({
      accountCode,
      formulaUsed: formula.expression,
      result,
      wasDirty: true,
    });
  }

  return { values, computed, skipped, usedFullRecalc: false, lineage };
}

function fullRecalc(
  formulas: FormulaRow[],
  currentValues: Map<string, number>,
  lagValues?: Map<string, number>
): IncrementalRecalcResult {
  const graph = buildDependencyGraph(formulas);
  const { order } = topoSort(graph);
  const values = new Map(currentValues);
  const computed: string[] = [];
  const lineage: IncrementalLineageEntry[] = [];
  const formulaMap = new Map(formulas.map((f) => [f.accountCode, f]));

  for (const accountCode of order) {
    const formula = formulaMap.get(accountCode);
    if (!formula || formula.calcType === "INPUT" || !formula.expression) continue;

    const parsed = parseExpression(formula.expression);
    if (!parsed.ast) continue;

    const result = evaluate(parsed.ast, values, lagValues);
    values.set(accountCode, result);
    computed.push(accountCode);
    lineage.push({ accountCode, formulaUsed: formula.expression, result, wasDirty: true });
  }

  return { values, computed, skipped: [], usedFullRecalc: true, lineage };
}

export function handleCellChangeIncremental(opts: {
  accountCode: string;
  newValue: number;
  formulas: FormulaRow[];
  currentValues: Map<string, number>;
  lagValues?: Map<string, number>;
}): IncrementalRecalcResult {
  const { accountCode, newValue, formulas, currentValues, lagValues } = opts;

  // Update the changed value
  const updated = new Map(currentValues);
  updated.set(accountCode, newValue);

  // Propagate dirty flags
  const { dirtyAccounts, usedFullRecalc } = propagateDirty(accountCode, formulas);

  if (usedFullRecalc) {
    return fullRecalc(formulas, updated, lagValues);
  }

  return evaluateIncremental(formulas, updated, dirtyAccounts, lagValues);
}
