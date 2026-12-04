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
// Reserve Adequacy — Insurance Industry Module
// IBNR, case reserves, bulk reserves, adequacy ratio by LOB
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
  { id: "res-case", label: "Claims in Course of Payment", baseValue: 2_100_000_000, seasonality: [0.98,0.99,1.00,1.01,1.02,1.03,1.03,1.02,1.01,1.00,0.99,0.98], aiRationale: "Reported but unpaid claims of $2.1B: medical reimbursements ($0.9B, mostly Hong Kong, Malaysia and Indonesia), critical illness and death claims ($0.7B) and maturity and surrender benefits due ($0.5B). Settlement speed improved after the claims tracking roll-out in Singapore, Malaysia and Indonesia." },
  { id: "res-ibnr", label: "Medical & Health IBNR", baseValue: 1_350_000_000, seasonality: [1.02,1.04,1.01,1.00,0.99,0.99,0.99,0.99,0.99,1.00,0.99,0.99], aiRationale: "IBNR on medical and health of $1.35B, reserved on chain-ladder with a medical trend overlay. Reporting delay averages 2.4 months; the February spike reflects post-Lunar New Year hospital submissions. Indonesia and Malaysia IBNR is developing 6% above best estimate as hospital tariffs rise faster than priced." },
  { id: "res-bulk", label: "Unexpired Coverage — Short-Duration Health (PAA)", baseValue: 780_000_000, seasonality: [1.06,1.02,1.00,1.00,0.99,0.99,0.98,0.98,0.99,0.99,1.00,1.00], aiRationale: "Liability for remaining coverage on one-year group and individual health measured under the premium allocation approach: $780M. Renewal peaks in January for corporate group health in Singapore and Hong Kong drive the seasonality. No loss component under the PAA onerous test this cycle." },
  { id: "res-adequacy-surplus", label: "Risk Adjustment for Non-Financial Risk", baseValue: 620_000_000, seasonality: [1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00,1.00], aiRationale: "IFRS 17 risk adjustment on incurred claims of $620M, at a 75th percentile confidence level. It releases as claims settle (FY25 group risk adjustment release on the remaining coverage: about $290M). Adequacy testing confirms the margin above best estimate is sufficient for all markets except Malaysia medical, where the range is wider." },
  { id: "res-prior-yr-dev", label: "Prior Year Claims Development", baseValue: -95_000_000, seasonality: [0.70,0.80,0.90,1.00,1.10,1.20,1.30,1.20,1.10,1.00,0.90,0.80], aiRationale: "Net prior year development of -$95M (adverse): Malaysia and Indonesia medical claims developing above reserve (-$130M) on hospital tariff inflation, partly offset by favourable Hong Kong critical illness and mortality experience (+$35M). Adverse development is the early signal that repricing is behind claims trend." },
  { id: "res-claims-inflation", label: "Medical Inflation Overlay", baseValue: 310_000_000, seasonality: [0.95,0.96,0.98,1.00,1.02,1.04,1.06,1.04,1.02,1.00,0.98,0.96], aiRationale: "Explicit medical trend overlay of $310M: 12% assumed in Malaysia and Indonesia, 9% in Singapore, 7% in Hong Kong and 10% in Vietnam and the Philippines. Diagnostic and cancer-therapy costs are the fastest-growing component; tariff negotiations with panel hospitals are the main offset." },
];

const PROPOSALS: AgentProposal[] = [
  { id: "res-p1", level: "cluster", dimensions: { "Category": "Medical & Health IBNR" }, metric: "IBNR Margin — Malaysia & Indonesia ($M)", current_value: 140, proposed_value: 175, confidence: 0.79, rationale: "Medical IBNR in Malaysia and Indonesia is developing 6% above best estimate for three consecutive quarters as private hospital tariffs outpace priced trend. Back-testing shows the 80th percentile is the better setting for these portfolios than the current 75th. Recommend strengthening the IBNR margin by $35M in Q4 so FY27 does not open with adverse development.", status: "pending" },
  { id: "res-p2", level: "cluster", dimensions: { "Category": "Prior Year Claims Development" }, metric: "Adverse Development ($M)", current_value: -95, proposed_value: -60, confidence: 0.74, rationale: "Most of the adverse development sits in Malaysian and Indonesian inpatient claims. Recommend bringing forward the next Malaysia repricing tranche, a co-payment rider on new medical business and DICE fraud, waste and abuse controls on the top 20 provider outliers. Expected improvement of $35M in adverse development in FY27.", status: "pending" },
  { id: "res-p3", level: "leaf", dimensions: { "Category": "Medical Inflation Overlay", "Market": "Hong Kong" }, metric: "Medical Trend Assumption (%)", current_value: 7.0, proposed_value: 6.4, confidence: 0.71, rationale: "Hong Kong medical claims trend has run at 6.2-6.5% for four quarters, below the 7.0% overlay, helped by the MedScreen+ underwriting tool and Guided Care triage. Recommend lowering the Hong Kong overlay to 6.4%, releasing about $14M from reserves. Keep the ASEAN overlays unchanged.", status: "pending" },
];

const TABS = [
  { value: "summary" as const, label: "Reserve Overview" },
  { value: "detail" as const, label: "Reserve Build" },
  { value: "trend" as const, label: "Adequacy Trend" },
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
  rows.unshift({ id: "res-total", label: "Total Claims Reserves & Risk Adjustment", level: 0, isGroup: true, values: totalValues, children: MODULE_ROWS.map(r => r.id) });
  return rows;
}

export default function ReserveAdequacy() {
  const { currentRole } = useApp();
  const effectiveEntities = useEffectiveEntityFilter();
  const periods = useMemo(() => generatePeriods(), []);
  const [rows, setRows] = useState(() => generateRows(periods));
  const [proposals, setProposals] = useState(PROPOSALS);
  const [activeTab, setActiveTab] = useState<TabValue>("summary");
  const [drillState, setDrillState] = useState<{ rowLabel: string; accountCode: string; periodKey: string; periodLabel: string; value: number; isActual: boolean } | null>(null);

  // KPIs derived from the reserve rows (annual base values)
  const res = useMemo(() => {
    const base = (id: string) => MODULE_ROWS.find(r => r.id === id)?.baseValue ?? 0;
    const gross = base("res-case") + base("res-ibnr") + base("res-bulk") + base("res-claims-inflation");
    const ra = base("res-adequacy-surplus");
    return { gross, ra, pyd: base("res-prior-yr-dev"), adequacy: (gross + ra) / gross * 100, ibnrPct: base("res-ibnr") / gross * 100 };
  }, []);
  const kpiValues = useMemo(() => {
    return [
      { label: "Claims Reserves", value: `$${(res.gross / 1e9).toFixed(2)}B`, delta: 3.1, sparkData: [3.95, 4.02, 4.08, 4.14, 4.19, Math.round(res.gross / 1e7) / 100] },
      { label: "Adequacy Ratio", value: `${res.adequacy.toFixed(1)}%`, delta: -0.6, sparkData: [116.4, 116.1, 115.8, 115.6, 115.3, Math.round(res.adequacy * 10) / 10] },
      { label: "PY Development", value: `-$${Math.abs(res.pyd / 1e6).toFixed(0)}M`, delta: -2.2, sparkData: [-40, -52, -61, -74, -86, Math.round(res.pyd / 1e6)] },
      { label: "IBNR % of Claims Reserves", value: `${res.ibnrPct.toFixed(0)}%`, delta: 1.2, sparkData: [27, 28, 28, 29, 30, Math.round(res.ibnrPct)] },
    ];
  }, [res]);

  const chartData = useMemo(() => {
    return periods.map(p => {
      const entry: Record<string, any> = { name: p.label };
      for (const row of rows.filter(r => !r.isGroup)) entry[row.label] = Math.round((row.values[p.key] || 0) / 1e6);
      return entry;
    });
  }, [rows, periods]);
  const chartSeriesNames = MODULE_ROWS.map(r => r.label);

  const anomalies: DetectedAnomaly[] = useMemo(() => {
    const fp = periods.filter(p => !p.isActual);
    if (fp.length < 5) return [];
    const ibnr = rows.find(r => r.id === "res-ibnr");
    const inflation = rows.find(r => r.id === "res-claims-inflation");
    return [
      { id: "res-anom-1", rowId: "res-ibnr", periodKey: fp[2]?.key || "", severity: "HIGH", description: "Malaysia and Indonesia medical IBNR developing 6% above best estimate for a third quarter: private hospital tariffs rising faster than priced trend. Recommend strengthening the IBNR margin by $35M to the 80th percentile.", suggestedValue: Math.round((ibnr?.values[fp[2]?.key] || 233_000_000) * 1.08) },
      { id: "res-anom-2", rowId: "res-claims-inflation", periodKey: fp[4]?.key || "", severity: "MEDIUM", description: "Medical trend running about 60bps below the overlay in Hong Kong but 150bps above it in Malaysia. Net overlay is adequate but the mix is shifting toward ASEAN; rebalance the market overlays.", suggestedValue: Math.round((inflation?.values[fp[4]?.key] || 23_300_000) * 1.04) },
    ];
  }, [periods, rows]);

  const handleCellChange = useCallback((rowId: string, periodKey: string, value: number) => {
    setRows(prev => prev.map(row => {
      if (row.id === rowId) { logEdit({ module: "reserve-adequacy", accountCode: rowId, period: periodKey, versionId: 3, previousValue: row.values[periodKey] || 0, newValue: value, source: "MANUAL" }); return { ...row, values: { ...row.values, [periodKey]: value } }; }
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
  const chip = { display: "inline-flex", alignItems: "center", gap: 3, background: "var(--bg-hover)", borderRadius: 12, padding: "1px 8px", fontSize: 11, fontWeight: 600, color: "var(--accent)" } as const;
  const chipRed = { ...chip, background: "rgba(216,69,60,0.08)", color: "var(--error)" } as const;

  return (
    <>
      <PageHeader title="Reserve Adequacy" subtitle="Medical IBNR, claims in payment, IFRS 17 risk adjustment and medical trend overlay by market — actuarial sign-off" badge="AI-Augmented" sticky />
      <DimensionSelectors />
      <PageDashboard pageSlug="reserve-adequacy" />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-5)", margin: "var(--space-5) 0" }}>
        {kpiValues.map((kpi, i) => (<KpiCard key={i} label={kpi.label} value={kpi.value} delta={kpi.delta} deltaLabel="vs PY" status={kpi.delta >= 0 ? "positive" : "negative"} sparkData={kpi.sparkData} />))}
      </div>
      <div className="insight-card" style={{ background: "var(--bg-card)", borderRadius: "var(--radius-md)", padding: "16px 20px", marginBottom: "var(--space-5)", borderLeft: "3px solid var(--accent)", boxShadow: "var(--shadow-sm)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <span style={{ background: "var(--ai-gradient)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", fontSize: 13, fontWeight: 700 }}>✦ Reserve Adequacy — AI Insight</span>
        </div>
        <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>
          Life and health claims reserves of <span style={chip}>${(res.gross / 1e9).toFixed(2)}B</span> with a ${(res.ra / 1e6).toFixed(0)}M risk adjustment, an adequacy ratio of {res.adequacy.toFixed(1)}% at the 75th percentile. Prior year development is <span style={chipRed}>-${Math.abs(res.pyd / 1e6).toFixed(0)}M</span> adverse, driven by Malaysia and Indonesia medical claims as hospital tariffs outpace priced trend, partly offset by favourable Hong Kong critical illness and mortality experience. Medical IBNR is {res.ibnrPct.toFixed(0)}% of claims reserves, and the medical inflation overlay assumes 12% in Malaysia and Indonesia against 7% in Hong Kong.
        </p>
        <div style={{ marginTop: 10, padding: "8px 14px", background: "rgba(30,95,160,0.04)", borderRadius: "var(--radius-sm)", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)" }}>Recommended:</span>
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>Strengthen Malaysia and Indonesia medical IBNR by $35M to the 80th percentile, bring forward the Malaysia repricing tranche with a co-payment rider (-$35M adverse development in FY27), and lower the Hong Kong medical overlay to 6.4% (+$14M release). Net reserve impact: +$21M strengthening this year, with a cleaner FY27 opening position.</span>
        </div>
      </div>

      <ChartCard title="Reserve Components — Trend ($M)" subtitle="Actuals + Forecast" chartId="res-main" defaultType="line" height={320} seriesNames={chartSeriesNames}>
        {(series: SeriesConfig[], showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => (
          <MultiChart data={chartData} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} yTickFormatter={fmtM} tooltipFormatter={fmtMTooltip} />
        )}
      </ChartCard>
      <div style={{ margin: "var(--space-5) 0 var(--space-3)" }}>
        <SegmentedToggle options={TABS} value={activeTab} onChange={setActiveTab} />
      </div>
      {activeTab === "summary" && (<>
        <TimePlanningGrid rows={rows} periods={periods} currency="USD" onCellChange={handleCellChange} onDrillDown={(rowId, rowLabel, periodKey, periodLabel, value) => setDrillState({ rowLabel, accountCode: rowId, periodKey, periodLabel, value, isActual: periods.find(p => p.key === periodKey)?.isActual || false })} />
        <div style={{ marginTop: "var(--space-5)" }}><GenerateNarrative phase="reserve-adequacy" phaseName="Reserve Adequacy" proposals={proposals} /></div>
      </>)}
      {activeTab === "detail" && (<>
        <ChartCard title="Reserve Build by Component ($M)" subtitle="Claims in payment, IBNR, PAA coverage, overlay" chartId="res-detail" defaultType="stacked-bar" height={320} seriesNames={chartSeriesNames}>
          {(series: SeriesConfig[], showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => (<MultiChart data={chartData} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} yTickFormatter={fmtM} tooltipFormatter={fmtMTooltip} />)}
        </ChartCard>
        <TimePlanningGrid rows={rows.filter(r => !r.isGroup)} periods={periods} currency="USD" onCellChange={handleCellChange} onDrillDown={(rowId, rowLabel, periodKey, periodLabel, value) => setDrillState({ rowLabel, accountCode: rowId, periodKey, periodLabel, value, isActual: periods.find(p => p.key === periodKey)?.isActual || false })} />
      </>)}
      {activeTab === "trend" && (<>
        <ChartCard title="Reserve Adequacy Trend" subtitle="12-month rolling" chartId="res-trend" defaultType="area" height={320} seriesNames={chartSeriesNames.slice(0, 4)}>
          {(series: SeriesConfig[], showLabels: boolean, h: number, globalType: ChartType, labelCfg: any) => (<MultiChart data={chartData} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} yTickFormatter={fmtM} tooltipFormatter={fmtMTooltip} />)}
        </ChartCard>
        <TimePlanningGrid rows={rows} periods={periods} currency="USD" onCellChange={handleCellChange} onDrillDown={(rowId, rowLabel, periodKey, periodLabel, value) => setDrillState({ rowLabel, accountCode: rowId, periodKey, periodLabel, value, isActual: periods.find(p => p.key === periodKey)?.isActual || false })} />
      </>)}
      {drillState && <DrillDownPanel {...drillState} onClose={() => setDrillState(null)} />}
      <AgentPanel proposals={proposals} onAccept={handleAcceptProposal} onReject={handleRejectProposal} agentName="Cortex Reserve Adequacy Advisor" phaseName="Actuarial Analysis" />
    </>
  );
}
