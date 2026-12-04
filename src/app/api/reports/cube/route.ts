import { NextRequest, NextResponse } from "next/server";
import { loadCube } from "@/lib/report-cube";
import { CURRENT_FY } from "@/lib/version-time";

import { withLineage } from "@/lib/lineage";
export const dynamic = "force-dynamic";

/** "<versionId>@<year>" → comparison series */
function parseCx(raw: string | null) {
  const m = /^(\d+)@(\d{4})$/.exec(raw || "");
  return m ? { id: Number(m[1]), year: Number(m[2]) } : null;
}

async function GET_impl(req: NextRequest) {
  const year = parseInt(req.nextUrl.searchParams.get("year") || "") || CURRENT_FY;
  try {
    const q = req.nextUrl.searchParams;
    const cube = await loadCube(year, { pl: q.get("pl") || null, rg: q.get("rg") || null, br: q.get("br") || null, cx: parseCx(q.get("cx")) });
    if (!cube.facts.length) return NextResponse.json({ status: "error", message: `No plan or actual data for ${year}` }, { status: 404 });
    return NextResponse.json({ status: "ok", data: cube });
  } catch (err: any) {
    console.error("[REPORT:cube]", err?.message);
    return NextResponse.json({ status: "error", message: err?.message || "cube failed" }, { status: 500 });
  }
}

export const GET = withLineage(GET_impl);
