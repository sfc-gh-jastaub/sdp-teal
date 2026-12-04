import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { aiComplete, extractJson } from "@/lib/calc-studio-data";
import { CONFIG } from "@/lib/industry-config-data";

import { withLineage } from "@/lib/lineage";
export const dynamic = "force-dynamic";

// SnowCanvas: NL → narrated PechaKucha-style board deck. The AI writes the storyline,
// takeaways and dual-voice script; every chart/number is rendered live from the cube
// on the client, so visuals always reconcile with Snowflake.
const DB = process.env.SNOWFLAKE_DATABASE || "SDP_INSUREME";
const T = `${DB}.PUBLIC.SNOWCANVAS_DECKS`;
const A = `${DB}.PUBLIC.SNOWCANVAS_AUDIO`;
let ready: Promise<unknown> | null = null;
function ensure() {
  ready ??= executeQuery(`CREATE TABLE IF NOT EXISTS ${T} (ID STRING, TITLE STRING, PROMPT STRING, SPEC VARIANT, SLIDES INT, CREATED_BY STRING, CREATED_AT TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP())`)
    .then(() => executeQuery(`CREATE TABLE IF NOT EXISTS ${A} (DECK_ID STRING, SLIDE INT, CHUNK INT, VOICE INT, MP3_B64 STRING, CREATED_AT TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP())`))
    .catch(e => { ready = null; throw e; });
  return ready;
}

const CUR_SYM: string = (CONFIG as any).currency?.symbol || "€";
const CUR_WORD: string = ({ EUR: "euros", USD: "dollars", GBP: "pounds", CHF: "francs", JPY: "yen", SEK: "kronor", NOK: "kroner", DKK: "kroner" } as Record<string, string>)[(CONFIG as any).currency?.code] || "euros";

const SYSTEM = `You are SnowCanvas, the board-reporting storyteller inside Snowplan on Snowflake for ${CONFIG.company?.full ?? "the company"}.
You turn live financial DATA into a cinematic, PechaKucha-style narrated executive deck.
Rules:
- Use ONLY figures in the DATA block. Never invent numbers or external events.
- Every content slide: an action title (max 12 words, states the message with a number), exactly 3 takeaways (max 15 words, each quantified) and a visual.
- ON-SCREEN text (title, subtitle, takeaways, ticker, quote, asks) uses compact numerals: ${CUR_SYM}11.2B, ${CUR_SYM}633M, 31.2%, +0.4pp. NEVER spell numbers as words on screen.
- Narration is a dual-voice podcast: v0 = lead host (presents facts, drives the story), v1 = colour host (reacts, asks the board's question, short punchy lines). 3-5 chunks per slide, spoken English, numbers written as spoken words (e.g. "eleven point two billion ${CUR_WORD}") ONLY in script text, no emojis, no markdown.
- Ticker: 3 short contextual data points per slide.
- Arc: hook title → context → performance → drivers → risks/opportunities → outlook → call to action (3 asks).
- Reply with ONE JSON object only.`;

const VISUALS = `Visual types (choose the best per slide; "line" ids: ns, gp, gm, opex, ebitda, ebitdam, ebit, ebitm, ni, cogs, sm, rd, ga, people):
{"type":"title"} | {"type":"kpis","lines":["ns","gm","ebit","ni"]} | {"type":"bridge"} (EBIT budget→LE driver waterfall)
| {"type":"trend","line":"ns"} | {"type":"dim","line":"ebit","dim":"entity|category"} (variance bars by member)
| {"type":"columns","line":"ns","dim":"entity|category"} | {"type":"statement"} (P&L table) | {"type":"sankey"} (revenue → cost of sales / opex / D&A → EBIT flow) | {"type":"quote","text":"<big statement>"} | {"type":"cta","asks":["<ask1>","<ask2>","<ask3>"]}`;

const SHAPE = `{"title":"<deck title>","subtitle":"<one line>","audience":"<who>","view":"YTD|FY|MTD","cmp":"BU|PY|FC",
"slides":[{"section":"<short label>","title":"<action title>","takeaways":["..","..",".."],"commentary":"<2 sentences of variance commentary: what moved vs the comparison and why, figures from DATA only>","visual":{...},"ticker":["..","..",".."],"script":[{"v":0,"t":".."},{"v":1,"t":".."}]}]}`;

const uid = () => "sc_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

async function GET_impl(req: NextRequest) {
  await ensure();
  const id = req.nextUrl.searchParams.get("id");
  try {
    if (id) {
      const rows = await executeQuery<any>(`SELECT ID, TITLE, PROMPT, SPEC, CREATED_AT FROM ${T} WHERE ID = ?`, [id]);
      if (!rows[0]) return NextResponse.json({ status: "error", message: "not found" }, { status: 404 });
      const audio = await executeQuery<any>(`SELECT SLIDE, CHUNK, MP3_B64 FROM ${A} WHERE DECK_ID = ? ORDER BY SLIDE, CHUNK`, [id]);
      const spec = typeof rows[0].SPEC === "string" ? JSON.parse(rows[0].SPEC) : rows[0].SPEC;
      const au: string[][] = [];
      for (const a of audio) (au[a.SLIDE] ||= [])[a.CHUNK] = "data:audio/mpeg;base64," + a.MP3_B64;
      return NextResponse.json({ status: "ok", data: { id, title: rows[0].TITLE, prompt: rows[0].PROMPT, createdAt: rows[0].CREATED_AT, spec, audio: au } });
    }
    const rows = await executeQuery<any>(
      `SELECT d.ID, d.TITLE, d.PROMPT, d.SLIDES, d.CREATED_AT, d.SPEC:subtitle::STRING AS SUB,
              (SELECT COUNT(*) FROM ${A} a WHERE a.DECK_ID = d.ID) AS AUDIO
       FROM ${T} d ORDER BY d.CREATED_AT DESC LIMIT 24`);
    return NextResponse.json({ status: "ok", data: rows.map(r => ({ id: r.ID, title: r.TITLE, prompt: r.PROMPT, slides: r.SLIDES, subtitle: r.SUB, createdAt: r.CREATED_AT, premiumVoice: Number(r.AUDIO) > 0 })) });
  } catch (e: any) {
    return NextResponse.json({ status: "error", message: e?.message }, { status: 500 });
  }
}

async function POST_impl(req: NextRequest) {
  await ensure();
  let body: any = {};
  try { body = await req.json(); } catch { /* empty */ }
  const prompt = String(body.prompt || "").slice(0, 1500);
  const context = String(body.context || "").slice(0, 16000);
  const n = Math.min(20, Math.max(3, Number(body.slides) || 5));
  if (!prompt) return NextResponse.json({ status: "error", message: "prompt required" }, { status: 400 });
  const user = [`DECK REQUEST: ${prompt}`, `SLIDES: exactly ${n} (first = title visual, last = cta visual; ${n > 10 ? "PechaKucha pace: 2-3 script chunks per slide, max 25 words each; " : ""}board packs are tight: one message per slide, no filler)`,
    `DATA (live from Snowflake):\n${context}`, VISUALS, `Return JSON exactly in this shape:\n${SHAPE}`].join("\n\n");
  try {
    const text = await aiComplete(SYSTEM, [{ role: "user", content: user }], n > 10 ? 20000 : 8000);
    const spec = extractJson(text);
    if (!spec?.slides?.length) throw new Error("AI returned no slides");
    const id = uid();
    await executeQuery(`INSERT INTO ${T} (ID, TITLE, PROMPT, SPEC, SLIDES, CREATED_BY) SELECT ?, ?, ?, PARSE_JSON(?), ?, CURRENT_USER()`,
      [id, String(spec.title || prompt).slice(0, 200), prompt, JSON.stringify(spec), spec.slides.length]);
    return NextResponse.json({ status: "ok", data: { id, spec } });
  } catch (e: any) {
    console.error("[SNOWCANVAS]", e?.message);
    return NextResponse.json({ status: "error", message: e?.message || "generation failed" }, { status: 502 });
  }
}

// PATCH { id, slide, commentary } → save the slide's variance commentary into the deck SPEC
async function PATCH_impl(req: NextRequest) {
  await ensure();
  const b = await req.json().catch(() => ({}));
  const slide = Number(b.slide);
  if (!b.id || !Number.isInteger(slide) || slide < 0 || slide > 40) return NextResponse.json({ status: "error" }, { status: 400 });
  await executeQuery(`UPDATE ${T} SET SPEC = OBJECT_INSERT(SPEC, 'slides', ARRAY_CAT(ARRAY_CAT(ARRAY_SLICE(SPEC:slides, 0, ?),
    ARRAY_CONSTRUCT(OBJECT_INSERT(SPEC:slides[?], 'commentary', ?::VARIANT, TRUE))), ARRAY_SLICE(SPEC:slides, ? + 1, ARRAY_SIZE(SPEC:slides))), TRUE) WHERE ID = ?`,
    [slide, slide, String(b.commentary || "").slice(0, 2000), slide, String(b.id)]);
  return NextResponse.json({ status: "ok" });
}

async function DELETE_impl(req: NextRequest) {
  await ensure();
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ status: "error" }, { status: 400 });
  await executeQuery(`DELETE FROM ${A} WHERE DECK_ID = ?`, [id]);
  await executeQuery(`DELETE FROM ${T} WHERE ID = ?`, [id]);
  return NextResponse.json({ status: "ok" });
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
export const PATCH = withLineage(PATCH_impl);
export const DELETE = withLineage(DELETE_impl);
