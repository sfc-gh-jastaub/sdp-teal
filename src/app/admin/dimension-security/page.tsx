"use client";
import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { BUSINESS_UNITS, PRODUCT_LINES, CHANNELS, DIM_2_LABEL, DIM_3_LABEL, DIM_5_LABEL } from "@/lib/planning-constants";

interface UserInfo { userId: string; displayName: string; roleId: string; }

interface DimAccess { userId: string; dimensionKey: string; memberValue: string; accessLevel: string; }

const DIMENSIONS = [
  { key: "business_unit", label: DIM_2_LABEL, members: BUSINESS_UNITS.filter(b => b !== "ALL") },
  { key: "product", label: DIM_3_LABEL, members: PRODUCT_LINES.filter(p => p !== "ALL") },
  { key: "channel", label: DIM_5_LABEL || "Channel", members: CHANNELS.filter(c => c !== "ALL") },
];

export default function DimensionSecurityPage() {
  const [users, setUsers] = useState<UserInfo[]>([]);
  const [selectedUser, setSelectedUser] = useState<string>("");
  const [selectedDim, setSelectedDim] = useState(DIMENSIONS[0]?.key || "");
  const [loading, setLoading] = useState(true);
  const [dimAccess, setDimAccess] = useState<DimAccess[]>([]);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<UserInfo[]>("/api/security/users");
      setUsers((data || []).filter(u => u.roleId !== "ADMIN" && u.roleId !== "AUDITOR"));
    } catch {} finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const dim = DIMENSIONS.find(d => d.key === selectedDim);
  const members = dim?.members || [];

  const getMemberLevel = (member: string): string => {
    const match = dimAccess.find(a => a.userId === selectedUser && a.dimensionKey === selectedDim && a.memberValue === member);
    return match?.accessLevel || "READ";
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div>
        <h1 style={{ font: "var(--font-heading)", color: "var(--text-primary)", margin: 0 }}>Dimension Security</h1>
        <p style={{ font: "var(--font-body)", color: "var(--text-muted)", marginTop: 4 }}>
          Control which dimension members each user can see or edit. Members set to HIDDEN are invisible to the user.
        </p>
      </div>

      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
          <div>
            <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", display: "block", marginBottom: 4 }}>User</label>
            <select value={selectedUser} onChange={(e) => setSelectedUser(e.target.value)}
              style={{ padding: "6px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4, minWidth: 200 }}>
              <option value="">Select user...</option>
              {users.map(u => <option key={u.userId} value={u.userId}>{u.displayName || u.userId} ({u.roleId})</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", display: "block", marginBottom: 4 }}>Dimension</label>
            <select value={selectedDim} onChange={(e) => setSelectedDim(e.target.value)}
              style={{ padding: "6px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4, minWidth: 160 }}>
              {DIMENSIONS.map(d => <option key={d.key} value={d.key}>{d.label}</option>)}
            </select>
          </div>
        </div>

        {!selectedUser ? (
          <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>Select a user to configure dimension access.</div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 8 }}>
            {members.map(m => {
              const level = getMemberLevel(m);
              return (
                <div key={m} style={{
                  padding: "8px 12px", borderRadius: 6, border: "1px solid var(--bg-card-border)",
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                  background: level === "HIDDEN" ? "#fef2f2" : level === "WRITE" ? "#eff6ff" : "var(--bg-card)",
                  opacity: level === "HIDDEN" ? 0.6 : 1,
                }}>
                  <span style={{ fontSize: 12, fontWeight: 500 }}>{m}</span>
                  <select value={level} onChange={() => {}}
                    style={{ fontSize: 10, padding: "2px 4px", border: "1px solid var(--bg-card-border)", borderRadius: 3, cursor: "pointer" }}>
                    <option value="READ">READ</option>
                    <option value="WRITE">WRITE</option>
                    <option value="HIDDEN">HIDDEN</option>
                  </select>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
