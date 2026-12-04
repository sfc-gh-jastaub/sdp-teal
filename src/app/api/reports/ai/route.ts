import { NextRequest, NextResponse } from "next/server";
import { aiComplete, extractJson } from "@/lib/calc-studio-data";
import { CONFIG } from "@/lib/industry-config-data";

import { withLineage } from "@/lib/lineage";
export const dynamic = "force-dynamic";

type Mode = "insights" | "ask" | "explain" | "improve";

const SYSTEM = `You are the FP&A reporting analyst inside Snowplan, a planning platform on Snowflake, for ${CONFIG.company?.full ?? "the company"}.
You read report data that was queried live from Snowflake and explain it to finance executives.
Rules:
- Use ONLY the figures in the DATA block. Never invent numbers, drivers or external events. If the data cannot answer, say so and propose the drill that would.
- Scenarios: AC = actuals, BU = budget, FC = forecast, PY = prior-year actuals, LE = latest estimate (actuals for closed months + forecast for the rest).
- Variances are favourable when they increase profit (higher income, lower cost).
- Write like a CFO briefing: short, quantified, decisive. Lead with the "so what". Amounts in ${(CONFIG as any).currency?.code || "EUR"} with M/B suffixes.
- Reply with ONE JSON object and nothing else.`;

const SHAPES: Record<Mode, string> = {
  insights: `{"headline": "<action title, max 14 words, states the key message with a number>", "bullets": ["<3-4 key messages, each with figures>"], "risks": ["<0-2 watch items>"], "followUps": ["<3 sharp questions a CFO would ask next>"], "drills": [{"label": "<why>", "dim": "entity|category|month", "member": "<exact member or empty>"}]}`,
  ask: `{"answer": "<markdown answer, may include a small pipe table>", "followUps": ["<2-3 follow-up questions>"], "drills": [{"label": "<why>", "dim": "entity|category|month", "member": "<exact member or empty>"}]}`,
  explain: `{"headline": "<one line: what this number is and whether it is good or bad>", "answer": "<markdown: decompose the focus value using the BREAKDOWN data, name the top 2-3 contributors with figures>", "followUps": ["<2-3 follow-up questions>"], "drills": [{"label": "<why>", "dim": "entity|category|month", "member": "<exact member>"}]}`,
  improve: `{"improvements": [{"title": "<short>", "why": "<one sentence>", "action": "view|chart|filter|annotation", "apply": "<one of the AVAILABLE ACTIONS ids or empty>"}]}`,
};

async function POST_impl(req: NextRequest) {
  let body: any = {};
  try { body = await req.json(); } catch { /* empty body */ }
  const mode: Mode = (["insights", "ask", "explain", "improve"] as Mode[]).includes(body.mode) ? body.mode : "ask";
  const report = String(body.report || "Report").slice(0, 120);
  const context = String(body.context || "").slice(0, 14000);
  const focus = String(body.focus || "").slice(0, 3000);
  const question = String(body.question || "").slice(0, 1000);
  const actions = String(body.actions || "").slice(0, 1500);
  const history = Array.isArray(body.history) ? body.history.slice(-6) : [];

  const user = [
    `REPORT: ${report}`,
    `DATA (live from Snowflake):\n${context}`,
    focus && `FOCUS / BREAKDOWN:\n${focus}`,
    mode === "improve" && actions && `AVAILABLE ACTIONS:\n${actions}`,
    question && `QUESTION: ${question}`,
    `Return JSON exactly in this shape:\n${SHAPES[mode]}`,
  ].filter(Boolean).join("\n\n");

  const messages = [
    ...history.map((h: any) => ({ role: h.role === "assistant" ? "assistant" : "user", content: String(h.content || "").slice(0, 2000) })),
    { role: "user", content: user },
  ];

  try {
    const text = await aiComplete(SYSTEM, messages, 1800);
    const json = extractJson(text);
    if (!json) return NextResponse.json({ status: "ok", data: { answer: text, followUps: [], drills: [] } });
    return NextResponse.json({ status: "ok", data: json });
  } catch (err: any) {
    console.error("[REPORT:ai]", err?.message);
    return NextResponse.json({ status: "error", message: err?.message || "AI unavailable" }, { status: 502 });
  }
}

export const POST = withLineage(POST_impl);
