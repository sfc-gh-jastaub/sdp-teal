"use client";
import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "@/lib/api-fetch";

interface PluginRow { pluginId: string; pluginName: string; version: string; author: string; description: string; isActive: boolean; installedAt: string; }

export default function PluginsPage() {
  const [plugins, setPlugins] = useState<PluginRow[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchPlugins = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<PluginRow[]>("/api/plugins");
      setPlugins(data || []);
    } catch { setPlugins([]); } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchPlugins(); }, [fetchPlugins]);

  const togglePlugin = async (pluginId: string, isActive: boolean) => {
    await apiFetch("/api/plugins", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pluginId, isActive: !isActive }),
    });
    fetchPlugins();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div>
        <h1 style={{ font: "var(--font-heading)", color: "var(--text-primary)", margin: 0 }}>Plugin Manager</h1>
        <p style={{ font: "var(--font-body)", color: "var(--text-muted)", marginTop: 4 }}>
          Install, activate, and manage plugins that extend SDP with custom components, calc functions, data sources, and reports.
        </p>
      </div>

      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        {loading ? (
          <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>Loading plugins...</div>
        ) : plugins.length === 0 ? (
          <div style={{ padding: 40, textAlign: "center" }}>
            <div style={{ fontSize: 32, marginBottom: 8 }}>🧩</div>
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", marginBottom: 4 }}>No plugins installed</div>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Plugins extend SDP with custom components, calc functions, and data sources.</div>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 12 }}>
            {plugins.map(p => (
              <div key={p.pluginId} style={{
                border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16,
                opacity: p.isActive ? 1 : 0.6,
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{p.pluginName}</span>
                  <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 3, background: p.isActive ? "#dcfce7" : "#f1f5f9", color: p.isActive ? "#166534" : "#475569" }}>
                    {p.isActive ? "Active" : "Inactive"}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>{p.description}</div>
                <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 8 }}>v{p.version} by {p.author}</div>
                <button onClick={() => togglePlugin(p.pluginId, p.isActive)}
                  style={{ fontSize: 11, padding: "4px 12px", borderRadius: 4, border: "1px solid var(--bg-card-border)", background: "white", cursor: "pointer" }}>
                  {p.isActive ? "Deactivate" : "Activate"}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
