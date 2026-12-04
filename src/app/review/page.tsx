"use client";

// Agent Review (Scenario 2): the same stages as Scenario 1, each done by a real Cortex Agent
// (TEAL_<BIZ>_AGENT) overnight, with the time each tool call landed and the reason it logged.
// Any stage opens read-only. The only step the agent can't do is send.
// Two ways in: the brief's Approve button and the hub's Awaiting approval card.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bot, Lock, RefreshCw } from "lucide-react";
import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { StageRail } from "@/components/insureme/stage-rail";
import { AGENT_COLOR, AiInsight, ChipRow, Grid, KpiRow, MetricPill, Pill, PoweredBy, Section, Stack, StatChip } from "@/components/insureme/ui";
import { stageItems } from "@/components/teal/scenario-plan";
import { fmtInt, fmtSgd } from "@/lib/insureme/client";
import { agentPlan, agentRun, agentTimes, plan, ruleLine, unitLabel } from "@/lib/teal/model";
import { useTeal } from "@/lib/teal/state";

const TOOL_LABEL: Record<string, string> = {
  analyst: "Cortex Analyst on the semantic view",
  scenario_options: "scenario_options",
  plan_campaign: "plan_campaign",
  draft_messages: "draft_messages (AI_COMPLETE)",
};

export default function AgentReviewPage() {
  const router = useRouter();
  const { biz, campaign, approveFlood, ready, connected, hosted, rerunAgent } = useTeal();
  const s = biz.flood;
  const p = agentPlan(s);
  const central = plan(s, s.defaultSetting);
  const times = agentTimes(s);
  const run = agentRun(s);
  const approved = campaign.floodApprovedAt;
  const [l3, l2, l1] = p.ladder;
  const [rerunning, setRerunning] = useState(false);
  const [rerunError, setRerunError] = useState<string | null>(null);
  const agentName = `TEAL_${biz.id.toUpperCase()}_AGENT`;
  const step = (n: number) => run?.steps.find((x) => x.stage === n);

  const stages = [
    { name: "Scenario", href: "/review/scenario", key: unitLabel(s, p.setting.value),
      reason: step(1)?.reason ?? `Picked ${unitLabel(s, p.setting.value)} of heavy rain, the high case. Flash floods rise fast; planning high costs ${fmtSgd(p.campaignCost - central.campaignCost)} more than central.` },
    { name: "Plan", href: "/review/scenario", key: `${fmtInt(p.cohort)} ${s.cohortNoun}`,
      reason: step(2)?.reason ?? `Selected ${fmtInt(p.cohort)} ${s.cohortLabel.charAt(0).toLowerCase()}${s.cohortLabel.slice(1)}.` },
    { name: "Next best action", href: "/review/action", key: `${fmtInt(p.eligible)} to message`,
      reason: step(3)?.reason ?? `Applied the ${s.playbook!.name} rules: ${fmtInt(l3.n)} at L3, ${fmtInt(l2.n)} at L2, ${fmtInt(l1.n)} at L1, ${fmtInt(p.excluded)} excluded.` },
    { name: "Message", href: "/review/action", key: "AI-drafted",
      reason: step(4)?.reason ?? `Drafted one message per level with Cortex AI_COMPLETE, for ${s.recipientType.toLowerCase()}.` },
  ];

  function approve() {
    approveFlood();
    router.push("/hub?new=flood");
  }

  async function rerun() {
    setRerunning(true);
    setRerunError(null);
    try { await rerunAgent(); } catch (e) { setRerunError(e instanceof Error ? e.message : String(e)); } finally { setRerunning(false); }
  }

  return (
    <div>
      <PageHeader title={`${s.name} · Agent Review`} subtitle={`Prepared by the campaign agent at ${times[0].slice(0, 5)} · it ran every step inside ${s.playbook!.name} and stopped before send`} badge="Agentic" sticky />
      {ready && (
        <Stack>
          <StageRail size="full" active={approved ? 6 : 5} stages={stageItems(s, p, "Agent", times, approved ? p.eligible : null)} />

          <AiInsight label="Campaign agent — why this only needs your yes" right={<Pill label="Agent" tone="ai" />}
            recommended={approved ? <>Approved at {approved}. The campaign is running.</> : <>Approve the <MetricPill>{fmtInt(p.eligible)}</MetricPill> messages. Everything else is done.</>}>
            {s.trigger}. It matched <MetricPill>{ruleLine(s, p, fmtSgd)}</MetricPill>. Flash floods rise fast and acting early costs little, so it planned for the high case:
            {" "}{fmtSgd(p.atRisk)} at risk, {fmtInt(p.eventsRecovered)} {s.eventNoun} {s.eventVerb} expected.
          </AiInsight>

          <Grid cols="repeat(5, minmax(0, 1fr))" align="stretch">
            {stages.map((st, i) => (
              <div key={st.name} className="card" style={{ display: "flex", flexDirection: "column", gap: 8, padding: "14px 16px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 20, height: 20, borderRadius: "50%", background: "var(--success)", color: "#fff", fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>{i + 1}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{st.name}</span>
                </div>
                <div style={{ display: "inline-flex", alignItems: "center", gap: 5, font: "var(--font-caption)", color: AGENT_COLOR, fontWeight: 600 }}><Bot size={11} /> Done by the agent · {times[i]}</div>
                <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", fontFeatureSettings: '"tnum"' }}>{st.key}</div>
                <div style={{ fontSize: 11, lineHeight: 1.55, color: "var(--text-secondary)" }}>{st.reason}</div>
                <Link href={st.href} className="btn-ghost" style={{ textDecoration: "none", marginTop: "auto", textAlign: "center" }}>Open read-only</Link>
              </div>
            ))}
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8, padding: "14px 16px", boxShadow: approved ? undefined : "0 0 0 1px var(--accent), var(--shadow-sm)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ width: 20, height: 20, borderRadius: "50%", background: approved ? "var(--success)" : "var(--accent)", color: "#fff", fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>5</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>Send</span>
              </div>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 5, font: "var(--font-caption)", color: "var(--accent)", fontWeight: 600 }}><Lock size={11} /> {approved ? `Approved by you · ${approved}` : "Needs you"}</div>
              <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", fontFeatureSettings: '"tnum"' }}>{fmtInt(p.eligible)} messages</div>
              <div style={{ fontSize: 11, lineHeight: 1.55, color: "var(--text-secondary)" }}>The only step the agent can&apos;t do. Nothing has been sent.</div>
              {approved
                ? <Link href="/hub" className="btn-ghost" style={{ textDecoration: "none", marginTop: "auto", textAlign: "center" }}>View in hub</Link>
                : <button className="btn-primary" onClick={approve} style={{ marginTop: "auto" }}>Approve</button>}
            </div>
          </Grid>

          {run?.text && (
            <Section title="In the agent's own words" subtitle={`Cortex Agent ${agentName} · ran in ${run.secs ?? "–"} s · tools it called${hosted ? " · captured from a live run" : ""}`}
              right={connected ? (
                <button className="btn-ghost" onClick={rerun} disabled={rerunning} style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: rerunning ? "progress" : "pointer" }}>
                  <RefreshCw size={12} className={rerunning ? "animate-spin" : undefined} /> {rerunning ? "Agent running… about 30 s" : "Re-run the agent now"}
                </button>
              ) : null}>
              <p style={{ fontSize: 13, lineHeight: 1.7, color: "var(--text-secondary)", whiteSpace: "pre-wrap", margin: 0, opacity: rerunning ? 0.45 : 1 }}>{run.text}</p>
              <ChipRow style={{ marginTop: "var(--space-3)" }}>
                {run.tools.map((t) => <StatChip key={t} label="Tool" value={TOOL_LABEL[t] ?? t} />)}
              </ChipRow>
              {rerunError && <div style={{ marginTop: 6, font: "var(--font-caption)", color: "var(--error)" }}>{rerunError}</div>}
            </Section>
          )}

          <KpiRow cols={4}>
            <KpiCard label="In scope" value={fmtInt(p.cohort)} note={`${s.cohortNoun} · ${unitLabel(s, p.setting.value)} of rain`} status="neutral" />
            <KpiCard label="Cost of doing nothing" value={fmtSgd(p.atRisk)} note={`${s.doNothing} · ±${p.rangePct}% range`} status="negative" />
            <KpiCard label="Expected impact" value={`${fmtInt(p.eventsRecovered)} ${s.eventNoun}`} note={`${s.eventVerb} · ${fmtSgd(p.recovered)} protected`} status="positive" />
            <KpiCard label="Campaign cost" value={fmtSgd(p.campaignCost)} note={`Limit ${fmtSgd(s.playbook!.costLimit)} · ${s.playbook!.name}`} status="positive" />
          </KpiRow>

          <Section title="Works inside limits the business set" subtitle={s.playbook!.signedOff}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-4)", flexWrap: "wrap" }}>
              <PoweredBy items={[`Cortex Agent ${agentName}`, `Semantic view SV_TEAL_${biz.id.toUpperCase()}`, "Signed-off playbook", "Cortex AI_COMPLETE", "Email via SYSTEM$SEND_SNOWFLAKE_NOTIFICATION"]} />
              {approved
                ? <Link href="/hub" className="btn-primary" style={{ textDecoration: "none" }}>Go to Agentic Campaign Hub →</Link>
                : <button className="btn-primary" onClick={approve}>Approve and send {fmtInt(p.eligible)} messages</button>}
            </div>
          </Section>
        </Stack>
      )}
    </div>
  );
}
