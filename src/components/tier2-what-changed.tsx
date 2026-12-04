"use client";

import Link from "next/link";
import { ChartCard, type ChartType, type SeriesConfig } from "@/components/chart-picker";
import { MultiChart } from "@/components/multi-chart";
import { PanelFooter } from "@/components/insureme/panel-footer";
import { Grid, Pill, Section, Stack } from "@/components/insureme/ui";
import { useInsureMe, fmtClock, fmtSgd } from "@/lib/insureme/client";

interface ClaimsTrendPoint {
  ds: string;
  health: number;
  motor: number;
}

interface PremiumByMarket {
  market: string;
  written: number;
  plan: number;
}

interface PreparedRow {
  ts: string;
  step: string;
  detail: string;
}

interface DecisionRow {
  kind: string;
  campaign: string;
  title: string;
  ruleLine: string;
  status: "OPEN" | "DONE";
}

interface CockpitResponse {
  claimsTrend: ClaimsTrendPoint[];
  hazeWindow: { from: string; to: string } | null;
  premiumByMarket: PremiumByMarket[];
  prepared: PreparedRow[];
  decisions: DecisionRow[];
}

function QuietLine() {
  return <div style={{ fontSize: 12, color: "var(--text-muted)", padding: "var(--space-2) 0" }}>Waiting for start-up prep…</div>;
}

// The original cockpit's second tier: charts in ChartCard (title, controls, lineage built in), the
// decision and prep lists in template cards, one evaluated-as footer for the shared request.
export function Tier2WhatChanged({ query }: { query: string }) {
  const { data, meta, error } = useInsureMe<CockpitResponse>(`/api/insureme/cockpit?${query}`);

  const claimsRows = (data?.claimsTrend ?? []).map((row) => ({ ds: row.ds.slice(5), Health: row.health, Motor: row.motor }));
  const hazeWindow = data?.hazeWindow;
  const premiumRows = (data?.premiumByMarket ?? []).map((row) => ({ market: row.market, Written: row.written, Plan: row.plan }));
  const decisions = data?.decisions ?? [];
  const prepared = data?.prepared ?? [];

  return (
    <Stack>
      <Grid cols="repeat(2, minmax(0, 1fr))" align="stretch">
        <ChartCard title="Claims, last 90 days" subtitle={hazeWindow ? "Claims a day · dashed lines mark the haze window" : "Claims a day"} chartId="cockpit-claims-90d" defaultType="line" height={260} seriesNames={["Health", "Motor"]} lineage="/api/insureme/cockpit">
          {(series: SeriesConfig[], _showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => claimsRows.length ? (
            <MultiChart
              data={claimsRows}
              series={series}
              globalType={globalType}
              height={h}
              xKey="ds"
              labelConfig={labelCfg}
              referenceLines={hazeWindow ? [
                { x: hazeWindow.from.slice(5), color: "rgba(41,181,232,0.35)", dash: "4 4" },
                { x: hazeWindow.to.slice(5), color: "rgba(41,181,232,0.35)", dash: "4 4" },
              ] : undefined}
            />
          ) : <QuietLine />}
        </ChartCard>

        <ChartCard title="Premium vs plan, by market" subtitle="Written premium this year against plan" chartId="cockpit-premium-plan" defaultType="bar" height={260} seriesNames={["Written", "Plan"]} lineage="/api/insureme/cockpit">
          {(series: SeriesConfig[], _showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => premiumRows.length ? (
            <MultiChart data={premiumRows} series={series} globalType={globalType} height={h} xKey="market" labelConfig={labelCfg} yTickFormatter={(value) => fmtSgd(value)} tooltipFormatter={(value) => fmtSgd(value)} />
          ) : <QuietLine />}
        </ChartCard>

        <Section title="Needs your decision" subtitle="From this morning's brief">
          {decisions.length ? (
            <div>
              {decisions.map((decision, index) => {
                const investigate = decision.kind === "INVESTIGATE";
                const href = investigate ? "/campaigns/haze/scenario" : "/campaigns/flood";
                return (
                  <div key={`${decision.campaign}-${decision.title}`} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "var(--space-3)", alignItems: "center", padding: "var(--space-3) 0", borderTop: index ? "1px solid var(--bg-card-border)" : "none" }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{decision.title}</span>
                        {decision.status !== "OPEN"
                          ? <Pill label="Done" tone="good" />
                          : investigate ? <Pill label="Needs investigation" tone="info" /> : <Pill label="Prepared by the agent" tone="ai" />}
                      </div>
                      <div style={{ font: "var(--font-caption)", letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--text-muted)", marginTop: 4 }}>{decision.ruleLine}</div>
                    </div>
                    <Link href={href} className="btn-primary" style={{ textDecoration: "none", whiteSpace: "nowrap" }}>{investigate ? "Investigate" : "Approve"}</Link>
                  </div>
                );
              })}
            </div>
          ) : <QuietLine />}
        </Section>

        <Section title="Prepared today" subtitle="Start-up prep, run as the app's role">
          {prepared.length ? (
            <div>
              {prepared.map((row, index) => (
                <div key={`${row.ts}-${index}`} style={{ display: "grid", gridTemplateColumns: "44px 1fr", gap: "var(--space-2)", padding: "var(--space-2) 0", borderTop: index ? "1px solid var(--bg-card-border)" : "none", fontSize: 12, color: "var(--text-secondary)" }}>
                  <span style={{ fontWeight: 600, color: "var(--text-primary)", fontFeatureSettings: '"tnum"' }}>{fmtClock(row.ts)}</span>
                  <span><span style={{ fontWeight: 600, color: "var(--text-primary)" }}>{row.step}</span> · {row.detail}</span>
                </div>
              ))}
            </div>
          ) : <QuietLine />}
        </Section>
      </Grid>
      <PanelFooter meta={meta} error={error} />
    </Stack>
  );
}
