"use client";
import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "@/lib/api-fetch";

interface ConfigVersion {
  configVersionId: string;
  versionNumber: number;
  changeSummary: string;
  changedBy: string;
  changedAt: string;
  isCurrent: boolean;
  changeType: string;
}

export default function ConfigVersionsPage() {
  const [versions, setVersions] = useState<ConfigVersion[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchVersions = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<ConfigVersion[]>("/api/config/versions");
      setVersions(data || []);
    } catch { setVersions([]); } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchVersions(); }, [fetchVersions]);

  const handleRollback = async (versionId: string) => {
    if (!confirm("Rollback to this version? This will create a new version with the rolled-back config.")) return;
    try {
      await apiFetch("/api/config/rollback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetVersionId: versionId }),
      });
      fetchVersions();
    } catch (e: any) { alert(e.message); }
  };

  const changeTypeBadge = (type: string) => {
    const colors: Record<string, { bg: string; fg: string }> = {
      INITIAL: { bg: "#dbeafe", fg: "#1e40af" },
      DIMENSION_ADD: { bg: "#dcfce7", fg: "#166534" },
      DIMENSION_REMOVE: { bg: "#fee2e2", fg: "#991b1b" },
      FORMULA_CHANGE: { bg: "#fef3c7", fg: "#92400e" },
      MODULE_ADD: { bg: "#f3e8ff", fg: "#6b21a8" },
      ROLLBACK: { bg: "#fce7f3", fg: "#9d174d" },
    };
    const c = colors[type] || colors.INITIAL;
    return <span style={{ fontSize: 9, padding: "1px 6px", borderRadius: 3, background: c.bg, color: c.fg, fontWeight: 600 }}>{type || "UNKNOWN"}</span>;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div>
        <h1 style={{ font: "var(--font-heading)", color: "var(--text-primary)", margin: 0 }}>Config Version History</h1>
        <p style={{ font: "var(--font-body)", color: "var(--text-muted)", marginTop: 4 }}>
          Every IndustryConfig change is versioned. Roll back to any prior version to undo changes.
        </p>
      </div>

      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        {loading ? (
          <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>Loading versions...</div>
        ) : versions.length === 0 ? (
          <div style={{ padding: 40, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>No config versions recorded yet. Changes will be tracked automatically.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {versions.map(v => (
              <div key={v.configVersionId} style={{
                display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", borderRadius: 8,
                border: v.isCurrent ? "2px solid #1E5FA0" : "1px solid var(--bg-card-border)",
                background: v.isCurrent ? "#eff6ff" : "white",
              }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <span style={{ fontSize: 14, fontWeight: 700 }}>v{v.versionNumber}</span>
                    {changeTypeBadge(v.changeType)}
                    {v.isCurrent && <span style={{ fontSize: 9, padding: "1px 6px", borderRadius: 3, background: "#1E5FA0", color: "white", fontWeight: 600 }}>CURRENT</span>}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>{v.changeSummary || "No summary"}</div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                    {v.changedBy} — {v.changedAt ? new Date(v.changedAt).toLocaleString() : "Unknown"}
                  </div>
                </div>
                {!v.isCurrent && (
                  <button onClick={() => handleRollback(v.configVersionId)}
                    style={{ fontSize: 11, padding: "4px 12px", borderRadius: 4, border: "1px solid var(--bg-card-border)", background: "white", cursor: "pointer" }}>
                    Rollback
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
