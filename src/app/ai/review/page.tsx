"use client";
import { useState, useEffect, useCallback, useMemo } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { CONFIDENCE_BAND_COLORS, type ConfidenceBand } from "@/lib/ai/confidence-scorer";

interface AiSuggestion {
  auditId: string; accountId: string; periodKey: string; entityId: string; moduleId: string;
  currentValue: number; suggestedValue: number; suggestionType: string;
  confidenceScore: number; confidenceBand: ConfidenceBand;
  rationale: string; userAction: string; generatedAt: string;
}

export default function AiReviewPage() {
  const [suggestions, setSuggestions] = useState<AiSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filterBand, setFilterBand] = useState<string>("ALL");
  const [filterType, setFilterType] = useState<string>("ALL");
  const [processing, setProcessing] = useState(false);

  const fetchSuggestions = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<AiSuggestion[]>("/api/ai/audit?status=PENDING");
      setSuggestions(data || []);
    } catch { setSuggestions([]); } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchSuggestions(); }, [fetchSuggestions]);

  const filtered = useMemo(() => {
    return suggestions.filter(s => {
      if (filterBand !== "ALL" && s.confidenceBand !== filterBand) return false;
      if (filterType !== "ALL" && s.suggestionType !== filterType) return false;
      return true;
    });
  }, [suggestions, filterBand, filterType]);

  const stats = useMemo(() => {
    const high = suggestions.filter(s => s.confidenceBand === "HIGH").length;
    const medium = suggestions.filter(s => s.confidenceBand === "MEDIUM").length;
    const low = suggestions.filter(s => s.confidenceBand === "LOW").length;
    const avgConf = suggestions.length > 0 ? suggestions.reduce((s, r) => s + r.confidenceScore, 0) / suggestions.length : 0;
    const netImpact = suggestions.reduce((s, r) => s + (r.suggestedValue - r.currentValue), 0);
    return { total: suggestions.length, high, medium, low, avgConf, netImpact };
  }, [suggestions]);

  const toggleSelect = (id: string) => setSelected(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
  const selectAll = () => setSelected(new Set(filtered.map(s => s.auditId)));
  const selectNone = () => setSelected(new Set());

  const handleBatchAction = async (action: string, ids?: string[]) => {
    const targetIds = ids || Array.from(selected);
    if (targetIds.length === 0) return;
    setProcessing(true);
    try {
      await apiFetch("/api/ai/batch-review", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ auditIds: targetIds, action }),
      });
      setSelected(new Set());
      fetchSuggestions();
    } catch (e: any) { alert(e.message); } finally { setProcessing(false); }
  };

  const bandBadge = (band: ConfidenceBand) => {
    const c = CONFIDENCE_BAND_COLORS[band];
    return <span style={{ fontSize: 9, padding: "1px 6px", borderRadius: 3, background: c.bg, color: c.fg, fontWeight: 600 }}>{band}</span>;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <h1 style={{ font: "var(--font-heading)", color: "var(--text-primary)", margin: 0 }}>AI Suggestion Review</h1>
        <p style={{ font: "var(--font-body)", color: "var(--text-muted)", marginTop: 4 }}>
          Bulk approve or reject AI-generated planning suggestions. {stats.total} pending suggestions.
        </p>
      </div>

      {/* Stats Panel */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 8 }}>
        {[
          { label: "Total", value: stats.total, color: "var(--text-primary)" },
          { label: "High Conf", value: stats.high, color: "#166534" },
          { label: "Medium Conf", value: stats.medium, color: "#92400e" },
          { label: "Low Conf", value: stats.low, color: "#991b1b" },
          { label: "Net Impact", value: `${stats.netImpact >= 0 ? "+" : ""}${(stats.netImpact / 1e6).toFixed(1)}M`, color: stats.netImpact >= 0 ? "#166534" : "#991b1b" },
        ].map(s => (
          <div key={s.label} style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 12, textAlign: "center" }}>
            <div style={{ fontSize: 20, fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 10, color: "var(--text-muted)" }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filter + Actions */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", gap: 8 }}>
          <select value={filterBand} onChange={(e) => setFilterBand(e.target.value)}
            style={{ padding: "4px 8px", fontSize: 11, border: "1px solid var(--bg-card-border)", borderRadius: 4 }}>
            <option value="ALL">All Confidence</option>
            <option value="HIGH">HIGH only</option>
            <option value="MEDIUM">MEDIUM only</option>
            <option value="LOW">LOW only</option>
          </select>
          <select value={filterType} onChange={(e) => setFilterType(e.target.value)}
            style={{ padding: "4px 8px", fontSize: 11, border: "1px solid var(--bg-card-border)", borderRadius: 4 }}>
            <option value="ALL">All Types</option>
            <option value="FORECAST">Forecast</option>
            <option value="ANOMALY">Anomaly</option>
            <option value="OPTIMIZATION">Optimization</option>
          </select>
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          <button onClick={() => handleBatchAction("ACCEPTED", filtered.filter(s => s.confidenceBand === "HIGH").map(s => s.auditId))} disabled={processing}
            style={{ background: "#166534", color: "#fff", border: "none", borderRadius: 4, padding: "4px 12px", fontSize: 10, fontWeight: 600, cursor: "pointer" }}>Accept All HIGH</button>
          <button onClick={() => handleBatchAction("REJECTED", filtered.filter(s => s.confidenceBand === "LOW").map(s => s.auditId))} disabled={processing}
            style={{ background: "#991b1b", color: "#fff", border: "none", borderRadius: 4, padding: "4px 12px", fontSize: 10, fontWeight: 600, cursor: "pointer" }}>Reject All LOW</button>
          {selected.size > 0 && (
            <button onClick={() => handleBatchAction("ACCEPTED")} disabled={processing}
              style={{ background: "#1E5FA0", color: "#fff", border: "none", borderRadius: 4, padding: "4px 12px", fontSize: 10, fontWeight: 600, cursor: "pointer" }}>Accept Selected ({selected.size})</button>
          )}
        </div>
      </div>

      {/* Grid */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 12, overflow: "auto", maxHeight: 500 }}>
        {loading ? (
          <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>Loading suggestions...</div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>No pending AI suggestions.</div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
            <thead>
              <tr style={{ background: "var(--bg-page)" }}>
                <th style={{ padding: "4px 6px", width: 30 }}><input type="checkbox" onChange={(e) => e.target.checked ? selectAll() : selectNone()} /></th>
                {["Account", "Period", "Current", "Suggested", "Delta", "Confidence", "Rationale"].map(h => (
                  <th key={h} style={{ padding: "4px 6px", textAlign: h === "Rationale" ? "left" : "right", fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 100).map(s => {
                const delta = s.suggestedValue - s.currentValue;
                return (
                  <tr key={s.auditId} style={{ borderBottom: "1px solid var(--bg-card-border)", background: selected.has(s.auditId) ? "#eff6ff" : "transparent" }}>
                    <td style={{ padding: "4px 6px" }}><input type="checkbox" checked={selected.has(s.auditId)} onChange={() => toggleSelect(s.auditId)} /></td>
                    <td style={{ padding: "4px 6px", textAlign: "right", fontFamily: "monospace" }}>{s.accountId}</td>
                    <td style={{ padding: "4px 6px", textAlign: "right" }}>{s.periodKey}</td>
                    <td style={{ padding: "4px 6px", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{s.currentValue.toLocaleString()}</td>
                    <td style={{ padding: "4px 6px", textAlign: "right", fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{s.suggestedValue.toLocaleString()}</td>
                    <td style={{ padding: "4px 6px", textAlign: "right", color: delta > 0 ? "#166534" : "#991b1b" }}>
                      {delta > 0 ? "+" : ""}{delta.toLocaleString()}
                    </td>
                    <td style={{ padding: "4px 6px", textAlign: "right" }}>{bandBadge(s.confidenceBand)}</td>
                    <td style={{ padding: "4px 6px", fontSize: 10, color: "var(--text-muted)", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {s.rationale || "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
