import { NextRequest, NextResponse } from "next/server";
import { aiComplete } from "@/lib/calc-studio-data";
import { sanitizeFrame, MEASURES } from "@/lib/snowcanvas/frames";
import { frameData, lineage } from "@/lib/snowcanvas/server";
import { ungrounded } from "@/lib/snowcanvas/grounding";
import { CONFIG } from "@/lib/industry-config-data";
import { withLineage } from "@/lib/lineage";
const FCL = CONFIG.versions.find(v => v.type === "FORECAST")?.label ?? "Forecast";
const CY = CONFIG.fiscalYear.currentYear;

export const dynamic = "force-dynamic";

const SYS = `You are the SNOWCANVAS finance analyst for ${CONFIG.company?.full ?? "the company"} (FY2026 planning, amounts in EUR).
Use ONLY numbers that appear in the INPUT JSON (you may state a difference or percentage of two input numbers).
Never estimate, round creatively or invent figures. Write € amounts as €X.XM or €XK. Cite sources in square brackets:
[frame query], [calc chain], [GL actuals], [override]. Plain business English, no preamble, no word count or notes after the answer.`;

// POST { frame, mode: "why" | "narrative", context? } → grounded explanation / commentary
// The frame is re-queried server-side so the answer is built from Snowflake, not from client-sent numbers.
async function POST_impl(req: NextRequest) {
  try {
    const b = await req.json();
    const f = sanitizeFrame(b.frame);
    if (!f) return NextResponse.json({ status: "error", message: "invalid frame" }, { status: 400 });
    const mode = b.mode === "narrative" ? "narrative" : "why";
    const ctxFrames = Array.isArray(b.context) ? b.context.map(sanitizeFrame).filter(Boolean).slice(0, 8) : [];
    const [own, lin, ...others] = await Promise.all([
      f.type === "NARRATIVE" ? Promise.resolve({ data: null, sql: "" }) : frameData(f, { versionId: 3, scenario: "base" }),
      lineage(f.config),
      ...ctxFrames.map((x: any) => frameData(x, { versionId: 3, scenario: "base" }).then(r => ({ title: x.title, type: x.type, measure: x.config.measure, data: r.data })).catch(() => null)),
    ]);
    const input = { frame: { title: f.title, type: f.type, measure: f.config.measure && MEASURES[f.config.measure].label, filters: { entity: f.config.entity, businessLine: f.config.businessLine }, data: own.data },
      canvas: others.filter(Boolean), lineage: lin, versions: { 1: "Actuals (closed months)", 2: "Budget", 3: `${FCL} (actuals to the close month + forecast)` } };
    const task = mode === "why"
      ? `Explain WHY the number in this frame is what it is: the calc chain, what drives it vs Budget, which GL accounts and overrides sit behind it. Max 120 words, 3-5 bullets.`
      : `Write variance commentary for a finance review: headline, then 3 bullets (what moved vs Budget, the driver, the action). Max 110 words.`;
    let text = "", bad: string[] = [];
    for (let attempt = 0; attempt < 2; attempt++) {
      text = String(await aiComplete(SYS, [{ role: "user", content: `${task}${bad.length ? `\nYour previous draft used numbers not in the input (${bad.join(", ")}). Remove or replace them with input numbers.` : ""}\n\nINPUT JSON:\n${JSON.stringify(input).slice(0, 14000)}` }], 900)).trim();
      bad = ungrounded(text, input);
      if (!bad.length) break;
    }
    return NextResponse.json({ status: "ok", data: { text, grounded: bad.length === 0, ungrounded: bad, sql: own.sql, lineage: lin } });
  } catch (e: any) { return NextResponse.json({ status: "error", message: e?.message }, { status: 500 }); }
}

export const POST = withLineage(POST_impl);
