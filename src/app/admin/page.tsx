"use client";

import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { PanelFooter } from "@/components/insureme/panel-footer";
import { Grid, KpiRow, Pill, Section, Stack, tbodyRow, td, tdRight, th, thRight, theadRow } from "@/components/insureme/ui";
import { fmtClock, postJson, useInsureMe } from "@/lib/insureme/client";
import { useEffect, useState } from "react";

type PresenterStatus = {
  prep: Record<string, any> | null;
  runLog: Record<string, any>[];
  session: Record<string, any> | null;
  sessions: Record<string, any>[];
  checks: { name: string; ok: boolean; detail: string }[];
};

export default function AdminPage() {
  const statusState = useInsureMe<PresenterStatus>("/api/insureme/presenter/status");
  const [partner, setPartner] = useState("");
  const [rerunning, setRerunning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const pollMs = statusState.data?.prep?.STATUS === "READY" ? 20000 : 3000;
  useEffect(() => {
    const timer = window.setInterval(() => {
      void statusState.reload();
    }, pollMs);
    return () => window.clearInterval(timer);
  }, [pollMs, statusState.reload]);

  const prep = statusState.data?.prep;

  async function handleRerun() {
    const ok = window.confirm("Re-run prep rebuilds the agent run, brief and Ask answers. Do this between sessions, never during one.");
    if (!ok) return;
    setRerunning(true);
    setMessage(null);
    const res = await postJson<{ queued: boolean }>("/api/insureme/presenter/rerun");
    setRerunning(false);
    setMessage(res.status === "ok" ? "Prep queued." : res.error?.message || "Prep request failed.");
    await statusState.reload();
  }

  async function handleStartSession() {
    setStarting(true);
    setMessage(null);
    const res = await postJson<any>("/api/insureme/presenter/session", { partner: partner || undefined });
    if (res.status === "ok") {
      await Promise.allSettled([
        fetch("/api/insureme/cockpit", { cache: "no-store" }),
        fetch("/api/insureme/brief", { cache: "no-store" }),
        fetch("/api/insureme/risk", { cache: "no-store" }),
        fetch("/api/insureme/scenario?campaign=HAZE&setting=7", { cache: "no-store" }),
        fetch("/api/insureme/campaigns/action?campaign=HAZE", { cache: "no-store" }),
        fetch("/api/insureme/campaigns/flood", { cache: "no-store" }),
      ]);
      setMessage("Ready - open Risk Monitor");
      setPartner("");
      await statusState.reload();
    } else {
      setMessage(res.error?.message || "Session start failed.");
    }
    setStarting(false);
  }

  const prepPill = prep?.STATUS === "READY" ? "good" : prep?.STATUS === "RUNNING" ? "warn" : prep?.STATUS === "FAILED" ? "bad" : "muted";
  const checks = statusState.data?.checks || [];
  const passed = checks.filter((check) => check.ok).length;
  const session = statusState.data?.session;

  return (
    <div>
      <PageHeader title="Demo control" subtitle="Start-up prep, readiness checks and the presenter session for each partner" badge="Presenter" sticky />
      <Stack>
      <KpiRow cols={4}>
        <KpiCard label="Start-up prep" value={prep?.STATUS || "Unknown"} note={prep?.FINISHED_AT ? `Finished at ${fmtClock(prep.FINISHED_AT)} · ${prep?.PREP_DATE || ""}` : "Runs when the app starts"} status={prep?.STATUS === "READY" ? "positive" : prep?.STATUS === "FAILED" ? "negative" : "neutral"} lineage="/api/insureme/presenter/status" />
        <KpiCard label="Readiness checks" value={checks.length ? `${passed}/${checks.length}` : "—"} note={checks.length && passed === checks.length ? "All passed" : "See the list below"} status={checks.length && passed === checks.length ? "positive" : "negative"} lineage="/api/insureme/presenter/status" />
        <KpiCard label="Current partner" value={session?.PARTNER || "None"} note={session?.STARTED_AT ? `Session started at ${fmtClock(session.STARTED_AT)}` : "Start a session before each partner"} status="neutral" lineage="/api/insureme/presenter/status" />
        <KpiCard label="Sessions today" value={String((statusState.data?.sessions || []).length)} note="Each keeps its own sends" status="neutral" lineage="/api/insureme/presenter/status" />
      </KpiRow>

      <Grid cols="minmax(0, 1.35fr) minmax(0, 1fr)">
        <Section flush title="Start-up prep" subtitle="Runs once when the app starts: data checks, rain warning, the campaign agent, the morning brief and the Ask answers"
          right={<Pill label={prep?.STATUS || "UNKNOWN"} tone={prepPill as "good" | "warn" | "bad" | "muted"} />}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={theadRow}><th style={th}>Time</th><th style={th}>Step</th><th style={th}>Detail</th><th style={thRight}>ms</th><th style={th}>Status</th></tr></thead>
            <tbody>
              {(statusState.data?.runLog || []).map((row, index) => (
                <tr key={`${row.RUN_TS || index}`} className="table-row-hover" style={tbodyRow}>
                  <td style={{ ...td, color: "var(--text-muted)", fontFeatureSettings: '"tnum"' }}>{fmtClock(row.RUN_TS)}</td>
                  <td style={{ ...td, fontWeight: 600, color: "var(--text-primary)" }}>{row.STEP}</td>
                  <td style={td}>{row.DETAIL}</td>
                  <td style={tdRight}>{row.MS == null ? "-" : Number(row.MS).toLocaleString("en-SG")}</td>
                  <td style={td}><Pill label={row.STATUS} tone={row.STATUS === "OK" ? "good" : "warn"} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ padding: "var(--space-3) var(--space-4) var(--space-4)" }}>
            <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center" }}>
              <button onClick={handleRerun} disabled={rerunning} className="btn-ghost">{rerunning ? "Queuing..." : "Re-run prep"}</button>
              {message ? <span style={{ color: "var(--text-secondary)", fontSize: 11 }}>{message === "Ready - open Risk Monitor" ? <a href="/risk">Ready - open Risk Monitor</a> : message}</span> : null}
            </div>
            <PanelFooter meta={statusState.meta} error={statusState.error} />
          </div>
        </Section>

        <Section title="Presenter session" subtitle="Start a session before each partner: their sends are kept separate, so the hero email goes out again">
          <label style={{ display: "grid", gap: 4, fontSize: 11, color: "var(--text-secondary)", marginBottom: "var(--space-3)" }}>
            Partner name (optional)
            <input value={partner} onChange={(event) => setPartner(event.target.value)} style={{ border: "1px solid var(--bg-card-border)", borderRadius: "var(--radius-sm)", padding: "7px 10px", fontSize: 12, background: "var(--bg-primary)", color: "var(--text-primary)" }} />
          </label>
          <button onClick={handleStartSession} disabled={starting} className="btn-primary">{starting ? "Starting..." : "Start session"}</button>
          <PanelFooter meta={statusState.meta} error={statusState.error} />
        </Section>
      </Grid>

      <Grid cols="minmax(0, 0.9fr) minmax(0, 1.1fr)">
        <Section title="Readiness checks" subtitle="Run by start-up prep as the app's role">
          {checks.map((check, index) => (
            <div key={check.name} style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "var(--space-2) 0", borderTop: index ? "1px solid var(--bg-card-border)" : "none" }}>
              <span style={{ fontSize: 12, color: check.ok ? "var(--success)" : "var(--error)", lineHeight: 1.3 }}>{check.ok ? "✓" : "✗"}</span>
              <div>
                <div style={{ fontSize: 12, color: "var(--text-primary)", fontWeight: 600 }}>{check.name}</div>
                <div style={{ font: "var(--font-caption)", color: "var(--text-muted)" }}>{check.detail}</div>
              </div>
            </div>
          ))}
          <PanelFooter meta={statusState.meta} error={statusState.error} />
        </Section>

        <Section flush title="Session log" subtitle="One row per partner session">
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={theadRow}>{["Partner", "Start", "End"].map((h) => <th key={h} style={th}>{h}</th>)}<th style={thRight}>Haze sent</th><th style={thRight}>Flood sent</th><th style={th}>Emailed</th></tr></thead>
            <tbody>
              {(statusState.data?.sessions || []).map((row) => (
                <tr key={row.SESSION_ID} className="table-row-hover" style={tbodyRow}>
                  <td style={{ ...td, fontWeight: 600, color: "var(--text-primary)" }}>{row.PARTNER || "-"}</td>
                  <td style={td}>{fmtClock(row.STARTED_AT)}</td>
                  <td style={td}>{fmtClock(row.ENDED_AT)}</td>
                  <td style={tdRight}>{Number(row.HAZE_SENT ?? 0).toLocaleString("en-SG")}</td>
                  <td style={tdRight}>{Number(row.FLOOD_SENT ?? 0).toLocaleString("en-SG")}</td>
                  <td style={td}>{row.EMAILED ? <Pill label="Yes" tone="good" /> : <Pill label="No" tone="muted" />}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(statusState.data?.sessions || []).length === 0 && <div style={{ padding: "var(--space-3) var(--space-4)", fontSize: 11, color: "var(--text-muted)" }}>No sessions yet: start one before the first partner.</div>}
          <div style={{ padding: "0 var(--space-4) var(--space-4)" }}><PanelFooter meta={statusState.meta} error={statusState.error} /></div>
        </Section>
      </Grid>
      </Stack>
    </div>
  );
}
