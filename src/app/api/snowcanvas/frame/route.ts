import { NextRequest, NextResponse } from "next/server";
import { sanitizeFrame } from "@/lib/snowcanvas/frames";
import { frameData, Scenario } from "@/lib/snowcanvas/server";

import { withLineage } from "@/lib/lineage";
export const dynamic = "force-dynamic";

// POST /api/snowcanvas/frame { frame, versionId, scenario } → live data for one frame
async function POST_impl(req: NextRequest) {
  try {
    const b = await req.json();
    const f = sanitizeFrame(b.frame);
    if (!f) return NextResponse.json({ status: "error", message: "invalid frame" }, { status: 400 });
    const scenario = (["up", "down"].includes(b.scenario) ? b.scenario : "base") as Scenario;
    return NextResponse.json({ status: "ok", data: await frameData(f, { versionId: Number(b.versionId) === 2 ? 2 : 3, scenario }) });
  } catch (e: any) { return NextResponse.json({ status: "error", message: e?.message }, { status: 500 }); }
}

export const POST = withLineage(POST_impl);
