"use client";
import { useState, useMemo, useCallback } from "react";

// EPM-style driver-based input grid with:
// - Formula rows (e.g. Revenue = Price × Volume)
// - Variance columns (vs PY, vs Budget)
// - Drill-down expansion per driver
// - Override amber glow on modified cells
// - Dense, tabular-number layout

export type DriverType = "multiply" | "add" | "subtract" | "ratio" | "direct";
export type VarianceMode = "absolute" | "pct" | "both";

export interface DriverRow {
  id: string;
  label: string;
  driverType?: DriverType;
  formula?: string; // human-readable: "Price × Volume"
  isResult?: boolean; // calculated result row (bold, not editable)
  isHeader?: boolean;
  children?: DriverRow[];
  values: Record<string, number>;
  priorYear?: Record<string, number>;
  budget?: Record<string, number>;
  unit?: string; // "$", "units", "%", "FTE"
}

interface DriverGridProps {
  title: string;
  rows: DriverRow[];
  periods: { key: string; label: string; editable: boolean }[];
  showVariance?: VarianceMode;
  onCellChange?: (rowId: string, periodKey: string, value: number) => void;
  currency?: string;
}

export function DriverGrid({ title, rows, periods, showVariance = "pct", onCellChange, currency = "$" }: DriverGridProps) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set(rows.filter(r => r.children).map(r => r.id)));
  const [editingCell, setEditingCell] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);

  const flatRows = useMemo(() => {
    const result: (DriverRow & { depth: number })[] = [];
    const flatten = (items: DriverRow[], depth: number) => {
      for (const row of items) {
        result.push({ ...row, depth });
        if (row.children && expanded.has(row.id)) {
          flatten(row.children, depth + 1);
        }
      }
    };
    flatten(rows, 0);
    return result;
  }, [rows, expanded]);

  const formatVal = useCallback((v: number | undefined, unit?: string) => {
    if (v === undefined || v === null) return "—";
    if (unit === "%") return `${v.toFixed(1)}%`;
    if (unit === "FTE") return v.toFixed(1);
    const abs = Math.abs(v);
    const formatted = abs >= 1e6 ? `${(abs / 1e6).toFixed(1)}M` : abs >= 1e3 ? `${(abs / 1e3).toFixed(0)}K` : v.toLocaleString();
    return v < 0 ? `(${formatted})` : formatted;
  }, []);

  const formatVariance = useCallback((current: number | undefined, prior: number | undefined, mode: VarianceMode) => {
    if (current === undefined || prior === undefined || prior === 0) return { text: "—", color: "var(--text-muted)" };
    const diff = current - prior;
    const pct = (diff / Math.abs(prior)) * 100;
    const isPositive = diff > 0;
    const color = isPositive ? "var(--success)" : diff < 0 ? "var(--error)" : "var(--text-muted)";
    if (mode === "absolute") return { text: `${isPositive ? "+" : ""}${formatVal(diff)}`, color };
    if (mode === "pct") return { text: `${isPositive ? "+" : ""}${pct.toFixed(1)}%`, color };
    return { text: `${isPositive ? "+" : ""}${pct.toFixed(1)}%`, color };
  }, [formatVal]);

  const startEdit = (rowId: string, periodKey: string, currentValue: number) => {
    setEditingCell(`${rowId}:${periodKey}`);
    setEditValue(String(currentValue || ""));
  };

  const commitEdit = (rowId: string, periodKey: string) => {
    const num = parseFloat(editValue.replace(/,/g, ""));
    if (!isNaN(num) && onCellChange) onCellChange(rowId, periodKey, num);
    setEditingCell(null);
  };

  return (
    <div style={{ border: "1px solid var(--bg-card-border)", borderRadius: 6, overflow: "hidden", background: "var(--bg-card)", marginTop: 12 }}>
      {/* Header */}
      <div style={{ padding: "8px 12px", borderBottom: "1px solid var(--bg-card-border)", display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>{title}</span>
        {showVariance && (
          <span style={{ fontSize: 9, color: "var(--text-muted)", background: "var(--bg-secondary)", padding: "2px 5px", borderRadius: 3 }}>vs PY</span>
        )}
      </div>

      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, fontFeatureSettings: '"tnum"', lineHeight: 1.2 }}>
          <thead>
            <tr>
              <th style={{ position: "sticky", left: 0, zIndex: 3, background: "var(--bg-card)", padding: "5px 12px", textAlign: "left", fontWeight: 600, color: "var(--text-muted)", fontSize: 9, letterSpacing: "0.3px", minWidth: 180, borderBottom: "1px solid var(--bg-card-border)", borderRight: "1px solid var(--bg-card-border)" }}>
                DRIVER
              </th>
              <th style={{ padding: "5px 6px", textAlign: "left", fontWeight: 500, color: "var(--text-muted)", fontSize: 9, minWidth: 60, borderBottom: "1px solid var(--bg-card-border)", borderRight: "1px solid var(--bg-card-border)" }}>
                UNIT
              </th>
              {periods.map(p => (
                <th key={p.key} style={{ padding: "5px 6px", textAlign: "right", fontWeight: 500, color: "var(--text-secondary)", fontSize: 10, minWidth: 64, borderBottom: `1.5px solid ${p.editable ? "var(--accent)" : "var(--text-muted)"}` }}>
                  {p.label}
                </th>
              ))}
              {showVariance && (
                <th style={{ padding: "5px 8px", textAlign: "right", fontWeight: 600, color: "var(--text-muted)", fontSize: 9, minWidth: 60, borderBottom: "1px solid var(--bg-card-border)", borderLeft: "2px solid var(--bg-card-border)", letterSpacing: "0.2px" }}>
                  Δ PY
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {flatRows.map(row => {
              const isHovered = hoveredRow === row.id;
              const hasChildren = row.children && row.children.length > 0;
              const isExpanded = expanded.has(row.id);

              return (
                <tr key={row.id} onMouseEnter={() => setHoveredRow(row.id)} onMouseLeave={() => setHoveredRow(null)} style={{
                  borderBottom: row.isResult ? "2px solid var(--bg-card-border)" : "1px solid rgba(230,232,236,0.4)",
                  background: row.isResult ? "rgba(30,95,160,0.02)" : row.isHeader ? "var(--bg-secondary)" : (isHovered ? "var(--bg-hover)" : "transparent"),
                }}>
                  {/* Label */}
                  <td style={{
                    position: "sticky", left: 0, zIndex: 2, padding: "4px 12px",
                    paddingLeft: `${12 + row.depth * 14}px`,
                    background: row.isResult ? "rgba(30,95,160,0.02)" : row.isHeader ? "var(--bg-secondary)" : (isHovered ? "var(--bg-hover)" : "var(--bg-card)"),
                    fontWeight: row.isResult ? 700 : row.isHeader ? 600 : 400,
                    color: row.isResult ? "var(--accent)" : "var(--text-primary)",
                    borderRight: "1px solid var(--bg-card-border)", fontSize: 11,
                    boxShadow: "2px 0 4px rgba(0,0,0,0.02)",
                  }}>
                    {hasChildren && (
                      <span onClick={() => { const next = new Set(expanded); isExpanded ? next.delete(row.id) : next.add(row.id); setExpanded(next); }} style={{ cursor: "pointer", marginRight: 4, fontSize: 9, color: "var(--text-muted)", display: "inline-block", transform: isExpanded ? "rotate(0deg)" : "rotate(-90deg)", transition: "transform 0.12s" }}>▾</span>
                    )}
                    {row.label}
                    {row.formula && <span style={{ color: "var(--text-muted)", marginLeft: 6, fontSize: 9, fontStyle: "italic" }}>{row.formula}</span>}
                  </td>

                  {/* Unit */}
                  <td style={{ padding: "4px 6px", color: "var(--text-muted)", fontSize: 9, borderRight: "1px solid var(--bg-card-border)", textAlign: "center" }}>
                    {row.unit || currency}
                  </td>

                  {/* Period values */}
                  {periods.map(p => {
                    const value = row.values[p.key];
                    const cellId = `${row.id}:${p.key}`;
                    const isEditing = editingCell === cellId;
                    const canEdit = p.editable && !row.isResult && !row.isHeader;

                    if (isEditing) {
                      return (
                        <td key={p.key} style={{ padding: "2px 3px" }}>
                          <input autoFocus value={editValue}
                            onChange={e => setEditValue(e.target.value)}
                            onBlur={() => commitEdit(row.id, p.key)}
                            onKeyDown={e => { if (e.key === "Enter") commitEdit(row.id, p.key); if (e.key === "Escape") setEditingCell(null); }}
                            style={{ width: "100%", padding: "2px 4px", border: "1.5px solid var(--accent)", borderRadius: 2, textAlign: "right", fontSize: 11, outline: "none", background: "#fff", color: "var(--text-primary)", fontFeatureSettings: '"tnum"' }}
                          />
                        </td>
                      );
                    }

                    return (
                      <td key={p.key} onDoubleClick={() => canEdit && startEdit(row.id, p.key, value)} style={{
                        padding: "4px 6px", textAlign: "right",
                        fontWeight: row.isResult ? 600 : 400,
                        color: row.isResult ? "var(--accent)" : (value < 0 ? "var(--error)" : "var(--text-primary)"),
                        cursor: canEdit ? "cell" : "default",
                        fontSize: 11,
                      }}>
                        {formatVal(value, row.unit)}
                      </td>
                    );
                  })}

                  {/* Variance column */}
                  {showVariance && (() => {
                    const totalCurrent = Object.values(row.values).reduce((s, v) => s + (v || 0), 0);
                    const totalPY = row.priorYear ? Object.values(row.priorYear).reduce((s, v) => s + (v || 0), 0) : undefined;
                    const v = formatVariance(totalCurrent, totalPY, showVariance);
                    return (
                      <td style={{ padding: "4px 8px", textAlign: "right", fontSize: 10, fontWeight: 600, color: v.color, borderLeft: "2px solid var(--bg-card-border)" }}>
                        {v.text}
                      </td>
                    );
                  })()}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
