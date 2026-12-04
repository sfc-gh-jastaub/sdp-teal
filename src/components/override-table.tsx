"use client";
import { useState } from "react";

interface OverrideRow {
  id: string;
  dimensions: Record<string, string>;
  forecast: number;
  override: number | null;
}

interface OverrideTableProps {
  rows: OverrideRow[];
  dimensionLabels: string[];
  metric: string;
  onApply: (overrides: { id: string; value: number }[]) => void;
}

export function OverrideTable({ rows, dimensionLabels, metric, onApply }: OverrideTableProps) {
  const [edits, setEdits] = useState<Record<string, number>>({});

  const handleEdit = (id: string, value: string) => {
    const num = parseFloat(value);
    if (!isNaN(num)) setEdits(prev => ({ ...prev, [id]: num }));
    else {
      const next = { ...edits };
      delete next[id];
      setEdits(next);
    }
  };

  const editCount = Object.keys(edits).length;

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <h3 style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>Override Table — {metric}</h3>
        {editCount > 0 && (
          <button onClick={() => { onApply(Object.entries(edits).map(([id, value]) => ({ id, value }))); setEdits({}); }} className="btn-primary" style={{ fontSize: 12, padding: "6px 14px" }}>
            Apply {editCount} Override{editCount > 1 ? "s" : ""}
          </button>
        )}
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
              {dimensionLabels.map(d => <th key={d} style={{ textAlign: "left", padding: "8px 10px", color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>{d}</th>)}
              <th style={{ textAlign: "right", padding: "8px 10px", color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Forecast</th>
              <th style={{ textAlign: "right", padding: "8px 10px", color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Override</th>
              <th style={{ textAlign: "right", padding: "8px 10px", color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Delta</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => {
              const overrideVal = edits[row.id];
              const delta = overrideVal !== undefined ? ((overrideVal - row.forecast) / row.forecast * 100).toFixed(1) : null;
              const isModified = overrideVal !== undefined;
              return (
                <tr key={row.id} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                  {dimensionLabels.map(d => <td key={d} style={{ padding: "8px 10px", color: "var(--text-primary)" }}>{row.dimensions[d]}</td>)}
                  <td style={{ textAlign: "right", padding: "8px 10px", color: "var(--text-secondary)" }}>{row.forecast.toLocaleString()}</td>
                  <td style={{ textAlign: "right", padding: "8px 10px" }}>
                    <input type="number" placeholder="—" value={edits[row.id] ?? ""} onChange={(e) => handleEdit(row.id, e.target.value)} className={isModified ? "override-cell-modified" : ""} style={{ width: 80, textAlign: "right", background: isModified ? "rgba(245,158,11,0.15)" : "var(--bg-primary)", border: `1px solid ${isModified ? "var(--warning)" : "var(--bg-card-border)"}`, borderRadius: 4, padding: "4px 6px", color: "var(--text-primary)", fontSize: 12 }} />
                  </td>
                  <td style={{ textAlign: "right", padding: "8px 10px", color: delta !== null ? (Number(delta) >= 0 ? "var(--success)" : "var(--error)") : "var(--text-muted)", fontWeight: 600 }}>
                    {delta !== null ? `${Number(delta) >= 0 ? "+" : ""}${delta}%` : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
