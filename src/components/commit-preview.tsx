"use client";
import { useState } from "react";
import { AffectedCell, BreakbackResult } from "@/lib/spread-back";

interface CommitPreviewProps {
  result: BreakbackResult;
  versionName: string;
  onConfirm: () => Promise<void>;
  onCancel: () => void;
}

function formatNum(v: number): string {
  if (Math.abs(v) >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return v.toFixed(2);
}

export function CommitPreview({ result, versionName, onConfirm, onCancel }: CommitPreviewProps) {
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);

  const allCells = [...result.directEdits, ...result.breakbackCells];

  const handleConfirm = async () => {
    setSaving(true);
    try {
      await onConfirm();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{
      position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 1000,
      background: "var(--bg-card)", borderTop: "2px solid var(--accent)",
      padding: "16px 24px", maxHeight: expanded ? "60vh" : "auto", overflowY: "auto",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: 8 }}>
            COMMIT PREVIEW
          </div>
          <div style={{ fontSize: 12, color: "var(--text-secondary)", display: "flex", gap: 24 }}>
            <span>Direct edits: <strong style={{ color: "var(--accent)" }}>{result.directEdits.length}</strong> cells</span>
            {result.breakbackCells.length > 0 && (
              <span>Breakback affected: <strong style={{ color: "var(--warning)" }}>{result.breakbackCells.length}</strong> cells (proportional allocation)</span>
            )}
            <span>Total: <strong>{result.totalAffected}</strong> cells to be written to {versionName}</span>
          </div>
        </div>
        <button onClick={onCancel} style={{ fontSize: 11, color: "var(--text-muted)", background: "none", border: "none", cursor: "pointer" }}>Cancel</button>
      </div>

      {/* Expand toggle */}
      <button
        onClick={() => setExpanded(!expanded)}
        style={{ fontSize: 11, color: "var(--accent)", background: "none", border: "none", cursor: "pointer", marginTop: 8, padding: 0 }}
      >
        {expanded ? "▾ Hide affected cells" : "▸ Show affected cells..."}
      </button>

      {/* Affected cells table */}
      {expanded && (
        <div style={{ marginTop: 8, maxHeight: 200, overflowY: "auto", border: "1px solid var(--bg-card-border)", borderRadius: 4 }}>
          <table style={{ width: "100%", fontSize: 11, borderCollapse: "collapse", fontVariantNumeric: "tabular-nums" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--bg-card-border)", fontSize: 10, textTransform: "uppercase", color: "var(--text-muted)" }}>
                <th style={{ padding: "4px 8px", textAlign: "left" }}>Cell</th>
                <th style={{ padding: "4px 8px", textAlign: "right" }}>Old Value</th>
                <th style={{ padding: "4px 8px", textAlign: "right" }}>New Value</th>
                <th style={{ padding: "4px 8px", textAlign: "left" }}>Source</th>
              </tr>
            </thead>
            <tbody>
              {allCells.map((cell, i) => (
                <tr key={i} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                  <td style={{ padding: "3px 8px" }}>{cell.key} / {cell.period}</td>
                  <td style={{ padding: "3px 8px", textAlign: "right" }}>{formatNum(cell.oldValue)}</td>
                  <td style={{ padding: "3px 8px", textAlign: "right", fontWeight: 500 }}>{formatNum(cell.newValue)}</td>
                  <td style={{ padding: "3px 8px" }}>
                    <span style={{
                      fontSize: 9, padding: "1px 5px", borderRadius: 3,
                      background: cell.source === "direct" ? "color-mix(in srgb, var(--accent) 15%, transparent)" : "color-mix(in srgb, var(--warning) 15%, transparent)",
                      color: cell.source === "direct" ? "var(--accent)" : "var(--warning)",
                    }}>
                      {cell.source === "direct" ? "Direct edit" : "Breakback"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Action buttons */}
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button
          onClick={handleConfirm}
          disabled={saving}
          style={{
            background: "var(--accent)", color: "#fff", border: "none", borderRadius: 4,
            padding: "8px 16px", fontSize: 12, fontWeight: 600, cursor: saving ? "wait" : "pointer",
            opacity: saving ? 0.7 : 1,
          }}
        >
          {saving ? "Saving..." : `Confirm & Save ${result.totalAffected} cells`}
        </button>
        <button
          onClick={onCancel}
          style={{ background: "transparent", color: "var(--text-muted)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "8px 12px", fontSize: 12, cursor: "pointer" }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
