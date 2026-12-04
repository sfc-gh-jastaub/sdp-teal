import { NextRequest, NextResponse } from "next/server";
import { mergePlanEntries } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
// POST /api/plan-data/commit — batch-write modified cells to FACT_PLAN_ENTRY
async function POST_impl(req: NextRequest) {
  try {
    const { entries, version_id } = await req.json();

    if (!entries || !Array.isArray(entries) || entries.length === 0) {
      return NextResponse.json({ status: "error", message: "No entries to commit" }, { status: 400 });
    }

    if (!version_id) {
      return NextResponse.json({ status: "error", message: "version_id required" }, { status: 400 });
    }

    const count = await mergePlanEntries(entries);

    return NextResponse.json({
      status: "ok",
      data: { committed: count, version_id },
    });
  } catch (err: any) {
    console.error("[commit] Error:", err.message);
    return NextResponse.json(
      { status: "error", message: err.message || "Failed to commit plan data" },
      { status: 500 }
    );
  }
}

export const POST = withLineage(POST_impl);
