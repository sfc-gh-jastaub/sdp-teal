import { NextRequest, NextResponse } from "next/server";
import { aiComplete, extractJson } from "@/lib/calc-studio-data";
import { executeQuery } from "@/lib/snowflake";
import { CONFIG } from "@/lib/industry-config-data";

import { withLineage } from "@/lib/lineage";
export const dynamic = "force-dynamic";

// Board Pack Studio: Cortex-drafted board narrative (every claim cites fact ids from the
// live report cube) + an approval trail Draft → FP&A review → CFO sign-off → Board locked.
const LOG = "SDP_INSUREME.PUBLIC.BOARD_PACK_LOG";
const STAGES = ["DRAFT", "FPA_REVIEW", "CFO_SIGNOFF", "BOARD_LOCKED"];
const esc = (s: string) => String(s ?? "").replace(/\\/g, "\\\\").replace(/'/g, "''");
const key = (s: string) => String(s || "").replace(/[^\w\-@ .·&()]/g, "").slice(0, 120);

let ensured = false;
async function ensureLog() {
  if (ensured) return;
  await executeQuery(`CREATE TABLE IF NOT EXISTS ${LOG} (
    LOG_ID NUMBER AUTOINCREMENT, PERIOD STRING, SCOPE STRING, STAGE STRING, ACTOR STRING,
    COMMENT STRING, SNAPSHOT VARIANT, CREATED_AT TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP())`);
  ensured = true;
}

const SYSTEM = (lang: string) => `You are the Group FP&A director at ${CONFIG.company?.full ?? "the company"} writing the monthly board pack narrative.
Rules:
- Use ONLY the FACTS (each has an id like F3). Never invent numbers, events or causes not implied by the facts.
- Every message, decision and risk must cite the fact ids it relies on in "refs".
- Board style: narrative first, decisive, forward-looking (what it means for the full year and what management will do). Bad news early, with the plan.
- Favourable = increases profit. Amounts in ${(CONFIG as any).currency?.code || "EUR"} with M/B suffixes.
- Write in ${lang === "FR" ? "French (registre conseil d'administration, chiffres au format français)" : "English (UK board register)"}.
- Reply with ONE JSON object and nothing else.`;

const SHAPE = `{"headline": "<action title, max 16 words, the one message the board must remember, with a number>",
"messages": [{"text": "<3 key messages, 1-2 sentences each, quantified>", "refs": ["F1"]}],
"outlook": {"text": "<full-year landing vs budget and confidence>", "refs": ["F.."]},
"decisions": [{"title": "<decision the board is asked to take or note>", "ask": "APPROVE|NOTE|DISCUSS", "why": "<one sentence>", "refs": ["F.."]}],
"risks": [{"text": "<risk or watch item>", "rag": "R|A|G", "mitigation": "<management action>", "refs": ["F.."]}]}`;

async function GET_impl(req: NextRequest) {
  const period = key(req.nextUrl.searchParams.get("period") || ""), scope = key(req.nextUrl.searchParams.get("scope") || "Group");
  try {
    await ensureLog();
    const rows = await executeQuery<any>(`SELECT STAGE, ACTOR, COMMENT, SNAPSHOT, TO_VARCHAR(CREATED_AT, 'YYYY-MM-DD HH24:MI') AS AT
      FROM ${LOG} WHERE PERIOD = '${esc(period)}' AND SCOPE = '${esc(scope)}' ORDER BY CREATED_AT DESC, LOG_ID DESC LIMIT 50`);
    const parse = (v: any) => { try { return typeof v === "string" ? JSON.parse(v) : v; } catch { return null; } };
    return NextResponse.json({ status: "ok", data: rows.map(r => ({ stage: r.STAGE, actor: r.ACTOR, comment: r.COMMENT, at: r.AT, snapshot: parse(r.SNAPSHOT) })) });
  } catch (err: any) {
    return NextResponse.json({ status: "ok", data: [], warning: err?.message });
  }
}

async function POST_impl(req: NextRequest) {
  let body: any = {};
  try { body = await req.json(); } catch { /* empty */ }
  if (body.mode === "stage") {
    const stage = STAGES.includes(body.stage) ? body.stage : "DRAFT";
    try {
      await ensureLog();
      const snap = JSON.stringify(body.snapshot ?? {}).slice(0, 60000);
      await executeQuery(`INSERT INTO ${LOG} (PERIOD, SCOPE, STAGE, ACTOR, COMMENT, SNAPSHOT)
        SELECT '${esc(key(body.period))}', '${esc(key(body.scope || "Group"))}', '${stage}', CURRENT_USER(), '${esc(String(body.comment || "").slice(0, 1000))}', PARSE_JSON('${esc(snap)}')`);
      return NextResponse.json({ status: "ok" });
    } catch (err: any) {
      return NextResponse.json({ status: "error", message: err?.message || "log failed" }, { status: 502 });
    }
  }
  // mode: draft
  const lang = body.lang === "FR" ? "FR" : "EN";
  const facts = Array.isArray(body.facts) ? body.facts.slice(0, 60) : [];
  const user = [
    `BOARD PACK: ${String(body.period || "").slice(0, 40)} · scope ${String(body.scope || "Group").slice(0, 80)} · compared with ${String(body.cmp || "budget").slice(0, 40)}`,
    `FACTS (live from Snowflake):\n${facts.map((f: any) => `${String(f.id).slice(0, 6)}: ${String(f.text).slice(0, 300)}`).join("\n")}`,
    `Return JSON exactly in this shape:\n${SHAPE}`,
  ].join("\n\n");
  try {
    const text = await aiComplete(SYSTEM(lang), [{ role: "user", content: user }], 2200);
    const json = extractJson(text);
    if (!json) return NextResponse.json({ status: "error", message: "AI returned no JSON" }, { status: 502 });
    return NextResponse.json({ status: "ok", data: json });
  } catch (err: any) {
    console.error("[BOARD-PACK:ai]", err?.message);
    return NextResponse.json({ status: "error", message: err?.message || "AI unavailable" }, { status: 502 });
  }
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
