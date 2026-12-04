"use client";
import { useMemo, useState, useCallback } from "react";
import { useApp, PHASE_WRITE_ROLE } from "@/lib/context";
import { usePlanning, useEffectiveEntityFilter, BUSINESS_UNITS, BU_ENTITY_SHARES, PRODUCT_SHARES, CHANNEL_SPLITS } from "@/lib/planning-context";
import { DimensionSelectors } from "@/components/dimension-selectors";
import { ChartCard, SeriesConfig, ChartType } from "@/components/chart-picker";
import { MultiChart } from "@/components/multi-chart";
import { KpiCard } from "@/components/kpi-card";
import { TimePlanningGrid } from "@/components/time-planning-grid";
import type { TimeRow, Period, ForecastMethod, DetectedAnomaly } from "@/components/time-planning-grid";
import { AgentPanel } from "@/components/agent-panel";
import type { AgentProposal } from "@/components/agent-panel";
import { GenerateNarrative } from "@/components/generate-narrative";
import { SegmentedToggle } from "@/components/segmented-toggle";
import { PageHeader } from "@/components/page-header";
import { logEdit } from "@/lib/log-edit";
import DrillDownPanel from "@/components/DrillDownPanel";
import { PageDashboard } from "@/components/page-dashboard";

// ═══════════════════════════════════════════════════════════════
// IFRS 17 CSM — Insurance Industry Module
// Contractual Service Margin roll-forward, coverage units, release pattern
// ═══════════════════════════════════════════════════════════════

function generatePeriods(): Period[] {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const periods: Period[] = [];
  for (let offset = 0; offset < 19; offset++) {
    const date = new Date(currentYear, currentMonth - 7 + offset, 1);
    const y = date.getFullYear();
    const m = date.getMonth();
    periods.push({ key: `${y}-${String(m + 1).padStart(2, "0")}`, label: `${monthNames[m]} ${String(y).slice(2)}`, isActual: date < new Date(currentYear, currentMonth, 1), fiscalYear: `FY${String(y).slice(2)}` });
  }
  return periods;
}

const MODULE_ROWS = [
  { id: "csm-opening", label: "Opening CSM Balance", baseValue: 25_000_000_000, seasonality: [1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00], aiRationale: "Opening FY26 CSM of $25.0B, up 14% in FY25 on new business and favourable economic and FX effects. Hong Kong holds roughly half of the balance, concentrated in long-duration participating and multi-currency legacy savings; ASEAN health & protection carries the highest CSM per dollar of premium. This is the store of future profit that drives adjusted operating profit." },
  { id: "csm-new-biz", label: "New Business CSM", baseValue: 2_700_000_000, seasonality: [1.18,0.86,1.04,0.98,0.96,1.00,0.90,0.92,0.98,1.04,1.06,1.08], aiRationale: "New business CSM forecast at $2.7B for FY26 (H1 FY25 was $1.25B). Hong Kong domestic and Mainland China visitor demand and bancassurance outside the Chinese Mainland (+20% in Q3) offset a 10-15% fall in CITIC-Prudential new business after the bancassurance expense rule change. January and Q4 peaks follow agency sales campaigns." },
  { id: "csm-accretion", label: "CSM Accretion (Interest Unwind)", baseValue: 1_900_000_000, seasonality: [1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00], aiRationale: "Interest unwind on the CSM at locked-in rates (H1 FY25: $865M). The balance grows before release; for variable-fee-approach participating business the unwind moves with the underlying items, so rising US rates in Q3 lift accretion on the Hong Kong par book." },
  { id: "csm-release", label: "CSM Release to P&L", baseValue: -2_750_000_000, seasonality: [0.97,0.97,0.98,0.99,1.00,1.01,1.01,1.01,1.01,1.01,1.02,1.02], aiRationale: "CSM release of $2.75B on a coverage-units basis, an annualised release rate of about 10% (H1 FY25: 10.2%). Release is the main source of the insurance business adjusted operating profit; the pattern is smooth, so the planning risk sits in new business volume and margin, not in the release itself." },
  { id: "csm-experience-adj", label: "Experience Variances (lapse, claims)", baseValue: -260_000_000, seasonality: [0.90,0.95,1.00,1.05,1.10,1.05,1.00,0.95,0.90,0.95,1.00,1.05], aiRationale: "Experience variances absorbed by the CSM: Mainland China visitor savings policies lapsing above assumption at the second and third anniversary (-$140M), medical claims above priced inflation in Malaysia and Indonesia (-$150M), offset by better mortality in Hong Kong (+$30M). Absorbed in the CSM under the general model, so no direct hit to adjusted operating profit." },
  { id: "csm-assumption-changes", label: "Assumption & Economic Updates", baseValue: -150_000_000, seasonality: [1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00], aiRationale: "Annual basis review: medical trend assumption raised in ASEAN (-$120M), lapse basis strengthened for Hong Kong single-premium savings (-$60M), expense assumption release from the agency transformation (+$30M). No new portfolio groups move onerous from the assumption changes." },
  { id: "csm-onerous", label: "Onerous Contracts (Loss Component)", baseValue: 140_000_000, seasonality: [0.95,0.96,0.98,1.00,1.02,1.04,1.06,1.04,1.02,1.00,0.98,0.96], aiRationale: "Loss component of about $140M, in line with the FY25 other insurance service result of -$135M. Concentrated in Mainland China savings cohorts written at higher guarantees, Vietnam, and Singapore products sensitive to falling rates. Released as services are provided; Malaysia medical repricing is the main lever to stop new groups going onerous." },
];

const PROPOSALS: AgentProposal[] = [
  { id: "csm-p1", level: "cluster", dimensions: { "Category": "New Business CSM" }, metric: "NB CSM — CITIC-Prudential ($M)", current_value: 210, proposed_value: 245, confidence: 0.72, rationale: "CITIC-Prudential new business CSM is tracking $210M for FY26, down sharply after the bancassurance expense regulation capped channel commissions. Recommend shifting the CITIC Bank shelf toward regular-premium health & protection (margin above 60%) and repricing the participating savings guarantee by 15bps. Agency in Guangdong and Beijing can absorb part of the volume. Target +$35M new business CSM in Q4 and FY27.", status: "pending" },
  { id: "csm-p2", level: "cluster", dimensions: { "Category": "Experience Variances" }, metric: "Lapse Variance ($M)", current_value: -140, proposed_value: -95, confidence: 0.77, rationale: "Mainland China visitor savings policies in Hong Kong lapse above assumption at the second and third anniversary when USD rates move. Lapse cohort analysis shows 58% of the variance sits in two multi-currency legacy products. Recommend a premium-holiday option and a PRUServices persistency campaign at month 22. Expected experience variance improvement of +$45M per year, protecting the CSM.", status: "pending" },
  { id: "csm-p3", level: "leaf", dimensions: { "Category": "Onerous Contracts", "Type": "Medical & Health — Malaysia" }, metric: "Loss Component ($M)", current_value: 62, proposed_value: 40, confidence: 0.74, rationale: "Malaysian medical cohorts carry a $62M loss component: medical claims inflation running near 12% against 8% priced, with repricing phased under Bank Negara supervision. Recommend the next repricing tranche in Q1 FY27 plus a co-payment rider on new business. Expected loss component reduction of $22M and no new onerous groups in FY27.", status: "pending" },
];

// FY25 reference points (Prudential FY25 results: H1 NB CSM $1,249M, H1 release $1,235M)
const FY25_NB_CSM = 2_500_000_000;
const FY25_CSM_RELEASE = 2_520_000_000;

const TABS = [
  { value: "summary" as const, label: "CSM Overview" },
  { value: "detail" as const, label: "Roll-Forward" },
  { value: "trend" as const, label: "CSM Trend" },
];
type TabValue = typeof TABS[number]["value"];

function generateRows(periods: Period[]): TimeRow[] {
  const rows: TimeRow[] = [];
  const totalValues: Record<string, number> = {};
  periods.forEach(p => { totalValues[p.key] = 0; });
  const forecastPeriods = periods.filter(p => !p.isActual);
  for (const rowDef of MODULE_ROWS) {
    const values: Record<string, number> = {};
    const aiSuggestions: Record<string, number> = {};
    for (const p of periods) {
      const monthIdx = parseInt(p.key.slice(5)) - 1;
      const season = rowDef.seasonality[monthIdx] || 1.0;
      const value = Math.round(rowDef.baseValue / 12 * season);
      values[p.key] = value;
      totalValues[p.key] += value;
    }
    for (let i = 1; i < Math.min(5, forecastPeriods.length); i += 2) {
      const fp = forecastPeriods[i];
      const base = values[fp.key];
      if (base > 0) aiSuggestions[fp.key] = Math.round(base * (1 + 0.02 + i * 0.008));
    }
    rows.push({ id: rowDef.id, label: rowDef.label, level: 1, isGroup: false, values, aiSuggestions: Object.keys(aiSuggestions).length > 0 ? aiSuggestions : undefined, aiRationale: rowDef.aiRationale });
  }
  rows.unshift({ id: "csm-total", label: "Total CSM Position", level: 0, isGroup: true, values: totalValues, children: MODULE_ROWS.map(r => r.id) });
  return rows;
}

export default function Ifrs17Csm() {
  const { currentRole } = useApp();
  const effectiveEntities = useEffectiveEntityFilter();
  const periods = useMemo(() => generatePeriods(), []);
  const [rows, setRows] = useState(() => generateRows(periods));
  const [proposals, setProposals] = useState(PROPOSALS);
  const [activeTab, setActiveTab] = useState<TabValue>("summary");
  const [drillState, setDrillState] = useState<{ rowLabel: string; accountCode: string; periodKey: string; periodLabel: string; value: number; isActual: boolean } | null>(null);

  // KPIs derived from the roll-forward rows (annual base values)
  const csm = useMemo(() => {
    const base = (id: string) => MODULE_ROWS.find(r => r.id === id)?.baseValue ?? 0;
    const opening = base("csm-opening");
    const nb = base("csm-new-biz");
    const accretion = base("csm-accretion");
    const release = -base("csm-release");
    const closing = opening + nb + accretion - release + base("csm-experience-adj") + base("csm-assumption-changes");
    const releaseRate = release / (opening + nb / 2 + accretion) * 100;
    const nbGrowth = (nb / (FY25_NB_CSM) - 1) * 100;
    const onerousPct = base("csm-onerous") / opening * 100;
    return { opening, nb, release, closing, releaseRate, nbGrowth, onerousPct };
  }, []);
  const kpiValues = useMemo(() => {
    const b = (v: number) => Math.round(v / 1e8) / 10;
    return [
      { label: "Closing CSM (FY26 RF)", value: `$${b(csm.closing).toFixed(1)}B`, delta: Math.round((csm.closing / csm.opening - 1) * 1000) / 10, sparkData: [21.9, 22.6, 23.4, 24.2, b(csm.opening), b(csm.closing)] },
      { label: "CSM Release", value: `$${b(csm.release).toFixed(2)}B`, delta: Math.round((csm.release / FY25_CSM_RELEASE - 1) * 1000) / 10, sparkData: [2.3, 2.35, 2.42, 2.47, 2.52, b(csm.release)] },
      { label: "CSM Release Rate", value: `${csm.releaseRate.toFixed(1)}%`, delta: Math.round((csm.releaseRate - 10.2) * 10) / 10, sparkData: [9.9, 10.0, 10.1, 10.2, 10.2, Math.round(csm.releaseRate * 10) / 10] },
      { label: "New Business CSM", value: `$${b(csm.nb).toFixed(2)}B`, delta: Math.round(csm.nbGrowth * 10) / 10, sparkData: [2.2, 2.3, 2.4, 2.5, 2.55, b(csm.nb)] },
    ];
  }, [csm]);

  const chartData = useMemo(() => {
    return periods.map(p => {
      const entry: Record<string, any> = { name: p.label };
      for (const row of rows.filter(r => !r.isGroup)) entry[row.label.split(" (")[0]] = Math.round((row.values[p.key] || 0) / 1e6);
      return entry;
    });
  }, [rows, periods]);
  const chartSeriesNames = MODULE_ROWS.map(r => r.label.split(" (")[0]);

  const anomalies: DetectedAnomaly[] = useMemo(() => {
    const fp = periods.filter(p => !p.isActual);
    if (fp.length < 5) return [];
    const exp = rows.find(r => r.id === "csm-experience-adj");
    const onerous = rows.find(r => r.id === "csm-onerous");
    return [
      { id: "csm-anom-1", rowId: "csm-experience-adj", periodKey: fp[2]?.key || "", severity: "HIGH", description: "Hong Kong multi-currency legacy lapse variance widening: Mainland China visitor cohorts lapsing at 9% against 6% assumed at the second anniversary. CSM absorbs it today, but two portfolio groups trend toward the onerous trigger. Persistency intervention needed before the January sales peak.", suggestedValue: Math.round((exp?.values[fp[2]?.key] || -20_000_000) * 1.15) },
      { id: "csm-anom-2", rowId: "csm-onerous", periodKey: fp[4]?.key || "", severity: "MEDIUM", description: "Malaysia medical loss component rising: claims inflation near 12% against 8% priced while repricing is phased under regulatory supervision. Next repricing tranche plus a co-payment rider on new business would cap the loss component.", suggestedValue: Math.round((onerous?.values[fp[4]?.key] || 12_000_000) * 1.08) },
    ];
  }, [periods, rows]);

  const handleCellChange = useCallback((rowId: string, periodKey: string, value: number) => {
    setRows(prev => prev.map(row => {
      if (row.id === rowId) { logEdit({ module: "ifrs17-csm", accountCode: rowId, period: periodKey, versionId: 3, previousValue: row.values[periodKey] || 0, newValue: value, source: "MANUAL" }); return { ...row, values: { ...row.values, [periodKey]: value } }; }
      if (row.isGroup) { const children = prev.filter(r => !r.isGroup); const newTotal = children.reduce((s, c) => s + (c.id === rowId ? value : (c.values[periodKey] || 0)), 0); return { ...row, values: { ...row.values, [periodKey]: newTotal } }; }
      return row;
    }));
  }, []);

  const handleAcceptProposal = useCallback((id: string) => {
    const proposal = proposals.find(p => p.id === id);
    if (!proposal) return;
    setProposals(prev => prev.map(p => p.id === id ? { ...p, status: "accepted" as const } : p));
    const ratio = proposal.proposed_value / proposal.current_value;
    const targetDim = Object.values(proposal.dimensions)[0];
    setRows(prev => prev.map(row => {
      if (row.label.includes(targetDim)) { const updated = { ...row.values }; for (const fp of periods.filter(p => !p.isActual)) updated[fp.key] = Math.round((updated[fp.key] || 0) * ratio); return { ...row, values: updated }; }
      return row;
    }));
  }, [proposals, periods]);

  const handleRejectProposal = useCallback((id: string, reason: string) => { setProposals(prev => prev.map(p => p.id === id ? { ...p, status: "rejected" as const } : p)); }, []);
  const fmtM = (v: number) => Math.abs(v) >= 1000 ? `$${(v / 1000).toFixed(1)}B` : `$${v}M`;
  const fmtMTooltip = (v: number) => `$${v.toFixed(0)}M`;
  const fmtB = (v: number) => `$${(v / 1e9).toFixed(1)}B`;

  return (
    <>
      <PageHeader title="IFRS 17 CSM" subtitle="Contractual Service Margin roll-forward, coverage units, release pattern, onerous contracts" badge="AI-Augmented" sticky />
      <DimensionSelectors />
      <PageDashboard pageSlug="ifrs17-csm" />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-5)", margin: "var(--space-5) 0" }}>
        {kpiValues.map((kpi, i) => (<KpiCard key={i} label={kpi.label} value={kpi.value} delta={kpi.delta} deltaLabel="vs PY" status={kpi.delta >= 0 ? "positive" : "negative"} sparkData={kpi.sparkData} />))}
      </div>
      <div className="insight-card" style={{ background: "var(--bg-card)", borderRadius: "var(--radius-md)", padding: "16px 20px", marginBottom: "var(--space-5)", borderLeft: "3px solid var(--accent)", boxShadow: "var(--shadow-sm)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <span style={{ background: "var(--ai-gradient)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", fontSize: 13, fontWeight: 700 }}>✦ IFRS 17 CSM — AI Insight</span>
        </div>
        <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>
          Opening CSM of <span style={{ display: "inline-flex", alignItems: "center", gap: 3, background: "var(--bg-hover)", borderRadius: 12, padding: "1px 8px", fontSize: 11, fontWeight: 600, color: "var(--accent)" }}>{fmtB(csm.opening)}</span> rolls forward to {fmtB(csm.closing)} by year end, with {fmtB(csm.release)} released to the insurance service result at a <span style={{ display: "inline-flex", alignItems: "center", gap: 3, background: "var(--bg-hover)", borderRadius: 12, padding: "1px 8px", fontSize: 11, fontWeight: 600, color: "var(--accent)" }}>{csm.releaseRate.toFixed(1)}%</span> release rate. New business CSM of {fmtB(csm.nb)} is growing <span style={{ display: "inline-flex", alignItems: "center", gap: 3, background: "rgba(216,69,60,0.08)", borderRadius: 12, padding: "1px 8px", fontSize: 11, fontWeight: 600, color: "var(--error)" }}>{csm.nbGrowth.toFixed(1)}%</span>, below the double-digit plan: Hong Kong and bancassurance outside the Chinese Mainland are on track, but CITIC-Prudential volumes fell after the bancassurance expense rule change. Experience variances (Mainland China visitor lapses, ASEAN medical claims) are absorbed by the CSM; the loss component is {csm.onerousPct.toFixed(1)}% of the opening balance.
        </p>
        <div style={{ marginTop: 10, padding: "8px 14px", background: "rgba(30,95,160,0.04)", borderRadius: "var(--radius-sm)", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)" }}>Recommended:</span>
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>Shift the CITIC Bank shelf toward regular-premium health & protection (+$35M NB CSM), run a month-22 persistency campaign on Hong Kong multi-currency legacy cohorts (+$45M experience), and bring forward the next Malaysia medical repricing tranche (-$22M loss component). Net CSM impact: about +$100M a year.</span>
        </div>
      </div>

      <ChartCard title="CSM Roll-Forward — Trend ($M)" subtitle="Actuals + Forecast" chartId="csm-main" defaultType="line" height={320} seriesNames={chartSeriesNames}>
        {(series: SeriesConfig[], showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => (<MultiChart data={chartData} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} yTickFormatter={fmtM} tooltipFormatter={fmtMTooltip} />)}
      </ChartCard>
      <div style={{ margin: "var(--space-5) 0 var(--space-3)" }}><SegmentedToggle options={TABS} value={activeTab} onChange={setActiveTab} /></div>
      {activeTab === "summary" && (<>
        <TimePlanningGrid rows={rows} periods={periods} currency="USD" onCellChange={handleCellChange} onDrillDown={(rowId, rowLabel, periodKey, periodLabel, value) => setDrillState({ rowLabel, accountCode: rowId, periodKey, periodLabel, value, isActual: periods.find(p => p.key === periodKey)?.isActual || false })} />
        <div style={{ marginTop: "var(--space-5)" }}><GenerateNarrative phase="ifrs17-csm" phaseName="IFRS 17 CSM" proposals={proposals} /></div>
      </>)}
      {activeTab === "detail" && (<>
        <ChartCard title="CSM Roll-Forward Components ($M)" subtitle="New business, accretion, release, adjustments" chartId="csm-detail" defaultType="stacked-bar" height={320} seriesNames={chartSeriesNames}>
          {(series: SeriesConfig[], showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => (<MultiChart data={chartData} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} yTickFormatter={fmtM} tooltipFormatter={fmtMTooltip} />)}
        </ChartCard>
        <TimePlanningGrid rows={rows.filter(r => !r.isGroup)} periods={periods} currency="USD" onCellChange={handleCellChange} onDrillDown={(rowId, rowLabel, periodKey, periodLabel, value) => setDrillState({ rowLabel, accountCode: rowId, periodKey, periodLabel, value, isActual: periods.find(p => p.key === periodKey)?.isActual || false })} />
      </>)}
      {activeTab === "trend" && (<>
        <ChartCard title="CSM Movement Trend ($M)" subtitle="12-month rolling" chartId="csm-trend" defaultType="area" height={320} seriesNames={chartSeriesNames.slice(0, 4)}>
          {(series: SeriesConfig[], showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => (<MultiChart data={chartData} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} yTickFormatter={fmtM} tooltipFormatter={fmtMTooltip} />)}
        </ChartCard>
        <TimePlanningGrid rows={rows} periods={periods} currency="USD" onCellChange={handleCellChange} onDrillDown={(rowId, rowLabel, periodKey, periodLabel, value) => setDrillState({ rowLabel, accountCode: rowId, periodKey, periodLabel, value, isActual: periods.find(p => p.key === periodKey)?.isActual || false })} />
      </>)}
      {drillState && <DrillDownPanel {...drillState} onClose={() => setDrillState(null)} />}
      <AgentPanel proposals={proposals} onAccept={handleAcceptProposal} onReject={handleRejectProposal} agentName="Cortex IFRS 17 Advisor" phaseName="CSM Management" />
    </>
  );
}
