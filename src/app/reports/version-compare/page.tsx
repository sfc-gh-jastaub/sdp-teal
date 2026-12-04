"use client";
import { useState, useEffect, useCallback, useMemo } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { CONFIG } from "@/lib/industry-config-data";
import { fmtBig } from "@/components/reports/pro/cube";

interface DiffCell { accountCode: string; accountName: string; periodKey: string; baseValue: number; compareValue: number; delta: number; deltaPct: number; }

const versionOptions = CONFIG.versions.map(v => v.id);

export default function VersionComparePage() {
  const [baseVersion, setBaseVersion] = useState(versionOptions[0] || "actuals");
  const [compareVersion, setCompareVersion] = useState(versionOptions[1] || "working");
  const [diff, setDiff] = useState<DiffCell[]>([]);
  const [loading, setLoading] = useState(false);
  const [minDelta, setMinDelta] = useState(0);

  const fetchDiff = useCallback(async () => {
    if (baseVersion === compareVersion) return;
    setLoading(true);
    try {
      const data = await apiFetch<DiffCell[]>(`/api/versions/compare?base=${baseVersion}&compare=${compareVersion}`);
      setDiff(data || []);
    } catch { setDiff([]); } finally { setLoading(false); }
  }, [baseVersion, compareVersion]);

  useEffect(() => { fetchDiff(); }, [fetchDiff]);

  const filtered = useMemo(() => {
    if (minDelta <= 0) return diff;
    return diff.filter(d => Math.abs(d.delta) >= minDelta);
  }, [diff, minDelta]);

  const stats = useMemo(() => {
    const changed = diff.filter(d => d.delta !== 0);
    const revDelta = diff.filter(d => d.accountCode.startsWith("rev")).reduce((s, d) => s + d.delta, 0);
    const biggest = [...diff].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 10);
    return { total: diff.length, changed: changed.length, changePct: diff.length > 0 ? (changed.length / diff.length * 100) : 0, revDelta, biggest };
  }, [diff]);

  const cellBg = (delta: number, maxDelta: number) => {
    if (delta === 0) return "transparent";
    const intensity = Math.min(Math.abs(delta) / (maxDelta || 1), 1);
    const alpha = 0.1 + intensity * 0.4;
    return delta > 0 ? `rgba(22, 101, 52, ${alpha})` : `rgba(153, 27, 27, ${alpha})`;
  };

  const maxDelta = Math.max(...diff.map(d => Math.abs(d.delta)), 1);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <h1 style={{ font: "var(--font-heading)", color: "var(--text-primary)", margin: 0 }}>Version Comparison</h1>
        <p style={{ font: "var(--font-body)", color: "var(--text-muted)", marginTop: 4 }}>
          Cell-level change highlighting between any two plan versions.
        </p>
      </div>

      <div style={{ display: "flex", gap: 12, alignItems: "end" }}>
        <div>
          <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", display: "block", marginBottom: 4 }}>Base Version</label>
          <select value={baseVersion} onChange={(e) => setBaseVersion(e.target.value)}
            style={{ padding: "6px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4 }}>
            {versionOptions.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
        <span style={{ fontSize: 18, color: "var(--text-muted)", paddingBottom: 4 }}>vs</span>
        <div>
          <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", display: "block", marginBottom: 4 }}>Compare Version</label>
          <select value={compareVersion} onChange={(e) => setCompareVersion(e.target.value)}
            style={{ padding: "6px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4 }}>
            {versionOptions.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", display: "block", marginBottom: 4 }}>Min Delta</label>
          <input type="number" value={minDelta} onChange={(e) => setMinDelta(parseFloat(e.target.value) || 0)}
            style={{ width: 100, padding: "6px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4 }} />
        </div>
      </div>

      {/* Summary Panel */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16, textAlign: "center" }}>
          <div style={{ fontSize: 24, fontWeight: 700, color: "var(--text-primary)" }}>{stats.changed.toLocaleString()}</div>
          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Cells Changed ({stats.changePct.toFixed(1)}%)</div>
        </div>
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16, textAlign: "center" }}>
          <div style={{ fontSize: 24, fontWeight: 700, color: stats.revDelta >= 0 ? "#166534" : "#991b1b" }}>{stats.revDelta >= 0 ? "+" : "−"}{fmtBig(Math.abs(stats.revDelta))}</div>
          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Revenue Impact</div>
        </div>
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16, textAlign: "center" }}>
          <div style={{ fontSize: 24, fontWeight: 700, color: "var(--text-primary)" }}>{stats.total.toLocaleString()}</div>
          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Total Cells</div>
        </div>
      </div>

      {/* Diff Grid */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16, overflow: "auto", maxHeight: 500 }}>
        {loading ? (
          <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>Loading diff...</div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>
            {baseVersion === compareVersion ? "Select different versions to compare." : "No differences found (or no data loaded yet)."}
          </div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
            <thead>
              <tr style={{ background: "var(--bg-page)" }}>
                {["Account", "Period", "Base", "Compare", "Delta", "Delta %"].map(h => (
                  <th key={h} style={{ padding: "4px 8px", textAlign: h === "Account" || h === "Period" ? "left" : "right", fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 200).map((d, i) => (
                <tr key={i} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                  <td style={{ padding: "4px 8px", fontWeight: 500 }}>{d.accountCode}</td>
                  <td style={{ padding: "4px 8px" }}>{d.periodKey}</td>
                  <td style={{ padding: "4px 8px", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{d.baseValue.toLocaleString()}</td>
                  <td style={{ padding: "4px 8px", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{d.compareValue.toLocaleString()}</td>
                  <td style={{ padding: "4px 8px", textAlign: "right", fontVariantNumeric: "tabular-nums", fontWeight: 600, background: cellBg(d.delta, maxDelta), color: d.delta > 0 ? "#166534" : d.delta < 0 ? "#991b1b" : "var(--text-muted)" }}>
                    {d.delta > 0 ? "+" : ""}{d.delta.toLocaleString()}
                  </td>
                  <td style={{ padding: "4px 8px", textAlign: "right", fontVariantNumeric: "tabular-nums", color: "var(--text-muted)" }}>
                    {d.deltaPct !== 0 ? `${d.deltaPct > 0 ? "+" : ""}${d.deltaPct.toFixed(1)}%` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
