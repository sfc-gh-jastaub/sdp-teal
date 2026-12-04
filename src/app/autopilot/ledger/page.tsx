"use client";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { SNOWBOTS, BOT_BY_ID } from "@/lib/snowbots/catalog";
import { useSnowbots } from "@/lib/snowbots/store";
import type { RunStatus } from "@/lib/snowbots/types";
import { card, StatusPill, SimBanner, StepList, fmtTime, fmtDur } from "@/components/snowbots/ui";
import { ShareToChannel } from "@/components/collab/chat-dock";

const STATUSES: (RunStatus | "all")[] = ["all", "succeeded", "succeeded_with_retry", "awaiting_approval", "failed"];
const sel: React.CSSProperties = { fontSize: 12, padding: "5px 8px", borderRadius: 6, border: "1px solid var(--bg-card-border)", background: "var(--bg-card)", color: "var(--text-primary)" };

export default function RunLedger() {
  const s = useSnowbots();
  const [bot, setBot] = useState("all");
  const [status, setStatus] = useState<RunStatus | "all">("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { const b = new URLSearchParams(window.location.search).get("bot"); if (b && BOT_BY_ID[b]) setBot(b); }, []);

  const rows = useMemo(() => s.runs.filter(r => (bot === "all" || r.botId === bot) && (status === "all" || r.status === status) && (!q || `${r.summary} ${r.botName} ${r.steps.map(x => x.result).join(" ")}`.toLowerCase().includes(q.toLowerCase()))), [s.runs, bot, status, q]);
  const shown = rows.slice(0, 80);

  return (
    <>
      <PageHeader title="Run Ledger" subtitle="Every bot run, every step: the SQL that executed, rows touched, before and after values, lineage. Replayable with Time Travel" badge="Autopilot" sticky />
      <SimBanner />
      <div style={{ ...card, marginBottom: "var(--space-5)" }}>
        <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap", alignItems: "center" }}>
          <select value={bot} onChange={e => setBot(e.target.value)} style={sel}><option value="all">All bots</option>{SNOWBOTS.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
          <select value={status} onChange={e => setStatus(e.target.value as any)} style={sel}>{STATUSES.map(x => <option key={x} value={x}>{x === "all" ? "All statuses" : x.replace(/_/g, " ")}</option>)}</select>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search results, e.g. close, forecast, mapping" style={{ ...sel, flex: 1, minWidth: 200 }} />
          <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{rows.length} runs{rows.length > shown.length ? ` · showing ${shown.length}` : ""}</span>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead><tr style={{ textAlign: "left", color: "var(--text-muted)", fontSize: 11 }}>
            <th style={{ padding: "6px 8px" }}>Started</th><th style={{ padding: "6px 8px" }}>Bot</th><th style={{ padding: "6px 8px" }}>Status</th><th style={{ padding: "6px 8px" }}>Outcome</th><th style={{ padding: "6px 8px", textAlign: "right" }}>Duration</th><th style={{ padding: "6px 8px", textAlign: "right" }}>Credits</th><th style={{ padding: "6px 8px", textAlign: "right" }}>Hours saved</th>
          </tr></thead>
          <tbody>{shown.map(r => {
            const dur = r.finishedAt ? Date.parse(r.finishedAt) - Date.parse(r.startedAt) : 0;
            const isOpen = open === r.runId;
            return [
              <tr key={r.runId} onClick={() => setOpen(isOpen ? null : r.runId)} style={{ borderTop: "1px solid var(--bg-card-border)", cursor: "pointer", background: isOpen ? "var(--bg-hover)" : "transparent" }}>
                <td style={{ padding: "7px 8px", whiteSpace: "nowrap", color: "var(--text-secondary)" }}>{isOpen ? "▾" : "▸"} {fmtTime(r.startedAt)}</td>
                <td style={{ padding: "7px 8px", fontWeight: 600, color: "var(--text-primary)", whiteSpace: "nowrap" }}>{r.botName}</td>
                <td style={{ padding: "7px 8px" }}><StatusPill status={r.status} /></td>
                <td style={{ padding: "7px 8px", color: "var(--text-secondary)" }}>{r.summary}</td>
                <td style={{ padding: "7px 8px", textAlign: "right", whiteSpace: "nowrap" }}>{dur ? fmtDur(dur) : "—"}</td>
                <td style={{ padding: "7px 8px", textAlign: "right" }}>{r.credits.toFixed(2)}</td>
                <td style={{ padding: "7px 8px", textAlign: "right" }}>{r.hoursSaved || "—"}</td>
              </tr>,
              isOpen && <tr key={r.runId + "-d"}><td colSpan={7} style={{ padding: "8px 8px 14px 28px" }}>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 8 }}>Run ID <code>{r.runId}</code> · trigger: {r.trigger} · replay: <code>SELECT * FROM SNOWBOTS.BOT_STEP_RUN AT(TIMESTAMP =&gt; &apos;{r.startedAt}&apos;) WHERE run_id = &apos;{r.runId}&apos;;</code></div>
                <StepList steps={r.steps} />
                <div style={{ marginTop: 8 }}><ShareToChannel title={`${r.botName}: ${r.status.replace(/_/g, " ")}`} summary={r.summary} link="/autopilot/ledger" facts={[{ label: "Hours saved", value: String(r.hoursSaved) }, { label: "Credits", value: r.credits.toFixed(2) }]} /></div>
              </td></tr>,
            ];
          })}</tbody>
        </table>
      </div>
    </>
  );
}
