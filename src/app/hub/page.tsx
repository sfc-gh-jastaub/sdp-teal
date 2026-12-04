"use client";

// Agentic Campaign Hub: Awaiting approval (prepared by the agent) · Active (expected impact) ·
// Past (actual impact next to what was expected).
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Bot, Mail } from "lucide-react";
import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { SegmentedToggle } from "@/components/segmented-toggle";
import { AGENT_COLOR, Grid, KpiRow, Pill, PoweredBy, Section, Stack, StepDots, tbodyRow, td, tdRight, th, thRight, theadRow } from "@/components/insureme/ui";
import { Figure } from "@/components/teal/kit";
import { fmtInt, fmtSgd } from "@/lib/insureme/client";
import { live } from "@/lib/teal/live";
import { IS_PAGES } from "@/lib/api-fetch";
import { agentPlan, agentTimes, plan, ruleLine, unitLabel, type Plan } from "@/lib/teal/model";
import { useTeal } from "@/lib/teal/state";
import type { Scenario } from "@/lib/teal/types";

type Tab = "awaiting" | "active" | "past";
const STAGES = ["Scenario", "Plan", "Next best action", "Message", "Send"];

interface CampaignItem { key: "haze" | "flood"; s: Scenario; p: Plan; by: "You" | "Agent"; at: string }

export default function HubPage() {
  const params = useSearchParams();
  const fresh = params.get("new");
  const { biz, campaign, ready } = useTeal();
  const haze = plan(biz.haze, campaign.hazeSetting ?? biz.haze.defaultSetting);
  const flood = agentPlan(biz.flood);
  const awaiting = !campaign.floodApprovedAt;
  const preparedAt = agentTimes(biz.flood)[0].slice(0, 5);

  const active: CampaignItem[] = [];
  if (campaign.hazeSentAt) active.push({ key: "haze", s: biz.haze, p: haze, by: "You", at: campaign.hazeSentAt });
  if (campaign.floodApprovedAt) active.push({ key: "flood", s: biz.flood, p: flood, by: "Agent", at: campaign.floodApprovedAt });

  const [tab, setTab] = useState<Tab>("active");
  useEffect(() => {
    if (!ready) return;
    setTab(fresh ? "active" : awaiting ? "awaiting" : "active");
  }, [ready, fresh, awaiting]);

  const reached = active.reduce((sum, c) => sum + c.p.eligible, 0);
  const value = active.reduce((sum, c) => sum + c.p.net, 0);

  return (
    <div>
      <PageHeader title="Agentic Campaign Hub" subtitle={`${biz.persona.name} · campaigns the agent prepared, campaigns running, and how past ones did`} badge="Agentic" sticky />
      <Stack>
        <KpiRow cols={4}>
          <KpiCard label="Awaiting approval" value={fmtInt(awaiting ? 1 : 0)} note="Prepared by the agent, stopped before send" status="neutral" />
          <KpiCard label="Active campaigns" value={fmtInt(active.length)} note={active.length ? active.map((c) => c.s.name).join(" · ") : "None running yet"} status={active.length ? "positive" : "neutral"} />
          <KpiCard label="Reached" value={fmtInt(reached)} note="Across active campaigns" status="neutral" />
          <KpiCard label="Expected value" value={fmtSgd(value)} note="Net of campaign cost" status={value > 0 ? "positive" : "neutral"} />
        </KpiRow>

        {awaiting && tab !== "awaiting" && (
          <div className="card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-4)", padding: "12px 16px", background: "var(--ai-tint)" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--text-secondary)" }}>
              <Bot size={14} style={{ color: AGENT_COLOR }} />
              <b style={{ color: "var(--text-primary)" }}>{biz.flood.name}</b> is awaiting your approval · prepared by the agent at {preparedAt} · {fmtSgd(flood.atRisk)} at risk
            </span>
            <Link href="/review" className="btn-primary" style={{ textDecoration: "none" }}>Review and approve</Link>
          </div>
        )}

        <div>
          <SegmentedToggle
            options={[
              { value: "awaiting" as Tab, label: `Awaiting approval · ${awaiting ? 1 : 0}` },
              { value: "active" as Tab, label: `Active · ${active.length}` },
              { value: "past" as Tab, label: `Past · ${biz.past.length}` },
            ]}
            value={tab} onChange={setTab} />
        </div>

        {tab === "awaiting" && (
          awaiting ? (
            <Grid cols="repeat(2, minmax(0, 1fr))" align="stretch">
              <Section title={biz.flood.name} subtitle={`Prepared by the campaign agent at ${preparedAt} · it stopped before send`} right={<Pill label="Awaiting approval" tone="ai" />}>
                <p style={{ fontSize: 12, lineHeight: 1.6, color: "var(--text-secondary)" }}>{biz.flood.trigger}. {biz.flood.effect}. The agent planned for {unitLabel(biz.flood, flood.setting.value)} of rain, the high case.</p>
                <div style={figureRow}>
                  <Figure label="In scope" value={fmtInt(flood.cohort)} sub={biz.flood.cohortNoun} />
                  <Figure label="At risk" value={fmtSgd(flood.atRisk)} tone="bad" sub={biz.flood.doNothing.toLowerCase()} />
                  <Figure label="Expected impact" value={fmtInt(flood.eventsRecovered)} tone="good" sub={`${biz.flood.eventNoun} ${biz.flood.eventVerb}`} />
                  <Figure label="Campaign cost" value={fmtSgd(flood.campaignCost)} sub={`limit ${fmtSgd(biz.flood.playbook!.costLimit)}`} />
                </div>
                <div style={{ font: "var(--font-caption)", color: "var(--text-muted)" }}>Rule: <span style={{ color: AGENT_COLOR, fontWeight: 600 }}>{ruleLine(biz.flood, flood, fmtSgd)}</span></div>
                <div style={{ margin: "var(--space-3) 0" }}><StepDots steps={STAGES.map((label, i) => ({ label, by: i < 4 ? "Agent" : "You", done: i < 4 }))} /></div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
                  <PoweredBy items={[`Cortex Agent TEAL_${biz.id.toUpperCase()}_AGENT`, "Signed-off playbook"]} />
                  <Link href="/review" className="btn-primary" style={{ textDecoration: "none" }}>Review and approve</Link>
                </div>
              </Section>
            </Grid>
          ) : <Section title="Nothing waiting" subtitle="The agent prepares campaigns that match a signed-off playbook. Today's flood campaign is approved and running." />
        )}

        {tab === "active" && (
          active.length ? (
            <Grid cols="repeat(2, minmax(0, 1fr))" align="stretch">
              {active.map((c) => <ActiveCard key={c.key} c={c} highlight={fresh === c.key} />)}
            </Grid>
          ) : <Section title="No campaigns running yet" subtitle={`Start from the Morning AI Brief: investigate the haze, or approve the agent's ${biz.flood.name.toLowerCase()} campaign.`} />
        )}

        {tab === "past" && (
          <Section flush title="Past campaigns" subtitle="Actual impact next to what was expected">
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={theadRow}>
                  <th style={th}>Campaign</th><th style={th}>When</th><th style={th}>Reached</th>
                  <th style={thRight}>Expected</th><th style={thRight}>Actual</th><th style={thRight}>vs expected</th>
                </tr>
              </thead>
              <tbody>
                {biz.past.map((row) => {
                  const diff = (row.actual - row.expected) / row.expected;
                  return (
                    <tr key={row.name} className="table-row-hover" style={tbodyRow}>
                      <td style={{ ...td, fontWeight: 600, color: "var(--text-primary)" }}>{row.name}<div style={{ fontWeight: 400, font: "var(--font-caption)", color: "var(--text-muted)", marginTop: 2 }}>{row.unit}</div></td>
                      <td style={td}>{row.when}</td>
                      <td style={td}>{row.reached}</td>
                      <td style={tdRight}>{fmtInt(row.expected)}</td>
                      <td style={{ ...tdRight, fontWeight: 600, color: "var(--text-primary)" }}>{fmtInt(row.actual)}</td>
                      <td style={tdRight}><Pill label={`${diff >= 0 ? "+" : ""}${Math.round(diff * 100)}%`} tone={diff >= 0 ? "good" : "warn"} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Section>
        )}
      </Stack>
    </div>
  );
}

function ActiveCard({ c, highlight }: { c: CampaignItem; highlight: boolean }) {
  const agent = c.by === "Agent";
  // The next best action email Snowflake sent when this campaign went out (SEND_NBA_EMAIL).
  const email = c.s.biz ? live()?.emails[`${c.s.biz}|${c.s.id}`] : undefined;
  return (
    <Section title={c.s.name} subtitle={agent ? `Prepared by the agent · approved by you at ${c.at}` : `Investigated and sent by you at ${c.at}`}
      right={<span style={{ display: "inline-flex", gap: 6 }}>{highlight ? <Pill label="New" tone="info" /> : null}<Pill label="Running" tone="good" /></span>}
      style={highlight ? { boxShadow: "0 0 0 1px var(--accent), var(--shadow-md)" } : undefined}>
      <div style={figureRow}>
        <Figure label="Reached" value={fmtInt(c.p.eligible)} sub={c.s.cohortNoun} />
        <Figure label="Expected impact" value={fmtInt(c.p.eventsRecovered)} tone="good" sub={`${c.s.eventNoun} ${c.s.eventVerb}`} />
        <Figure label={c.s.recoveredLabel} value={fmtSgd(c.p.recovered)} tone="good" sub="expected" />
        <Figure label="Net value" value={fmtSgd(c.p.net)} tone="accent" sub="after campaign cost" />
      </div>
      <div style={{ font: "var(--font-caption)", color: "var(--text-muted)" }}>
        {unitLabel(c.s, c.p.setting.value)} · {fmtInt(c.p.ladder[0].n)} at L3 · {fmtInt(c.p.ladder[1].n)} at L2 · {fmtInt(c.p.ladder[2].n)} at L1
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: "var(--space-3)", padding: "8px 10px", borderRadius: "var(--radius-sm)", background: "var(--bg-secondary)", fontSize: 11.5, color: "var(--text-secondary)" }}>
        <Mail size={13} style={{ color: email?.status === "FAILED" ? "var(--error)" : "var(--accent)", flexShrink: 0 }} />
        {email
          ? email.status === "SENT"
            ? <span>Next best action emailed to <b style={{ color: "var(--text-primary)" }}>{email.to}</b>: {email.level} · {email.action}</span>
            : <span style={{ color: "var(--error)" }}>Email not sent: {email.error}</span>
          : <span>{IS_PAGES ? "In the live app, Snowflake emails the presenter the next best action here (SEND_NBA_EMAIL)." : "Sending the next best action email from Snowflake…"}</span>}
      </div>
      <div style={{ marginTop: "var(--space-3)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <StepDots steps={STAGES.map((label, i) => ({ label, by: agent && i < 4 ? "Agent" : "You", done: true }))} />
        {agent ? <span style={{ display: "inline-flex", alignItems: "center", gap: 4, font: "var(--font-caption)", color: AGENT_COLOR }}><Bot size={11} /> Agentic</span> : null}
      </div>
    </Section>
  );
}

const figureRow: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "var(--space-3)", margin: "var(--space-4) 0", padding: "var(--space-3) 0", borderTop: "1px solid var(--bg-card-border)", borderBottom: "1px solid var(--bg-card-border)" };
