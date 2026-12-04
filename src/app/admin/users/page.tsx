"use client";
import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "@/lib/api-fetch";

interface UserRow {
  userId: string;
  displayName: string;
  email: string;
  roleId: string;
  roleName: string;
  isActive: boolean;
  lastLoginAt: string | null;
}

const ROLES = ["ADMIN", "PLANNER", "APPROVER", "VIEWER", "AUDITOR"];

export default function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ userId: "", displayName: "", email: "", roleId: "VIEWER" });
  const [saving, setSaving] = useState(false);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<UserRow[]>("/api/security/users");
      setUsers(data || []);
    } catch { setUsers([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const handleSave = async () => {
    if (!form.userId) return;
    setSaving(true);
    try {
      await apiFetch("/api/security/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      setShowAdd(false);
      setForm({ userId: "", displayName: "", email: "", roleId: "VIEWER" });
      fetchUsers();
    } catch (e: any) { alert(e.message); }
    finally { setSaving(false); }
  };

  const handleToggleActive = async (userId: string, isActive: boolean) => {
    await apiFetch("/api/security/users", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, isActive: !isActive }),
    });
    fetchUsers();
  };

  const roleBadgeColor = (role: string) => {
    const colors: Record<string, { bg: string; fg: string }> = {
      ADMIN: { bg: "#fee2e2", fg: "#991b1b" },
      PLANNER: { bg: "#dbeafe", fg: "#1e40af" },
      APPROVER: { bg: "#dcfce7", fg: "#166534" },
      VIEWER: { bg: "#f1f5f9", fg: "#475569" },
      AUDITOR: { bg: "#fef3c7", fg: "#92400e" },
    };
    return colors[role] || colors.VIEWER;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h1 style={{ font: "var(--font-heading)", color: "var(--text-primary)", margin: 0 }}>User Management</h1>
          <p style={{ font: "var(--font-body)", color: "var(--text-muted)", marginTop: 4 }}>
            Manage users, roles, and access permissions. {users.filter(u => u.isActive).length} active users.
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          style={{ background: "#1E5FA0", color: "#fff", border: "none", borderRadius: 6, padding: "8px 20px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
        >
          + Add User
        </button>
      </div>

      {showAdd && (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
          <h2 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 12px" }}>Add / Edit User</h2>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr auto", gap: 8, alignItems: "end" }}>
            <div>
              <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase" }}>User ID</label>
              <input value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })}
                style={{ width: "100%", padding: "6px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4 }}
                placeholder="snowflake_username" />
            </div>
            <div>
              <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase" }}>Display Name</label>
              <input value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                style={{ width: "100%", padding: "6px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4 }}
                placeholder="Jane Smith" />
            </div>
            <div>
              <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase" }}>Email</label>
              <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
                style={{ width: "100%", padding: "6px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4 }}
                placeholder="jane@company.com" />
            </div>
            <div>
              <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase" }}>Role</label>
              <select value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })}
                style={{ width: "100%", padding: "6px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4 }}>
                {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div style={{ display: "flex", gap: 4 }}>
              <button onClick={handleSave} disabled={saving}
                style={{ background: "#1E5FA0", color: "#fff", border: "none", borderRadius: 4, padding: "6px 16px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                {saving ? "Saving..." : "Save"}
              </button>
              <button onClick={() => setShowAdd(false)}
                style={{ background: "transparent", color: "var(--text-muted)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "6px 12px", fontSize: 12, cursor: "pointer" }}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        {loading ? (
          <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>Loading users...</div>
        ) : users.length === 0 ? (
          <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>No users configured. Add a user to get started.</div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ background: "var(--bg-page)", borderBottom: "1px solid var(--bg-card-border)" }}>
                {["User ID", "Display Name", "Email", "Role", "Status", "Last Login", "Actions"].map(h => (
                  <th key={h} style={{ padding: "6px 8px", textAlign: "left", fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map(u => {
                const badge = roleBadgeColor(u.roleId);
                return (
                  <tr key={u.userId} style={{ borderBottom: "1px solid var(--bg-card-border)", opacity: u.isActive ? 1 : 0.5 }}>
                    <td style={{ padding: "6px 8px", fontWeight: 600 }}>{u.userId}</td>
                    <td style={{ padding: "6px 8px" }}>{u.displayName || "—"}</td>
                    <td style={{ padding: "6px 8px", color: "var(--text-muted)" }}>{u.email || "—"}</td>
                    <td style={{ padding: "6px 8px" }}>
                      <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 3, background: badge.bg, color: badge.fg }}>{u.roleId}</span>
                    </td>
                    <td style={{ padding: "6px 8px" }}>
                      <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 3, background: u.isActive ? "#dcfce7" : "#fee2e2", color: u.isActive ? "#166534" : "#991b1b" }}>
                        {u.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td style={{ padding: "6px 8px", color: "var(--text-muted)", fontSize: 10 }}>
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString() : "Never"}
                    </td>
                    <td style={{ padding: "6px 8px" }}>
                      <button onClick={() => handleToggleActive(u.userId, u.isActive)}
                        style={{ fontSize: 10, padding: "2px 8px", borderRadius: 3, border: "1px solid var(--bg-card-border)", background: "transparent", cursor: "pointer", color: "var(--text-secondary)" }}>
                        {u.isActive ? "Deactivate" : "Activate"}
                      </button>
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
