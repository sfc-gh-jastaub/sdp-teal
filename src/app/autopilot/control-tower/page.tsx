"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { KpiCard } from "@/components/kpi-card";
import { BOT_BY_ID, CLOSE_CHAIN, SNOWBOT_STORY as ST } from "@/lib/snowbots/catalog";
import { useSnowbots, dropCloseActuals, resetSnowbots } from "@/lib/snowbots/store";
import { card, StatusPill, SimBanner, StepList, Btn, fmtTime, fmtDur } from "@/components/snowbots/ui";

const WINDOW_START = Date.parse(ST.windowStartUtc);
const WINDOW_END = Date.parse(ST.windowEndUtc);

export default function ControlTower() {
  const s = useSnowbots();
  const [stage, setStage] = useState<string>("");
  const [played, setPlayed] = useState(false);
  const liveRuns = s.runs.filter(r => r.runId.includes("-live-"));
  const today = useMemo(() => s.runs.filter(r => !r.runId.includes("-live-") && Date.parse(r.startedAt) >= WINDOW_START && Date.parse(r.startedAt) < WINDOW_END).sort((a, b) => a.startedAt.localeCompare(b.startedAt)), [s.runs]);
  const current = s.live ? s.runs.find(r => r.runId === s.live!.runId) : liveRuns[0];
  const chainRuns = CLOSE_CHAIN.map(id => (played ? liveRuns : today).find(r => r.botId === id));
  const credits = today.reduce((x, r) => x + r.credits, 0);
  const pending = s.approvals.filter(a => a.status === "pending").length;

  const play = async () => { setPlayed(true); await dropCloseActuals(setStage); };

  return (
    <>
      <PageHeader title="Autopilot Control Tower" subtitle={`Today's bot runs as a Task Graph: what fired, what it touched, and what is waiting for a human. ${ST.closeDayLabel}`} badge="Autopilot" sticky
        right={<div style={{ display: "flex", gap: 8 }}><Btn small onClick={() => { resetSnowbots(); setPlayed(false); setStage(""); }} disabled={!!s.live}>Reset demo</Btn><Btn primary onClick={play} disabled={!!s.live}>{s.live ? "Chain running…" : `▶ Drop ${ST.closeLabel} actuals`}</Btn></div>} />
      <SimBanner>the {ST.closeLabel} close chain replays step by step: Close Sentinel → Variance Explainer → Rolling Forecast → Board Pack.</SimBanner>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-5)", marginBottom: "var(--space-5)" }}>
        <KpiCard label="Runs Overnight" value={String(today.length + liveRuns.length)} comparison={`${ST.windowLabels[0]}–${ST.windowLabels[ST.windowLabels.length - 1]} local`} status="neutral" />
        <KpiCard label="Retries Handled" value={String([...today, ...liveRuns].filter(r => r.status === "succeeded_with_retry" || r.steps.some(x => x.status === "retried")).length)} comparison={ST.sourceIssue} status="positive" />
        <KpiCard label="Credits Used Today" value={credits.toFixed(2)} comparison="XS warehouse SDP_BOT_WH" status="neutral" />
        <KpiCard label="Waiting for a Human" value={String(pending)} comparison={ST.approvalsHint} status={pending ? "negative" : "positive"} />
      </div>

      <div style={{ ...card, marginBottom: "var(--space-5)" }}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12, color: "var(--text-primary)" }}>{ST.closeLabel} close chain (Task Graph)</div>
        <div style={{ display: "flex", alignItems: "stretch", gap: 0 }}>
          {CLOSE_CHAIN.map((id, i) => {
            const b = BOT_BY_ID[id]; const r = chainRuns[i]; const active = stage === id;
            const status = active ? "running" : r && !(played && r.status === "running") ? r.status : played ? "queued" : r?.status ?? "queued";
            return <div key={id} style={{ display: "flex", alignItems: "center", flex: 1 }}>
              <div style={{ flex: 1, border: `2px solid ${active ? "#29B5E8" : "var(--bg-card-border)"}`, borderRadius: 10, padding: "12px 14px", background: active ? "rgba(41,181,232,0.07)" : "transparent", transition: "all .3s" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{b.name}</div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", margin: "3px 0 8px", minHeight: 30 }}>{r?.summary && !active ? r.summary : b.tagline}</div>
                <StatusPill status={status as any} />
              </div>
              {i < CLOSE_CHAIN.length - 1 && <div style={{ width: 28, textAlign: "center", color: "var(--text-muted)", fontSize: 18 }}>→</div>}
            </div>;
          })}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.15fr 1fr", gap: "var(--space-5)", marginBottom: "var(--space-5)" }}>
        <div style={card}>
          <div style={{ display: "flex", alignItems: "center", marginBottom: 10 }}>
            <span style={{ fontSize: 14, fontWeight: 700, flex: 1, color: "var(--text-primary)" }}>{current ? `Live: ${current.botName}` : "Live run"}</span>
            {current && <StatusPill status={current.status} />}
          </div>
          {current ? <StepList steps={current.steps} /> : <div style={{ fontSize: 12, color: "var(--text-muted)", padding: "30px 0", textAlign: "center" }}>Press <b>Drop {ST.closeLabel} actuals</b> to replay the close chain, or run any bot from the <Link href="/autopilot" style={{ color: "var(--accent)" }}>Factory</Link>.</div>}
          {current?.status === "awaiting_approval" && <div style={{ marginTop: 10, fontSize: 12 }}><Link href="/autopilot/inbox" style={{ color: "var(--accent)", fontWeight: 600 }}>Approve in the Inbox →</Link></div>}
        </div>
        <div style={card}>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 10, color: "var(--text-primary)" }}>Overnight timeline (local time)</div>
          <div style={{ display: "flex", fontSize: 10, color: "var(--text-muted)", marginLeft: 130, marginBottom: 4 }}>{ST.windowLabels.map(t => <span key={t} style={{ flex: 1 }}>{t}</span>)}</div>
          {today.map(r => {
            const st = Date.parse(r.startedAt), en = Math.max(Date.parse(r.finishedAt), st + 60_000);
            const left = ((st - WINDOW_START) / (WINDOW_END - WINDOW_START)) * 100;
            const width = Math.max(1.5, ((en - st) / (WINDOW_END - WINDOW_START)) * 100);
            const color = r.status === "awaiting_approval" ? "#1E5FA0" : r.status === "succeeded_with_retry" ? "#B26B00" : "#0E8A5F";
            return <div key={r.runId} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <span style={{ width: 122, fontSize: 11.5, color: "var(--text-primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.botName}</span>
              <div style={{ flex: 1, position: "relative", height: 16, background: "var(--bg-hover)", borderRadius: 4 }}>
                <div title={`${fmtTime(r.startedAt)} · ${fmtDur(en - st)} · ${r.summary}`} style={{ position: "absolute", left: `${left}%`, width: `${width}%`, top: 2, bottom: 2, background: color, borderRadius: 3 }} />
              </div>
            </div>;
          })}
          <div style={{ display: "flex", gap: 12, fontSize: 10.5, color: "var(--text-muted)", marginTop: 8 }}>
            <span><span style={{ display: "inline-block", width: 8, height: 8, background: "#0E8A5F", borderRadius: 2 }} /> succeeded</span>
            <span><span style={{ display: "inline-block", width: 8, height: 8, background: "#B26B00", borderRadius: 2 }} /> retried</span>
            <span><span style={{ display: "inline-block", width: 8, height: 8, background: "#1E5FA0", borderRadius: 2 }} /> awaiting approval</span>
          </div>
          <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 12, lineHeight: 1.6 }}>
            {ST.overnightNarrative}
          </div>
        </div>
      </div>
    </>
  );
}
