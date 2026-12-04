"use client";
import { ReactNode } from "react";
import { KpiCard } from "@/components/kpi-card";
import { TrendingUp, Zap, Shield, CheckCircle, Clock, Circle } from "lucide-react";
import { computeExecutiveKpis } from "@/lib/executive-data";
import { queryStatements } from "@/lib/statement-cube";
import { CONFIG } from "@/lib/industry-config-data";
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { ExceptionSummaryCard } from "@/components/exception-summary-card";
import { IntelligenceSignalsCard } from "@/components/intelligence-signals-card";
import { AgentMemoryCard } from "@/components/agent-memory-card";
import { MLHealthCard } from "@/components/ml-health-card";
import { REVENUE_LABEL, DIM_2_LABEL } from "@/lib/planning-constants";

export type CardCategory = "kpi" | "chart" | "agent" | "status" | "info";
export type CardSpan = 3 | 4 | 6 | 12;

export interface FilterContext {
  segment: string;
  initiative: string;
  region: string;
}

export interface CardTemplate {
  id: string;
  label: string;
  category: CardCategory;
  defaultSpan: CardSpan;
  render: (ctx: FilterContext) => ReactNode;
}

export interface LayoutItem {
  cardId: string;
  span: CardSpan;
}

// ═══ KPI CARD TEMPLATES (dimension-reactive) ═══

// KPI values from the statement cube (Q3 Reforecast vs Budget), filtered by entity (segment) and BU (initiative)
function stmtKpis(ctx: FilterContext) {
  const f = { entities: [ctx.segment || "ALL"], brands: [ctx.initiative || "ALL"] };
  const rf = queryStatements({ ...f, version: "reforecast-q3" });
  const bud = queryStatements({ ...f, version: "aop-fy26" });
  const act = queryStatements({ ...f, version: "actuals" });
  const pct = (n: number, d: number) => d ? Math.round(n / d * 1000) / 10 : 0;
  return {
    rfB: (rf["rev"] || 0) / 1e9, budB: (bud["rev"] || 0) / 1e9, actB: (act["rev"] || 0) / 1e9,
    gmRf: pct(rf["gp"] || 0, rf["rev"] || 0), gmBud: pct(bud["gp"] || 0, bud["rev"] || 0), gmAct: pct(act["gp"] || 0, act["rev"] || 0),
    opRf: pct(rf["ebit"] || 0, rf["rev"] || 0), opBud: pct(bud["ebit"] || 0, bud["rev"] || 0), opAct: pct(act["ebit"] || 0, act["rev"] || 0),
    opRfM: Math.round((rf["ebit"] || 0) / 1e6),
  };
}

const KPI_CARDS: CardTemplate[] = [
  {
    id: "kpi-net-revenue",
    label: REVENUE_LABEL,
    category: "kpi",
    defaultSpan: 3,
    render: (ctx) => {
      const k = stmtKpis(ctx);
      const d = k.budB ? Math.round((k.rfB / k.budB - 1) * 1000) / 10 : 0;
      return <KpiCard label={`${REVENUE_LABEL} (${(CONFIG.versions.find(v => v.type === "FORECAST")?.label ?? "Forecast")})`} value={`${CONFIG.currency.code} ${k.rfB.toFixed(2)}B`} delta={d} deltaLabel="vs budget" status={d >= 0 ? "positive" : "neutral"} sparkData={[k.actB, (k.actB * 2 + k.rfB) / 3, (k.actB + k.rfB * 2) / 3, k.rfB].map(v => Math.round(v * 100) / 100)} comparison={`Budget: ${CONFIG.currency.code} ${k.budB.toFixed(2)}B`} progress={k.budB ? Math.min(100, Math.round(k.rfB / k.budB * 100)) : 0} />;
    },
  },
  {
    id: "kpi-gross-margin",
    label: "Gross Margin",
    category: "kpi",
    defaultSpan: 3,
    render: (ctx) => {
      const k = computeExecutiveKpis(ctx.segment, ctx.initiative, ctx.region);
      return <KpiCard label="Gross Margin" value={`${k.renewablesGw}%`} delta={Math.round((k.renewablesGw - (k.renewablesGwSparkData[2] ?? k.renewablesGw)) * 10) / 10} deltaLabel="pp vs forecast" status="positive" sparkData={k.renewablesGwSparkData} comparison={`${CONFIG.dimensions.secondary.values.length} ${DIM_2_LABEL.toLowerCase()}s`} progress={92} />;
    },
  },
  {
    id: "kpi-ebit-margin",
    label: "Mgmt Operating Profit",
    category: "kpi",
    defaultSpan: 3,
    render: (ctx) => {
      const k = computeExecutiveKpis(ctx.segment, ctx.initiative, ctx.region);
      return <KpiCard label="EBIT Margin" value={`${k.co2Mt}%`} delta={Math.round((k.co2Mt - (k.co2SparkData[2] ?? k.co2Mt)) * 10) / 10} deltaLabel="pp vs forecast" status="positive" sparkData={k.co2SparkData} comparison={`Floor: ${Math.max(0, Math.round((k.co2Mt - 2) * 10) / 10).toFixed(1)}%`} progress={95} />;
    },
  },
  {
    id: "kpi-forecast-accuracy",
    label: "Forecast Accuracy",
    category: "kpi",
    defaultSpan: 3,
    render: (ctx) => {
      const k = computeExecutiveKpis(ctx.segment, ctx.initiative, ctx.region);
      return <KpiCard label="Forecast Accuracy" value={`${k.greenSharePct}%`} delta={1.5} deltaLabel="improving" status="positive" sparkData={k.greenShareSparkData} comparison="Target: 95%" progress={Math.round(k.greenSharePct / 95 * 100)} />;
    },
  },
];

// ═══ AGENT SUMMARY CARD TEMPLATES ═══

function AgentCard({ name, icon: Icon, proposals, pending, accepted }: { name: string; icon: any; proposals: number; pending: number; accepted: string }) {
  const isOk = pending === 0;
  return (
    <div className="card" style={{ padding: "1rem 1.25rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Icon size={16} style={{ color: "var(--accent)" }} />
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{name}</span>
        </div>
        <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: isOk ? "var(--success)" : "var(--warning)", fontWeight: 500 }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: isOk ? "var(--success)" : "var(--warning)" }} />
          {isOk ? "ok" : "pending"}
        </span>
      </div>
      <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 10 }}>⏱ 6d ago · 0ms</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
        <div>
          <div style={{ fontSize: 9, color: "var(--text-muted)", textTransform: "uppercase" }}>Proposals</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text-primary)" }}>{proposals}</div>
        </div>
        <div>
          <div style={{ fontSize: 9, color: "var(--text-muted)", textTransform: "uppercase" }}>Pending</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: pending > 0 ? "var(--warning)" : "var(--text-primary)" }}>{pending}</div>
        </div>
        <div>
          <div style={{ fontSize: 9, color: "var(--text-muted)", textTransform: "uppercase" }}>Accepted</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: accepted !== "—" ? "var(--success)" : "var(--text-muted)" }}>{accepted}</div>
        </div>
      </div>
    </div>
  );
}

const AGENT_CARDS: CardTemplate[] = [
  { id: "agent-revenue-forecast", label: "New Business & Premium Agent", category: "agent", defaultSpan: 4, render: () => <AgentCard name="New Business & Premium Agent" icon={TrendingUp} proposals={8} pending={4} accepted="50%" /> },
  { id: "agent-brand-mix", label: "Claims & Medical Cost Agent", category: "agent", defaultSpan: 4, render: () => <AgentCard name="Claims & Medical Cost Agent" icon={Zap} proposals={6} pending={3} accepted="50%" /> },
  { id: "agent-market-expansion", label: "Agency Productivity Agent", category: "agent", defaultSpan: 4, render: () => <AgentCard name="Agency Productivity Agent" icon={Shield} proposals={5} pending={5} accepted="—" /> },
];

// ═══ PHASE STATUS CARD TEMPLATES ═══

function PhaseStatusCard({ step, label, metric, metricLabel, status }: { step: number; label: string; metric: string; metricLabel: string; status: "complete" | "active" | "pending" }) {
  const StatusIcon = status === "complete" ? CheckCircle : status === "active" ? Clock : Circle;
  const statusColor = status === "complete" ? "var(--success)" : status === "active" ? "var(--accent)" : "var(--text-muted)";
  const statusLabel = status === "complete" ? "Complete" : status === "active" ? "In Progress" : "Not Started";
  return (
    <div className="card" style={{ padding: "1rem 1.25rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>Step {step}</span>
        <StatusIcon size={16} style={{ color: statusColor }} />
      </div>
      <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: 4 }}>{label}</h3>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 11, color: statusColor, fontWeight: 500 }}>{statusLabel}</span>
        <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>{metric}</span>
      </div>
      <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{metricLabel}</span>
    </div>
  );
}

const _fmtB = (v: number) => `${CONFIG.currency.code} ${(v / 1e9).toFixed(1)}B`;
const _fmtPct = (v: number) => `${(v * 100).toFixed(1)}%`;
const _fmtHc = (v: number) => v.toLocaleString();

const PHASE_META = [
  { id: "top_down_targets", label: "Top-Down Targets", step: 1, metric: _fmtB(CONFIG.financials.targetRevenue), metricLabel: "Revenue Target" },
  { id: "revenue_planning", label: "Revenue Planning", step: 2, metric: _fmtB(CONFIG.financials.baseRevenue), metricLabel: "Current Forecast" },
  { id: "opex", label: "OpEx Planning", step: 3, metric: _fmtB(CONFIG.financials.baseRevenue * CONFIG.financials.aopOpexPct), metricLabel: "Total OpEx" },
  { id: "cogs_margin", label: "COGS & Margin", step: 4, metric: _fmtPct(CONFIG.financials.aopGrossMarginPct), metricLabel: "Gross Margin" },
  { id: "headcount", label: "Headcount & Comp", step: 5, metric: _fmtHc(CONFIG.headcount.baseHc), metricLabel: "Total FTE" },
  { id: "consolidated_pnl", label: "Consolidated P&L", step: 6, metric: _fmtPct(1 - CONFIG.financials.aopCogsPct - CONFIG.financials.aopOpexPct), metricLabel: "EBIT Margin" },
];

const STATUS_CARDS: CardTemplate[] = PHASE_META.map((p) => ({
  id: `status-phase-${p.step}`,
  label: `Phase ${p.step}: ${p.label}`,
  category: "status" as CardCategory,
  defaultSpan: 4 as CardSpan,
  render: () => <PhaseStatusCard step={p.step} label={p.label} metric={p.metric} metricLabel={p.metricLabel} status={p.step === 1 ? "active" : "pending"} />,
}));

// ═══ INFO CARDS ═══

const INFO_CARDS: CardTemplate[] = [
  {
    id: "info-cycle-changes", label: "Cycle Changes", category: "info", defaultSpan: 4,
    render: () => (
      <div className="card" style={{ padding: "1rem 1.25rem" }}>
        <h4 style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", textTransform: "uppercase", marginBottom: 12 }}>Cycle Changes</h4>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--text-secondary)", marginBottom: 6 }}><span>Agent overrides</span><span style={{ fontWeight: 700, color: "var(--text-primary)" }}>4</span></div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--text-secondary)" }}><span>Total modifications</span><span style={{ fontWeight: 700, color: "var(--text-primary)" }}>12</span></div>
      </div>
    ),
  },
  {
    id: "info-recent-overrides", label: "Recent Overrides", category: "info", defaultSpan: 4,
    render: () => (
      <div className="card" style={{ padding: "1rem 1.25rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}><h4 style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", textTransform: "uppercase" }}>Recent Overrides</h4><span style={{ fontSize: 11, color: "var(--accent)", cursor: "pointer" }}>View all →</span></div>
        <p style={{ fontSize: 12, color: "var(--text-muted)" }}>No overrides yet this cycle</p>
      </div>
    ),
  },
  {
    id: "exception-summary", label: "Exception Summary", category: "info", defaultSpan: 3,
    render: () => <ExceptionSummaryCard />,
  },
  {
    id: "ml-health-summary", label: "ML Model Health", category: "info", defaultSpan: 3,
    render: () => <MLHealthCard />,
  },
  {
    id: "intelligence-signals", label: "Intelligence Signals", category: "info", defaultSpan: 3,
    render: () => <IntelligenceSignalsCard />,
  },
  {
    id: "agent-memory-summary", label: "Agent Memory", category: "info", defaultSpan: 3,
    render: () => <AgentMemoryCard />,
  },
];

// ═══ SAVED CHARTS (Pin to Dashboard from Agent Chat) ═══

export interface SavedChart {
  id: string;
  label: string;
  chartType: "bar" | "line" | "pie" | "horizontal-bar";
  data: Record<string, unknown>[];
  xKey: string;
  yKey: string;
  savedAt: number;
}

const SAVED_CHARTS_KEY = "snowplan-saved-charts";

export function getSavedCharts(): SavedChart[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(SAVED_CHARTS_KEY) || "[]"); } catch { return []; }
}

export function saveChartToLibrary(chart: Omit<SavedChart, "id" | "savedAt">): SavedChart {
  const saved: SavedChart = { ...chart, id: `saved-${Date.now()}`, savedAt: Date.now() };
  const all = getSavedCharts();
  all.push(saved);
  localStorage.setItem(SAVED_CHARTS_KEY, JSON.stringify(all));
  return saved;
}

export function removeSavedChart(id: string): void {
  const all = getSavedCharts().filter(c => c.id !== id);
  localStorage.setItem(SAVED_CHARTS_KEY, JSON.stringify(all));
}

function savedChartToCardTemplate(chart: SavedChart): CardTemplate {
  const COLORS = ["#29B5E8", "#11567F", "#003545", "#0891b2", "#06b6d4", "#64748b"];
  return {
    id: chart.id,
    label: chart.label,
    category: "chart",
    defaultSpan: 6,
    render: () => (
      <div className="card" style={{ padding: "1rem 1.25rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <h4 style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>{chart.label}</h4>
          <span style={{ fontSize: 9, color: "var(--text-muted)" }}>Saved from Agent</span>
        </div>
        <div style={{ height: 180 }}>
          <ResponsiveContainer width="100%" height="100%">
            {chart.chartType === "line" ? (
              <LineChart data={chart.data}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-card-border)" />
                <XAxis dataKey={chart.xKey} tick={{ fill: "var(--text-muted)", fontSize: 10 }} />
                <YAxis tick={{ fill: "var(--text-muted)", fontSize: 10 }} />
                <Tooltip contentStyle={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8 }} />
                <Line type="monotone" dataKey={chart.yKey} stroke={COLORS[0]} strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            ) : chart.chartType === "pie" ? (
              <PieChart>
                <Pie data={chart.data} dataKey={chart.yKey} nameKey={chart.xKey} cx="50%" cy="50%" innerRadius={35} outerRadius={70} label={{ fontSize: 10 }}>
                  {chart.data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8 }} />
              </PieChart>
            ) : chart.chartType === "horizontal-bar" ? (
              <BarChart data={chart.data} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-card-border)" />
                <XAxis type="number" tick={{ fill: "var(--text-muted)", fontSize: 10 }} />
                <YAxis dataKey={chart.xKey} type="category" tick={{ fill: "var(--text-muted)", fontSize: 9 }} width={80} />
                <Tooltip contentStyle={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8 }} />
                <Bar dataKey={chart.yKey} fill={COLORS[0]} radius={[0, 4, 4, 0]} />
              </BarChart>
            ) : (
              <BarChart data={chart.data}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-card-border)" />
                <XAxis dataKey={chart.xKey} tick={{ fill: "var(--text-muted)", fontSize: 10 }} />
                <YAxis tick={{ fill: "var(--text-muted)", fontSize: 10 }} />
                <Tooltip contentStyle={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8 }} />
                <Bar dataKey={chart.yKey} fill={COLORS[0]} radius={[3, 3, 0, 0]}>
                  {chart.data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Bar>
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>
    ),
  };
}

// ═══ COMPLETE REGISTRY ═══

export const CARD_TEMPLATES: CardTemplate[] = [...KPI_CARDS, ...AGENT_CARDS, ...STATUS_CARDS, ...INFO_CARDS];

export function getCardById(id: string): CardTemplate | undefined {
  const base = CARD_TEMPLATES.find(t => t.id === id);
  if (base) return base;
  const saved = getSavedCharts().find(c => c.id === id);
  if (saved) return savedChartToCardTemplate(saved);
  return undefined;
}

export const DEFAULT_COMMAND_CENTER_LAYOUT: LayoutItem[] = [
  { cardId: "kpi-net-revenue", span: 3 },
  { cardId: "kpi-gross-margin", span: 3 },
  { cardId: "kpi-ebit-margin", span: 3 },
  { cardId: "kpi-forecast-accuracy", span: 3 },
  { cardId: "agent-revenue-forecast", span: 4 },
  { cardId: "agent-brand-mix", span: 4 },
  { cardId: "agent-market-expansion", span: 4 },
  { cardId: "exception-summary", span: 3 },
  { cardId: "ml-health-summary", span: 3 },
  { cardId: "intelligence-signals", span: 3 },
  { cardId: "agent-memory-summary", span: 3 },
  { cardId: "info-cycle-changes", span: 4 },
  { cardId: "info-recent-overrides", span: 4 },
];
