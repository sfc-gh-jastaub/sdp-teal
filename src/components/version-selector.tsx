"use client";
import { useState } from "react";
import { Lock } from "lucide-react";
import type { PlanVersion } from "@/lib/planning-context";

interface VersionSelectorProps {
  versions: PlanVersion[];
  selected: number;
  onSelect: (versionId: number) => void;
  onCompare?: (versionIds: number[]) => void;
  showCompareMode?: boolean;
}

export function VersionSelector({ versions, selected, onSelect, onCompare, showCompareMode = false }: VersionSelectorProps) {
  const [compareMode, setCompareMode] = useState(false);
  const [compareSelection, setCompareSelection] = useState<number[]>([]);

  const typeIcon = (type: string) => {
    switch (type) {
      case "ACTUALS": return "GL";
      case "BASELINE": return "ML";
      case "FORECAST": return "FC";
      default: return "PL";
    }
  };

  const toggleCompare = (id: number) => {
    setCompareSelection((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id]
    );
  };

  return (
    <div style={{ padding: "12px 0" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
        <span style={{ fontSize: "11px", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px", color: "var(--text-muted)" }}>Version</span>
        {showCompareMode && (
          <button
            onClick={() => { setCompareMode(!compareMode); if (compareMode && onCompare) onCompare(compareSelection); }}
            style={{ background: "none", border: "1px solid var(--bg-card-border)", borderRadius: "4px", fontSize: "11px", padding: "2px 8px", cursor: "pointer", color: compareMode ? "var(--accent)" : "var(--text-muted)" }}
          >
            {compareMode ? "Apply Compare" : "Compare"}
          </button>
        )}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
        {versions.map((v) => (
          <button
            key={v.id}
            onClick={() => compareMode ? toggleCompare(v.id) : onSelect(v.id)}
            style={{
              display: "flex", alignItems: "center", gap: "8px",
              padding: "8px 12px", borderRadius: "6px", border: "none", cursor: "pointer", textAlign: "left", width: "100%",
              backgroundColor: (compareMode ? compareSelection.includes(v.id) : v.id === selected) ? "rgba(41,181,232,0.12)" : "transparent",
              color: "var(--text-primary)", fontSize: "13px", transition: "background-color 0.15s",
            }}
          >
            <span>{typeIcon(v.type)}</span>
            <span style={{ flex: 1 }}>{v.label}</span>
            {v.locked && <Lock size={10} style={{ color: "var(--text-muted)" }} />}
            {v.switchoverPeriod && <span style={{ fontSize: "9px", color: "var(--text-muted)" }}>≥{v.switchoverPeriod}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
