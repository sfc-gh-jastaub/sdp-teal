"use client";
import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { LEGAL_ENTITIES } from "@/lib/planning-constants";

interface AccessGrant {
  userId: string;
  entityId: string;
  accessLevel: string;
}

interface UserInfo { userId: string; displayName: string; roleId: string; }

const entities = LEGAL_ENTITIES.filter(e => e !== "ALL");

export default function EntitySecurityPage() {
  const [users, setUsers] = useState<UserInfo[]>([]);
  const [access, setAccess] = useState<AccessGrant[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pendingChanges, setPendingChanges] = useState<AccessGrant[]>([]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [usersData, accessData] = await Promise.all([
        apiFetch<UserInfo[]>("/api/security/users"),
        apiFetch<AccessGrant[]>("/api/security/entity-access"),
      ]);
      setUsers(usersData || []);
      setAccess(accessData || []);
    } catch {} finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const getLevel = (userId: string, entityId: string): string => {
    const pending = pendingChanges.find(c => c.userId === userId && c.entityId === entityId);
    if (pending) return pending.accessLevel;
    const existing = access.find(a => a.userId === userId && a.entityId === entityId);
    return existing?.accessLevel || "NONE";
  };

  const setLevel = (userId: string, entityId: string, level: string) => {
    setPendingChanges(prev => {
      const filtered = prev.filter(c => !(c.userId === userId && c.entityId === entityId));
      return [...filtered, { userId, entityId, accessLevel: level }];
    });
  };

  const handleSave = async () => {
    if (pendingChanges.length === 0) return;
    setSaving(true);
    try {
      await apiFetch("/api/security/entity-access", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grants: pendingChanges }),
      });
      setPendingChanges([]);
      fetchData();
    } catch (e: any) { alert(e.message); }
    finally { setSaving(false); }
  };

  const cellBg = (level: string) => {
    if (level === "WRITE") return "#dbeafe";
    if (level === "READ") return "#dcfce7";
    return "transparent";
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h1 style={{ font: "var(--font-heading)", color: "var(--text-primary)", margin: 0 }}>Entity Security</h1>
          <p style={{ font: "var(--font-body)", color: "var(--text-muted)", marginTop: 4 }}>
            Assign READ or WRITE access per user per entity. ADMIN and AUDITOR roles have implicit full access.
          </p>
        </div>
        {pendingChanges.length > 0 && (
          <button onClick={handleSave} disabled={saving}
            style={{ background: "#1E5FA0", color: "#fff", border: "none", borderRadius: 6, padding: "8px 20px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
            {saving ? "Saving..." : `Save ${pendingChanges.length} Change${pendingChanges.length > 1 ? "s" : ""}`}
          </button>
        )}
      </div>

      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20, overflow: "auto" }}>
        {loading ? (
          <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>Loading...</div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
            <thead>
              <tr style={{ background: "var(--bg-page)" }}>
                <th style={{ padding: "6px 8px", textAlign: "left", fontSize: 10, fontWeight: 600, color: "var(--text-muted)", position: "sticky", left: 0, background: "var(--bg-page)", zIndex: 1 }}>User</th>
                {entities.map(e => (
                  <th key={e} style={{ padding: "4px 6px", textAlign: "center", fontSize: 9, fontWeight: 600, color: "var(--text-muted)", whiteSpace: "nowrap" }}>{e}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.filter(u => u.roleId !== "ADMIN" && u.roleId !== "AUDITOR").map(u => (
                <tr key={u.userId} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                  <td style={{ padding: "4px 8px", fontWeight: 600, fontSize: 11, whiteSpace: "nowrap", position: "sticky", left: 0, background: "var(--bg-card)", zIndex: 1 }}>
                    {u.displayName || u.userId}
                    <span style={{ fontSize: 9, color: "var(--text-muted)", marginLeft: 4 }}>({u.roleId})</span>
                  </td>
                  {entities.map(ent => {
                    const level = getLevel(u.userId, ent);
                    return (
                      <td key={ent} style={{ padding: "2px 4px", textAlign: "center", background: cellBg(level) }}>
                        <select value={level} onChange={(e) => setLevel(u.userId, ent, e.target.value)}
                          style={{ fontSize: 9, padding: "1px 2px", border: "1px solid transparent", background: "transparent", cursor: "pointer", width: 55 }}>
                          <option value="NONE">—</option>
                          <option value="READ">READ</option>
                          <option value="WRITE">WRITE</option>
                        </select>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", gap: 16 }}>
        <span><span style={{ display: "inline-block", width: 12, height: 12, background: "#dbeafe", borderRadius: 2, verticalAlign: "middle", marginRight: 4 }} /> WRITE</span>
        <span><span style={{ display: "inline-block", width: 12, height: 12, background: "#dcfce7", borderRadius: 2, verticalAlign: "middle", marginRight: 4 }} /> READ</span>
        <span><span style={{ display: "inline-block", width: 12, height: 12, background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 2, verticalAlign: "middle", marginRight: 4 }} /> No Access</span>
      </div>
    </div>
  );
}
