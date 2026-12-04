import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { executeQuery } from "@/lib/snowflake";
import { SC_VOICES } from "@/lib/snowcanvas-voices";

import { withLineage } from "@/lib/lineage";
export const dynamic = "force-dynamic";

// SnowCanvas narration: text → ElevenLabs MP3 via the ELEVENLABS_TTS UDF (secret + external
// access stay inside Snowflake). Results are cached per voice × text, so replays are instant.
const DB = process.env.SNOWFLAKE_DATABASE || "SDP_INSUREME";
const CACHE = `${DB}.PUBLIC.SNOWCANVAS_TTS_CACHE`;
const ALLOWED = new Set(SC_VOICES.map(v => v.id));

async function POST_impl(req: NextRequest) {
  try {
    const { text, voiceId } = await req.json();
    const t = String(text || "").trim().slice(0, 2500);
    if (!t || !ALLOWED.has(voiceId)) return NextResponse.json({ status: "error", message: "text and a supported voiceId are required" }, { status: 400 });
    const hash = createHash("sha256").update(`${voiceId}|eleven_multilingual_v2|${t}`).digest("hex");
    const hit = await executeQuery<any>(`SELECT MP3_B64 FROM ${CACHE} WHERE HASH = ? LIMIT 1`, [hash]);
    let b64: string | null = hit[0]?.MP3_B64 ?? null;
    if (!b64) {
      const r = await executeQuery<any>(`SELECT ${DB}.PUBLIC.ELEVENLABS_TTS(?, ?) AS MP3`, [t, voiceId]);
      b64 = r[0]?.MP3 ?? null;
      if (!b64) throw new Error("No audio returned");
      await executeQuery(`INSERT INTO ${CACHE} (HASH, VOICE_ID, MP3_B64) VALUES (?, ?, ?)`, [hash, voiceId, b64]);
    }
    return NextResponse.json({ status: "ok", data: { audio: `data:audio/mpeg;base64,${b64}` } });
  } catch (err: any) {
    console.error("[SNOWCANVAS:tts]", err?.message);
    return NextResponse.json({ status: "error", message: err?.message || "TTS failed" }, { status: 500 });
  }
}

export const POST = withLineage(POST_impl);
