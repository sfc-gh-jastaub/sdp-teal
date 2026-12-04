"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { BOT_BY_ID, SNOWBOT_STORY } from "@/lib/snowbots/catalog";
import { AUTONOMY_LABELS } from "@/lib/snowbots/types";
import { useSnowbots, decide, autonomyOf } from "@/lib/snowbots/store";
import { card, StatusPill, SimBanner, StepList, Btn, fmtTime } from "@/components/snowbots/ui";

export default function ApprovalsInbox() {
  const s = useSnowbots();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [show, setShow] = useState<string | null>(null);
  // Deep link from Slack / Teams cards: /autopilot/inbox?approval=<id>
  const [focus, setFocus] = useState<string | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("approval");
    if (!id) return;
    setFocus(id);
    setTimeout(() => document.getElementById(`apr-card-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 200);
  }, []);
  const pending = s.approvals.filter(a => a.status === "pending");
  const decided = s.approvals.filter(a => a.status !== "pending");

  return (
    <>
      <PageHeader title="Approvals Inbox" subtitle="Bots at L3 (act with approval) stop at their gate and wait here. Approving executes the deterministic step and writes it to the ledger" badge="Autopilot" sticky />
      <SimBanner>approvals update the simulated run, and the decision is stamped with the approver and time.</SimBanner>
      {pending.length === 0 && <div style={{ ...card, textAlign: "center", fontSize: 13, color: "var(--text-secondary)", marginBottom: "var(--space-5)" }}>Nothing is waiting. <Link href="/autopilot/control-tower" style={{ color: "var(--accent)" }}>Replay the {SNOWBOT_STORY.closeLabel} close</Link> to raise new approvals.</div>}
      <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: "var(--space-5)" }}>
        {pending.map(a => {
          const run = s.runs.find(r => r.runId === a.runId);
          const lvl = autonomyOf(s, a.botId);
          return <div key={a.id} id={`apr-card-${a.id}`} style={{ ...card, borderLeft: "3px solid #1E5FA0", ...(focus === a.id ? { boxShadow: "0 0 0 2px #29B5E8" } : {}) }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
              <span style={{ fontSize: 14, fontWeight: 700, flex: 1, color: "var(--text-primary)" }}>{a.title}</span>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{a.botName} · {AUTONOMY_LABELS[lvl].short} {AUTONOMY_LABELS[lvl].label} · raised {fmtTime(a.raisedAt)}</span>
            </div>
            <div style={{ fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.6 }}>{a.detail}</div>
            <div style={{ fontSize: 12, marginTop: 6 }}><b>Impact:</b> {a.impact}</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>Guardrails passed: {BOT_BY_ID[a.botId].guardrails.map(g => `${g.label} (${g.threshold})`).join(" · ")}</div>
            <div style={{ display: "flex", gap: 8, marginTop: 12, alignItems: "center" }}>
              <input value={notes[a.id] ?? ""} onChange={e => setNotes(n => ({ ...n, [a.id]: e.target.value }))} placeholder="Note (optional, stored in the ledger)" maxLength={200}
                style={{ flex: 1, fontSize: 12, padding: "6px 8px", borderRadius: 6, border: "1px solid var(--bg-card-border)", background: "var(--bg-card)", color: "var(--text-primary)" }} />
              <Btn small onClick={() => setShow(show === a.id ? null : a.id)}>{show === a.id ? "Hide evidence" : "Evidence"}</Btn>
              <Btn small onClick={() => decide(a.id, "rejected", notes[a.id])}>Reject</Btn>
              <Btn small primary onClick={() => decide(a.id, "approved", notes[a.id])}>Approve & execute</Btn>
            </div>
            {show === a.id && run && <div style={{ marginTop: 12 }}><StepList steps={run.steps} /></div>}
          </div>;
        })}
      </div>
      {decided.length > 0 && <div style={card}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8, color: "var(--text-primary)" }}>Decided</div>
        {decided.map(a => <div key={a.id} style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 12, padding: "7px 0", borderTop: "1px solid var(--bg-card-border)" }}>
          <StatusPill status={a.status} />
          <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>{a.title}</span>
          <span style={{ color: "var(--text-muted)", flex: 1 }}>{a.botName}{a.note ? ` · "${a.note}"` : ""}</span>
          <span style={{ color: "var(--text-muted)" }}>{a.decidedBy} · {fmtTime(a.decidedAt ?? "")}</span>
        </div>)}
      </div>}
    </>
  );
}
