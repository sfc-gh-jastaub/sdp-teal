import { NextRequest, NextResponse } from "next/server";
import { parseAgentResponse, runAgent } from "@/lib/agent-response";
import { groundedInsight } from "@/lib/insight";
import { ANALYST_SUGGESTIONS } from "@/lib/page-content";
import { executeQueryStrict } from "@/lib/snowflake";
import { AGENTS } from "@/lib/insureme/constants";

import { withLineage } from "@/lib/lineage";
// Ask Cortex Analyst: every question goes to the Cortex Agent INSUREME_ADVISOR, which calls
// Cortex Analyst on the semantic view SV_INSUREME (live NL -> SQL, run as the app's role).
// Live answers keep the agent's reasoning, SQL, result set, chart and follow-ups
// (lib/agent-response.ts). Only if the live call fails do we fall back to the answer the same
// agent gave at start-up (ASK_CACHE keeps its full response), labelled with when it was answered.
const AGENT_FQN = process.env.SDP_AGENT_FQN || AGENTS.ADVISOR;

async function getStartupAnswer(question: string) {
  const normalized = question.trim().toLowerCase();
  if (!normalized) return null;
  const rows = await executeQueryStrict<{ RESULT: unknown; ANSWERED_AT: string }>(
    `SELECT RESULT, ANSWERED_AT::STRING AS ANSWERED_AT
     FROM SDP_INSUREME.OPS.ASK_CACHE
     WHERE LOWER(TRIM(QUESTION)) = ?
     QUALIFY ROW_NUMBER() OVER (ORDER BY ANSWERED_AT DESC) = 1`,
    [normalized]
  ).catch(() => []);
  const row = rows[0];
  if (!row) return null;
  try {
    const raw: any = typeof row.RESULT === "string" ? JSON.parse(row.RESULT) : row.RESULT;
    const insight = raw && Array.isArray(raw.content) ? parseAgentResponse(raw) : null;
    return insight ? { insight: { ...insight, source: "live" as const }, answeredAt: row.ANSWERED_AT } : null;
  } catch {
    return null;
  }
}

async function POST_impl(req: NextRequest) {
  const { question, history } = await req.json().catch(() => ({ question: "", history: [] }));
  const q = String(question || "");
  const live = await runAgent(AGENT_FQN, q, Array.isArray(history) ? history : [], 90_000);
  if (live) {
    if (!live.followUps?.length) live.followUps = ANALYST_SUGGESTIONS.slice(0, 3);
    return NextResponse.json({ status: "ok", insight: live, narrative: live.narrative, sql: live.sql, followUps: live.followUps });
  }
  const startup = await getStartupAnswer(q);
  if (startup) {
    return NextResponse.json({ status: "ok", insight: startup.insight, narrative: startup.insight.narrative, sql: startup.insight.sql, answeredAt: startup.answeredAt });
  }
  const narrative = "The InsureMe Advisor didn't answer in time. Try again, or pick one of the suggested questions.";
  return NextResponse.json({ status: "ok", insight: { ...groundedInsight({ narrative, followUps: ANALYST_SUGGESTIONS.slice(0, 3) }), source: "error", steps: [] }, narrative, followUps: ANALYST_SUGGESTIONS.slice(0, 3) });
}

export const POST = withLineage(POST_impl);
