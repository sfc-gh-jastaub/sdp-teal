"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { KpiCard } from "@/components/kpi-card";
import { SNOWBOTS, BOT_BY_ID, SNOWBOT_STORY, deployableDdl } from "@/lib/snowbots/catalog";
import { AUTONOMY_LABELS, STEP_KIND_LABELS } from "@/lib/snowbots/types";
import type { CompiledSpec } from "@/lib/snowbots/types";
import { compileBot, COMPILE_EXAMPLES } from "@/lib/snowbots/compile";
import { computeRoi } from "@/lib/snowbots/roi";
import { useSnowbots, autonomyOf, isEnabled, setAutonomy, toggleEnabled, runBot } from "@/lib/snowbots/store";
import { card, StatusPill, AutonomyDial, SqlBlock, SimBanner, Modal, KindBadge, Btn, fmtTime } from "@/components/snowbots/ui";

const VS_BOLT_ON: [string, string, string][] = [
  ["Where agents run", "On a copy of the data imported into the planning cube", "Inside the data foundation: the same tables the ledger and source systems land in"],
  ["What wakes them up", "Polling or a user prompt", "Streams on the source tables: a bot fires when actuals land"],
  ["How they act", "LLM agent reasoning", "Deterministic steps (SQL, procedures, ML, DMFs); AI only at the edges, grounded in step output"],
  ["Orchestration", "Supervisor agent", "Task Graph: dependencies, retries, SLAs, credits per run"],
  ["Proof", "Explanations of what the agent did", "Run Ledger with the SQL, rows, before/after, Time Travel replay and lineage"],
  ["Governance", "Platform permissions", "Same RBAC, masking and data metric functions as the data itself"],
  ["External AI access", "MCP server into the planning tool", "Snowflake-managed MCP server: Claude or ChatGPT can trigger a bot under RBAC"],
];

export default function SnowbotFactory() {
  const s = useSnowbots();
  const [specBot, setSpecBot] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [compiled, setCompiled] = useState<CompiledSpec | null>(null);
  const [drafted, setDrafted] = useState<string[]>([]);
  const [filter, setFilter] = useState<string>("All");
  const roi = useMemo(() => computeRoi(s.runs), [s.runs]);
  const pending = s.approvals.filter(a => a.status === "pending").length;
  const lastRun = (id: string) => s.runs.find(r => r.botId === id);
  const cats = ["All", ...Array.from(new Set(SNOWBOTS.map(b => b.category)))];
  const bots = SNOWBOTS.filter(b => filter === "All" || b.category === filter);
  const bot = specBot ? BOT_BY_ID[specBot] : null;

  return (
    <>
      <PageHeader title="Snowbot Factory" subtitle="Deterministic planning agents that run inside the data foundation: triggered by data, governed like the ledger, every step on record" badge="Autopilot" sticky />
      <SimBanner />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-5)", marginBottom: "var(--space-5)" }}>
        <KpiCard label="Active Snowbots" value={`${SNOWBOTS.filter(b => isEnabled(s, b.id)).length} / ${SNOWBOTS.length}`} status="neutral" sparkData={[3, 4, 6, 7, 9, 10]} />
        <KpiCard label="Analyst Hours Automated / Month" value={`${roi.hoursPerMonth} h`} comparison={`≈ ${roi.fteFreed} FTE of FP&A capacity`} status="positive" sparkData={[120, 170, 260, 330, 400, roi.hoursPerMonth]} />
        <KpiCard label="Close Day" value={`WD+${roi.closeDayAfter}`} comparison={`September: WD+${roi.closeDayBefore}`} status="positive" sparkData={[8, 9, 8, 9, 11, 6]} />
        <KpiCard label="Waiting for a Human" value={String(pending)} comparison="Approvals in the Inbox" status={pending ? "negative" : "positive"} />
      </div>

      <div style={{ ...card, marginBottom: "var(--space-5)", borderLeft: "3px solid var(--accent)" }}>
        <div style={{ display: "flex", alignItems: "center", marginBottom: 10 }}>
          <span style={{ background: "var(--ai-gradient)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", fontSize: 13, fontWeight: 700, flex: 1 }}>✦ Why Snowbots and not bolt-on planning agents</span>
          <Link href="/autopilot/control-tower" style={{ fontSize: 12, color: "var(--accent)", fontWeight: 600 }}>See the {SNOWBOT_STORY.closeLabel} close run →</Link>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead><tr style={{ color: "var(--text-muted)", textAlign: "left" }}><th style={{ padding: "4px 8px", width: "18%" }}></th><th style={{ padding: "4px 8px" }}>Agents bolted onto a planning tool</th><th style={{ padding: "4px 8px", color: "var(--accent)" }}>Snowbots in SDP</th></tr></thead>
          <tbody>{VS_BOLT_ON.map(([k, a, b]) => <tr key={k} style={{ borderTop: "1px solid var(--bg-card-border)" }}>
            <td style={{ padding: "6px 8px", fontWeight: 600, color: "var(--text-primary)" }}>{k}</td>
            <td style={{ padding: "6px 8px", color: "var(--text-secondary)" }}>{a}</td>
            <td style={{ padding: "6px 8px", color: "var(--text-primary)" }}>{b}</td></tr>)}</tbody>
        </table>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
        <span style={{ fontSize: 14, fontWeight: 700, marginRight: 8, color: "var(--text-primary)" }}>Bot catalogue</span>
        {cats.map(c => <button key={c} onClick={() => setFilter(c)} style={{ fontSize: 11, padding: "3px 10px", borderRadius: 12, cursor: "pointer", border: "1px solid var(--bg-card-border)", background: filter === c ? "var(--accent)" : "var(--bg-card)", color: filter === c ? "#fff" : "var(--text-secondary)" }}>{c}</button>)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: 14, marginBottom: "var(--space-5)" }}>
        {bots.map(b => {
          const r = lastRun(b.id); const on = isEnabled(s, b.id); const level = autonomyOf(s, b.id);
          const running = s.live?.botId === b.id;
          return <div key={b.id} style={{ ...card, opacity: on ? 1 : 0.6, display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", flex: 1 }}>{b.name}</span>
              {b.industryVariant && <span style={{ fontSize: 9.5, fontWeight: 700, color: "#7D44CF", border: "1px solid #7D44CF55", borderRadius: 4, padding: "1px 5px" }}>{SNOWBOT_STORY.industryPackLabel}</span>}
              <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{b.category}</span>
              <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 10, color: "var(--text-muted)", cursor: "pointer" }}><input type="checkbox" checked={on} onChange={() => toggleEnabled(b.id)} />On</label>
            </div>
            <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5, minHeight: 36 }}>{b.tagline}</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}><b>Trigger:</b> {b.trigger} · <b>Schedule:</b> {b.schedule}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>{b.steps.map(st => <KindBadge key={st.id} kind={st.kind} />)}</div>
            <AutonomyDial value={level} onChange={v => setAutonomy(b.id, v)} />
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11, color: "var(--text-muted)" }}>
              <span style={{ flex: 1 }}>{r ? <>Last run {fmtTime(r.startedAt)} · </> : null}{b.hoursPerRun} h/run · {b.runsPerMonth}×/month</span>
              {r && <StatusPill status={running ? "running" : r.status} />}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <Btn small primary disabled={!on || !!s.live} onClick={() => runBot(b.id)}>{running ? "Running…" : "Run now"}</Btn>
              <Btn small onClick={() => setSpecBot(b.id)}>Steps & deployable spec</Btn>
              <Link href={`/autopilot/ledger?bot=${b.id}`} style={{ fontSize: 11, color: "var(--accent)", alignSelf: "center", marginLeft: "auto" }}>Ledger →</Link>
            </div>
          </div>;
        })}
      </div>

      <div style={{ ...card, marginBottom: "var(--space-5)" }}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4, color: "var(--text-primary)" }}>Build a Snowbot</div>
        <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 10 }}>Describe the routine in plain language. The Factory compiles it to a <b>deterministic spec</b>: trigger, SQL steps, guardrails and autonomy. You review the SQL before anything is enabled. The output is code, not a prompt.</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>{COMPILE_EXAMPLES.map(e => <button key={e} onClick={() => { setText(e); setCompiled(compileBot(e)); }} style={{ fontSize: 11, padding: "3px 10px", borderRadius: 12, cursor: "pointer", border: "1px solid var(--bg-card-border)", background: "var(--bg-hover)", color: "var(--text-secondary)" }}>{e}</button>)}</div>
        <div style={{ display: "flex", gap: 8 }}>
          <input value={text} onChange={e => setText(e.target.value)} maxLength={500} placeholder={SNOWBOT_STORY.builderPlaceholder} onKeyDown={e => { if (e.key === "Enter" && text.trim()) setCompiled(compileBot(text)); }}
            style={{ flex: 1, fontSize: 13, padding: "8px 10px", borderRadius: 6, border: "1px solid var(--bg-card-border)", background: "var(--bg-card)", color: "var(--text-primary)" }} />
          <Btn primary disabled={!text.trim()} onClick={() => setCompiled(compileBot(text))}>Compile</Btn>
        </div>
        {compiled && <div style={{ marginTop: 14, display: "grid", gridTemplateColumns: "1fr 1.3fr", gap: 14 }}>
          <div>
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 6 }}>Pattern <b style={{ color: "var(--text-primary)" }}>{compiled.matchedPattern}</b> · {compiled.trigger} · default autonomy {AUTONOMY_LABELS[compiled.autonomy].short} {AUTONOMY_LABELS[compiled.autonomy].label}</div>
            {compiled.steps.map((st, i) => <div key={i} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12, padding: "5px 0", borderTop: i ? "1px solid var(--bg-card-border)" : "none" }}><span style={{ color: "var(--text-muted)", width: 14 }}>{i + 1}</span><KindBadge kind={st.kind} /><span style={{ color: "var(--text-primary)" }}>{st.label}</span></div>)}
            <div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "center" }}>
              <Btn small primary disabled={drafted.includes(compiled.ddl)} onClick={() => setDrafted(d => [...d, compiled.ddl])}>{drafted.includes(compiled.ddl) ? "Saved as draft" : "Save as draft bot"}</Btn>
              <span style={{ fontSize: 10.5, color: "var(--text-muted)" }}>Drafts start at L0 Observe until an owner raises the autonomy level.</span>
            </div>
          </div>
          <SqlBlock sql={compiled.ddl} maxHeight={260} />
        </div>}
      </div>

      {bot && <Modal title={`${bot.name}: steps & deployable spec`} onClose={() => setSpecBot(null)}>
        <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 10 }}>{bot.tagline} Owner: <b>{bot.owner}</b>. {bot.next?.length ? <>Successors: {bot.next.map(n => BOT_BY_ID[n].name).join(", ")}.</> : null}</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Steps</div>
            {bot.steps.map((st, i) => <div key={st.id} style={{ fontSize: 12, padding: "6px 0", borderTop: i ? "1px solid var(--bg-card-border)" : "none" }}>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}><KindBadge kind={st.kind} /><b>{st.label}</b></div>
              <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 2 }}>{STEP_KIND_LABELS[st.kind]} · last result: {st.result}</div>
            </div>)}
            <div style={{ fontSize: 12, fontWeight: 700, margin: "12px 0 6px" }}>Guardrails</div>
            {bot.guardrails.map(g => <div key={g.id} style={{ fontSize: 12, padding: "3px 0" }}><b>{g.label}</b> ({g.threshold}): <span style={{ color: "var(--text-secondary)" }}>{g.rule}</span></div>)}
          </div>
          <SqlBlock sql={deployableDdl(bot)} maxHeight={480} />
        </div>
      </Modal>}
    </>
  );
}
