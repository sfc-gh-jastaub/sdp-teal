"use client";
import { useMemo } from "react";

interface AiRecommendation {
  rowId: string;
  rowLabel: string;
  periodKey: string;
  periodLabel: string;
  currentValue: number;
  suggestedValue: number;
  rationale?: string;
  rowType?: string;
}

interface AiTriagePanelProps {
  recommendations: AiRecommendation[];
  anomalyCount: number;
  onAccept: (rowId: string, periodKey: string) => void;
  onDismiss: (rowId: string, periodKey: string) => void;
  onAcceptAll: () => void;
  onDismissAll: () => void;
  onClose: () => void;
  formatValue: (v: number | undefined, rowType?: string) => string;
}

export function AiTriagePanel({ recommendations, anomalyCount, onAccept, onDismiss, onAcceptAll, onDismissAll, onClose, formatValue }: AiTriagePanelProps) {
  const grouped = useMemo(() => {
    const map = new Map<string, AiRecommendation[]>();
    for (const rec of recommendations) {
      const existing = map.get(rec.rowLabel) || [];
      existing.push(rec);
      map.set(rec.rowLabel, existing);
    }
    return Array.from(map.entries());
  }, [recommendations]);

  const netImpact = recommendations.reduce((s, r) => s + (r.suggestedValue - r.currentValue), 0);

  return (
    <div className="ai-triage-panel">
      {/* Header */}
      <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--bg-card-border)", flexShrink: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>Cortex AI Review</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
              {recommendations.length} recommendation{recommendations.length !== 1 ? "s" : ""}
              {anomalyCount > 0 && <> · <span style={{ color: "var(--warning)" }}>{anomalyCount} flag{anomalyCount !== 1 ? "s" : ""}</span></>}
            </div>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 16, color: "var(--text-muted)", cursor: "pointer", padding: "2px 6px" }}>×</button>
        </div>

        {/* Summary stats */}
        <div style={{ display: "flex", gap: 12, marginTop: 10 }}>
          <div style={{ flex: 1, padding: "6px 10px", borderRadius: 6, background: "var(--bg-secondary)", textAlign: "center" }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "var(--accent)", fontFeatureSettings: '"tnum"' }}>{recommendations.length}</div>
            <div style={{ fontSize: 9, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>Pending</div>
          </div>
          <div style={{ flex: 1, padding: "6px 10px", borderRadius: 6, background: "var(--bg-secondary)", textAlign: "center" }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: netImpact >= 0 ? "var(--success)" : "var(--text-secondary)", fontFeatureSettings: '"tnum"' }}>
              {netImpact >= 0 ? "+" : ""}{formatValue(netImpact)}
            </div>
            <div style={{ fontSize: 9, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>Net Impact</div>
          </div>
        </div>

        {/* Bulk actions */}
        {recommendations.length > 0 && (
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button onClick={onAcceptAll} style={{ flex: 1, padding: "6px 0", fontSize: 11, fontWeight: 600, background: "var(--accent)", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
              Accept All ({recommendations.length})
            </button>
            <button onClick={onDismissAll} style={{ flex: 1, padding: "6px 0", fontSize: 11, fontWeight: 500, background: "transparent", color: "var(--text-muted)", border: "1px solid var(--bg-card-border)", borderRadius: 6, cursor: "pointer" }}>
              Dismiss All
            </button>
          </div>
        )}
      </div>

      {/* Recommendation list */}
      <div style={{ flex: 1, overflow: "auto", padding: "8px 0" }}>
        {grouped.map(([rowLabel, recs]) => (
          <div key={rowLabel}>
            {/* Row group header */}
            <div style={{ padding: "6px 18px 4px", fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.3 }}>
              {rowLabel}
            </div>
            {/* Individual recommendations */}
            {recs.map(rec => {
              const delta = rec.suggestedValue - rec.currentValue;
              const pct = rec.currentValue !== 0 ? ((delta / Math.abs(rec.currentValue)) * 100) : 0;
              return (
                <div key={`${rec.rowId}:${rec.periodKey}`} style={{ padding: "8px 18px", borderBottom: "1px solid rgba(230,232,236,0.4)" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                    <span style={{ fontSize: 11, fontWeight: 500, color: "var(--text-primary)" }}>{rec.periodLabel}</span>
                    <span style={{ fontSize: 11, fontWeight: 600, fontFeatureSettings: '"tnum"', color: delta >= 0 ? "var(--success)" : "var(--text-secondary)" }}>
                      {delta >= 0 ? "+" : ""}{pct.toFixed(1)}%
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, fontFeatureSettings: '"tnum"', color: "var(--text-secondary)", marginBottom: 6 }}>
                    <span>{formatValue(rec.currentValue, rec.rowType)}</span>
                    <span style={{ color: "var(--text-muted)" }}>→</span>
                    <span style={{ fontWeight: 600, color: "var(--accent)" }}>{formatValue(rec.suggestedValue, rec.rowType)}</span>
                    <span style={{ color: "var(--text-muted)", fontSize: 10 }}>({delta >= 0 ? "+" : ""}{formatValue(delta, rec.rowType)})</span>
                  </div>
                  {rec.rationale && (
                    <p style={{ fontSize: 10, color: "var(--text-muted)", lineHeight: 1.5, margin: "0 0 6px", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as const, overflow: "hidden" }}>
                      {rec.rationale}
                    </p>
                  )}
                  <div style={{ display: "flex", gap: 6 }}>
                    <button onClick={() => onAccept(rec.rowId, rec.periodKey)} style={{ fontSize: 10, fontWeight: 600, padding: "3px 10px", borderRadius: 4, background: "var(--accent)", color: "#fff", border: "none", cursor: "pointer" }}>
                      Accept
                    </button>
                    <button onClick={() => onDismiss(rec.rowId, rec.periodKey)} style={{ fontSize: 10, fontWeight: 500, padding: "3px 10px", borderRadius: 4, background: "transparent", color: "var(--text-muted)", border: "1px solid var(--bg-card-border)", cursor: "pointer" }}>
                      Dismiss
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ))}

        {recommendations.length === 0 && (
          <div style={{ padding: "40px 18px", textAlign: "center" }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>✓</div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>All clear</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>No pending AI recommendations.</div>
          </div>
        )}
      </div>
    </div>
  );
}
