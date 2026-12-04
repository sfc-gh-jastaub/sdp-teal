import { NextRequest, NextResponse } from "next/server";
import { CONFIG } from "@/lib/industry-config-data";

import { withLineage } from "@/lib/lineage";
// POST /api/targets/ai-suggest — AI suggests a next-year allocation for a cascade node.
// Amounts are derived from the IndustryConfig (next-year Group target × node share).
// Phase 4C may add customer-specific reasoning to REASONS (keyed by dimension member).
// In production: SNOWFLAKE.CORTEX.COMPLETE over the plan cube.
const F = CONFIG.financials;
const TARGET = CONFIG.scenarios.baseRevenue;
const NEXT_FY = `FY${CONFIG.fiscalYear.currentYear + 1}`;
const buTotal = Object.values(F.buRevenues).reduce((s, v) => s + v, 0) || 1;
const entShare = (e: string) => Object.entries(F.buRevenues).reduce((s, [bu, rev]) => s + rev * (F.buEntityShares[bu]?.[e] || 0), 0) / buTotal;

const REASONS: Record<string, string> = {};

function reasonFor(node: string, share: number): string {
  if (REASONS[node]) return REASONS[node];
  const qf = F.buGrowthDeltas[node]?.["reforecast-q3"] ?? 0;
  const trend = qf > 0.005 ? "running ahead of budget in the Q3 forecast" : qf < -0.005 ? "running behind budget in the Q3 forecast" : "tracking budget in the Q3 forecast";
  return `${node} is ${trend}. A ${(share * 100).toFixed(1)}% share of the ${NEXT_FY} Group target keeps the allocation in line with its current contribution and ML forecast.`;
}

async function POST_impl(req: NextRequest) {
  const { node } = await req.json();
  let share = 0;
  if (F.buRevenues[node] !== undefined) share = F.buRevenues[node] / buTotal;
  else if (CONFIG.dimensions.primary.values.includes(node)) share = entShare(node);
  else if (F.productShares[node] !== undefined) share = F.productShares[node];
  else if (F.regionShares[node] !== undefined) share = F.regionShares[node];
  else share = 0.1;
  const amount = Math.round(TARGET * share / 1e5) * 1e5;
  return NextResponse.json({
    suggested_amount: amount,
    suggested_alloc_pct: Math.round(share * 1000) / 10,
    reasoning: reasonFor(node, share),
  });
}

export const POST = withLineage(POST_impl);
