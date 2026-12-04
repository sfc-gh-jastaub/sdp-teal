import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { aiComplete, extractJson } from "@/lib/calc-studio-data";
import { FRAME_GRAMMAR, Frame, pack, sanitizeFrame, uid } from "@/lib/snowcanvas/frames";
import { saveCanvas } from "@/lib/snowcanvas/store";
import { CONFIG } from "@/lib/industry-config-data";
import { CURRENT_FY } from "@/lib/version-time";
import { AGENTS } from "@/lib/insureme/constants";

import { withLineage } from "@/lib/lineage";
export const dynamic = "force-dynamic";
const DB = process.env.SNOWFLAKE_DATABASE || "SDP_INSUREME";
const AGENT = process.env.SDP_AGENT_FQN || AGENTS.ADVISOR;

/** Cortex Analyst grounding: the finance agent (Cortex Analyst over the finance semantic view) answers the prompt with live SQL. */
async function analyst(prompt: string): Promise<{ text: string; sql?: string } | null> {
  const body = JSON.stringify({ messages: [{ role: "user", content: [{ type: "text", text: `In 3 short bullets with numbers: what matters for this request? ${prompt}` }] }], stream: false });
  const call = executeQuery<{ R: string }>(`SELECT SNOWFLAKE.CORTEX.DATA_AGENT_RUN('${AGENT}', ?) AS R`, [body]).then(rows => {
    const resp = JSON.parse(rows?.[0]?.R || "{}"); const content: any[] = resp.content || [];
    let sql: string | undefined;
    for (const c of content) if (c.type === "tool_result") for (const x of c.tool_result?.content || []) if (x?.json?.sql) sql = x.json.sql;
    const text = content.filter(c => c.type === "text").map(c => c.text).join("\n").trim();
    return text ? { text, sql } : null;
  }).catch(() => null);
  return Promise.race([call, new Promise<null>(r => setTimeout(() => r(null), 35_000))]);
}

const SYS = `You design SNOWCANVAS planning canvases for ${CONFIG.company?.full ?? "the company"} (FY2026, planning only).
Return ONLY JSON: {"name":"<canvas name>","persona":"CFO|COO|CCO|CHRO|CMO","frames":[{"type":"...","title":"...","w":n,"h":n,"config":{...}}]}.
Rules: 6-10 frames; start with 3-4 KPI frames (w 3, h 4); include at least one CHART; add SCENARIO_COMPARE when the request mentions price, volume, bridge or scenario; add DRIVER_INPUT (measure revenue, cogs or opex) when it mentions a driver, what-if, lever or Q4 change; KPI frames always show FY2026 (actual, budget, Q3 forecast, ML) so never title a KPI "Q4"; add a NARRATIVE frame (config.text = 2-3 sentence draft that uses ONLY numbers from ANALYST FACTS, or none); use exact member names from MEMBERS for filters; titles are short and specific.`;

// POST { prompt } → new canvas (saved) built from the prompt
async function POST_impl(req: NextRequest) {
  try {
    const { prompt: p } = await req.json();
    const prompt = String(p || "").trim().slice(0, 600);
    if (!prompt) return NextResponse.json({ status: "error", message: "prompt required" }, { status: 400 });
    const t0 = Date.now();
    const [members, facts] = await Promise.all([
      executeQuery<any>(`SELECT ARRAY_AGG(DISTINCT ENTITY) AS E, ARRAY_AGG(DISTINCT BUSINESS_LINE) AS B FROM ${DB}.CANVAS.SV_PLAN WHERE FISCAL_YEAR = ${CURRENT_FY} AND VERSION_ID = 3`),
      analyst(prompt),
    ]);
    const m = members[0] || {}; const arr = (x: any) => (typeof x === "string" ? JSON.parse(x) : x) || [];
    const user = `REQUEST: ${prompt}\n\nMEMBERS: entities ${JSON.stringify(arr(m.E))}; business lines ${JSON.stringify(arr(m.B))}\n\n${FRAME_GRAMMAR}\n\nANALYST FACTS (Cortex Analyst over the finance semantic view):\n${facts?.text || "(none)"}`;
    const spec = extractJson(String(await aiComplete(SYS, [{ role: "user", content: user }], 2500)));
    const ents = new Set(arr(m.E)), bls = new Set(arr(m.B));
    const frames = (Array.isArray(spec?.frames) ? spec.frames : []).map((f: any) => {
      const x = sanitizeFrame({ ...f, id: uid() }); if (!x) return null;
      if (x.config.entity && !ents.has(x.config.entity)) delete x.config.entity;          // never guess a member
      if (x.config.businessLine && !bls.has(x.config.businessLine)) delete x.config.businessLine;
      return x;
    }).filter(Boolean) as Frame[];
    if (frames.length < 3) return NextResponse.json({ status: "error", message: "Cortex did not return a usable layout — try rephrasing" }, { status: 502 });
    const canvas = { id: uid("cv"), name: String(spec.name || prompt).slice(0, 120), persona: ["CFO", "COO", "CCO", "CHRO", "CMO"].includes(spec.persona) ? spec.persona : undefined,
      versionId: 3, prompt, frames: pack(frames), links: [] };
    await saveCanvas(canvas);
    return NextResponse.json({ status: "ok", data: { id: canvas.id, frames: frames.length, analyst: facts, ms: Date.now() - t0 } });
  } catch (e: any) { return NextResponse.json({ status: "error", message: e?.message }, { status: 500 }); }
}

export const POST = withLineage(POST_impl);
