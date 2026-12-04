// ═══════════════════════════════════════════════════════════════
// PAGE CONTENT — Industry-specific data for page components
// No "use client" directive — safe to import from anywhere.
//
// All text uses double-brace token placeholders replaced by Phase 4B (see manifest.json).
// Numeric values are defaults rewritten by Phase 4C.
// Pages import from here instead of hardcoding business data.
// ═══════════════════════════════════════════════════════════════

import type { AgentProposal } from "@/components/agent-panel";
import type { DetectedAnomaly } from "@/components/time-planning-grid";
import { CONFIG } from "@/lib/industry-config-data";
import type { InsightChart } from "@/lib/insight";
const FCL = CONFIG.versions.find(v => v.type === "FORECAST")?.label ?? "Forecast";

// ─── Revenue page: Agent proposals ──────────────────────────
// Cluster proposals apply proposed/current as a ratio to the matching format row.
export const REVENUE_PROPOSALS: AgentProposal[] = [
  // 4 cluster-level proposals
  { id: "r1", level: "cluster", dimensions: { "BU": "Health & Protection", "Region": "Agency" }, metric: "Net Revenue (USD M)", current_value: 1280, proposed_value: 1357, confidence: 0.88, rationale: "Agency health & protection in Hong Kong, Singapore and Malaysia is running ahead of plan as MDRT cohorts lift new business profit per active agent (+15% in FY25). Cortex ML sees the September-October momentum persisting into the January campaign. Recommend +6% on agency H&P for the open months; the uplift sits in regular-premium medical and critical illness with margins above 60%.", suggestion_type: { method: "PROBABILISTIC", model: "Cortex ML" }, status: "pending" },
  { id: "r2", level: "cluster", dimensions: { "BU": "Participating Savings", "Region": "Bancassurance" }, metric: "Net Revenue (USD M)", current_value: 1120, proposed_value: 1040, confidence: 0.91, rationale: "CITIC-Prudential bancassurance participating savings volumes fell sharply in Q3 after the expense regulation capped channel commissions, and Prudential now guides FY26 Mainland China NBP 10-15% below 2025. Recommend cutting bancassurance par savings by 7% in the open months; Hong Kong Standard Chartered volumes partly offset it.", suggestion_type: { method: "PROBABILISTIC", model: "Cortex ML" }, status: "pending" },
  { id: "r3", level: "cluster", dimensions: { "BU": "Non-Par & Linked Savings", "Region": "Digital & Direct" }, metric: "Net Revenue (USD M)", current_value: 460, proposed_value: 488, confidence: 0.82, rationale: "Leads from system-recorded and digital channels convert 43% better since the leads-management upgrade. Singapore investment-linked and indexed universal life are recovering after a weak H1. Recommend +6% on digital & direct non-par and linked savings, weighted to Singapore and Malaysia.", suggestion_type: { method: "HEURISTIC" }, status: "pending" },
  { id: "r4", level: "cluster", dimensions: { "BU": "Participating Savings", "Region": "Agency" }, metric: "Net Revenue (USD M)", current_value: 1520, proposed_value: 1581, confidence: 0.85, rationale: "Hong Kong agency participating and multi-currency legacy sales to Mainland China visitors remain the largest structural growth engine, with domestic Hong Kong demand also recovering. Recommend +4% on agency par savings, phased to the January and Q4 peaks.", suggestion_type: { method: "DETERMINISTIC" }, status: "pending" },
  // 11 cell-level proposals
  { id: "c1", level: "leaf", dimensions: { "BU": "Health & Protection", "Product": "Critical Illness", "Entity": "Prudential Singapore Pte Ltd" }, metric: "Volume (Policies Written)", current_value: 18500, proposed_value: 19610, confidence: 0.89, rationale: "Singapore critical illness sales through Prudential Financial Advisers are up three months running; Cortex ML forecasts +6% volume for the open months on the new early-stage CI rider.", suggestion_type: { method: "PROBABILISTIC", model: "Cortex ML" }, status: "pending" },
  { id: "c2", level: "leaf", dimensions: { "BU": "Participating Savings", "Product": "Participating Endowment", "Entity": "Prudential Hong Kong Ltd" }, metric: "Avg Annualised Premium", current_value: 1720, proposed_value: 1789, confidence: 0.78, rationale: "Mainland China visitor buyers in Hong Kong are choosing higher sums assured; average annualised premium on participating endowment is up 4% since July.", suggestion_type: { method: "PROBABILISTIC", model: "Cortex ML" }, status: "pending" },
  { id: "c3", level: "leaf", dimensions: { "BU": "Health & Protection", "Product": "Medical & Health", "Channel": "Agency" }, metric: "Avg Annualised Premium", current_value: 1465, proposed_value: 1524, confidence: 0.85, rationale: "Medical repricing of about 4% takes effect at renewal across ASEAN agency portfolios to keep pace with medical claims inflation of 8-12%.", suggestion_type: { method: "DETERMINISTIC" }, status: "pending" },
  { id: "c4", level: "leaf", dimensions: { "BU": "Participating Savings", "Product": "Multi-Currency Legacy", "Entity": "Prudential Hong Kong Ltd" }, metric: "Volume (Policies Written)", current_value: 12200, proposed_value: 12932, confidence: 0.81, rationale: "The Entrust Multi-Currency Plan keeps gaining share with high-net-worth Mainland China visitors; legacy-planning seminars in Q4 support +6% volume.", suggestion_type: { method: "HEURISTIC" }, status: "pending" },
  { id: "c5", level: "leaf", dimensions: { "BU": "Health & Protection", "Product": "Term & Protection", "Entity": "Prudential Malaysia Bhd" }, metric: "Volume (Policies Written)", current_value: 8900, proposed_value: 9345, confidence: 0.77, rationale: "Malaysia agency recovered strongly in H2 after market-wide disruption; Standard Chartered bancassurance adds term protection volume. Cortex ML suggests +5%.", suggestion_type: { method: "PROBABILISTIC", model: "Cortex ML" }, status: "pending" },
  { id: "c6", level: "leaf", dimensions: { "BU": "Health & Protection", "Product": "Takaful & Syariah", "Entity": "PT Prudential Life Assurance" }, metric: "Avg Annualised Premium", current_value: 1290, proposed_value: 1342, confidence: 0.74, rationale: "The BSI Syariah bancassurance partnership has added more than 7,500 customers; family takaful premiums are trending 4% higher as BSI branches sell health riders.", suggestion_type: { method: "DETERMINISTIC" }, status: "pending" },
  { id: "c7", level: "leaf", dimensions: { "BU": "Health & Protection", "Product": "Medical & Health", "Entity": "Prudential Malaysia Bhd" }, metric: "Volume (Policies Written)", current_value: 6800, proposed_value: 7140, confidence: 0.80, rationale: "Higher health & protection APE in Malaysia drove double-digit NBP growth in Q3; medical volume forecast +5% with the next repricing tranche already approved.", suggestion_type: { method: "PROBABILISTIC", model: "Cortex ML" }, status: "pending" },
  { id: "c8", level: "leaf", dimensions: { "BU": "Health & Protection", "Product": "Critical Illness", "Entity": "Prudential Hong Kong Ltd" }, metric: "Avg Annualised Premium", current_value: 4615, proposed_value: 4800, confidence: 0.86, rationale: "Hong Kong critical illness average premium is rising with MedScreen+ AI underwriting approving larger cases faster; forecast +4%.", suggestion_type: { method: "PROBABILISTIC", model: "Cortex ML" }, status: "pending" },
  { id: "c9", level: "leaf", dimensions: { "BU": "Participating Savings", "Product": "Participating Endowment", "Entity": "CITIC-Prudential Life (JV)" }, metric: "Volume (Policies Written)", current_value: 5200, proposed_value: 4680, confidence: 0.76, rationale: "CITIC Bank participating endowment volumes stay constrained under the bancassurance expense rules; reduce open-month volume by 10% until the Q4 recovery is confirmed.", suggestion_type: { method: "HEURISTIC" }, status: "pending" },
  { id: "c10", level: "leaf", dimensions: { "BU": "Non-Par & Linked Savings", "Product": "Investment-Linked (ILP)", "Channel": "Brokers & IFA" }, metric: "Avg Annualised Premium", current_value: 1185, proposed_value: 1220, confidence: 0.73, rationale: "Singapore IFA investment-linked premiums are firming as equity markets recover; a 3% uplift is consistent with the last two quarters.", suggestion_type: { method: "DETERMINISTIC" }, status: "pending" },
  { id: "c11", level: "leaf", dimensions: { "BU": "Health & Protection", "Product": "Term & Protection", "Channel": "Agency" }, metric: "Volume (Policies Written)", current_value: 4100, proposed_value: 4305, confidence: 0.79, rationale: "Vietnam and the Philippines agency forces are smaller but more productive after the quality-led transformation; term protection volume forecast +5%.", suggestion_type: { method: "PROBABILISTIC", model: "Cortex ML" }, status: "pending" },
];

// ─── Revenue page: Anomaly templates ────────────────────────
// rowId must match "rev-{BU_NAME}" pattern from the revenue grid.
// suggestedValue is relative to the format's monthly plan baseline (PxQ × seasonality).
function monthlyBase(bu: string, periodKey: string): number {
  const pxq = CONFIG.pxqData[bu];
  if (!pxq || !periodKey) return 0;
  const monthIdx = parseInt(periodKey.slice(5)) - 1;
  return pxq.monthlyVolume * pxq.unitPrice * (pxq.seasonality[monthIdx] || 1.0);
}

export function getRevenueAnomalies(periods: { key: string; isActual: boolean }[]): DetectedAnomaly[] {
  const fp = periods.filter(p => !p.isActual);
  const k1 = fp[1]?.key || "", k2 = fp[1]?.key || "", k3 = fp[2]?.key || "";
  return [
    { id: "anom-rev-1", rowId: `rev-Health & Protection`, periodKey: fp[1]?.key || "", severity: "HIGH", description: "Health & Protection medical claims running above priced trend in Malaysia and Indonesia while repricing is phased under supervision. The forecast still assumes the full repricing lands on 1 January — flag for review.", suggestedValue: 345000000 },
    { id: "anom-rev-2", rowId: `rev-Participating Savings`, periodKey: fp[1]?.key || "", severity: "MEDIUM", description: "Participating savings forecast for CITIC-Prudential looks high against Q3 actuals after the bancassurance expense rule change. September-October momentum is improving, but the recovery is slower than planned.", suggestedValue: 275000000 },
    { id: "anom-rev-3", rowId: `rev-Non-Par & Linked Savings`, periodKey: fp[2]?.key || "", severity: "MEDIUM", description: "Non-par & linked savings in Singapore dips below the run-rate in this period; investment-linked sales are sensitive to the rising-rate environment seen in Q3.", suggestedValue: 210000000 },
  ];
}

// ─── Revenue page: AI signal text per BU ────────────────────
export const REVENUE_AI_SIGNAL_TEXT: Record<string, string> = {
  "Health & Protection": "Agency MDRT productivity and ASEAN medical repricing support growth; watch medical claims inflation in Malaysia and Indonesia.",
  "Participating Savings": "Hong Kong Mainland China visitor demand is strong, but CITIC-Prudential bancassurance is constrained by the new expense rules.",
  "Non-Par & Linked Savings": "Singapore investment-linked and indexed universal life recovering in H2; digital leads converting better since the leads-management upgrade.",
};

// ─── Revenue page: Agent panel display name ─────────────────
export const REVENUE_AGENT_NAME = "New Business & Premium Agent";

// ─── Report: Product line account names ─────────────────────
// Used by report-mock.ts for the IS product-line breakdown
export const REPORT_PRODUCT_LINES = [
  { code: "1110", name: "Health & Protection" },
  { code: "1120", name: "Participating Savings" },
  { code: "1130", name: "Non-Par & Linked Savings" },
  { code: "1140", name: "Eastspring Asset Management" },
];

// ─── Site names (used across COGS, CapEx, HC, OpEx pages) ───
export const SITE_1 = "Hong Kong (Group HQ)";
export const SITE_2 = "Singapore (Eastspring HQ)";
export const SITE_3 = "Kuala Lumpur";

// ─── Consolidation: IC trade flow descriptions ──────────────
export const IC_TRADE_DESCRIPTIONS: Record<string, string> = Object.fromEntries(
  (CONFIG.intercompany?.flows || []).map(f => [`${f.fromEntity}→${f.toEntity}`, f.description])
);

// ─── Audit page: sample dimension values ────────────────────
export const AUDIT_SAMPLE_BU_2 = "Participating Savings";
export const AUDIT_SAMPLE_REASONS = [
  "Medical repricing tranche approved for Malaysia",
  "CITIC-Prudential volume reduced after bancassurance expense rule change",
  "Hong Kong Mainland China visitor demand above plan",
  "Q3 actuals loaded from Group Finance GL",
  "IFRS 17 assumption review — lapse basis strengthened",
  "Agency MDRT productivity uplift (Singapore, Malaysia)",
];

// ─── Talk to my data (Analyst page + /api/analyst) ──────────────
// Grounded Q&A shared by the analyst page (static Pages build) and /api/analyst.
// Template defaults are derived from CONFIG; Phase 4C replaces ANALYST_SUGGESTIONS /
// ANALYST_ANSWERS with the customer TTMD questions (figures from the seeded DB / RPT_* tables).
export interface AnalystAnswer {
  narrative: string;
  highlights?: { label: string; value: string; delta?: string; direction?: "up" | "down" | "neutral" }[];
  table?: { headers: string[]; rows: string[][] } | null;
  chartType?: "bar" | "line" | null;
  chartData?: { label: string; value: number }[] | null;
  /** Story-specific chart (waterfall for bridges, ranked bars for items); preferred over chartType/chartData. */
  chart?: InsightChart | null;
  sql?: string;
  followUps?: string[];
}

const _AF = CONFIG.financials;
const _ACUR = CONFIG.currency.code;
const _AQF = _AF.versionMultipliers["reforecast-q3"] ?? 1;
const _ABUS = CONFIG.dimensions.secondary.values;
const _AENTS = CONFIG.dimensions.primary.values;
const _ABU_L = CONFIG.dimensions.secondary.label;
const _AENT_L = CONFIG.dimensions.primary.label;
const _AREV_L = (CONFIG.coa.is.find(a => a.id === "rev")?.label ?? "Revenue").replace(/^Total /, "");
const _Abig = _AF.baseRevenue >= 5e9;
const _Afm = (v: number) => _Abig ? `${_ACUR} ${(v / 1e9).toFixed(2)}B` : `${_ACUR} ${(v / 1e6).toFixed(1)}M`;
const _Asc = (v: number) => Math.round(v / (_Abig ? 1e7 : 1e4)) / 100;
const _AbuFc = (bu: string) => (_AF.buRevenues[bu] || 0) * (_AQF + (_AF.buGrowthDeltas[bu]?.["reforecast-q3"] || 0));
const _AROWS = _ABUS.map(bu => ({ bu, bud: (_AF.buRevenues[bu] || 0) * ((_AF.versionMultipliers["aop-fy26"] ?? 1) + (_AF.buGrowthDeltas[bu]?.["aop-fy26"] || 0)), fc: _AbuFc(bu), cm: 1 - (_AF.buCogsPct[bu] ?? _AF.aopCogsPct) }));
const _ATOT_B = _AROWS.reduce((s, r) => s + r.bud, 0);
const _ATOT_F = _AROWS.reduce((s, r) => s + r.fc, 0);
const _Apct = (a: number, b: number) => `${a >= b ? "+" : "−"}${Math.abs(b ? (a / b - 1) * 100 : 0).toFixed(1)}%`;
const _AENT_ROWS = _AENTS.map(e => ({ e, rev: _ABUS.reduce((s, bu) => s + _AbuFc(bu) * (_AF.buEntityShares[bu]?.[e] || 0), 0) }));
const _AFY = CONFIG.fiscalYear.currentYear;

// InsureMe: questions the INSUREME_ADVISOR agent answers live from SV_INSUREME (each tested
// end to end: SQL, table and chart, 10-25 s). Only ask what the semantic view holds.
export const ANALYST_SUGGESTIONS = [
  "What's driving health claims this week?",
  "How have weekly A&E visit claims in Singapore changed since August?",
  "Which age band made the most respiratory claims this week?",
  "What share of KL car policies have flood cover, by district?",
  "How did written premium compare with plan by month in 2026?",
  "How many health policies are in force by plan?",
];

export const ANALYST_ANSWERS: { match: RegExp; answer: AnalystAnswer }[] = [
  {
    match: /(q3 forecast|forecast|landing|land).*(budget)|vs budget|versus budget/i,
    answer: {
      narrative: `The ${FCL} lands FY${_AFY} ${_AREV_L.toLowerCase()} at ${_Afm(_ATOT_F)} against a ${_Afm(_ATOT_B)} budget (${_Apct(_ATOT_F, _ATOT_B)}).`,
      highlights: [
        { label: `${_AREV_L} (Q3F)`, value: _Afm(_ATOT_F), delta: `${_Apct(_ATOT_F, _ATOT_B)} vs budget`, direction: _ATOT_F >= _ATOT_B ? "up" : "down" },
        { label: "Budget", value: _Afm(_ATOT_B) },
      ],
      table: { headers: [_ABU_L, FCL, "Budget", "Var %"], rows: _AROWS.map(r => [r.bu, _Afm(r.fc), _Afm(r.bud), _Apct(r.fc, r.bud)]) },
      chartType: "bar",
      chartData: _AROWS.map(r => ({ label: r.bu, value: _Asc(r.fc) })),
      sql: `SELECT ${_ABU_L.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}, SUM(FORECAST) AS Q3_FORECAST, SUM(BUDGET) AS BUDGET\nFROM SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED\nWHERE FISCAL_YEAR = ${_AFY} AND ACCOUNT_ID = 'rev'\nGROUP BY 1 ORDER BY 2 DESC;`,
      followUps: analystFollowUps(0),
    },
  },
  {
    match: /(by entity|by country|legal entit)|entity/i,
    answer: {
      narrative: `${_AENT_ROWS.slice().sort((a, b) => b.rev - a.rev)[0]?.e ?? "The largest entity"} carries the largest share of the ${FCL}.`,
      table: { headers: [_AENT_L, FCL, "Share %"], rows: _AENT_ROWS.map(r => [r.e, _Afm(r.rev), `${(_ATOT_F ? r.rev / _ATOT_F * 100 : 0).toFixed(1)}%`]) },
      chartType: "bar",
      chartData: _AENT_ROWS.map(r => ({ label: r.e, value: _Asc(r.rev) })),
      followUps: analystFollowUps(1),
    },
  },
  {
    match: /margin|profitab/i,
    answer: {
      narrative: `Contribution margin by ${_ABU_L.toLowerCase()} in the budget ranges from ${(Math.min(..._AROWS.map(r => r.cm)) * 100).toFixed(0)}% to ${(Math.max(..._AROWS.map(r => r.cm)) * 100).toFixed(0)}%.`,
      chartType: "bar",
      chartData: _AROWS.map(r => ({ label: r.bu, value: Math.round(r.cm * 1000) / 10 })),
      followUps: analystFollowUps(2),
    },
  },
];

function analystFollowUps(skip: number): string[] {
  return ANALYST_SUGGESTIONS.filter((_, i) => i !== skip).slice(0, 3);
}

export const ANALYST_FALLBACK: AnalystAnswer = {
  narrative: `I answer questions on ${CONFIG.company.short} claims, policies, premium, haze and KL flood exposure from the InsureMe semantic view. Try one of the suggested questions.`,
  followUps: ANALYST_SUGGESTIONS.slice(0, 3),
};

export function matchAnalystAnswer(question: string): AnalystAnswer | null {
  for (const qa of ANALYST_ANSWERS) if (qa.match.test(question)) return qa.answer;
  return null;
}
