"use client";
import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { LEGAL_ENTITIES } from "@/lib/planning-constants";
import { CONFIG } from "@/lib/industry-config-data";

interface PeriodLock { periodKey: string; versionId: string; isLocked: boolean; lockedBy: string; lockedAt: string; lockReason: string; }
interface EntityLock { entityId: string; versionId: string; isLocked: boolean; lockedBy: string; lockedAt: string; lockReason: string; }

const entities = LEGAL_ENTITIES.filter(e => e !== "ALL");
const versions = CONFIG.versions.map(v => String(v.id));
const periods = Array.from({ length: 12 }, (_, i) => `${CONFIG.fiscalYear.currentYear}-${String(i + 1).padStart(2, "0")}`);

export default function PeriodLocksPage() {
  const [periodLocks, setPeriodLocks] = useState<PeriodLock[]>([]);
  const [entityLocks, setEntityLocks] = useState<EntityLock[]>([]);
  const [loading, setLoading] = useState(true);
  const [lockReason, setLockReason] = useState("");

  const fetchLocks = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ periodLocks: PeriodLock[]; entityLocks: EntityLock[] }>("/api/security/period-locks");
      setPeriodLocks(data?.periodLocks || []);
      setEntityLocks(data?.entityLocks || []);
    } catch {} finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchLocks(); }, [fetchLocks]);

  const isPeriodLocked = (period: string, version: string): boolean => {
    return periodLocks.some(l => l.periodKey === period && l.versionId === version && l.isLocked);
  };

  const isEntityLocked = (entity: string, version: string): boolean => {
    return entityLocks.some(l => l.entityId === entity && l.versionId === version && l.isLocked);
  };

  const togglePeriodLock = async (period: string, version: string) => {
    const locked = isPeriodLocked(period, version);
    await apiFetch("/api/security/period-locks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "period", periodKey: period, versionId: version, lock: !locked, reason: lockReason || "Manual lock/unlock" }),
    });
    fetchLocks();
  };

  const toggleEntityLock = async (entity: string, version: string) => {
    const locked = isEntityLocked(entity, version);
    await apiFetch("/api/security/period-locks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "entity", entityId: entity, versionId: version, lock: !locked, reason: lockReason || "Manual lock/unlock" }),
    });
    fetchLocks();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div>
        <h1 style={{ font: "var(--font-heading)", color: "var(--text-primary)", margin: 0 }}>Period & Entity Locks</h1>
        <p style={{ font: "var(--font-body)", color: "var(--text-muted)", marginTop: 4 }}>
          Lock periods and entities to prevent data modifications. Locked cells are read-only for all users except ADMIN.
        </p>
      </div>

      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12 }}>
          <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)" }}>Lock reason:</label>
          <input value={lockReason} onChange={(e) => setLockReason(e.target.value)}
            style={{ flex: 1, maxWidth: 300, padding: "4px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4 }}
            placeholder="e.g. Period close, Board submission" />
        </div>
      </div>

      {/* Period Locks Grid */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 12px" }}>Period Locks</h2>
        {loading ? (
          <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>Loading...</div>
        ) : (
          <div style={{ overflow: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
              <thead>
                <tr style={{ background: "var(--bg-page)" }}>
                  <th style={{ padding: "4px 8px", textAlign: "left", fontSize: 10, fontWeight: 600, color: "var(--text-muted)" }}>Version</th>
                  {periods.map(p => (
                    <th key={p} style={{ padding: "4px 4px", textAlign: "center", fontSize: 9, fontWeight: 600, color: "var(--text-muted)" }}>
                      {p.slice(5)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {versions.map(ver => (
                  <tr key={ver} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                    <td style={{ padding: "4px 8px", fontWeight: 600, fontSize: 11, whiteSpace: "nowrap" }}>{ver}</td>
                    {periods.map(p => {
                      const locked = isPeriodLocked(p, ver);
                      return (
                        <td key={p} style={{ padding: "2px", textAlign: "center" }}>
                          <button onClick={() => togglePeriodLock(p, ver)}
                            style={{
                              width: 24, height: 20, borderRadius: 3, border: "none", cursor: "pointer", fontSize: 10,
                              background: locked ? "#fee2e2" : "#f0fdf4",
                              color: locked ? "#991b1b" : "#166534",
                            }}
                            title={locked ? `Locked: ${periodLocks.find(l => l.periodKey === p && l.versionId === ver)?.lockReason || ""}` : "Unlocked"}>
                            {locked ? "🔒" : "·"}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Entity Locks Grid */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 12px" }}>Entity Locks</h2>
        <div style={{ overflow: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
            <thead>
              <tr style={{ background: "var(--bg-page)" }}>
                <th style={{ padding: "4px 8px", textAlign: "left", fontSize: 10, fontWeight: 600, color: "var(--text-muted)" }}>Entity</th>
                {versions.map(v => (
                  <th key={v} style={{ padding: "4px 8px", textAlign: "center", fontSize: 10, fontWeight: 600, color: "var(--text-muted)" }}>{v}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entities.map(ent => (
                <tr key={ent} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                  <td style={{ padding: "4px 8px", fontWeight: 500, fontSize: 11 }}>{ent}</td>
                  {versions.map(ver => {
                    const locked = isEntityLocked(ent, ver);
                    return (
                      <td key={ver} style={{ padding: "2px", textAlign: "center" }}>
                        <button onClick={() => toggleEntityLock(ent, ver)}
                          style={{
                            padding: "2px 10px", borderRadius: 3, border: "none", cursor: "pointer", fontSize: 10,
                            background: locked ? "#fee2e2" : "#f0fdf4",
                            color: locked ? "#991b1b" : "#166534",
                          }}>
                          {locked ? "Locked" : "Open"}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
