"use client";

import type { ReportRow } from "@/lib/report-query-builder";

interface ReportTableProps {
  rows: ReportRow[];
  columnHeaders: string[];
  onDrillDown?: (rowKey: string) => void;
}

function formatCell(value: number, format: string, isVariance?: boolean): string {
  if (format === "percent") return `${value.toFixed(1)}%`;
  if (format === "variance" || isVariance) {
    const sign = value >= 0 ? "+" : "";
    return Math.abs(value) >= 1000 ? `${sign}${(value / 1000).toFixed(1)}B` : `${sign}${value.toFixed(0)}M`;
  }
  if (Math.abs(value) >= 1000) return `${(value / 1000).toFixed(1)}B`;
  return `${value.toFixed(0)}M`;
}

export function ReportTable({ rows, columnHeaders, onDrillDown }: ReportTableProps) {
  return (
    <div style={{ overflow: "auto", border: "1px solid var(--bg-card-border)", borderRadius: "var(--radius-md)", background: "var(--bg-card)" }} className="custom-scroll">
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, fontFeatureSettings: '"tnum"' }}>
        <thead className="sticky-thead">
          <tr>
            <th style={{ padding: "10px 16px", textAlign: "left", fontWeight: 600, color: "var(--text-secondary)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.5px", minWidth: 200 }}>
              Account
            </th>
            {columnHeaders.map(h => (
              <th key={h} style={{ padding: "10px 12px", textAlign: "right", fontWeight: 600, color: h.startsWith("Δ") ? "var(--text-muted)" : "var(--text-secondary)", fontSize: 11, minWidth: 100 }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr
              key={row.key}
              className="table-row-hover"
              style={{ borderBottom: "1px solid var(--bg-card-border)", cursor: onDrillDown ? "pointer" : undefined }}
              onClick={() => onDrillDown?.(row.key)}
            >
              <td style={{ padding: "8px 16px", paddingLeft: 16 + row.level * 16, fontWeight: row.isGroup ? 700 : 400, color: "var(--text-primary)" }}>
                {row.label}
              </td>
              {columnHeaders.map(h => {
                const cell = row.cells[h];
                if (!cell) return <td key={h} style={{ padding: "8px 12px", textAlign: "right", color: "var(--text-muted)" }}>—</td>;
                const color = cell.isVariance ? (cell.value >= 0 ? "var(--success)" : "var(--error)") : "var(--text-primary)";
                return (
                  <td key={h} style={{ padding: "8px 12px", textAlign: "right", fontWeight: row.isGroup ? 600 : 400, color }}>
                    {formatCell(cell.value, cell.format, cell.isVariance)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ padding: "8px 16px", fontSize: 10, color: "var(--text-muted)", borderTop: "1px solid var(--bg-card-border)", display: "flex", justifyContent: "space-between" }}>
        <span>{rows.length} rows</span>
        <span>Statement-cube data</span>
      </div>
    </div>
  );
}
