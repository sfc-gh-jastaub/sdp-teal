"use client";
import { useState, useEffect } from "react";
import type { FormulaRow, CalcType } from "@/lib/calc-engine";
import type { TimeRow } from "@/components/time-planning-grid";
import {
  REPORT_ACCOUNTS, REPORT_FORMULAS, CUBE_TO_REPORT,
} from "@/lib/report-mock";
import { queryStatements } from "@/lib/statement-cube";
import { apiFetch } from "@/lib/api-fetch";

// ─── Auto-derive FormulaRow[] from REPORT_ACCOUNTS + REPORT_FORMULAS ──
// Works for every industry — no hardcoded formula arrays needed.
// Phase 4C customizes REPORT_ACCOUNTS (names, structure) and
// REPORT_FORMULAS (P&L subtotals) in report-mock.ts.

function buildLocalFormulas(): FormulaRow[] {
  return REPORT_ACCOUNTS.map((acct, idx) => {
    // 1. Waterfall subtotals (Gross Profit = Revenue − COGS, etc.)
    const waterfall = REPORT_FORMULAS[acct.code];
    if (waterfall !== undefined) {
      if (waterfall.length === 0) {
        // Empty array = AGG marker (grid total row, sums children dynamically)
        return mkRow(acct.code, "AGG", null, idx);
      }
      const parts = waterfall.map(([code, sign]) =>
        sign === "+" ? `[${code}]` : `- [${code}]`
      );
      const expr = parts.join(" ").replace(/^\+ /, "").replace(/^- /, "- ");
      return mkRow(acct.code, "FORMULA", expr, idx);
    }

    // 2. Parent accounts (children reference this code via parent field)
    const children = REPORT_ACCOUNTS.filter(a => a.parent === acct.code);
    if (children.length > 0) {
      const expr = children.length === 1
        ? `[${children[0].code}]`
        : `SUM(${children.map(c => `[${c.code}]`).join(", ")})`;
      return mkRow(acct.code, "AGG", expr, idx);
    }

    // 3. Leaf / input accounts
    return mkRow(acct.code, "INPUT", null, idx);
  });
}

function mkRow(code: string, calcType: CalcType, expression: string | null, sort: number): FormulaRow {
  return {
    formulaId: `local-${code}`,
    accountCode: code,
    calcType,
    expression,
    timeOperator: null,
    allocBasis: null,
    sortPriority: sort,
    formulaSource: "MANUAL" as const,
    aiConfidence: null,
    isActive: true,
  };
}

// ─── Eager init — formulas available from first render ────────────────
const LOCAL_FORMULAS = buildLocalFormulas();

export function useFormulas() {
  const [formulas, setFormulas] = useState<FormulaRow[]>(LOCAL_FORMULAS);

  useEffect(() => {
    apiFetch<{ data: { items: FormulaRow[] } }>("/api/coa/formulas")
      .then((d) => {
        const rows = d?.data?.items ?? [];
        if (rows.length > 0) setFormulas(rows);
      })
      .catch(() => {});
  }, []);

  return formulas;
}

// ─── Value map: statement-cube base + grid overlay ────────────────────
let _baseValues: Map<string, number> | null = null;

function getBaseValues(): Map<string, number> {
  if (_baseValues) return _baseValues;
  _baseValues = new Map();
  try {
    const actuals = queryStatements({ entities: ["ALL"], brands: ["ALL"], version: "actuals" });
    for (const [cubeId, reportCode] of Object.entries(CUBE_TO_REPORT)) {
      _baseValues.set(reportCode, (_baseValues.get(reportCode) ?? 0) + (actuals[cubeId] ?? 0));
    }
    // Compute subtotals using the same REPORT_FORMULAS
    const g = (c: string) => _baseValues!.get(c) ?? 0;
    for (const [target, components] of Object.entries(REPORT_FORMULAS)) {
      _baseValues.set(target, components.reduce((sum, [code, sign]) =>
        sum + (sign === "+" ? g(code) : -g(code)), 0));
    }
  } catch {
    // statement-cube not available
  }
  return _baseValues;
}

export function buildCurrentValues(
  rows: TimeRow[],
  periodKey: string
): Map<string, number> {
  const map = new Map(getBaseValues());
  for (const r of rows) {
    const code = r.accountCode ?? r.id;
    if (code && r.values[periodKey] !== undefined) {
      map.set(code, r.values[periodKey]);
    }
  }
  return map;
}
