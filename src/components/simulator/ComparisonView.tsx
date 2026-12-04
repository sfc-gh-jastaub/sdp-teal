"use client";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import type { SavedConfig } from "@/hooks/useSimulatorState";
import { calculate } from "@/lib/simulator/calculation-engine";

interface Props {
  savedConfigs: SavedConfig[];
  onSave: (name: string) => void;
  onDelete: (id: string) => void;
  onLoad: (id: string) => void;
}

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toLocaleString()}`;
}

export function ComparisonView({ savedConfigs, onSave, onDelete, onLoad }: Props) {
  const [saveName, setSaveName] = useState("");

  const configsToCompare = savedConfigs.slice(-3);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h3 style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", margin: 0 }}>Configuration Comparison</h3>

      {/* Save current */}
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input
          type="text"
          value={saveName}
          onChange={e => setSaveName(e.target.value)}
          placeholder="Configuration name..."
          style={{
            background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 6,
            padding: "6px 12px", fontSize: 13, color: "var(--text-primary)", flex: 1, maxWidth: 300, outline: "none",
          }}
        />
        <button
          onClick={() => { if (saveName.trim()) { onSave(saveName.trim()); setSaveName(""); } }}
          disabled={!saveName.trim()}
          style={{
            background: "var(--accent)", color: "#fff", border: "none", borderRadius: 6,
            padding: "6px 16px", fontSize: 12, fontWeight: 600, cursor: saveName.trim() ? "pointer" : "not-allowed",
            opacity: saveName.trim() ? 1 : 0.5,
          }}
        >
          Save Current
        </button>
      </div>

      {/* Comparison table */}
      {configsToCompare.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${configsToCompare.length}, 1fr)`, gap: 12 }}>
          {configsToCompare.map(sc => {
            const res = calculate(sc.config);
            return (
              <div key={sc.id} style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{sc.name}</span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button onClick={() => onLoad(sc.id)} style={{ background: "none", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "2px 8px", fontSize: 10, color: "var(--accent)", cursor: "pointer" }}>Load</button>
                    <button onClick={() => onDelete(sc.id)} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: 2 }}><Trash2 size={12} /></button>
                  </div>
                </div>
                <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 8 }}>
                  Saved {new Date(sc.savedAt).toLocaleDateString()}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <Row label="Write Users" value={`${sc.config.company.writeUsers}`} />
                  <Row label="Read Users" value={`${sc.config.company.readOnlyUsers}`} />
                  <Row label="Entities" value={`${sc.config.company.numEntities}`} />
                  <Row label="Platform Credits/mo" value={res.totalMonthlyPlatformCredits.toLocaleString()} />
                  <Row label="AI Credits/mo" value={res.totalMonthlyAICredits.toLocaleString()} />
                  <div style={{ borderTop: "1px solid var(--bg-card-border)", paddingTop: 6, marginTop: 4 }}>
                    <Row label="Monthly Cost" value={fmt(res.totalMonthlyCost)} bold />
                    <Row label="Annual Cost" value={fmt(res.totalAnnualCost)} bold />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {savedConfigs.length === 0 && (
        <div style={{ fontSize: 12, color: "var(--text-muted)", padding: "20px 0", textAlign: "center" }}>
          No saved configurations yet. Use the form above to save the current configuration for comparison.
        </div>
      )}
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}>
      <span style={{ color: "var(--text-muted)" }}>{label}</span>
      <span style={{ color: "var(--text-primary)", fontWeight: bold ? 700 : 500, fontVariantNumeric: "tabular-nums" }}>{value}</span>
    </div>
  );
}
