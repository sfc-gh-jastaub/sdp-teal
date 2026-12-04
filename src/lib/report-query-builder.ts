// ═══════════════════════════════════════════════════════════════
// REPORT QUERY BUILDER — Layout-aware data retrieval from statement-cube
// ═══════════════════════════════════════════════════════════════

import { queryStatements, queryAllVersions } from "./statement-cube";
import type { ReportLayout, MeasureFormat } from "./report-layout";

export interface ReportCell {
  value: number;
  format: MeasureFormat;
  isVariance?: boolean;
}

export interface ReportRow {
  key: string;
  label: string;
  level: number;
  isGroup: boolean;
  cells: Record<string, ReportCell>;
}

export function buildReportData(
  layout: ReportLayout,
  entities: string[],
  brands: string[],
): { rows: ReportRow[]; columnHeaders: string[] } {
  const allVersionData = queryAllVersions(entities, brands);
  const versions = Object.keys(allVersionData);
  const baseData = allVersionData[layout.varianceBase || "actuals"] || {};

  const columnHeaders: string[] = [];
  for (const ver of versions) {
    columnHeaders.push(ver);
    if (layout.showVariance && ver !== layout.varianceBase) {
      columnHeaders.push(`Δ ${ver}`);
    }
  }

  // Build rows from the account dimension (IS/BS/CF accounts)
  const accountIds = Object.keys(baseData);
  const rows: ReportRow[] = accountIds
    .filter(id => {
      if (layout.showZeroRows) return true;
      return versions.some(v => Math.abs(allVersionData[v]?.[id] || 0) > 0.5);
    })
    .map(id => {
      const cells: Record<string, ReportCell> = {};

      for (const ver of versions) {
        const val = allVersionData[ver]?.[id] || 0;
        cells[ver] = { value: val, format: id.includes("pct") || id.includes("rate") ? "percent" : "number" };

        if (layout.showVariance && ver !== layout.varianceBase) {
          const baseVal = baseData[id] || 0;
          const delta = val - baseVal;
          cells[`Δ ${ver}`] = { value: delta, format: "variance", isVariance: true };
        }
      }

      return {
        key: id,
        label: id,
        level: 0,
        isGroup: false,
        cells,
      };
    });

  return { rows, columnHeaders };
}
