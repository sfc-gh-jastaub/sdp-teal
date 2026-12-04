"use client";
import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "@/lib/api-fetch";

interface WebhookRow { webhookId: string; eventType: string; targetUrl: string; isActive: boolean; lastTriggered: string | null; failureCount: number; deliveryCount: number; successCount: number; }
interface SyncRow { syncId: string; syncType: string; connectorName: string; status: string; rowsProcessed: number; startedAt: string; completedAt: string | null; }
interface MappingDiagnostic { source_system: string; total_rows: number; mapped_rows: number; unmapped_account_count: number; balance_check_failures: number; mapping_pct: number; status: string; diagnostic_timestamp: string; }

const EVENT_TYPES = ["PLAN_SUBMITTED", "PLAN_APPROVED", "PLAN_REJECTED", "VERSION_CREATED", "PERIOD_LOCKED", "CALC_COMPLETED", "ACTUALS_IMPORTED", "THRESHOLD_EXCEEDED", "AI_SUGGESTION_BATCH"];
const DATA_SOURCES = [
  { name: "SAP S/4HANA", type: "GL", mapping: "mapping_sap_gl.sql", openflow: "openflow_sap_gl.json", diagnostic: "PROC_MAPPING_DIAGNOSTIC_SAP" },
  { name: "Oracle EBS/Fusion", type: "GL", mapping: "mapping_oracle_gl.sql", openflow: "openflow_oracle_gl.json", diagnostic: "PROC_MAPPING_DIAGNOSTIC_ORACLE" },
  { name: "NetSuite", type: "GL", mapping: "mapping_netsuite_gl.sql", openflow: "openflow_netsuite_gl.json", diagnostic: "PROC_MAPPING_DIAGNOSTIC_NETSUITE" },
  { name: "Dynamics 365", type: "GL", mapping: "mapping_dynamics_gl.sql", openflow: null, diagnostic: "PROC_MAPPING_DIAGNOSTIC_D365" },
  { name: "Sage Intacct", type: "GL", mapping: "mapping_sage_gl.sql", openflow: null, diagnostic: "PROC_MAPPING_DIAGNOSTIC_SAGE" },
  { name: "Workday HCM", type: "HCM", mapping: "mapping_workday_hcm.sql", openflow: "openflow_workday_hcm.json", diagnostic: "PROC_MAPPING_DIAGNOSTIC_WORKDAY" },
  { name: "SuccessFactors HCM", type: "HCM", mapping: "mapping_successfactors_hcm.sql", openflow: null, diagnostic: "PROC_MAPPING_DIAGNOSTIC_SUCCESSFACTORS" },
];

type Tab = "mappings" | "webhooks" | "sync-history";

export default function IntegrationsPage() {
  const [tab, setTab] = useState<Tab>("mappings");
  const [diagnostics, setDiagnostics] = useState<Record<string, MappingDiagnostic | null>>({});
  const [webhooks, setWebhooks] = useState<WebhookRow[]>([]);
  const [syncHistory, setSyncHistory] = useState<SyncRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [showAddWebhook, setShowAddWebhook] = useState(false);
  const [newWebhook, setNewWebhook] = useState({ eventType: "PLAN_SUBMITTED", targetUrl: "", secret: "" });

  const fetchWebhooks = useCallback(async () => {
    try { const data = await apiFetch<WebhookRow[]>("/api/webhooks"); setWebhooks(data || []); } catch { setWebhooks([]); }
  }, []);

  const fetchSyncHistory = useCallback(async () => {
    try {
      const data = await apiFetch<SyncRow[]>("/api/sync-history");
      setSyncHistory(data || []);
    } catch { setSyncHistory([]); }
  }, []);

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchWebhooks(), fetchSyncHistory()]).finally(() => setLoading(false));
  }, [fetchWebhooks, fetchSyncHistory]);

  const handleAddWebhook = async () => {
    if (!newWebhook.targetUrl) return;
    await apiFetch("/api/webhooks", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newWebhook),
    });
    setShowAddWebhook(false);
    setNewWebhook({ eventType: "PLAN_SUBMITTED", targetUrl: "", secret: "" });
    fetchWebhooks();
  };

  const toggleWebhook = async (webhookId: string, isActive: boolean) => {
    await apiFetch("/api/webhooks", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ webhookId, isActive: !isActive }),
    });
    fetchWebhooks();
  };

  const tabStyle = (t: Tab) => ({
    padding: "8px 20px", fontSize: 12, fontWeight: 600, cursor: "pointer", borderRadius: "6px 6px 0 0", border: "none",
    background: tab === t ? "var(--bg-card)" : "transparent", color: tab === t ? "#1E5FA0" : "var(--text-muted)",
    borderBottom: tab === t ? "2px solid #1E5FA0" : "2px solid transparent",
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <h1 style={{ font: "var(--font-heading)", color: "var(--text-primary)", margin: 0 }}>Integrations</h1>
        <p style={{ font: "var(--font-body)", color: "var(--text-muted)", marginTop: 4 }}>
          Data source mappings, webhooks, and sync pipelines. Data arrives via OpenFlow — SDP owns the mapping layer.
        </p>
      </div>

      <div style={{ display: "flex", gap: 0, borderBottom: "1px solid var(--bg-card-border)" }}>
        <button onClick={() => setTab("mappings")} style={tabStyle("mappings")}>Data Source Mappings</button>
        <button onClick={() => setTab("webhooks")} style={tabStyle("webhooks")}>Webhooks ({webhooks.length})</button>
        <button onClick={() => setTab("sync-history")} style={tabStyle("sync-history")}>Sync History</button>
      </div>

      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: "0 8px 8px 8px", padding: 20 }}>
        {tab === "mappings" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
            {DATA_SOURCES.map(ds => {
              const diag = diagnostics[ds.diagnostic];
              const statusColor = diag?.status === "HEALTHY" ? "#dcfce7" : diag?.status === "WARNING" ? "#fef3c7" : diag?.status === "ERROR" ? "#fee2e2" : "#f1f5f9";
              const statusText = diag?.status === "HEALTHY" ? "#166534" : diag?.status === "WARNING" ? "#92400e" : diag?.status === "ERROR" ? "#991b1b" : "#475569";
              return (
                <div key={ds.mapping} style={{ border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{ds.name}</span>
                    <span style={{ fontSize: 9, padding: "1px 6px", borderRadius: 3, background: ds.type === "GL" ? "#dbeafe" : "#f3e8ff", color: ds.type === "GL" ? "#1e40af" : "#6b21a8" }}>{ds.type}</span>
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>Mapping: <code style={{ fontSize: 10 }}>{ds.mapping}</code></div>
                  {ds.openflow && <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>OpenFlow: <code style={{ fontSize: 10 }}>{ds.openflow}</code></div>}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
                    <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 3, background: statusColor, color: statusText }}>
                      {diag ? `${diag.status} — ${diag.mapping_pct}% mapped` : "Not Configured"}
                    </span>
                    <button onClick={async () => {
                      try {
                        const result = await apiFetch<MappingDiagnostic>(`/api/integration/run-diagnostic?source=${ds.diagnostic}`);
                        setDiagnostics(prev => ({ ...prev, [ds.diagnostic]: result }));
                      } catch { /* diagnostic may not be deployed */ }
                    }} style={{ fontSize: 10, padding: "2px 8px", borderRadius: 3, border: "1px solid var(--bg-card-border)", background: "transparent", cursor: "pointer" }}>Run Diagnostic</button>
                  </div>
                  {diag && (
                    <div style={{ marginTop: 8, fontSize: 10, color: "var(--text-muted)", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                      <span>Rows: {diag.total_rows?.toLocaleString()}</span>
                      <span>Mapped: {diag.mapped_rows?.toLocaleString()}</span>
                      <span>Unmapped accts: {diag.unmapped_account_count}</span>
                      <span>Balance: {diag.balance_check_failures === 0 ? "Pass" : `${diag.balance_check_failures} failures`}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {tab === "webhooks" && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{webhooks.length} webhook{webhooks.length !== 1 ? "s" : ""} registered</span>
              <button onClick={() => setShowAddWebhook(true)}
                style={{ background: "#1E5FA0", color: "#fff", border: "none", borderRadius: 4, padding: "4px 16px", fontSize: 11, fontWeight: 600, cursor: "pointer" }}>
                + Add Webhook
              </button>
            </div>
            {showAddWebhook && (
              <div style={{ border: "1px solid var(--bg-card-border)", borderRadius: 6, padding: 12, marginBottom: 12 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr 1fr auto", gap: 8, alignItems: "end" }}>
                  <div>
                    <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)" }}>Event</label>
                    <select value={newWebhook.eventType} onChange={(e) => setNewWebhook({ ...newWebhook, eventType: e.target.value })}
                      style={{ width: "100%", padding: "4px 6px", fontSize: 11, border: "1px solid var(--bg-card-border)", borderRadius: 4 }}>
                      {EVENT_TYPES.map(e => <option key={e} value={e}>{e}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)" }}>Target URL</label>
                    <input value={newWebhook.targetUrl} onChange={(e) => setNewWebhook({ ...newWebhook, targetUrl: e.target.value })}
                      placeholder="https://..." style={{ width: "100%", padding: "4px 6px", fontSize: 11, border: "1px solid var(--bg-card-border)", borderRadius: 4 }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)" }}>Secret</label>
                    <input value={newWebhook.secret} onChange={(e) => setNewWebhook({ ...newWebhook, secret: e.target.value })} type="password"
                      placeholder="HMAC secret" style={{ width: "100%", padding: "4px 6px", fontSize: 11, border: "1px solid var(--bg-card-border)", borderRadius: 4 }} />
                  </div>
                  <button onClick={handleAddWebhook} style={{ background: "#1E5FA0", color: "#fff", border: "none", borderRadius: 4, padding: "4px 12px", fontSize: 11, cursor: "pointer" }}>Save</button>
                </div>
              </div>
            )}
            {webhooks.length === 0 ? (
              <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>No webhooks configured.</div>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                <thead>
                  <tr style={{ background: "var(--bg-page)", borderBottom: "1px solid var(--bg-card-border)" }}>
                    {["Event", "URL", "Status", "Deliveries", "Last Triggered", "Actions"].map(h => (
                      <th key={h} style={{ padding: "4px 8px", textAlign: "left", fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {webhooks.map(w => (
                    <tr key={w.webhookId} style={{ borderBottom: "1px solid var(--bg-card-border)", opacity: w.isActive ? 1 : 0.5 }}>
                      <td style={{ padding: "4px 8px" }}><span style={{ fontSize: 10, padding: "1px 4px", borderRadius: 2, background: "#f1f5f9" }}>{w.eventType}</span></td>
                      <td style={{ padding: "4px 8px", fontSize: 10, fontFamily: "monospace", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis" }}>{w.targetUrl}</td>
                      <td style={{ padding: "4px 8px" }}>
                        <span style={{ fontSize: 9, padding: "1px 6px", borderRadius: 3, background: w.isActive ? (w.failureCount > 0 ? "#fef3c7" : "#dcfce7") : "#fee2e2", color: w.isActive ? (w.failureCount > 0 ? "#92400e" : "#166534") : "#991b1b" }}>
                          {w.isActive ? (w.failureCount > 0 ? `${w.failureCount} failures` : "Active") : "Inactive"}
                        </span>
                      </td>
                      <td style={{ padding: "4px 8px", fontSize: 10 }}>{w.successCount}/{w.deliveryCount}</td>
                      <td style={{ padding: "4px 8px", fontSize: 10, color: "var(--text-muted)" }}>{w.lastTriggered ? new Date(w.lastTriggered).toLocaleString() : "Never"}</td>
                      <td style={{ padding: "4px 8px" }}>
                        <button onClick={() => toggleWebhook(w.webhookId, w.isActive)}
                          style={{ fontSize: 10, padding: "2px 8px", borderRadius: 3, border: "1px solid var(--bg-card-border)", background: "transparent", cursor: "pointer" }}>
                          {w.isActive ? "Disable" : "Enable"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}

        {tab === "sync-history" && (
          syncHistory.length === 0 ? (
            <div style={{ padding: 40, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>No sync history. Data imports and exports will appear here.</div>
          ) : (
            <div>Sync history table</div>
          )
        )}
      </div>
    </div>
  );
}
