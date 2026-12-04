import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { Canvas, PERSONA_CANVASES } from "@/lib/snowcanvas/frames";
import { loadCanvas, saveCanvas, C } from "@/lib/snowcanvas/store";
import { frameData, Scenario } from "@/lib/snowcanvas/server";
import { CURRENT_FY } from "@/lib/version-time";

import { withLineage } from "@/lib/lineage";
export const dynamic = "force-dynamic";
const ok = (data: unknown) => NextResponse.json({ status: "ok", data });
const bad = (message: string, status = 500) => NextResponse.json({ status: "error", message }, { status });

// GET /api/snowcanvas/canvas            → canvases (persona starters + saved)
// GET /api/snowcanvas/canvas?id=cfo&data=1&scenario=base → canvas + live data for every frame (parallel)
async function GET_impl(req: NextRequest) {
  const sp = req.nextUrl.searchParams, id = sp.get("id");
  try {
    if (!id) {
      const rows = await executeQuery<any>(`SELECT c.CANVAS_ID, c.NAME, c.PERSONA, c.UPDATED_AT, (SELECT COUNT(*) FROM ${C}.DIM_FRAME f WHERE f.CANVAS_ID = c.CANVAS_ID) AS N
        FROM ${C}.DIM_CANVAS c ORDER BY c.UPDATED_AT DESC LIMIT 50`);
      const saved = rows.map(r => ({ id: r.CANVAS_ID, name: r.NAME, persona: r.PERSONA, frames: Number(r.N), updatedAt: r.UPDATED_AT, saved: true }));
      const starters = PERSONA_CANVASES.filter(p => !saved.some(s => s.id === p.id)).map(p => ({ id: p.id, name: p.name, persona: p.persona, frames: p.build().length, saved: false }));
      return ok([...saved, ...starters]);
    }
    const t0 = Date.now();
    const canvas = await loadCanvas(id);
    if (!canvas) return bad("not found", 404);
    let data: Record<string, any> = {}, members: { entities: string[]; businessLines: string[] } = { entities: [], businessLines: [] };
    if (sp.get("data")) {
      const mem = executeQuery<any>(`SELECT ARRAY_AGG(DISTINCT ENTITY) WITHIN GROUP (ORDER BY ENTITY) AS E, ARRAY_AGG(DISTINCT BUSINESS_LINE) WITHIN GROUP (ORDER BY BUSINESS_LINE) AS B
        FROM ${C}.SV_OPS WHERE FISCAL_YEAR = ${CURRENT_FY} AND VERSION_ID = 3`).then(r => { const a = (x: any) => (typeof x === "string" ? JSON.parse(x) : x) || []; members = { entities: a(r[0]?.E), businessLines: a(r[0]?.B) }; }).catch(() => null);
      const scenario = (["up", "down"].includes(sp.get("scenario") || "") ? sp.get("scenario") : "base") as Scenario;
      const versionId = Number(sp.get("version")) === 2 ? 2 : canvas.versionId;
      const res = await Promise.all(canvas.frames.map(f => frameData(f, { versionId, scenario }).catch(e => ({ data: { error: String(e?.message || e) }, sql: "" }))));
      data = Object.fromEntries(canvas.frames.map((f, i) => [f.id, res[i]]));
      await mem;
    }
    return ok({ canvas, data, members, ms: Date.now() - t0 });
  } catch (e: any) { return bad(e?.message || "failed"); }
}

async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const c = body?.canvas as Canvas;
    if (!c?.id || !/^[a-z0-9_]{2,40}$/i.test(c.id) || !Array.isArray(c.frames)) return bad("invalid canvas", 400);
    await saveCanvas({ ...c, name: String(c.name || "Untitled canvas") });
    return ok({ id: c.id });
  } catch (e: any) { return bad(e?.message || "save failed"); }
}

async function DELETE_impl(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return bad("id required", 400);
  await executeQuery(`DELETE FROM ${C}.FACT_FRAME_COMMENT WHERE FRAME_ID IN (SELECT FRAME_ID FROM ${C}.DIM_FRAME WHERE CANVAS_ID = ?)`, [id]);
  await executeQuery(`DELETE FROM ${C}.FACT_FRAME_LINK WHERE SOURCE_FRAME IN (SELECT FRAME_ID FROM ${C}.DIM_FRAME WHERE CANVAS_ID = ?)`, [id]);
  await executeQuery(`DELETE FROM ${C}.DIM_FRAME WHERE CANVAS_ID = ?`, [id]);
  await executeQuery(`DELETE FROM ${C}.DIM_CANVAS WHERE CANVAS_ID = ?`, [id]);
  return ok({ id });
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
export const DELETE = withLineage(DELETE_impl);
