import { NextRequest, NextResponse } from "next/server";
import { sanitizeFrame } from "@/lib/snowcanvas/frames";
import { applyDriver, setCell, undoOverride } from "@/lib/snowcanvas/server";

import { withLineage } from "@/lib/lineage";
export const dynamic = "force-dynamic";

// POST /api/snowcanvas/writeback
//   { frame, pct, rationale }        driver frame: scale Q4 Q3-Forecast rows by pct
//   { frame, dim, key, value }       grid cell: set the member's Q4 total (proportional breakback)
//   { undo: overrideId }             reverse a SnowCanvas override
// Every write is audited in FACT_OVERRIDE (SIGNAL_SOURCE = 'SNOWCANVAS') and FACT_PLAN_ENTRY_HISTORY.
async function POST_impl(req: NextRequest) {
  try {
    const b = await req.json();
    if (b.undo) return NextResponse.json({ status: "ok", data: await undoOverride(String(b.undo)) });
    const f = sanitizeFrame(b.frame);
    if (!f) return NextResponse.json({ status: "error", message: "invalid frame" }, { status: 400 });
    const res = b.key != null
      ? await setCell(f.config, b.dim === "entity" ? "entity" : "business_line", String(b.key), Number(b.value))
      : await applyDriver(f.config, Number(b.pct), String(b.rationale || ""));
    return NextResponse.json({ status: "ok", data: res });
  } catch (e: any) { return NextResponse.json({ status: "error", message: e?.message }, { status: 400 }); }
}

export const POST = withLineage(POST_impl);
