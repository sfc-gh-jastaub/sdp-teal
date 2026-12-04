import { NextRequest, NextResponse } from "next/server";

import { withLineage } from "@/lib/lineage";
// POST /api/targets/save — persist cascade to FACT_TARGET_CASCADE
async function POST_impl(req: NextRequest) {
  const { nodes, version_id } = await req.json();
  // In production: MERGE INTO SDP_INSUREME.PUBLIC.FACT_TARGET_CASCADE
  return NextResponse.json({ success: true, saved: nodes?.length || 0, version_id });
}

export const POST = withLineage(POST_impl);
