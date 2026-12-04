"use client";

// Scenario 1, Page 1 (Scenario & Plan), and its read-only twin in Agent Review.
// 1. Scenario + cost of doing nothing  2. One key lever as outcome cards  3. Selected cohort + cost
// before and after  4. "Create campaign for selected cohort".
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ChartCard, ChartType, SeriesConfig } from "@/components/chart-picker";
import { MultiChart } from "@/components/multi-chart";
import { WaterfallChart, WaterfallStep } from "@/components/waterfall-chart";
import { StageRail } from "@/components/insureme/stage-rail";
import { AiInsight, ChipRow, Grid, Pill, PoweredBy, Section, Stack, StatChip } from "@/components/insureme/ui";
import { fmtInt, fmtSgd } from "@/lib/insureme/client";
import { agentPlan, agentTimes, plan, unitLabel, type Plan } from "@/lib/teal/model";
import { live } from "@/lib/teal/live";
import { hazeSeries, HAZE_SOURCE } from "@/lib/teal/signals";
import { useTeal } from "@/lib/teal/state";
import type { Business, Scenario, Setting } from "@/lib/teal/types";
import { Figure, FlowStrip, LevelPill, ThinBar } from "./kit";

const FORECAST_BANDS = [{ low: "Low", high: "High", color: "#29B5E8", opacity: 0.14 }];

export function stageItems(s: Scenario, p: Plan | null, by: "You" | "Agent", times?: string[], sent?: number | null) {
  const hrefs = by === "Agent" ? ["/review/scenario", "/review/scenario", "/review/action", "/review/action"] : ["/scenario", "/scenario", "/scenario/action", "/scenario/action"];
  return [
    { label: "Scenario", by, href: hrefs[0], time: times?.[0], keyNumber: p ? unitLabel(s, p.setting.value) : undefined },
    { label: "Plan", by, href: hrefs[1], time: times?.[1], keyNumber: p ? `${fmtInt(p.cohort)} ${s.cohortNoun}` : undefined },
    { label: "Next best action", by, href: hrefs[2], time: times?.[2], keyNumber: p ? `${fmtInt(p.eligible)} to message` : undefined },
    { label: "Message", by, href: hrefs[3], time: times?.[3], keyNumber: p ? "AI-drafted" : undefined },
    { label: "Send", by: "You" as const, keyNumber: sent != null ? `Sent ${fmtInt(sent)}` : undefined },
  ];
}

export function ScenarioPlan({ biz, scenario: s, mode, initialSetting, onCreate }: {
  biz: Business; scenario: Scenario; mode: "you" | "agent"; initialSetting?: number | null; onCreate?: (setting: number) => void;
}) {
  const router = useRouter();
  const { version } = useTeal();
  const agent = mode === "agent";
  const agentSetting = agent ? agentPlan(s).setting.value : null;
  const [setting, setSetting] = useState<number>(agentSetting ?? initialSetting ?? s.defaultSetting);
  useEffect(() => { if (!agent && initialSetting) setSetting(initialSetting); }, [agent, initialSetting]);
  useEffect(() => { if (agentSetting) setSetting(agentSetting); }, [agentSetting]);

  // version: recompute when the Snowflake figures load or change.
  const plans = useMemo(() => s.settings.map((x) => plan(s, x.value)), [s, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = plans.find((x) => x.setting.value === setting) ?? plans[0];
  const central = plan(s, s.defaultSetting);
  const times = agent ? agentTimes(s) : undefined;
  const demand = s.biz ? live()?.demand[`${s.biz}|${setting}`] : undefined;
  const demandName = s.biz ? live()?.demandSeries[s.biz] : undefined;

  const waterfall = useMemo<WaterfallStep[]>(() => [
    { name: s.atRiskLabel, value: p.atRisk, isBase: true },
    { name: s.recoveredLabel, value: -p.recovered },
    { name: "Campaign cost", value: p.campaignCost },
    { name: "After the campaign", value: 0, isResult: true },
  ], [p, s]);

  function create() {
    onCreate?.(setting);
    router.push("/scenario/action");
  }

  return (
    <Stack>
      <StageRail size="compact" active={agent ? 5 : 2} stages={stageItems(s, p, agent ? "Agent" : "You", times)} />

      {agent && (
        <AiInsight label="Campaign agent — what it chose" right={<Pill label={`Ran at ${times?.[0] ?? ""}`} tone="ai" />}>
          It picked {unitLabel(s, setting)} of heavy rain, the high case. Flash floods rise fast and acting early costs little:
          planning for high costs {fmtSgd(p.campaignCost - central.campaignCost)} more than the central case and protects {fmtSgd(p.recovered - central.recovered)} more.
          This screen is read-only.
        </AiInsight>
      )}

      <Section title="1 · Scenario and the cost of doing nothing" subtitle={`${biz.persona.name} · ${biz.scope}`}
        right={<PoweredBy items={s.id === "HAZE" ? ["NEA PSI (real)", "Snowflake ML Forecast"] : ["Weather warning feed", "Storm-history rate model"]} />}>
        <FlowStrip steps={[
          { label: "Trigger", text: s.trigger },
          { label: "Effect", text: s.effect },
          { label: "Cost of doing nothing", text: <>{s.doNothing}: <b style={{ color: "var(--color-unfavorable)" }}>{fmtSgd(p.atRiskLow)}–{fmtSgd(p.atRiskHigh)}</b>, low to high</>, tone: "bad" },
        ]} />
      </Section>

      <Section title={`2 · Plan: ${s.leverQuestion}`} subtitle={s.leverFixed}
        right={agent ? <Pill label="Set by the agent" tone="ai" /> : <span style={{ font: "var(--font-caption)", color: "var(--text-muted)" }}>The key input · pick one</span>}>
        <Grid cols={`repeat(${plans.length}, minmax(0, 1fr))`} align="stretch">
          {plans.map((item) => (
            <SettingCard key={item.setting.value} s={s} item={item.setting} p={item} selected={item.setting.value === setting} agent={agent}
              onSelect={() => !agent && setSetting(item.setting.value)} />
          ))}
        </Grid>
        <div style={{ font: "var(--font-caption)", color: "var(--text-muted)", marginTop: "var(--space-3)" }}>{s.howLeverWorks}.</div>
      </Section>

      {s.id === "HAZE" && (
        <Grid cols={demand?.length ? "minmax(0, 1fr) minmax(0, 1fr)" : "minmax(0, 1fr)"} align="stretch">
          <ChartCard title={`Haze for your choice: PSI above 150 for ${unitLabel(s, setting)} (17–${16 + setting} Oct), then it clears`}
            subtitle={`Changes with the choice above · ${HAZE_SOURCE} · dotted line = 150`}
            chartId={`teal-${biz.id}-psi`} defaultType="fan" height={210} seriesNames={["Actual", "Forecast", "PSI 150"]} seriesDash={{ Forecast: "5 4", "PSI 150": "2 3" }}>
            {(series: SeriesConfig[], _labels: boolean, height: number, globalType: ChartType) => (
              <MultiChart key={setting} data={hazeSeries(setting)} series={series.map((x) => ({ ...x, type: "line" as ChartType, dash: x.name === "Forecast" ? x.dash ?? "5 4" : x.dash }))} globalType={globalType} height={height} xKey="ds" bands={FORECAST_BANDS} />
            )}
          </ChartCard>
          {demand?.length ? (
            <ChartCard title={`Snowflake ML forecast: ${demandName ?? s.eventNoun} per day`}
              subtitle={`TEAL_HAZE_DEMAND_FORECAST · trained on real PSI · ${unitLabel(s, setting)} of haze vs normal air · band = 90% interval`}
              chartId={`teal-${biz.id}-ml`} defaultType="fan" height={210} seriesNames={["Forecast", "Normal air"]} seriesDash={{ "Normal air": "2 3" }}>
              {(series: SeriesConfig[], _labels: boolean, height: number, globalType: ChartType) => (
                <MultiChart key={setting} data={demand} series={series.map((x) => ({ ...x, type: "line" as ChartType }))} globalType={globalType} height={height} xKey="ds" bands={FORECAST_BANDS} />
              )}
            </ChartCard>
          ) : null}
        </Grid>
      )}

      <Grid cols="minmax(0, 1fr) minmax(0, 1fr)" align="stretch">
        <Section title="3 · Selected cohort" subtitle={s.cohortLabel}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span style={{ fontSize: 32, fontWeight: 700, color: "var(--accent)", fontFeatureSettings: '"tnum"' }}>{fmtInt(p.cohort)}</span>
            <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>{s.cohortNoun} at {unitLabel(s, setting)}</span>
          </div>
          <ChipRow style={{ marginTop: "var(--space-2)" }}>
            <StatChip label="To contact" value={fmtInt(p.eligible)} />
            <StatChip label="Excluded" value={`${fmtInt(p.excluded)} · ${s.excluded.reason.toLowerCase()}`} />
            <StatChip label={`Extra ${s.eventNoun} at risk`} value={`+${fmtInt(p.setting.events)}`} tone="bad" />
          </ChipRow>
          <div style={{ marginTop: "var(--space-4)", display: "flex", flexDirection: "column", gap: 8 }}>
            {p.ladder.map((r) => (
              <div key={r.level} style={{ display: "grid", gridTemplateColumns: "34px minmax(0, 1fr) 90px 56px", alignItems: "center", gap: 10, fontSize: 12 }}>
                <LevelPill level={r.level} />
                <span style={{ color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={r.action}>{r.action}</span>
                <ThinBar value={r.n} max={p.eligible} />
                <span style={{ textAlign: "right", fontWeight: 600, color: "var(--text-primary)", fontFeatureSettings: '"tnum"' }}>{fmtInt(r.n)}</span>
              </div>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "var(--space-3)", marginTop: "var(--space-4)", paddingTop: "var(--space-3)", borderTop: "1px solid var(--bg-card-border)" }}>
            <Figure label="Cost before" value={fmtSgd(p.atRisk)} tone="bad" sub="central case" />
            <Figure label="Cost after" value={fmtSgd(p.after)} sub="incl. campaign cost" />
            <Figure label="Net value" value={fmtSgd(p.net)} tone="good" sub={s.valueLabel} align="right" />
          </div>
        </Section>

        <ChartCard title="Cost before and after the campaign" subtitle={`${unitLabel(s, setting)} · ${fmtInt(p.cohort)} ${s.cohortNoun} · ${Math.round(s.effectiveness * 100)}% of the at-risk value ${s.eventVerb}`}
          chartId={`teal-${biz.id}-${s.id.toLowerCase()}-bridge`} defaultType="waterfall" height={250} seriesNames={[]}>
          {(_series: SeriesConfig[], _labels: boolean, h: number) => (
            // A cost bridge: going down is good, so reductions are green and added cost red.
            <WaterfallChart data={waterfall} height={h} formatValue={(v) => fmtSgd(v)} noLineage
              colors={{ negative: "var(--color-favorable)", positive: "var(--color-unfavorable)" }} />
          )}
        </ChartCard>
      </Grid>

      <div className="card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-4)" }}>
        <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
          {agent
            ? <>The agent planned for <b>{fmtInt(p.cohort)} {s.cohortNoun}</b> at {unitLabel(s, setting)}, inside {s.playbook?.name}.</>
            : <>Planning for <b>{fmtInt(p.cohort)} {s.cohortNoun}</b> at {unitLabel(s, setting)}: {fmtSgd(p.atRisk)} at risk, {fmtSgd(p.net)} net value.</>}
        </div>
        {agent
          ? <Link href="/review" className="btn-ghost" style={{ textDecoration: "none" }}>Back to Agent Review</Link>
          : <button className="btn-primary" onClick={create}>Create campaign for selected cohort →</button>}
      </div>
    </Stack>
  );
}

/** One lever choice: the assumption and what it produces (cost of doing nothing and cohort). */
function SettingCard({ s, item, p, selected, agent, onSelect }: { s: Scenario; item: Setting; p: Plan; selected: boolean; agent: boolean; onSelect: () => void }) {
  const max = s.settings[s.settings.length - 1].value;
  return (
    <button type="button" onClick={onSelect} aria-pressed={selected}
      style={{
        textAlign: "left", padding: "var(--space-4)", borderRadius: "var(--radius-md)", cursor: agent ? "default" : "pointer",
        border: "1px solid var(--bg-card-border)", background: selected ? "rgba(30,95,160,0.04)" : "var(--bg-card)",
        boxShadow: selected ? "0 0 0 1px var(--accent), var(--shadow-sm)" : "none", transition: "box-shadow var(--transition-fast), background var(--transition-fast)",
        display: "flex", flexDirection: "column", font: "inherit", color: "inherit", minWidth: 0,
      }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "var(--space-2)" }}>
        <div>
          <div style={{ font: "var(--font-subheading)", color: selected ? "var(--accent)" : "var(--text-primary)" }}>{unitLabel(s, item.value)}</div>
          <div style={{ font: "var(--font-caption)", color: "var(--text-muted)", marginTop: 2 }}>{item.name}</div>
        </div>
        {selected ? <Pill label={agent ? "Agent's choice" : "Selected"} tone={agent ? "ai" : "info"} /> : null}
      </div>
      <div style={{ display: "flex", gap: 3, height: 26, alignItems: "flex-end", marginTop: "var(--space-3)" }} aria-hidden>
        {Array.from({ length: max }, (_, i) => (
          <span key={i} style={{ flex: 1, height: `${40 + (i / Math.max(1, max - 1)) * 60}%`, borderRadius: 2, background: i < item.value ? (s.id === "HAZE" ? "var(--warning)" : "var(--accent)") : "var(--bg-secondary)", opacity: i < item.value ? 0.85 : 1 }} />
        ))}
      </div>
      <div style={{ fontSize: 11, lineHeight: 1.5, color: "var(--text-secondary)", marginTop: "var(--space-2)" }}>{item.assumption}</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "var(--space-3)", marginTop: "auto", paddingTop: "var(--space-3)", borderTop: "1px solid var(--bg-card-border)" }}>
        <Figure label="Cost of doing nothing" value={fmtSgd(p.atRisk)} tone="bad" sub={`${fmtSgd(p.atRiskLow)}–${fmtSgd(p.atRiskHigh)}`} />
        <Figure label="Cohort" value={fmtInt(p.cohort)} sub={s.cohortNoun} align="right" />
      </div>
    </button>
  );
}
