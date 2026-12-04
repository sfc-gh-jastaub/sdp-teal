"use client";
import { useState, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, RotateCcw, Clock } from "lucide-react";
import { KpiCard } from "@/components/kpi-card";
import { DimensionSelectors } from "@/components/dimension-selectors";
import { ChartCard, SeriesConfig, ChartType } from "@/components/chart-picker";
import { MultiChart } from "@/components/multi-chart";
import { useAudit } from "@/lib/audit-context";
import { OverrideOrigin } from "@/components/time-planning-grid";

// Demo audit data (FACT_PLAN_ENTRY_HISTORY equivalent)
const AUDIT_DATA = [
  { history_id: "h1", entry_id: "e1", action: "INSERT", version_id: 1, module: "revenue", account_code: "GROSS_REV", dim_primary: "Health & Protection", period: "202608", amount_before: null, amount_after: 270000000, input_method: "MANUAL", changed_by: "fpa.director", changed_at: "2026-07-15T09:12:00Z", change_reason: "Initial AOP entry" },
  { history_id: "h2", entry_id: "e1", action: "UPDATE", version_id: 1, module: "revenue", account_code: "GROSS_REV", dim_primary: "Health & Protection", period: "202608", amount_before: 270000000, amount_after: 275000000, input_method: "MANUAL", changed_by: "revenue.lead", changed_at: "2026-07-18T14:30:00Z", change_reason: "NRP pricing revision +1.8%" },
  { history_id: "h3", entry_id: "e1", action: "UPDATE", version_id: 1, module: "revenue", account_code: "GROSS_REV", dim_primary: "Health & Protection", period: "202608", amount_before: 275000000, amount_after: 279000000, input_method: "AI_ACCEPTED", changed_by: "revenue.lead", changed_at: "2026-07-22T11:05:00Z", change_reason: "Accepted ML forecast: price/mix uplift signal" },
  { history_id: "h4", entry_id: "e2", action: "INSERT", version_id: 1, module: "revenue", account_code: "GROSS_REV", dim_primary: "", period: "202609", amount_before: null, amount_after: 310000000, input_method: "MANUAL", changed_by: "fpa.director", changed_at: "2026-07-15T09:15:00Z", change_reason: "Initial AOP entry" },
  { history_id: "h5", entry_id: "e2", action: "UPDATE", version_id: 1, module: "revenue", account_code: "GROSS_REV", dim_primary: "", period: "202609", amount_before: 310000000, amount_after: 325000000, input_method: "METHOD", changed_by: "cost.lead", changed_at: "2026-07-25T16:42:00Z", change_reason: "Method change: YoY +3% → MoM +1.5%" },
  { history_id: "h6", entry_id: "e3", action: "INSERT", version_id: 1, module: "cogs", account_code: "UNIT_COST", dim_primary: "Participating Savings", period: "202608", amount_before: null, amount_after: 4200, input_method: "MANUAL", changed_by: "cost.lead", changed_at: "2026-07-16T10:00:00Z", change_reason: "Hong Kong Mainland China visitor demand above plan" },
  { history_id: "h7", entry_id: "e3", action: "UPDATE", version_id: 1, module: "cogs", account_code: "UNIT_COST", dim_primary: "Participating Savings", period: "202608", amount_before: 4200, amount_after: 4546, input_method: "AI_ACCEPTED", changed_by: "cost.lead", changed_at: "2026-07-28T08:30:00Z", change_reason: "AI signal: US 10Y Treasury Yield +8.2% vs budget confirmed by supplier index" },
  { history_id: "h8", entry_id: "e4", action: "INSERT", version_id: 1, module: "opex", account_code: "SALARIES", dim_primary: "Health & Protection", period: "202609", amount_before: null, amount_after: 43400000, input_method: "MANUAL", changed_by: "hr.director", changed_at: "2026-07-17T13:20:00Z", change_reason: "HC plan baseline" },
  { history_id: "h9", entry_id: "e4", action: "UPDATE", version_id: 1, module: "opex", account_code: "SALARIES", dim_primary: "Health & Protection", period: "202609", amount_before: 43400000, amount_after: 46090000, input_method: "AI_ACCEPTED", changed_by: "hr.director", changed_at: "2026-07-30T09:15:00Z", change_reason: "Annual comp review +4.8% applied" },
  { history_id: "h10", entry_id: "e5", action: "UPDATE", version_id: 1, module: "revenue", account_code: "GROSS_REV", dim_primary: "", period: "202609", amount_before: 95000000, amount_after: 100800000, input_method: "AI_ACCEPTED", changed_by: "revenue.lead", changed_at: "2026-08-01T10:30:00Z", change_reason: "Demand recovery +22% (Cortex signal)" },
  { history_id: "h11", entry_id: "e6", action: "UPDATE", version_id: 1, module: "capex", account_code: "CAPEX_SPEND", dim_primary: "", period: "202610", amount_before: 28000000, amount_after: 32000000, input_method: "MANUAL", changed_by: "cfo", changed_at: "2026-08-02T15:00:00Z", change_reason: "Board approved additional USD 4M for Prudential Malaysia Bhd facility expansion" },
  { history_id: "h12", entry_id: "e1", action: "UPDATE", version_id: 2, module: "revenue", account_code: "GROSS_REV", dim_primary: "Health & Protection", period: "202608", amount_before: 279000000, amount_after: 282000000, input_method: "METHOD", changed_by: "fpa.director", changed_at: "2026-08-03T11:00:00Z", change_reason: "Q3 reforecast: method SMA applied" },
];

const ACTION_COLORS: Record<string, string> = { INSERT: "var(--success)", UPDATE: "var(--warning)", DELETE: "var(--error)" };

function formatAmount(v: number | null) {
  if (v === null || v === undefined) return "—";
  const abs = Math.abs(v);
  if (abs >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${(v / 1e3).toFixed(0)}K`;
  return v.toLocaleString();
}

function AuditPageInner() {
  const searchParams = useSearchParams();
  const initialAccount = searchParams.get("account") || "";
  const initialPeriod = searchParams.get("period") || "";
  const initialLabel = searchParams.get("label") || "";
  const { entries: liveEntries } = useAudit();

  const [activeTab, setActiveTab] = useState<"history" | "sox" | "time-travel">("history");
  const [filterModule, setFilterModule] = useState("all");
  const [filterEntity, setFilterEntity] = useState("all");

  // Convert live entries from context into the same shape as AUDIT_DATA
  const ORIGIN_TO_METHOD: Record<string, string> = { human_manual: "MANUAL", human_breakback: "BREAKBACK", ai_cluster: "AI_CLUSTER", ai_cell: "AI_CELL", anomaly: "ANOMALY", method: "METHOD", manual: "MANUAL", ai_accepted: "AI_ACCEPTED" };
  const liveAuditRows = useMemo(() => liveEntries.map(e => ({
    history_id: e.id,
    entry_id: e.rowId,
    action: "UPDATE" as const,
    version_id: 1,
    module: e.rowId.startsWith("rev") ? "revenue" : e.rowId.startsWith("cogs") ? "cogs" : e.rowId.startsWith("opex") ? "opex" : "other",
    account_code: e.rowId.toUpperCase().replace(/-/g, "_"),
    dim_primary: e.rowLabel,
    period: e.periodKey.replace("-", ""),
    amount_before: e.previousValue,
    amount_after: e.newValue,
    input_method: ORIGIN_TO_METHOD[e.origin] || "MANUAL",
    changed_by: "current_user",
    changed_at: e.timestamp,
    change_reason: e.origin === "ai_cell" ? `AI cell-level suggestion accepted${e.method ? ` (${e.method})` : ""}` : e.origin === "ai_cluster" ? `AI cluster-level proposal accepted${e.method ? ` — ${e.method}` : ""}` : e.origin === "anomaly" ? "Anomaly detection — suggested value accepted" : e.origin === "human_breakback" ? "Breakback allocation from parent adjustment" : e.origin === "method" ? `Method override: ${e.method || "driver"}${e.rate ? ` ${(e.rate * 100).toFixed(1)}%` : ""}` : "Manual input override",
  })), [liveEntries]);

  // Merge live entries (top) with demo entries
  const allData = useMemo(() => [...liveAuditRows, ...AUDIT_DATA], [liveAuditRows]);

  // Filter audit data — when coming from right-click, filter to that exact cell
  const isCellView = !!(initialAccount && initialPeriod);
  const filteredData = useMemo(() => {
    let data = allData;
    if (isCellView) {
      // Right-click context: show only entries for this specific row + period
      data = data.filter(d => d.entry_id === initialAccount && d.period === initialPeriod.replace("-", ""));
      // If no exact match on entry_id, try matching by label
      if (data.length === 0) {
        const label = initialLabel || initialAccount;
        data = allData.filter(d => d.dim_primary.toLowerCase() === label.toLowerCase() && d.period === initialPeriod.replace("-", ""));
      }
      // Still nothing? Show all entries for this row regardless of period
      if (data.length === 0) {
        const label = initialLabel || initialAccount;
        data = allData.filter(d => d.dim_primary.toLowerCase() === label.toLowerCase() || d.entry_id === initialAccount);
      }
    } else {
      // Normal browse: apply dropdown filters
      if (filterModule !== "all") data = data.filter(d => d.module === filterModule);
      if (filterEntity !== "all") data = data.filter(d => d.dim_primary === filterEntity);
    }
    return data.sort((a, b) => new Date(b.changed_at).getTime() - new Date(a.changed_at).getTime());
  }, [allData, filterModule, filterEntity, initialAccount, initialPeriod, initialLabel, isCellView]);

  // SOX stats — based on combined data
  const totalChanges = allData.length;
  const uniqueEditors = new Set(allData.map(d => d.changed_by)).size;
  const overridePct = totalChanges > 0 ? Math.round(allData.filter(d => d.input_method === "AI_ACCEPTED" || d.input_method === "METHOD").length / totalChanges * 100) : 0;

  // Value history for sparkline
  const historyForChart = useMemo(() => {
    const cellHistory = filteredData.filter(d => d.amount_after !== null).slice(0, 8).reverse();
    return cellHistory.map(d => ({ name: new Date(d.changed_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }), Value: (d.amount_after || 0) / 1e6 }));
  }, [filteredData]);

  const handleExportCsv = () => {
    const header = "Changed At,Changed By,Module,Account,Entity,Period,Before,After,Delta%,Method,Reason\n";
    const rows = allData.map(d => {
      const delta = d.amount_before && d.amount_after ? (((d.amount_after - d.amount_before) / Math.abs(d.amount_before)) * 100).toFixed(1) : "";
      return `${d.changed_at},${d.changed_by},${d.module},${d.account_code},${d.dim_primary},${d.period},${d.amount_before || ""},${d.amount_after || ""},${delta}%,${d.input_method},${d.change_reason}`;
    }).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "fdf_audit_export.csv"; a.click();
  };

  return (
    <div style={{ padding: 0, height: "calc(100vh - 60px)", overflow: "auto" }}>
      <div style={{ marginBottom: "var(--space-6)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <span style={{ background: "var(--accent)", color: "#fff", borderRadius: 20, padding: "2px 10px", fontSize: 11, fontWeight: 700 }}>Audit</span>
        </div>
        <h2 style={{ font: "var(--font-heading)", color: "var(--text-primary)" }}>Audit Trail</h2>
        <p style={{ font: "var(--font-body)", color: "var(--text-secondary)", marginTop: 4 }}>Cell-level change history. Every override tracked with before/after, user, timestamp, and reason. Right-click any grid cell to navigate here.</p>
        {isCellView && <p style={{ fontSize: 12, color: "var(--accent)", marginTop: 6, fontWeight: 600 }}>Viewing: {initialLabel || initialAccount} — Period {initialPeriod}</p>}
        {liveEntries.length > 0 && <p style={{ fontSize: 11, color: "var(--success)", marginTop: 4, fontWeight: 600 }}>{liveEntries.length} live override{liveEntries.length !== 1 ? "s" : ""} captured this session</p>}
        <div className="filter-bar"><DimensionSelectors /></div>
      </div>

      {/* Tab strip */}
      <div style={{ display: "flex", gap: 0, borderBottom: "1px solid var(--bg-card-border)", marginBottom: 16 }}>
        {[{ id: "history", label: "Cell History" }, { id: "sox", label: "SOX Audit Export" }, { id: "time-travel", label: "Point-in-Time Recovery" }].map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id as any)} style={{ padding: "8px 16px", fontSize: 12, fontWeight: activeTab === t.id ? 600 : 400, border: "none", cursor: "pointer", background: "transparent", color: activeTab === t.id ? "var(--accent)" : "var(--text-muted)", borderBottom: activeTab === t.id ? "2px solid var(--accent)" : "2px solid transparent" }}>
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === "history" && (
        <>
          {/* Filters — only show dropdowns when NOT in cell view */}
          {isCellView ? (
            <div style={{ display: "flex", gap: 12, marginBottom: 12, alignItems: "center" }}>
              <span style={{ fontSize: 11, padding: "4px 10px", borderRadius: 4, background: "rgba(30,95,160,0.08)", color: "var(--accent)", fontWeight: 600, border: "1px solid var(--accent)" }}>
                Cell: {initialLabel || initialAccount} / {initialPeriod}
              </span>
              <a href="/audit" style={{ fontSize: 11, color: "var(--text-muted)", textDecoration: "underline", cursor: "pointer" }}>Show all changes</a>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 12, marginBottom: 12, alignItems: "center" }}>
              <select value={filterModule} onChange={e => setFilterModule(e.target.value)} style={{ fontSize: 11, padding: "4px 8px", border: "1px solid var(--bg-card-border)", borderRadius: 4, background: "var(--bg-card)", color: "var(--text-primary)" }}>
                <option value="all">All Modules</option>
                <option value="revenue">Revenue</option>
                <option value="cogs">COGS</option>
                <option value="opex">OpEx</option>
                <option value="capex">CapEx</option>
              </select>
              <select value={filterEntity} onChange={e => setFilterEntity(e.target.value)} style={{ fontSize: 11, padding: "4px 8px", border: "1px solid var(--bg-card-border)", borderRadius: 4, background: "var(--bg-card)", color: "var(--text-primary)" }}>
                <option value="all">All Entities</option>
                <option value="Health & Protection">{"Health & Protection"}</option>
                <option value=""></option>
                <option value="Participating Savings">{"Participating Savings"}</option>
                <option value=""></option>
              </select>
            </div>
          )}

          {/* Empty state when no entries */}
          {filteredData.length === 0 && (
            <div style={{ border: "1px solid var(--bg-card-border)", borderRadius: 6, background: "var(--bg-card)", padding: "40px 20px", textAlign: "center" }}>
              <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 8 }}>No changes recorded for this cell yet.</p>
              <p style={{ fontSize: 11, color: "var(--text-muted)" }}>Make an override (double-click to edit, change method, or accept AI suggestion) and it will appear here.</p>
            </div>
          )}

          {/* Timeline table */}
          <div style={{ border: "1px solid var(--bg-card-border)", borderRadius: 6, overflow: "hidden", background: "var(--bg-card)" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, fontFeatureSettings: '"tnum"' }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                  <th style={{ padding: "8px 10px", textAlign: "left", fontWeight: 600, color: "var(--text-muted)", fontSize: 9 }}>CHANGED AT</th>
                  <th style={{ padding: "8px 10px", textAlign: "left", fontWeight: 600, color: "var(--text-muted)", fontSize: 9 }}>CHANGED BY</th>
                  <th style={{ padding: "8px 10px", textAlign: "center", fontWeight: 600, color: "var(--text-muted)", fontSize: 9 }}>ACTION</th>
                  <th style={{ padding: "8px 10px", textAlign: "left", fontWeight: 600, color: "var(--text-muted)", fontSize: 9 }}>ENTITY / ACCOUNT</th>
                  <th style={{ padding: "8px 10px", textAlign: "right", fontWeight: 600, color: "var(--text-muted)", fontSize: 9 }}>FROM</th>
                  <th style={{ padding: "8px 10px", textAlign: "right", fontWeight: 600, color: "var(--text-muted)", fontSize: 9 }}>TO</th>
                  <th style={{ padding: "8px 10px", textAlign: "right", fontWeight: 600, color: "var(--text-muted)", fontSize: 9 }}>DELTA %</th>
                  <th style={{ padding: "8px 10px", textAlign: "left", fontWeight: 600, color: "var(--text-muted)", fontSize: 9 }}>REASON</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.map(row => {
                  const delta = row.amount_before && row.amount_after ? ((row.amount_after - row.amount_before) / Math.abs(row.amount_before) * 100) : null;
                  return (
                    <tr key={row.history_id} style={{ borderBottom: "1px solid rgba(230,232,236,0.5)", borderLeft: `3px solid ${ACTION_COLORS[row.action] || "transparent"}` }}>
                      <td style={{ padding: "6px 10px", color: "var(--text-muted)", fontSize: 10 }}>{new Date(row.changed_at).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                      <td style={{ padding: "6px 10px", fontWeight: 500 }}>{row.changed_by}</td>
                      <td style={{ padding: "6px 10px", textAlign: "center" }}>
                        <span style={{ fontSize: 9, fontWeight: 600, padding: "1px 5px", borderRadius: 3, background: row.action === "INSERT" ? "rgba(31,157,99,0.1)" : row.action === "DELETE" ? "rgba(216,69,60,0.1)" : "rgba(217,119,6,0.1)", color: ACTION_COLORS[row.action] }}>{row.action}</span>
                      </td>
                      <td style={{ padding: "6px 10px" }}>{row.dim_primary} <span style={{ color: "var(--text-muted)", fontSize: 9 }}>/ {row.account_code}</span></td>
                      <td style={{ padding: "6px 10px", textAlign: "right", color: "var(--text-muted)" }}>{formatAmount(row.amount_before)}</td>
                      <td style={{ padding: "6px 10px", textAlign: "right", fontWeight: 600 }}>{formatAmount(row.amount_after)}</td>
                      <td style={{ padding: "6px 10px", textAlign: "right", fontWeight: 600, color: delta !== null ? (delta >= 0 ? "var(--success)" : "var(--error)") : "var(--text-muted)" }}>{delta !== null ? `${delta >= 0 ? "+" : ""}${delta.toFixed(1)}%` : "—"}</td>
                      <td style={{ padding: "6px 10px", color: "var(--text-secondary)", fontSize: 10, maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.change_reason}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Value history sparkline */}
          {historyForChart.length > 1 && (
            <ChartCard title="Value History — Selected Cell" subtitle="Amount over time (USD M)" chartId="audit-history" defaultType="area" height={180} seriesNames={["Value"]}>
              {(series: SeriesConfig[], showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => (
                <MultiChart data={historyForChart} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} />
              )}
            </ChartCard>
          )}
        </>
      )}

      {activeTab === "sox" && (
        <>
          {/* SOX KPIs */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-5)", marginBottom: "var(--space-6)" }}>
            <KpiCard label="Total Changes" value={`${totalChanges}`} delta={totalChanges} deltaLabel="entries" sparkData={[4, 6, 8, 10, 11, totalChanges]} status="positive" />
            <KpiCard label="Unique Editors" value={`${uniqueEditors}`} delta={0} deltaLabel="users" sparkData={[2, 3, 3, 4, 4, uniqueEditors]} />
            <KpiCard label="Override %" value={`${overridePct}%`} delta={overridePct > 50 ? overridePct - 50 : 0} deltaLabel="AI/Method" status={overridePct > 60 ? "neutral" : "positive"} sparkData={[30, 35, 40, 45, 50, overridePct]} />
            <KpiCard label="Open Approvals" value="2" delta={2} deltaLabel="pending" status="neutral" sparkData={[0, 1, 1, 2, 2, 2]} />
          </div>

          {/* Export + AI summary */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div style={{ border: "1px solid var(--bg-card-border)", borderRadius: 6, background: "var(--bg-card)", padding: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", marginBottom: 8 }}>Export Audit Trail</div>
              <p style={{ fontSize: 11, color: "var(--text-secondary)", marginBottom: 12 }}>Download full change history as CSV for SOX compliance documentation.</p>
              <button onClick={handleExportCsv} style={{ padding: "8px 16px", fontSize: 12, fontWeight: 600, border: "none", borderRadius: 4, background: "var(--accent)", color: "#fff", cursor: "pointer" }}>Download CSV</button>
            </div>

            <div style={{ border: "1px solid var(--accent)", borderRadius: 6, background: "rgba(30,95,160,0.03)", padding: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--accent)", marginBottom: 8 }}>Cortex AI — Audit Summary</div>
              <p style={{ fontSize: 11, color: "var(--text-secondary)", marginBottom: 8 }}>Auto-generate a 5-bullet executive summary of plan changes for audit committee review.</p>
              <button onClick={() => alert("In production: SNOWFLAKE.CORTEX.COMPLETE generates audit narrative from FACT_PLAN_ENTRY_HISTORY aggregates.")} style={{ padding: "6px 12px", fontSize: 11, fontWeight: 600, border: "1px solid var(--accent)", borderRadius: 4, background: "transparent", color: "var(--accent)", cursor: "pointer" }}>Generate Audit Summary</button>
            </div>
          </div>

          {/* ACCESS_HISTORY info panel */}
          <div style={{ border: "1px solid var(--bg-card-border)", borderRadius: 6, background: "var(--bg-secondary)", padding: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", marginBottom: 6 }}>Infrastructure-Level Audit Evidence</div>
            <p style={{ fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.6, margin: 0 }}>
              Every query against this plan data is also recorded in <code style={{ background: "var(--bg-card)", padding: "1px 4px", borderRadius: 2, fontSize: 10 }}>SNOWFLAKE.ACCOUNT_USAGE.ACCESS_HISTORY</code> — immutable infrastructure-level evidence independent of this application. This provides database-certified SOX compliance that cannot be tampered with at the application layer.
            </p>
          </div>
        </>
      )}

      {activeTab === "time-travel" && <TimeTravelTab />}
    </div>
  );
}

function TimeTravelTab() {
  const [timestamp, setTimestamp] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<any[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);

  const minDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16);
  const maxDate = new Date().toISOString().slice(0, 16);

  async function handlePreview() {
    if (!timestamp) return;
    setLoading(true); setError(null); setResults(null); setRestored(false);
    try {
      const res = await fetch(`/api/audit/time-travel?timestamp=${encodeURIComponent(timestamp)}`);
      const json = await res.json();
      if (json.data && json.data.length > 0) { setResults(json.data); }
      else { setResults([]); }
    } catch (e: any) { setError(e.message || "Failed to load time-travel preview"); }
    setLoading(false);
  }

  async function handleRestore() {
    if (selected.size === 0) return;
    setLoading(true); setError(null);
    try {
      await fetch("/api/audit/time-travel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timestamp, accountCodes: Array.from(selected) }),
      });
      setRestored(true);
    } catch (e: any) { setError(e.message || "Restore failed"); }
    setLoading(false);
  }

  function toggleSelect(code: string) {
    setSelected(prev => { const next = new Set(prev); next.has(code) ? next.delete(code) : next.add(code); return next; });
  }

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <Clock size={14} style={{ color: "var(--accent)" }} />
        <span style={{ fontSize: 13, fontWeight: 600 }}>Point-in-Time Recovery</span>
        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>— Snowflake Time Travel (90-day window)</span>
      </div>

      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 16 }}>
        <label style={{ fontSize: 11, color: "var(--text-muted)" }}>Restore to:</label>
        <input type="datetime-local" value={timestamp} onChange={e => setTimestamp(e.target.value)} min={minDate} max={maxDate} style={{ padding: "6px 10px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4, background: "var(--bg-card)", color: "var(--text-primary)" }} />
        <button onClick={handlePreview} disabled={!timestamp || loading} className="btn-primary" style={{ padding: "6px 16px", fontSize: 11, borderRadius: 4 }}>
          {loading ? "Loading..." : "Preview"}
        </button>
      </div>

      {error && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", padding: 12, background: "rgba(239,68,68,0.1)", borderRadius: 6, marginBottom: 12 }}>
          <AlertCircle size={14} style={{ color: "var(--error)" }} />
          <span style={{ fontSize: 11, color: "var(--error)" }}>{error}</span>
        </div>
      )}

      {restored && (
        <div style={{ padding: 12, background: "rgba(16,185,129,0.1)", borderRadius: 6, marginBottom: 12 }}>
          <span style={{ fontSize: 11, color: "var(--success)", fontWeight: 600 }}>Restored {selected.size} account(s) to {new Date(timestamp).toLocaleString()}</span>
        </div>
      )}

      {results !== null && results.length === 0 && (
        <div style={{ textAlign: "center", padding: 32, color: "var(--text-muted)", fontSize: 12 }}>
          No data differences found at the selected timestamp.
        </div>
      )}

      {results && results.length > 0 && (
        <>
          <div style={{ overflowX: "auto", marginBottom: 12 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                  <th style={{ padding: 6, textAlign: "left", width: 30 }}><input type="checkbox" checked={selected.size === results.length} onChange={() => selected.size === results.length ? setSelected(new Set()) : setSelected(new Set(results.map(r => r.account_code)))} /></th>
                  <th style={{ padding: 6, textAlign: "left" }}>Account</th>
                  <th style={{ padding: 6, textAlign: "left" }}>Period</th>
                  <th style={{ padding: 6, textAlign: "right" }}>Current Value</th>
                  <th style={{ padding: 6, textAlign: "right" }}>Historical Value</th>
                  <th style={{ padding: 6, textAlign: "right" }}>Delta</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r, i) => {
                  const delta = r.historical_value - r.current_value;
                  return (
                    <tr key={i} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                      <td style={{ padding: 6 }}><input type="checkbox" checked={selected.has(r.account_code)} onChange={() => toggleSelect(r.account_code)} /></td>
                      <td style={{ padding: 6, fontWeight: 500 }}>{r.account_name || r.account_code}</td>
                      <td style={{ padding: 6 }}>{r.period}</td>
                      <td style={{ padding: 6, textAlign: "right" }}>{r.current_value?.toLocaleString()}</td>
                      <td style={{ padding: 6, textAlign: "right" }}>{r.historical_value?.toLocaleString()}</td>
                      <td style={{ padding: 6, textAlign: "right", color: delta > 0 ? "var(--success)" : delta < 0 ? "var(--error)" : "var(--text-muted)", fontWeight: 600 }}>
                        {delta > 0 ? "+" : ""}{delta.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button onClick={handleRestore} disabled={selected.size === 0 || loading} className="btn-primary" style={{ padding: "8px 20px", fontSize: 12, borderRadius: 4, display: "flex", alignItems: "center", gap: 6 }}>
              <RotateCcw size={13} />
              Restore {selected.size} Selected
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default function AuditPage() {
  return <Suspense><AuditPageInner /></Suspense>;
}
