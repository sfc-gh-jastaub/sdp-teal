import { NextRequest, NextResponse } from "next/server";

import { withLineage } from "@/lib/lineage";
// POST /api/audit/summary — Generate AI narrative from audit data via Cortex
async function POST_impl(req: NextRequest) {
  // In production: calls SNOWFLAKE.CORTEX.COMPLETE to summarize FACT_PLAN_ENTRY_HISTORY
  const summary = {
    generated_at: new Date().toISOString(),
    bullets: [
      "Revenue forecast for Health & Protection Aug'26 increased 4.4% (USD 270M → 282M) over 3 revisions by 2 users.",
      "AI-driven overrides account for 58% of value changes, indicating strong ML adoption in this planning cycle.",
      "Cost signal (US 10Y Treasury Yield +8.2% vs budget) was accepted, adding USD 346K to unit cost projections.",
      "Board-approved CapEx increase of USD 4M for Poland expansion was the largest single manual override.",
      "No unauthorized changes detected — all overrides have documented change reasons and proper role attribution."
    ],
    risk_flags: [],
    compliance_status: "GREEN"
  };
  return NextResponse.json(summary);
}

export const POST = withLineage(POST_impl);
