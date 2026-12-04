"use client";

// Operations Dashboard: the Morning AI Brief (Investigate → Scenario 1, Approve → Agent Review),
// the persona's 4 business KPIs, and this morning's two signals.
import Link from "next/link";
import { CloudRain, Wind } from "lucide-react";
import { ChartCard, ChartType, SeriesConfig } from "@/components/chart-picker";
import { KpiCard } from "@/components/kpi-card";
import { MultiChart } from "@/components/multi-chart";
import { PageHeader } from "@/components/page-header";
import { AGENT_COLOR, Grid, KpiRow, Pill, Section, Stack } from "@/components/insureme/ui";
import { fmtInt, fmtSgd } from "@/lib/insureme/client";
import { live } from "@/lib/teal/live";
import { agentPlan, plan, ruleLine, unitLabel } from "@/lib/teal/model";
import { BRIEF_TIME, FLOOD_WARNING, HAZE_HEADLINE, hazeSeries, STORY_DATE } from "@/lib/teal/signals";
import { useTeal } from "@/lib/teal/state";
import type { ReactNode } from "react";

const FORECAST_BANDS = [{ low: "Low", high: "High", color: "#29B5E8", opacity: 0.14 }];

export default function DashboardPage() {
  const { biz, bizId, campaign } = useTeal();
  const haze = plan(biz.haze, campaign.hazeSetting ?? biz.haze.defaultSetting);
  const hazeShort = plan(biz.haze, biz.haze.settings[0].value);
  const hazeWide = plan(biz.haze, biz.haze.settings[biz.haze.settings.length - 1].value);
  const flood = agentPlan(biz.flood);
  // Written overnight by BUILD_BRIEF: rules decide Investigate or Approve, AI_COMPLETE writes the words.
  const brief = live()?.briefs[bizId];

  return (
    <div>
      <PageHeader title="Operations Dashboard" subtitle={`${biz.scope} · ${STORY_DATE}`} badge="AI-Powered" sticky />
      <Stack>
        <div className="card" style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", padding: "14px 20px" }}>
          <span style={{ width: 44, height: 44, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 700, background: "rgba(14,122,140,0.10)", color: "#137A8C", flexShrink: 0 }}>{biz.persona.initials}</span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>Meet {biz.persona.name}</span>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{biz.persona.title} · Teal Enterprises, {biz.name}</span>
            </div>
            <p style={{ fontSize: 13, lineHeight: 1.6, color: "var(--text-secondary)", marginTop: 4 }}>{biz.intro}</p>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, flexShrink: 0 }}>
            {biz.remit.map((r) => (
              <span key={r} style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)", background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 999, padding: "3px 10px", whiteSpace: "nowrap" }}>{r}</span>
            ))}
          </div>
        </div>

        <div className="insight-card" style={{ background: "var(--bg-card)", borderRadius: "var(--radius-md)", padding: "16px 20px", borderLeft: "3px solid var(--accent)", boxShadow: "var(--shadow-sm)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <span style={{ background: "var(--ai-gradient)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", fontSize: 13, fontWeight: 700 }}>✦ Morning AI Brief</span>
            <span style={{ marginLeft: "auto", display: "inline-flex", gap: 6 }}>
              {brief ? <Pill label="Snowflake · AI_COMPLETE" tone="muted" /> : null}
              <Pill label={`Written at ${BRIEF_TIME}`} tone="ai" />
            </span>
          </div>
          <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>{brief?.summary || `Good morning, ${biz.persona.name.split(" ")[0]}. ${biz.briefSummary}`}</p>
          <Grid cols="minmax(0, 1fr) minmax(0, 1fr)" align="stretch" style={{ marginTop: 14 }}>
            <BriefCard
              kind="Investigate"
              icon={<Wind size={14} />}
              title={`${biz.haze.name}: haze from 17 Oct`}
              reason={<>{biz.haze.effect}. {biz.haze.doNothing}: <b style={{ color: "var(--color-unfavorable)" }}>{fmtSgd(hazeShort.atRiskLow)}–{fmtSgd(hazeWide.atRiskHigh)}</b> depending on how long it lasts.</>}
              rule={ruleLine(biz.haze, haze, fmtSgd)}
              done={campaign.hazeSentAt ? `Sent at ${campaign.hazeSentAt} · active` : null}
              href={campaign.hazeSentAt ? "/hub" : "/scenario"}
              cta={campaign.hazeSentAt ? "View in hub" : "Investigate →"}
            />
            <BriefCard
              kind="Approve"
              icon={<CloudRain size={14} />}
              title={`${biz.flood.name}: heavy rain from 14:00`}
              reason={<>The agent prepared a campaign for <b>{fmtInt(flood.cohort)} {biz.flood.cohortNoun}</b> at {unitLabel(biz.flood, flood.setting.value)} of rain. <b style={{ color: "var(--color-unfavorable)" }}>{fmtSgd(flood.atRisk)}</b> at risk; it only needs your yes.</>}
              rule={ruleLine(biz.flood, flood, fmtSgd)}
              done={campaign.floodApprovedAt ? `Approved at ${campaign.floodApprovedAt} · active` : null}
              href={campaign.floodApprovedAt ? "/hub" : "/review"}
              cta={campaign.floodApprovedAt ? "View in hub" : "Approve →"}
            />
          </Grid>
        </div>

        <KpiRow cols={4}>
          {biz.kpis.map((k) => <KpiCard key={k.label} label={k.label} value={k.value} note={k.note} status={k.status} sparkData={k.spark} />)}
        </KpiRow>

        <Grid cols="minmax(0, 1.6fr) minmax(0, 1fr)" align="stretch">
          <ChartCard title="Signal 1 · Haze forecast" subtitle={`${HAZE_HEADLINE} · real NEA PSI · central case: a week above 150 · dotted line = 150`} chartId="teal-dashboard-psi" defaultType="fan" height={230} seriesNames={["Actual", "Forecast", "PSI 150"]} seriesDash={{ Forecast: "5 4", "PSI 150": "2 3" }}>
            {(series: SeriesConfig[], _labels: boolean, height: number, globalType: ChartType) => (
              <MultiChart data={hazeSeries(7)} series={series.map((x) => ({ ...x, type: "line" as ChartType, dash: x.name === "Forecast" ? x.dash ?? "5 4" : x.dash }))} globalType={globalType} height={height} xKey="ds" bands={FORECAST_BANDS} />
            )}
          </ChartCard>
          <Section title="Signal 2 · Flash-flood warning" subtitle={FLOOD_WARNING.title}>
            <p style={{ fontSize: 12, lineHeight: 1.6, color: "var(--text-secondary)" }}>{FLOOD_WARNING.detail}</p>
            <div style={{ marginTop: "var(--space-3)", font: "var(--font-caption)", textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>Hotspot list</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
              {FLOOD_WARNING.hotspots.map((h) => (
                <div key={h} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--text-primary)" }}>
                  <span style={{ width: 7, height: 7, borderRadius: 4, background: "var(--accent)" }} />{h}
                </div>
              ))}
            </div>
            <div style={{ marginTop: "var(--space-4)", paddingTop: "var(--space-3)", borderTop: "1px solid var(--bg-card-border)", fontSize: 12, color: "var(--text-secondary)" }}>
              Your exposure, high case: <b style={{ color: "var(--text-primary)" }}>{fmtInt(flood.cohort)} {biz.flood.cohortNoun}</b>
            </div>
          </Section>
        </Grid>
      </Stack>
    </div>
  );
}

function BriefCard({ kind, icon, title, reason, rule, done, href, cta }: {
  kind: "Investigate" | "Approve"; icon: ReactNode; title: string; reason: ReactNode; rule: string; done: string | null; href: string; cta: string;
}) {
  const approve = kind === "Approve";
  const color = approve ? AGENT_COLOR : "var(--accent)";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "14px 16px", borderRadius: "var(--radius-md)", border: "1px solid var(--bg-card-border)", background: approve ? "var(--ai-tint)" : "rgba(30,95,160,0.04)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ display: "inline-flex", color }}>{icon}</span>
        <Pill label={kind} tone={approve ? "ai" : "info"} />
        {done ? <span style={{ marginLeft: "auto" }}><Pill label={done} tone="good" /></span> : null}
      </div>
      <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>{title}</div>
      <div style={{ fontSize: 12, lineHeight: 1.6, color: "var(--text-secondary)" }}>{reason}</div>
      <div style={{ font: "var(--font-caption)", color: "var(--text-muted)" }}>Rule: <span style={{ color, fontWeight: 600 }}>{rule}</span></div>
      <div style={{ marginTop: "auto", paddingTop: 4 }}>
        <Link href={href} className={done ? "btn-ghost" : "btn-primary"} style={{ textDecoration: "none", display: "inline-block" }}>{cta}</Link>
      </div>
    </div>
  );
}
