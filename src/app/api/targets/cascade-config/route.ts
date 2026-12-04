import { NextRequest, NextResponse } from "next/server";

import { withLineage } from "@/lib/lineage";
// POST /api/targets/cascade-config — persist cascade dimension order
async function POST_impl(req: NextRequest) {
  const { version_id, cascade_order } = await req.json();
  // In production: UPDATE FACT_TARGET_CASCADE metadata
  return NextResponse.json({ success: true, cascade_order });
}

export const POST = withLineage(POST_impl);
