"use client";
import { useState, useEffect, useCallback } from "react";
import { Lock } from "lucide-react";
import { usePlanning, PlanVersion } from "@/lib/planning-context";
import { CURRENT_FY, fyLabel, fyPeriods } from "@/lib/version-time";
import { apiFetch, IS_PAGES } from "@/lib/api-fetch";
import { fiscalYearOf, fiscalQuarterKey, fyShortOf } from "@/lib/fiscal";
import { DEFAULT_CLOSE_PERIOD } from "@/lib/fiscal";
import { firstOpenPeriod } from "@/lib/version-time";

interface DimMember {
  dimension: string;
  code: string;
  name: string;
  parent: string | null;
  level: number;
  breakbackEnabled: boolean;
}

interface VersionRow {
  id: number;
  label: string;
  type: string;
  locked: boolean;
  switchoverPeriod: string | null;
  isCurrent: boolean;
  createdBy: string;
  createdAt: string;
}

// Business dimensions come from DIM_DIMENSION_MEMBER (names as stored, e.g. "legal_entity");
// TIME and VERSION are system dimensions with their own panels.
const SYSTEM_TABS = [
  { name: "dim_time", label: "Time" },
  { name: "dim_version", label: "Versions" },
];
const titleCase = (n: string) => n.split("_").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

export default function DimensionsPage() {
  const [activeDim, setActiveDim] = useState("dim_time");
  const [allMembers, setAllMembers] = useState<DimMember[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchMembers = useCallback(async () => {
    setLoading(true);
    try {
      const json = await apiFetch<any>(`/api/dims`);
      if (json?.members) setAllMembers(json.members);
    } catch (e) { console.error(e); }
    setLoading(false);
  }, []);

  useEffect(() => { fetchMembers(); }, [fetchMembers]);

  const businessTabs = [...new Set(allMembers.map(m => m.dimension))].map(d => ({ name: d, label: titleCase(d) }));
  const DIMENSION_TABS = [...businessTabs, ...SYSTEM_TABS];
  const isSystem = activeDim === "dim_time" || activeDim === "dim_version";
  const members = allMembers.filter(m => m.dimension === activeDim);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Header */}
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h1 style={{ font: "var(--font-heading)", color: "var(--text-primary)" }}>Dimensions & Versions</h1>
          <span style={{ fontSize: 11, padding: "3px 10px", borderRadius: 12, background: "rgba(30,95,160,0.08)", color: "var(--accent)", fontWeight: 500 }}>Snowflake-backed</span>
        </div>
        <p style={{ font: "var(--font-body)", color: "var(--text-muted)", marginTop: 4 }}>Manage planning dimension members, the Time dimension, and year-free plan versions</p>
      </div>

      {/* Dimension Tabs */}
      <div style={{ display: "flex", gap: 0, borderBottom: "1px solid var(--bg-card-border)" }}>
        {DIMENSION_TABS.map(dim => (
          <button
            key={dim.name}
            onClick={() => setActiveDim(dim.name)}
            style={{
              padding: "10px 20px", fontSize: 13,
              fontWeight: activeDim === dim.name ? 600 : 400,
              color: activeDim === dim.name ? "var(--accent)" : "var(--text-muted)",
              background: "none", border: "none",
              borderBottom: activeDim === dim.name ? "2px solid var(--accent)" : "2px solid transparent",
              cursor: "pointer",
            }}
          >
            {dim.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {activeDim === "dim_version" ? (
        <VersionsPanel />
      ) : activeDim === "dim_time" ? (
        <TimePanel />
      ) : (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: "16px 20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <span style={{ fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)" }}>
              Members {loading && "(loading...)"}
            </span>
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", padding: "6px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>Code</th>
                <th style={{ textAlign: "left", padding: "6px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>Name</th>
                <th style={{ textAlign: "center", padding: "6px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>Level</th>
                <th style={{ textAlign: "center", padding: "6px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>Breakback</th>
              </tr>
            </thead>
            <tbody>
              {members.map(m => (
                <tr key={`${m.dimension}-${m.code}`} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                  <td style={{ padding: "6px 8px", fontFeatureSettings: '"tnum"', fontSize: 11, color: "var(--text-muted)" }}>{m.code}</td>
                  <td style={{ padding: "6px 8px", fontWeight: 500 }}>{m.name}</td>
                  <td style={{ padding: "6px 8px", textAlign: "center", fontSize: 11, color: "var(--text-muted)" }}>{m.level}</td>
                  <td style={{ padding: "6px 8px", textAlign: "center" }}>
                    <span style={{ width: 8, height: 8, borderRadius: "50%", background: m.breakbackEnabled ? "var(--success)" : "var(--text-muted)", display: "inline-block" }} />
                  </td>
                </tr>
              ))}
              {members.length === 0 && !loading && (
                <tr><td colSpan={4} style={{ padding: 16, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>No members found</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Footer */}
      <div style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", gap: 12 }}>
        <span>Source: DIM_DIMENSION_MEMBER · DIM_TIME · FACT_PLAN_VERSION</span>
        <span>·</span>
        <span>{isSystem ? "System Dimension" : `${members.length} members`}</span>
      </div>
    </div>
  );
}

// ─── VERSIONS PANEL ─────────────────────────────────────────
function VersionsPanel() {
  const { versions, setVersions, selectedVersion, setSelectedVersion } = usePlanning();
  const [versionRows, setVersionRows] = useState<VersionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [copySource, setCopySource] = useState<VersionRow | null>(null);
  const [copyName, setCopyName] = useState("");
  const [copySwitchover, setCopySwitchover] = useState("2026-10");

  const fetchVersions = useCallback(async () => {
    setLoading(true);
    try {
      const json = await apiFetch<any>("/api/versions");
      if (json?.versions) {
        setVersionRows(json.versions);
        const mapped: PlanVersion[] = json.versions.map((v: VersionRow) => ({
          id: v.id, label: v.label, type: v.type, locked: v.locked, switchoverPeriod: v.switchoverPeriod,
        }));
        setVersions(mapped);
      }
    } catch (e) { console.error(e); }
    setLoading(false);
  }, [setVersions]);

  useEffect(() => { fetchVersions(); }, [fetchVersions]);

  const openCopyModal = (source: VersionRow) => {
    setCopySource(source);
    setCopyName(`Copy of ${source.label}`);
    setCopySwitchover(source.switchoverPeriod || firstOpenPeriod(DEFAULT_CLOSE_PERIOD));
  };

  const handleCopy = async () => {
    if (!copySource) return;
    try {
      const json = await apiFetch<any>("/api/versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: copyName, switchoverPeriod: copySwitchover, copyFromVersionId: copySource.id }),
      });
      if (json?.versionId) {
        setCopySource(null);
        await fetchVersions();
        setSelectedVersion(json.versionId);
      }
    } catch (e) { console.error(e); }
  };

  const { timePeriods } = usePlanning();
  const MONTH_OPTIONS = timePeriods.length ? timePeriods.map(t => t.period) : fyPeriods(CURRENT_FY);
  const monthLabel = (m: string) => {
    const [y, mo] = m.split("-");
    return ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"][parseInt(mo)-1] + y.slice(2);
  };

  const handleSwitchoverChange = async (versionId: number, newSwitchover: string) => {
    // Optimistic update
    setVersionRows(prev => prev.map(v => v.id === versionId ? { ...v, switchoverPeriod: newSwitchover } : v));
    if (IS_PAGES) return;
    await apiFetch("/api/versions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ versionId, switchoverPeriod: newSwitchover }),
    });
    await fetchVersions();
  };

  const handleSetCurrent = async (versionId: number) => {
    setVersionRows(prev => prev.map(v => ({ ...v, isCurrent: v.id === versionId })));
    if (IS_PAGES) return;
    await apiFetch("/api/versions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ versionId, isCurrent: true }),
    });
    await fetchVersions();
  };

  const toggleLock = async (versionId: number, currentLocked: boolean) => {
    if (IS_PAGES) return;
    await apiFetch("/api/versions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ versionId, locked: !currentLocked }),
    });
    await fetchVersions();
  };

  return (
    <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: "16px 20px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <span style={{ fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)" }}>Plan Versions</span>
          <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>Year-free versions — each spans every year in the Time dimension. Forecasts show Actuals before their switchover month.</p>
        </div>
      </div>

      {loading ? (
        <p style={{ fontSize: 12, color: "var(--text-muted)" }}>Loading versions...</p>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", padding: "6px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>ID</th>
              <th style={{ textAlign: "left", padding: "6px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>Name</th>
              <th style={{ textAlign: "center", padding: "6px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>Type</th>
              <th style={{ textAlign: "center", padding: "6px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>Switchover</th>
              <th style={{ textAlign: "center", padding: "6px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>Status</th>
              <th style={{ textAlign: "center", padding: "6px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>Current</th>
              <th style={{ textAlign: "right", padding: "6px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {versionRows.map(v => (
              <tr key={v.id} style={{ borderBottom: "1px solid var(--bg-card-border)", background: v.id === selectedVersion ? "var(--bg-hover)" : "transparent" }}>
                <td style={{ padding: "6px 8px", fontFeatureSettings: '"tnum"', fontSize: 11, color: "var(--text-muted)" }}>{v.id}</td>
                <td style={{ padding: "6px 8px", fontWeight: 500 }}>{v.label}</td>
                <td style={{ padding: "6px 8px", textAlign: "center" }}>
                  <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 8, background: v.type === "ACTUALS" ? "rgba(16,185,129,0.1)" : v.type === "BASELINE" ? "rgba(139,92,246,0.1)" : v.type === "PLAN" ? "rgba(30,95,160,0.1)" : "rgba(245,158,11,0.1)", color: v.type === "ACTUALS" ? "#10b981" : v.type === "BASELINE" ? "#8B5CF6" : v.type === "PLAN" ? "var(--accent)" : "#f59e0b", fontWeight: 500 }}>
                    {v.type === "ACTUALS" ? "GL" : v.type === "BASELINE" ? "ML Baseline" : v.type === "PLAN" || v.type === "TARGET" ? "Budget" : "Forecast"}
                  </span>
                </td>
                <td style={{ padding: "6px 8px", textAlign: "center", fontFeatureSettings: '"tnum"', fontSize: 11, color: "var(--text-muted)" }}>
                  {v.type !== "FORECAST" ? "—" : (
                    <select
                      value={v.switchoverPeriod || MONTH_OPTIONS[0]}
                      onChange={e => handleSwitchoverChange(v.id, e.target.value)}
                      style={{ fontSize: 11, padding: "2px 6px", border: "1px solid var(--bg-card-border)", borderRadius: 4, background: "var(--bg-primary)", cursor: "pointer", fontFeatureSettings: '"tnum"' }}
                    >
                      {MONTH_OPTIONS.map(m => <option key={m} value={m}>{monthLabel(m)}</option>)}
                    </select>
                  )}
                </td>
                <td style={{ padding: "6px 8px", textAlign: "center" }}>
                  {v.locked ? (
                    <span style={{ fontSize: 10, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 3, justifyContent: "center" }}><Lock size={10} /> Locked</span>
                  ) : (
                    <span style={{ fontSize: 10, color: "var(--success)" }}>● Editable</span>
                  )}
                </td>
                <td style={{ padding: "6px 8px", textAlign: "center" }}>
                  {v.type !== "ACTUALS" && (
                    <input
                      type="checkbox"
                      checked={v.isCurrent}
                      onChange={() => handleSetCurrent(v.id)}
                      style={{ cursor: "pointer", accentColor: "var(--accent)" }}
                    />
                  )}
                </td>
                <td style={{ padding: "6px 8px", textAlign: "right" }}>
                  {v.type !== "ACTUALS" && (
                    <button
                      onClick={() => openCopyModal(v)}
                      style={{ fontSize: 10, padding: "2px 8px", background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, color: "var(--accent)", cursor: "pointer", marginRight: 4, fontWeight: 500 }}
                    >
                      Copy
                    </button>
                  )}
                  {v.type === "FORECAST" && (
                    <button
                      onClick={() => toggleLock(v.id, v.locked)}
                      style={{ fontSize: 10, padding: "2px 8px", background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, color: "var(--text-secondary)", cursor: "pointer", marginRight: 4 }}
                    >
                      {v.locked ? "Unlock" : "Lock"}
                    </button>
                  )}
                  <button
                    onClick={() => setSelectedVersion(v.id)}
                    style={{ fontSize: 10, padding: "2px 8px", background: v.id === selectedVersion ? "var(--accent)" : "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, color: v.id === selectedVersion ? "#fff" : "var(--text-secondary)", cursor: "pointer" }}
                  >
                    {v.id === selectedVersion ? "Active" : "Select"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Copy Modal */}
      {copySource && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
          <div style={{ background: "var(--bg-card)", borderRadius: 12, padding: 24, width: 400, boxShadow: "0 8px 32px rgba(0,0,0,0.2)" }}>
            <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Copy Version</h3>
            <p style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 16 }}>Create a new version from <strong>{copySource.label}</strong></p>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 500, color: "var(--text-muted)", display: "block", marginBottom: 4 }}>Version Name</label>
                <input value={copyName} onChange={e => setCopyName(e.target.value)} style={{ width: "100%", padding: "6px 10px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4, background: "var(--bg-primary)" }} />
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 500, color: "var(--text-muted)", display: "block", marginBottom: 4 }}>Switchover Month (periods &ge; this are editable)</label>
                <input type="month" value={copySwitchover} onChange={e => setCopySwitchover(e.target.value)} style={{ width: "100%", padding: "6px 10px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4, background: "var(--bg-primary)" }} />
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 20, justifyContent: "flex-end" }}>
              <button onClick={() => setCopySource(null)} style={{ padding: "6px 14px", fontSize: 12, background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 6, cursor: "pointer", color: "var(--text-secondary)" }}>Cancel</button>
              <button onClick={handleCopy} style={{ padding: "6px 14px", fontSize: 12, background: "var(--accent)", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", fontWeight: 500 }}>Create Version</button>
            </div>
          </div>
        </div>
      )}

      <div style={{ marginTop: 12, padding: 10, borderRadius: 6, background: "rgba(30,95,160,0.04)", border: "1px solid rgba(30,95,160,0.1)" }}>
        <span style={{ fontSize: 10, color: "var(--accent)", fontWeight: 500 }}>
          ℹ Actuals come from the General Ledger (V_MAPPED_ACTUALS) for closed months. Budget covers full fiscal years. Forecasts hold open months from their switchover month and read closed months from Actuals (V_PLAN_COMPOSED).
        </span>
      </div>
    </div>
  );
}

// ─── TIME PANEL ─────────────────────────────────────────────
interface TimeRow { period: string; fiscalYear: number; quarter: string; label: string; closed: boolean }

function TimePanel() {
  const [rows, setRows] = useState<TimeRow[]>([]);
  const [closePeriod, setClosePeriod] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const json = await apiFetch<any>("/api/time");
      if (json?.periods) { setRows(json.periods); setClosePeriod(json.closePeriod); }
    } catch (e) { console.error(e); }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const moveClose = async (p: string) => {
    setClosePeriod(p);
    setRows(prev => prev.map(r => ({ ...r, closed: r.period <= p })));
    if (IS_PAGES) return;
    setSaving(true);
    await apiFetch("/api/time", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ closePeriod: p }) });
    setSaving(false);
  };

  const years = [...new Set(rows.map(r => r.fiscalYear))];
  const th: React.CSSProperties = { textAlign: "left", padding: "6px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" };

  return (
    <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: "16px 20px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 16, gap: 16 }}>
        <div>
          <span style={{ fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)" }}>Time Dimension</span>
          <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>Fiscal Year → Quarter → Month. Months up to the close month are ACT (from GL); later months are open for planning.</p>
        </div>
        <label style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 6 }}>
          Actuals closed through
          <select
            aria-label="Actuals close month"
            value={closePeriod ?? ""}
            onChange={e => moveClose(e.target.value)}
            style={{ fontSize: 11, padding: "3px 6px", border: "1px solid var(--bg-card-border)", borderRadius: 4, background: "var(--bg-primary)", fontFeatureSettings: '"tnum"' }}
          >
            {rows.map(r => <option key={r.period} value={r.period}>{r.label}</option>)}
          </select>
          {saving && <span>saving…</span>}
        </label>
      </div>

      {loading ? (
        <p style={{ fontSize: 12, color: "var(--text-muted)" }}>Loading time dimension...</p>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr>
              <th style={th}>Fiscal Year</th>
              {["Q1", "Q2", "Q3", "Q4"].map(q => <th key={q} style={{ ...th, textAlign: "center" }}>{q}</th>)}
              <th style={{ ...th, textAlign: "center" }}>Closed months</th>
            </tr>
          </thead>
          <tbody>
            {years.map(y => {
              const yRows = rows.filter(r => r.fiscalYear === y);
              return (
                <tr key={y} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                  <td style={{ padding: "8px", fontWeight: 600 }}>{fyLabel(y)}</td>
                  {["Q1", "Q2", "Q3", "Q4"].map(q => (
                    <td key={q} style={{ padding: "6px 8px", textAlign: "center" }}>
                      <div style={{ display: "inline-flex", gap: 3 }}>
                        {yRows.filter(r => r.quarter === q).map(r => (
                          <span
                            key={r.period}
                            title={`${r.period} · ${r.closed ? "Actuals (closed)" : "Open for planning"}`}
                            style={{
                              fontSize: 10, padding: "2px 6px", borderRadius: 4, fontWeight: 600, fontFeatureSettings: '"tnum"',
                              background: r.closed ? "rgba(16,185,129,0.12)" : "rgba(30,95,160,0.08)",
                              color: r.closed ? "#0f9f6e" : "var(--accent)",
                            }}
                          >
                            {r.label.split(" ")[0]} <span style={{ opacity: 0.7 }}>{r.closed ? "ACT" : "FCST"}</span>
                          </span>
                        ))}
                      </div>
                    </td>
                  ))}
                  <td style={{ padding: "6px 8px", textAlign: "center", fontSize: 11, color: "var(--text-muted)" }}>{yRows.filter(r => r.closed).length} / {yRows.length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
