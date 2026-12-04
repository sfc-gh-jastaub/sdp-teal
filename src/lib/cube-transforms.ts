import type { TimeRow, Period } from "@/components/time-planning-grid";
import type { CubeCell } from "./data-cube";

// BU name → canonical FORMULA_DEF account code (override slugified default)
const BU_ACCOUNT_CODE: Record<string, string> = {};

/**
 * Transforms CUBE_FACT rows into TimePlanningGrid TimeRow format.
 * Groups by a dimension, pivots periods into columns.
 */
export function transformCubeToTimeRows(
  cells: CubeCell[],
  periods: Period[],
  groupBy: "bu" | "entity" | "category" | "channel" = "bu"
): TimeRow[] {
  const groups: Record<string, Record<string, number>> = {};

  for (const cell of cells) {
    const key = cell[groupBy];
    if (!groups[key]) groups[key] = {};
    groups[key][cell.period] = (groups[key][cell.period] || 0) + cell.revenue;
  }

  const rows: TimeRow[] = [];
  const totalValues: Record<string, number> = {};
  periods.forEach(p => { totalValues[p.key] = 0; });

  for (const [key, periodValues] of Object.entries(groups)) {
    const values: Record<string, number> = {};
    for (const p of periods) {
      values[p.key] = periodValues[p.key] || 0;
      totalValues[p.key] += values[p.key];
    }
    const accountCode = BU_ACCOUNT_CODE[key] || `rt-${key.toLowerCase().replace(/\s+/g, "-")}`;
    rows.push({
      id: accountCode,
      accountCode,
      label: key,
      level: 1,
      isGroup: false,
      values,
    });
  }

  rows.unshift({
    id: "rt-total",
    label: "Total",
    level: 0,
    isGroup: true,
    values: totalValues,
    children: rows.map(r => r.id),
  });

  return rows;
}
