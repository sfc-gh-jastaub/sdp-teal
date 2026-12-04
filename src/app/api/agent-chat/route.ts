import type { InsightChart } from "@/lib/insight";
import { NextRequest, NextResponse } from "next/server";
import { DIM_1_LABEL, DIM_2_LABEL, REVENUE_LABEL } from "@/lib/planning-constants";
import { parseAgentResponse, runAgent } from "@/lib/agent-response";
import { groundedInsight, type InsightAnswer } from "@/lib/insight";
import { CONFIG } from "@/lib/industry-config-data";
import { executeQueryStrict } from "@/lib/snowflake";
import { AGENTS } from "@/lib/insureme/constants";
import { withLineage } from "@/lib/lineage";
const FCL = CONFIG.versions.find(v => v.type === "FORECAST")?.label ?? "Forecast";

// ═══════════════════════════════════════════════════════════════
// AGENT CHAT — grounded answers first, then the live Cortex Agent.
// Template defaults are derived from the IndustryConfig so every deployment
// renders sensible figures. Phase 4C replaces/extends CHART_RESPONSES and
// TEXT_PATTERNS with the customer storyline (figures from the seeded DB).
// Anything not matched is sent to the Cortex Agent over the semantic view
// (Phase 5 creates it) — see liveAgent(). Override the FQN with SDP_AGENT_FQN.
// ═══════════════════════════════════════════════════════════════
const AGENT_FQN = process.env.SDP_AGENT_FQN || AGENTS.ADVISOR;

interface ChatMessage { role: "user" | "agent"; content: string }

interface ChartData {
  chartType: "bar" | "line" | "pie" | "horizontal-bar";
  label: string;
  data: Record<string, unknown>[];
  xKey: string;
  yKey: string;
}

// ─── Config-derived figures ───────────────────────────────────
const F = CONFIG.financials;
const CUR = CONFIG.currency.code;
const FY = CONFIG.fiscalYear.currentYear;
const QF = F.versionMultipliers["reforecast-q3"] ?? 1;
const BUS = CONFIG.dimensions.secondary.values;
const ENTS = CONFIG.dimensions.primary.values;
const big = Math.max(F.baseRevenue, F.targetRevenue) >= 5e9;
const fm = (v: number) => big ? `${CUR} ${(v / 1e9).toFixed(2)}B` : `${CUR} ${(v / 1e6).toFixed(1)}M`;
const unit = big ? "B" : "M";
const scale = (v: number) => Math.round(v / (big ? 1e7 : 1e4)) / 100;
const pct = (a: number, b: number) => (b ? ((a / b - 1) * 100) : 0);
const sgn = (v: number, d = 1) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(d)}`;

// Budget and forecast both scale the base-year BU revenue by their version multiplier + BU delta
const buBase = (bu: string) => F.buRevenues[bu] || 0;
const buBud = (bu: string) => buBase(bu) * ((F.versionMultipliers["aop-fy26"] ?? 1) + (F.buGrowthDeltas[bu]?.["aop-fy26"] || 0));
const buFc = (bu: string) => buBase(bu) * (QF + (F.buGrowthDeltas[bu]?.["reforecast-q3"] || 0));
const BU_ROWS = BUS.map(bu => ({ bu, bud: buBud(bu), fc: buFc(bu), cm: 1 - (F.buCogsPct[bu] ?? F.aopCogsPct) }))
  .sort((a, b) => b.bud - a.bud);
const TOT_BUD = BU_ROWS.reduce((s, r) => s + r.bud, 0);
const TOT_FC = BU_ROWS.reduce((s, r) => s + r.fc, 0);
const byGap = [...BU_ROWS].sort((a, b) => (a.fc - a.bud) - (b.fc - b.bud));
const worst = byGap[0];
const bestMargin = [...BU_ROWS].sort((a, b) => b.cm - a.cm)[0];
const thinMargin = [...BU_ROWS].sort((a, b) => a.cm - b.cm)[0];
const ENT_ROWS = ENTS.map(e => ({ e, rev: BUS.reduce((s, bu) => s + buFc(bu) * (F.buEntityShares[bu]?.[e] || 0), 0) }))
  .sort((a, b) => b.rev - a.rev);
const EBITDA_PCT = Math.max(0, 1 - F.aopCogsPct - F.aopOpexPct) * 100;
const drivers = CONFIG.scenarios.sliders.slice(0, 3).map(s => s.label);

const CHART_RESPONSES: { keywords: string[]; response: string; chart: ChartData; highlights?: { label: string; value: string; delta?: string }[] }[] = [
  {
    keywords: ["vs budget", "versus budget", "by business", "breakdown", "by bu", `by ${DIM_2_LABEL.toLowerCase()}`],
    response: `${REVENUE_LABEL} in the ${FCL} is ${fm(TOT_FC)} against a ${fm(TOT_BUD)} budget (${sgn(pct(TOT_FC, TOT_BUD))}%). ` +
      (worst ? `${worst.bu} explains the largest gap (${fm(worst.fc - worst.bud)}). ` : "") +
      (bestMargin ? `${bestMargin.bu} has the highest contribution margin at ${(bestMargin.cm * 100).toFixed(0)}%.` : ""),
    highlights: [
      { label: `${REVENUE_LABEL} (${FCL})`, value: fm(TOT_FC), delta: `${sgn(pct(TOT_FC, TOT_BUD))}% vs budget` },
      ...(worst ? [{ label: "Largest gap", value: worst.bu, delta: fm(worst.fc - worst.bud) }] : []),
      ...(bestMargin ? [{ label: "Best margin", value: bestMargin.bu, delta: `${(bestMargin.cm * 100).toFixed(0)}%` }] : []),
    ],
    chart: {
      chartType: "bar", label: `FY${FY} ${REVENUE_LABEL} — ${FCL} vs Budget (${CUR}${unit})`,
      data: BU_ROWS.map(r => ({ name: r.bu, value: scale(r.fc), budget: scale(r.bud) })),
      xKey: "name", yKey: "value",
    },
  },
  {
    keywords: ["entity", "by entity", "by country", "legal entit", `by ${DIM_1_LABEL.toLowerCase()}`],
    response: `By ${DIM_1_LABEL.toLowerCase()}, ${ENT_ROWS[0]?.e ?? "the largest entity"} carries ${fm(ENT_ROWS[0]?.rev ?? 0)} of the ${FCL} (${TOT_FC ? Math.round((ENT_ROWS[0]?.rev ?? 0) / TOT_FC * 100) : 0}% of the group).`,
    chart: {
      chartType: "horizontal-bar", label: `${REVENUE_LABEL} by ${DIM_1_LABEL} — ${FCL} (${CUR}${unit})`,
      data: ENT_ROWS.map(r => ({ name: r.e, value: scale(r.rev) })),
      xKey: "name", yKey: "value",
    },
  },
  {
    keywords: ["margin", "profitab", "contribution"],
    response: `Contribution margin ranges from ${(thinMargin?.cm * 100 || 0).toFixed(0)}% (${thinMargin?.bu}) to ${(bestMargin?.cm * 100 || 0).toFixed(0)}% (${bestMargin?.bu}). Group EBITDA margin in the budget is about ${EBITDA_PCT.toFixed(1)}%.`,
    chart: {
      chartType: "bar", label: `Contribution Margin % by ${DIM_2_LABEL}`,
      data: BU_ROWS.map(r => ({ name: r.bu, value: Math.round(r.cm * 1000) / 10 })),
      xKey: "name", yKey: "value",
    },
  },
];

const TEXT_PATTERNS: { keywords: string[]; response: string; generatesProposal?: boolean; proposalData?: any }[] = [
  {
    keywords: [FCL.toLowerCase(), "q3 forecast", "landing", "full year", "full-year"],
    response: `The ${FCL} lands FY${FY} ${REVENUE_LABEL.toLowerCase()} at **${fm(TOT_FC)}**, ${fm(TOT_FC - TOT_BUD)} (${sgn(pct(TOT_FC, TOT_BUD))}%) against the ${fm(TOT_BUD)} budget.` +
      (worst && worst.fc < worst.bud ? ` ${worst.bu} is the largest shortfall against budget (${fm(worst.fc - worst.bud)}).` : ""),
  },
  {
    keywords: ["risk", "downside", "concern", "worry"],
    response: `Top risks this morning:\n\n` + (drivers.length ? drivers.map((d, i) => `${i === 0 ? "🔴" : "🟡"} **${d}** — sensitivity modelled on the Scenarios page`).join("\n") : "🟡 Volume and price assumptions — see the Scenarios page") +
      (worst ? `\n🟡 **${worst.bu}** — ${fm(worst.fc - worst.bud)} vs budget in the ${FCL}` : ""),
  },
  {
    keywords: ["pending", "decision", "approve", "sign off", "approval"],
    response: `You have decisions pending in Workflow & Approvals: the ${FCL} revenue overlay, ${worst ? `the ${worst.bu} recovery plan, ` : ""}and the downside scenario review. Open the Workflow page to action them.`,
  },
  {
    keywords: ["accuracy", "mape", "forecast model"],
    response: `The volume forecast runs on SNOWFLAKE.ML.FORECAST across ${DIM_2_LABEL.toLowerCase()} series; backtest MAPE is shown on the ML Health card. Planners can override any proposal and every override is logged.`,
  },
  {
    keywords: ["proposal", "generate", "reallocat"],
    response: `Based on the ${FCL} I've generated a proposal to re-phase the ${worst?.bu ?? BUS[0]} plan towards its forecast run-rate.\n\n[Proposal Generated: ${worst?.bu ?? BUS[0]} re-phasing]`,
    generatesProposal: true,
    proposalData: { level: "leaf", metric: `${REVENUE_LABEL} (${CUR}${unit})`, current_value: scale(worst?.bud ?? 0), proposed_value: scale(worst?.fc ?? 0), confidence: 0.75, dimensions: { [DIM_2_LABEL]: worst?.bu ?? BUS[0], [DIM_1_LABEL]: ENTS[0] } },
  },
];

// The chat panel draws bar / line / pie / horizontal-bar: a bridge shows its movers only (totals dropped), ranked.
function chatChart(c: InsightChart): ChartData {
  const k = c.series[0]?.key || "value";
  const rows = c.type === "waterfall" ? c.data.slice(1, -1) : c.data;
  return {
    chartType: c.type === "line" || c.type === "pie" ? c.type : "horizontal-bar",
    label: c.title || "",
    data: rows.map(r => ({ name: String(r[c.xKey]), value: Number(r[k]) })),
    xKey: "name", yKey: "value",
  };
}

async function getCachedAnswer(message: string, agentName?: string): Promise<{ response: string; insight: InsightAnswer; cachedAt: string } | null> {
  const normalized = message.trim().toLowerCase();
  if (!normalized) return null;
  const rows = await executeQueryStrict<{ ANSWER_TEXT: string; SQL_TEXT: string | null; RESULT: unknown; ANSWERED_AT: string }>(
    `SELECT ANSWER_TEXT, SQL_TEXT, RESULT, ANSWERED_AT::STRING AS ANSWERED_AT
     FROM SDP_INSUREME.OPS.ASK_CACHE
     WHERE LOWER(TRIM(QUESTION)) = ?
     QUALIFY ROW_NUMBER() OVER (ORDER BY ANSWERED_AT DESC) = 1`,
    [normalized]
  ).catch(() => []);
  const row = rows[0];
  if (!row) return null;
  // Start-up prep stores the advisor's full DATA_AGENT_RUN response: parse it exactly like a live
  // answer, so a cached chip shows the same text, SQL, table and chart.
  try {
    // The driver returns VARIANT columns as objects (older builds: JSON strings).
    const raw: any = typeof row.RESULT === "string" ? JSON.parse(row.RESULT) : row.RESULT;
    const live = raw && Array.isArray(raw.content) ? parseAgentResponse(raw) : null;
    if (live) {
      return { response: live.narrative || row.ANSWER_TEXT, cachedAt: row.ANSWERED_AT, insight: { ...live, source: "live" } };
    }
  } catch {}
  let table: InsightAnswer["table"] = null;
  try {
    const parsed: any = typeof row.RESULT === "string" ? JSON.parse(row.RESULT) : row.RESULT;
    if (parsed && Array.isArray(parsed.rows) && Array.isArray(parsed.columns)) {
      table = {
        headers: parsed.columns.map((name: unknown) => String(name)),
        rows: parsed.rows.map((cells: unknown[]) => cells.map((c) => (typeof c === "number" ? c : String(c ?? "")))),
      };
    }
  } catch {}
  return {
    response: row.ANSWER_TEXT,
    cachedAt: row.ANSWERED_AT,
    insight: {
      ...groundedInsight({ narrative: row.ANSWER_TEXT, sql: row.SQL_TEXT || undefined, table, followUps: groundedFollowUps(message) }, { agentName }),
      sql: row.SQL_TEXT || undefined,
      table,
      source: "grounded",
    },
  };
}

// Live Talk-to-my-Data: Cortex Agent over the customer semantic view, page-aware and with
// conversation history. Returns the full InsightAnswer (reasoning, SQL, result set, chart).
const FALLBACK = `I can answer from the ${CONFIG.company.short} planning data. Try asking about:\n\n• ${REVENUE_LABEL} by ${DIM_2_LABEL.toLowerCase()} vs budget\n• ${REVENUE_LABEL} by ${DIM_1_LABEL.toLowerCase()}\n• Contribution margin by ${DIM_2_LABEL.toLowerCase()}\n• The ${FCL} landing\n• Top risks and pending decisions`;

async function POST_impl(req: NextRequest) {
  try {
    const { message, history, page, agentName } = await req.json();
    const msg = String(message || "");
    const hist: ChatMessage[] = Array.isArray(history) ? history : [];
    const cached = await getCachedAnswer(msg, agentName);
    if (cached) {
      return NextResponse.json({
        response: cached.response,
        chart: null,
        highlights: cached.insight.highlights || null,
        generatesProposal: false,
        proposalData: null,
        insight: cached.insight,
        cachedAt: cached.cachedAt,
      });
    }
    const live = await runAgent(AGENT_FQN, page && page !== "/" ? `[Context: the user is on the ${agentName || "SDP"} page ${page} of the ${CONFIG.company.short} planning app. Prefer a chart when comparing members.] ${msg}` : msg, hist.slice(0, -1), 90_000);
    if (live) return NextResponse.json({ response: live.narrative, chart: null, highlights: null, generatesProposal: false, proposalData: null, insight: live });
    const response = "The InsureMe Advisor didn't answer in time. Try again, or pick one of the suggested questions.";
    return NextResponse.json({ response, chart: null, highlights: null, generatesProposal: false, proposalData: null, insight: { narrative: response, source: "error" } });
  } catch {
    return NextResponse.json({ response: "I encountered an error processing your request. Please try rephrasing your question.", chart: null, highlights: null, generatesProposal: false, proposalData: null });
  }
}

// Follow-ups for grounded answers: the other grounded topics, so every chip resolves instantly.
function groundedFollowUps(msg: string): string[] {
  const lower = msg.toLowerCase();
  const pool = [
    `${REVENUE_LABEL} by ${DIM_2_LABEL.toLowerCase()} vs budget`,
    `${REVENUE_LABEL} by ${DIM_1_LABEL.toLowerCase()}`,
    `Contribution margin by ${DIM_2_LABEL.toLowerCase()}`,
    `Where does the ${FCL} land?`,
    "What are the top risks?",
  ];
  return pool.filter(p => !p.toLowerCase().split(" ").slice(0, 2).every(w => lower.includes(w))).slice(0, 3);
}

export const POST = withLineage(POST_impl);
