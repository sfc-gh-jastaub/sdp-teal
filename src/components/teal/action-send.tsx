"use client";

// Scenario 1, Page 2 (Action & Send), and its read-only twin in Agent Review.
// 1. Next best action rules (L3 → L1, plus excluded)  2. Example message, AI-drafted and masked
// 3. Expected impact and net value  4. Approve & Send → Agentic Campaign Hub.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { KpiCard } from "@/components/kpi-card";
import { StageRail } from "@/components/insureme/stage-rail";
import { AiInsight, ChipRow, Grid, KpiRow, Pill, PoweredBy, Section, Stack, StatChip, tbodyRow, td, tdRight, th, thRight, theadRow, totalRow } from "@/components/insureme/ui";
import { fmtInt, fmtSgd } from "@/lib/insureme/client";
import { draftFor } from "@/lib/teal/messages";
import { agentTimes, plan, recipientsOf, unitLabel } from "@/lib/teal/model";
import { useTeal } from "@/lib/teal/state";
import type { Business, Scenario } from "@/lib/teal/types";
import { countUpTimer, Figure, LevelPill, selectStyle, ThinBar } from "./kit";
import { stageItems } from "./scenario-plan";

export function ActionSend({ biz, scenario: s, mode, setting, onSend }: {
  biz: Business; scenario: Scenario; mode: "you" | "agent"; setting: number; onSend?: () => void;
}) {
  const router = useRouter();
  const { redraft, connected, hosted } = useTeal();
  const agent = mode === "agent";
  const p = plan(s, setting);
  const recipients = recipientsOf(s);
  const times = agent ? agentTimes(s) : undefined;
  const [recipientId, setRecipientId] = useState(recipients[0].id);
  const [sending, setSending] = useState(false);
  const [count, setCount] = useState(0);
  const [drafting, setDrafting] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  useEffect(() => setRecipientId(recipientsOf(s)[0].id), [s]);

  const recipient = recipients.find((r) => r.id === recipientId) ?? recipients[0];
  const rung = p.ladder.find((r) => r.level === recipient.level)!;
  const draft = draftFor(recipient.id);
  const maxN = Math.max(...p.ladder.map((r) => r.n), p.excluded, 1);

  async function redraftNow() {
    setDrafting(true);
    setDraftError(null);
    try { await redraft(recipient.id); } catch (e) { setDraftError(e instanceof Error ? e.message : String(e)); } finally { setDrafting(false); }
  }

  function approveAndSend() {
    setSending(true);
    countUpTimer(p.eligible, setCount);
    window.setTimeout(() => { onSend?.(); router.push("/hub?new=haze"); }, 1500);
  }

  return (
    <Stack>
      <StageRail size="compact" active={agent ? 5 : sending ? 6 : 3} stages={stageItems(s, p, agent ? "Agent" : "You", times, sending ? count : null)} />

      {agent && (
        <AiInsight label="Campaign agent — how it chose the actions" right={<Pill label={`Ran at ${times?.[2] ?? ""}`} tone="ai" />}>
          It applied the rules in {s.playbook?.name}: each {s.cohortNoun.replace(/s$/, "")} gets the first rule that matches, highest risk first.
          It drafted one message per level and stopped before send. This screen is read-only.
        </AiInsight>
      )}

      <KpiRow cols={4}>
        <KpiCard label="In the cohort" value={fmtInt(p.cohort)} note={`${s.cohortNoun} · ${unitLabel(s, setting)}`} status="neutral" />
        <KpiCard label="To message" value={fmtInt(p.eligible)} note={s.recipientType} status="neutral" />
        <KpiCard label="Excluded" value={fmtInt(p.excluded)} note={s.excluded.reason} status="neutral" />
        <KpiCard label="Campaign cost" value={fmtSgd(p.campaignCost)} note={s.playbook ? `Limit ${fmtSgd(s.playbook.costLimit)} · ${s.playbook.name}` : "All three levels"} status="neutral" />
      </KpiRow>

      <Grid cols="minmax(0, 1.05fr) minmax(0, 0.95fr)" align="stretch">
        <Section flush title="1 · Next best action rules" subtitle={`Each ${s.cohortNoun.replace(/s$/, "")} gets one action. Higher risk gets a higher level.`}
          right={<PoweredBy items={["Rules on governed data", "SDP_TEAL.DATA.COHORT"]} />}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={theadRow}><th style={{ ...th, width: 48 }}>Level</th><th style={th}>Rule → action</th><th style={{ ...th, width: 90 }} /><th style={thRight}>{s.cohortNoun}</th><th style={thRight}>Cost</th></tr></thead>
            <tbody>
              {p.ladder.map((r) => (
                <tr key={r.level} className="table-row-hover" style={tbodyRow}>
                  <td style={td}><LevelPill level={r.level} /></td>
                  <td style={td}>
                    <div style={{ color: "var(--text-muted)", fontSize: 11 }}>{r.rule}</div>
                    <div style={{ fontWeight: 600, color: "var(--text-primary)", marginTop: 2 }}>{r.action}</div>
                  </td>
                  <td style={{ ...td, verticalAlign: "middle" }}><ThinBar value={r.n} max={maxN} /></td>
                  <td style={{ ...tdRight, fontWeight: 600, color: "var(--text-primary)" }}>{fmtInt(r.n)}</td>
                  <td style={tdRight}>{fmtSgd(r.cost)}</td>
                </tr>
              ))}
              <tr className="table-row-hover" style={tbodyRow}>
                <td style={td}><Pill label="—" tone="muted" /></td>
                <td style={{ ...td, color: "var(--error)", fontWeight: 600 }}>Excluded: {s.excluded.reason.toLowerCase()}</td>
                <td style={{ ...td, verticalAlign: "middle" }}><ThinBar value={p.excluded} max={maxN} tone="danger" /></td>
                <td style={{ ...tdRight, fontWeight: 600, color: "var(--error)" }}>{fmtInt(p.excluded)}</td>
                <td style={tdRight}>—</td>
              </tr>
              <tr style={totalRow}>
                <td style={{ ...td, color: "var(--text-primary)" }} colSpan={3}>To message</td>
                <td style={{ ...tdRight, color: "var(--text-primary)" }}>{fmtInt(p.eligible)}</td>
                <td style={{ ...tdRight, color: "var(--text-primary)" }}>{fmtSgd(p.campaignCost)}</td>
              </tr>
            </tbody>
          </table>
          <div style={{ padding: "var(--space-3) var(--space-4) var(--space-4)", font: "var(--font-caption)", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 6 }}>
            <ShieldCheck size={12} style={{ color: "var(--success)" }} />
            {/consent|opted out/i.test(s.excluded.reason) ? "Consent is checked before anyone is messaged." : "Every message goes to a named owner for the site."}
          </div>
        </Section>

        <Section title="2 · Example message" subtitle="Pick an example recipient · personal data masked"
          right={<select value={recipient.id} onChange={(e) => setRecipientId(e.target.value)} style={selectStyle}>
            {recipients.map((r) => <option key={r.id} value={r.id}>{r.level} · {r.name}</option>)}
          </select>}>
          <div style={{ padding: "var(--space-3)", background: "var(--bg-secondary)", borderRadius: "var(--radius-sm)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-3)", alignItems: "flex-start" }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{recipient.name}</div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>{recipient.contact}</div>
              </div>
              <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}><LevelPill level={recipient.level} /><span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-secondary)" }}>{rung.action}</span></span>
            </div>
            <ChipRow style={{ marginTop: "var(--space-2)" }}>
              {recipient.why.map((w) => <StatChip key={w} label="Why" value={w} />)}
            </ChipRow>
          </div>
          <div style={{ marginTop: "var(--space-3)", border: "1px solid var(--bg-card-border)", borderRadius: "var(--radius-sm)", background: "var(--bg-card)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)", padding: "var(--space-2) var(--space-3)", borderBottom: "1px solid var(--bg-card-border)" }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>{draft.subject}</div>
              <Pill label="AI-drafted" tone="ai" />
            </div>
            <div style={{ padding: "var(--space-3)", fontSize: 12, lineHeight: 1.65, color: "var(--text-secondary)", whiteSpace: "pre-wrap", maxHeight: 260, overflowY: "auto", opacity: drafting ? 0.45 : 1 }}>{draft.body}</div>
          </div>
          <div style={{ marginTop: "var(--space-2)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
            <PoweredBy items={["Cortex AI_COMPLETE · claude-sonnet-4-5", "Personal data masked"]} />
            {!agent && connected && (
              <button className="btn-ghost" onClick={redraftNow} disabled={drafting} style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: drafting ? "progress" : "pointer" }}>
                <RefreshCw size={12} className={drafting ? "animate-spin" : undefined} /> {drafting ? "Drafting…" : "Redraft with AI"}
              </button>
            )}
          </div>
          {draftError && <div style={{ marginTop: 6, font: "var(--font-caption)", color: "var(--error)" }}>{draftError}</div>}
        </Section>
      </Grid>

      <Section title="3 · Expected impact and net value" subtitle={`${s.valueLabel} · ${Math.round(s.effectiveness * 100)}% of the at-risk value ${s.eventVerb}`}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "var(--space-4)" }}>
          <Figure label={`${s.eventNoun} ${s.eventVerb}`} value={fmtInt(p.eventsRecovered)} tone="good" sub={`of +${fmtInt(p.setting.events)} at risk`} />
          <Figure label={s.recoveredLabel} value={fmtSgd(p.recovered)} tone="good" sub={`of ${fmtSgd(p.atRisk)} at risk`} />
          <Figure label="Campaign cost" value={fmtSgd(p.campaignCost)} sub={`${fmtInt(p.eligible)} ${s.cohortNoun}`} />
          <Figure label="Net value" value={fmtSgd(p.net)} tone="accent" sub={s.valueFactor < 1 ? `margin ${Math.round(s.valueFactor * 100)}% on sales captured` : "after campaign cost"} />
        </div>
      </Section>

      <div className="card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-4)" }}>
        <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
          {agent
            ? <>The agent prepared everything above. <b>Sending is the one step it can&apos;t do.</b></>
            : sending
              ? <>Sending <b style={{ color: "var(--accent)", fontFeatureSettings: '"tnum"' }}>{fmtInt(count)}</b> of {fmtInt(p.eligible)} messages…</>
              : <>Send {fmtInt(p.eligible)} messages for {biz.haze.name}. Expected: {fmtInt(p.eventsRecovered)} {s.eventNoun} {s.eventVerb}, {fmtSgd(p.net)} net value.{connected ? <> Snowflake emails you the next best action.</> : hosted ? <> In the live app, Snowflake also emails the next best action.</> : null}</>}
        </div>
        {agent
          ? <Link href="/review" className="btn-ghost" style={{ textDecoration: "none" }}>Back to Agent Review</Link>
          : <button className="btn-primary" onClick={approveAndSend} disabled={sending} style={{ cursor: sending ? "progress" : "pointer" }}>{sending ? "Sending…" : "Approve & Send"}</button>}
      </div>
    </Stack>
  );
}
