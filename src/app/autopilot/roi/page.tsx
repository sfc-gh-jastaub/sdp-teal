"use client";
import { useMemo } from "react";
import { PageHeader } from "@/components/page-header";
import { KpiCard } from "@/components/kpi-card";
import { ChartCard, SeriesConfig, ChartType } from "@/components/chart-picker";
import { MultiChart } from "@/components/multi-chart";
import { SNOWBOT_CCY, SNOWBOT_STORY } from "@/lib/snowbots/catalog";
import { computeRoi } from "@/lib/snowbots/roi";
import { useSnowbots } from "@/lib/snowbots/store";
import { card, SimBanner } from "@/components/snowbots/ui";

// Indicative cost basis for the capacity value (loaded FP&A analyst cost per hour).
const ANALYST_COST_PER_HOUR = SNOWBOT_STORY.analystCostPerHour;
const CREDIT_PRICE = SNOWBOT_STORY.creditPrice; // per credit in local currency, indicative

export default function AutopilotRoi() {
  const s = useSnowbots();
  const roi = useMemo(() => computeRoi(s.runs), [s.runs]);
  const byBot = roi.byBot.map(b => ({ name: b.name, "Hours saved / month": b.hours }));
  const weekly = roi.weekly.map(w => ({ name: w.week.slice(5), "Hours saved": w.hours, Runs: w.runs }));
  const valueYr = roi.hoursPerMonth * 12 * ANALYST_COST_PER_HOUR / 1e6;
  const runCostYr = roi.creditsPerMonth * 12 * CREDIT_PRICE / 1e6;

  return (
    <>
      <PageHeader title="Autopilot ROI" subtitle="What the bots take off the FP&A team each month, and what it costs to run them" badge="Autopilot" sticky />
      <SimBanner>{SNOWBOT_STORY.roiNote}</SimBanner>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-5)", marginBottom: "var(--space-5)" }}>
        <KpiCard label="Hours Automated / Month" value={`${roi.hoursPerMonth} h`} comparison={`${roi.runsPerMonth} runs / month`} status="positive" sparkData={[120, 170, 260, 330, 400, roi.hoursPerMonth]} />
        <KpiCard label="FP&A Capacity Freed" value={`${roi.fteFreed} FTE`} comparison="at 140 productive hours / month" status="positive" />
        <KpiCard label="Close Cycle" value={`WD+${roi.closeDayAfter}`} comparison={`from WD+${roi.closeDayBefore} · target WD+${SNOWBOT_STORY.closeDayTarget}`} status="positive" sparkData={[8, 9, 8, 9, 11, 6]} />
        <KpiCard label="Run Cost vs Capacity Value" value={`${SNOWBOT_CCY} ${runCostYr.toFixed(2)}M`} comparison={`vs ${SNOWBOT_CCY} ${valueYr.toFixed(1)}M/yr analyst time`} status="positive" />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-5)", marginBottom: "var(--space-5)" }}>
        <ChartCard title="Hours Saved per Bot (per month)" subtitle="Manual effort replaced × runs per month" chartId="ap-roi-bot" defaultType="bar" height={320} seriesNames={["Hours saved / month"]}>
          {(series: SeriesConfig[], _l: boolean, h: number, globalType: ChartType, labelCfg: any) => <MultiChart data={byBot} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} yTickFormatter={(v: number) => `${v} h`} tooltipFormatter={(v: number) => `${v} h`} />}
        </ChartCard>
        <ChartCard title="Hours Saved by Week" subtitle="From the run ledger (last six weeks)" chartId="ap-roi-week" defaultType="area" height={320} seriesNames={["Hours saved"]}>
          {(series: SeriesConfig[], _l: boolean, h: number, globalType: ChartType, labelCfg: any) => <MultiChart data={weekly} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} yTickFormatter={(v: number) => `${v} h`} tooltipFormatter={(v: number) => `${v} h`} />}
        </ChartCard>
      </div>
      <div style={card}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8, color: "var(--text-primary)" }}>Per bot</div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead><tr style={{ textAlign: "left", color: "var(--text-muted)", fontSize: 11 }}><th style={{ padding: 6 }}>Bot</th><th style={{ padding: 6, textAlign: "right" }}>Runs / month</th><th style={{ padding: 6, textAlign: "right" }}>Hours / month</th><th style={{ padding: 6, textAlign: "right" }}>Credits / month</th><th style={{ padding: 6, textAlign: "right" }}>Value / year ({SNOWBOT_CCY}k)</th></tr></thead>
          <tbody>{roi.byBot.map(b => <tr key={b.id} style={{ borderTop: "1px solid var(--bg-card-border)" }}>
            <td style={{ padding: 6, fontWeight: 600, color: "var(--text-primary)" }}>{b.name}</td>
            <td style={{ padding: 6, textAlign: "right" }}>{b.runs}</td>
            <td style={{ padding: 6, textAlign: "right" }}>{b.hours}</td>
            <td style={{ padding: 6, textAlign: "right" }}>{b.credits}</td>
            <td style={{ padding: 6, textAlign: "right" }}>{Math.round(b.hours * 12 * ANALYST_COST_PER_HOUR / 1000).toLocaleString("en-US")}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
