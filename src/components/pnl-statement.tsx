"use client";
import { useState, useMemo } from "react";
import { CURRENCY_CODE } from "@/lib/planning-constants";
import { LineageButton } from "@/components/lineage/lineage-panel";

// Excel-style financial statement grid with expand/collapse tree rows
// Matches TimePlanningGrid density: 11px tnum font, sticky left, hover, dense rows

export interface PnlRow {
  id: string;
  label: string;
  level: number;
  isTotal: boolean;
  isSeparator?: boolean;
  isCalculated?: boolean;
  isGroup?: boolean;
  children?: string[];
  values: Record<string, number>;
}

interface PnlStatementProps {
  rows: PnlRow[];
  versionColumns: string[];
  showDelta?: boolean;
  baseVersion?: string;
  currency: string;
  title?: string;
  showPctOfRevenue?: boolean;
  revenueKey?: string;
  defaultExpanded?: boolean;
}

export function PnlStatement({
  rows,
  versionColumns,
  showDelta = true,
  baseVersion,
  currency,
  title,
  showPctOfRevenue = false,
  revenueKey = "rev",
  defaultExpanded = false,
}: PnlStatementProps) {
  // Start collapsed unless defaultExpanded (Financial Statements opens fully expanded)
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    const groups = new Set<string>();
    if (defaultExpanded) return groups;
    for (const r of rows) { if (r.children && r.children.length > 0) groups.add(r.id); }
    return groups;
  });
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);

  const deltaBase = baseVersion || versionColumns[0];
  const deltaCompare = versionColumns[versionColumns.length - 1];

  const toggleCollapse = (rowId: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.has(rowId) ? next.delete(rowId) : next.add(rowId);
      return next;
    });
  };

  // Build visible rows (hide children of collapsed groups)
  const visibleRows = useMemo(() => {
    const hidden = new Set<string>();
    for (const row of rows) {
      if (row.children && collapsed.has(row.id)) {
        const collectChildren = (ids: string[]) => {
          for (const id of ids) {
            hidden.add(id);
            const child = rows.find((r) => r.id === id);
            if (child?.children) collectChildren(child.children);
          }
        };
        collectChildren(row.children);
      }
    }
    return rows.filter((r) => !hidden.has(r.id));
  }, [rows, collapsed]);

  // Revenue amount for % of revenue calculation (first version column)
  const revenueAmount = useMemo(() => {
    const revRow = rows.find((r) => r.id === revenueKey);
    if (!revRow) return 0;
    return revRow.values[versionColumns[0]] || 0;
  }, [rows, revenueKey, versionColumns]);

  const formatAmount = (value: number | undefined) => {
    if (value === undefined || value === null) return "—";
    if (value === 0) return "—";
    const abs = Math.abs(value);
    const formatted =
      abs >= 1e3 ? `${(abs / 1e3).toFixed(1)}B` :
      abs >= 1 ? `${abs.toFixed(1)}M` :
      abs >= 0.001 ? `${(abs * 1e3).toFixed(0)}K` : "0";
    return value < 0 ? `(${formatted})` : formatted;
  };

  const formatDelta = (current: number | undefined, base: number | undefined) => {
    if (!current || !base || base === 0) return null;
    const pct = ((current - base) / Math.abs(base)) * 100;
    return { pct, formatted: `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%` };
  };

  const formatPctRev = (value: number | undefined) => {
    if (!value || !revenueAmount || revenueAmount === 0) return "";
    const pct = (value / Math.abs(revenueAmount)) * 100;
    return `${pct.toFixed(1)}%`;
  };

  const expandAll = () => setCollapsed(new Set());
  const collapseAll = () => {
    const groups = new Set<string>();
    for (const r of rows) { if (r.children && r.children.length > 0) groups.add(r.id); }
    setCollapsed(groups);
  };

  return (
    <div style={{ border: "1px solid var(--bg-card-border)", borderRadius: 6, overflow: "hidden", background: "var(--bg-card)", position: "relative" }}>
      <span className="lineage-corner" style={{ position: "absolute", top: 4, right: 4, zIndex: 3 }}><LineageButton size={22} title={title || "P&L statement"} data={rows} /></span>
      {/* Header bar */}
      {title && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderBottom: "1px solid var(--bg-card-border)", background: "var(--bg-card)" }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{title}</span>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button onClick={expandAll} style={{ fontSize: 10, fontWeight: 600, color: "var(--accent)", background: "transparent", border: "1px solid var(--accent)", borderRadius: 3, padding: "2px 8px", cursor: "pointer" }}>Expand All</button>
            <button onClick={collapseAll} style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", background: "transparent", border: "1px solid var(--bg-card-border)", borderRadius: 3, padding: "2px 8px", cursor: "pointer" }}>Collapse All</button>
            <span style={{ fontSize: 10, color: "var(--text-muted)", background: "var(--bg-secondary)", padding: "2px 6px", borderRadius: 3 }}>
              {visibleRows.length} of {rows.length} rows
            </span>
          </div>
        </div>
      )}

      {/* Grid */}
      <div style={{ overflowX: "auto", maxHeight: "calc(100vh - 280px)", overflowY: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, fontFeatureSettings: '"tnum"', lineHeight: 1.2 }}>
          <thead className="sticky-thead">
            <tr>
              <th style={{
                position: "sticky", left: 0, zIndex: 3, background: "var(--bg-card)",
                padding: "6px 12px", textAlign: "left", fontWeight: 600, color: "var(--text-muted)",
                fontSize: 10, letterSpacing: "0.3px", minWidth: 220, borderBottom: "2px solid var(--bg-card-border)",
                borderRight: "1px solid var(--bg-card-border)",
              }}>
                ACCOUNT
              </th>
              <th style={{
                padding: "6px 6px", textAlign: "center", fontWeight: 600, fontSize: 10,
                color: "var(--text-muted)", width: 60, minWidth: 60,
                borderBottom: "2px solid var(--bg-card-border)",
                borderRight: "1px solid var(--bg-card-border)",
              }}>
                SRC
              </th>
              {versionColumns.map((col, i) => (
                <th key={col} style={{
                  padding: "6px 10px", textAlign: "right", fontWeight: 600, fontSize: 10,
                  color: i === 0 ? "var(--text-primary)" : "var(--text-secondary)",
                  minWidth: 100, borderBottom: "2px solid var(--bg-card-border)",
                  letterSpacing: "0.2px",
                }}>
                  {col}
                </th>
              ))}
              {showDelta && versionColumns.length > 1 && (
                <th style={{
                  padding: "6px 10px", textAlign: "right", fontWeight: 600, fontSize: 10,
                  color: "var(--text-muted)", minWidth: 70, borderBottom: "2px solid var(--bg-card-border)",
                  borderLeft: "1px solid var(--bg-card-border)",
                }}>
                  Δ %
                </th>
              )}
              {showPctOfRevenue && (
                <th style={{
                  padding: "6px 10px", textAlign: "right", fontWeight: 600, fontSize: 10,
                  color: "var(--text-muted)", minWidth: 60, borderBottom: "2px solid var(--bg-card-border)",
                  borderLeft: "1px solid var(--bg-card-border)",
                }}>
                  % Rev
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => {
              const isHovered = hoveredRow === row.id;
              const hasChildren = row.children && row.children.length > 0;
              const isCollapsed = collapsed.has(row.id);
              const delta = showDelta && versionColumns.length > 1
                ? formatDelta(row.values[deltaCompare], row.values[deltaBase])
                : null;

              return (
                <tr
                  key={row.id}
                  onMouseEnter={() => setHoveredRow(row.id)}
                  onMouseLeave={() => setHoveredRow(null)}
                  style={{
                    borderBottom: row.isSeparator
                      ? "2px solid var(--bg-card-border)"
                      : "1px solid rgba(230,232,236,0.5)",
                    background: row.isTotal
                      ? "var(--bg-secondary)"
                      : isHovered
                        ? "var(--bg-hover)"
                        : "transparent",
                    transition: "background 0.08s",
                  }}
                >
                  {/* Account label — sticky */}
                  <td style={{
                    position: "sticky", left: 0, zIndex: 2,
                    background: row.isTotal
                      ? "var(--bg-secondary)"
                      : isHovered
                        ? "var(--bg-hover)"
                        : "var(--bg-card)",
                    padding: "5px 12px",
                    paddingLeft: `${12 + row.level * 16}px`,
                    fontWeight: row.isTotal || row.level === 0 ? 600 : 400,
                    color: "var(--text-primary)",
                    fontSize: 11,
                    borderRight: "1px solid var(--bg-card-border)",
                    whiteSpace: "nowrap",
                    boxShadow: "2px 0 4px rgba(0,0,0,0.02)",
                  }}>
                    {hasChildren && (
                      <span
                        onClick={() => toggleCollapse(row.id)}
                        style={{
                          cursor: "pointer", marginRight: 5, display: "inline-flex",
                          alignItems: "center", justifyContent: "center",
                          width: 14, height: 14, borderRadius: 2,
                          border: "1px solid var(--bg-card-border)",
                          background: "var(--bg-secondary)",
                          fontSize: 10, fontWeight: 700, lineHeight: 1,
                          color: "var(--text-muted)", userSelect: "none",
                        }}
                      >
                        {isCollapsed ? "+" : "\u2212"}
                      </span>
                    )}
                    {!hasChildren && row.level > 0 && (
                      <span style={{ marginRight: 5, display: "inline-block", width: 9 }} />
                    )}
                    {row.label}
                  </td>

                  {/* Source column */}
                  <td style={{
                    padding: "5px 6px", textAlign: "center", width: 60, minWidth: 60,
                    borderRight: "1px solid var(--bg-card-border)",
                  }}>
                    {row.isCalculated ? (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                        <span style={{ color: "#f59e0b", fontSize: 8, lineHeight: 1 }}>{"\u25CF"}</span>
                        <span style={{ fontSize: 8, color: "var(--text-muted)" }}>Calc</span>
                      </span>
                    ) : row.isGroup ? null : (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                        <span style={{ color: "var(--accent)", fontSize: 8, lineHeight: 1 }}>{"\u25CF"}</span>
                        <span style={{ fontSize: 8, color: "var(--text-muted)" }}>GL</span>
                      </span>
                    )}
                  </td>

                  {/* Version columns */}
                  {versionColumns.map((col) => {
                    const val = row.values[col];
                    return (
                      <td key={col} style={{
                        padding: "5px 10px", textAlign: "right",
                        fontWeight: row.isTotal ? 600 : 400,
                        color: val !== undefined && val < 0 ? "var(--error)" : "var(--text-primary)",
                        fontSize: 11,
                      }}>
                        {formatAmount(val)}
                      </td>
                    );
                  })}

                  {/* Delta column */}
                  {showDelta && versionColumns.length > 1 && (
                    <td style={{
                      padding: "5px 10px", textAlign: "right",
                      borderLeft: "1px solid var(--bg-card-border)",
                      fontSize: 10, fontWeight: 500,
                      color: delta
                        ? delta.pct >= 0 ? "var(--success, #22c55e)" : "var(--error)"
                        : "var(--text-muted)",
                    }}>
                      {delta ? delta.formatted : "—"}
                    </td>
                  )}

                  {/* % of Revenue column */}
                  {showPctOfRevenue && (
                    <td style={{
                      padding: "5px 10px", textAlign: "right",
                      borderLeft: "1px solid var(--bg-card-border)",
                      fontSize: 10, color: "var(--text-muted)", fontWeight: 400,
                    }}>
                      {formatPctRev(row.values[versionColumns[0]])}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer */}
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        padding: "5px 12px", borderTop: "1px solid var(--bg-card-border)",
        fontSize: 10, color: "var(--text-muted)",
      }}>
        <span>{visibleRows.length} rows · {versionColumns.length} versions</span>
        <span style={{ fontFeatureSettings: '"tnum"' }}>Amounts in {CURRENCY_CODE}M</span>
      </div>
    </div>
  );
}
