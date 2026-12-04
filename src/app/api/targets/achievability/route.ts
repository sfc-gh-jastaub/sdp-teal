import { NextRequest, NextResponse } from "next/server";
import { CONFIG } from "@/lib/industry-config-data";

import { withLineage } from "@/lib/lineage";
// GET /api/targets/achievability?level=X&node=Y&amount=Z
// Score derived from the IndustryConfig: requested amount vs the node's Q3-forecast run-rate.
// Phase 4C may add customer-specific reasoning to REASONS. In production: SNOWFLAKE.CORTEX.COMPLETE.
const F = CONFIG.financials;
const qf = F.versionMultipliers["reforecast-q3"] ?? 1;
const buTotal = Object.values(F.buRevenues).reduce((s, v) => s + v, 0) || 1;

const REASONS: Record<string, string> = {};

function runRate(node: string): number {
  if (node === "Group Total") return buTotal * qf;
  if (F.buRevenues[node] !== undefined) return F.buRevenues[node] * (qf + (F.buGrowthDeltas[node]?.["reforecast-q3"] || 0));
  if (CONFIG.dimensions.primary.values.includes(node))
    return Object.entries(F.buRevenues).reduce((s, [bu, rev]) => s + rev * (F.buEntityShares[bu]?.[node] || 0), 0) * qf;
  if (F.productShares[node] !== undefined) return buTotal * F.productShares[node] * qf;
  if (F.regionShares[node] !== undefined) return buTotal * F.regionShares[node] * qf;
  return 0;
}

async function GET_impl(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const node = searchParams.get("node") || "Group Total";
  const amount = parseFloat(searchParams.get("amount") || String(CONFIG.scenarios.baseRevenue));
  const base = runRate(node);
  const growth = base > 0 ? amount / base - 1 : 0.03;
  // ≤3% growth on run-rate → HIGH, ≤7% → MEDIUM, above → LOW
  const score = Math.max(35, Math.min(95, Math.round(92 - Math.max(0, growth - 0.01) * 450)));
  const label = score >= 80 ? "HIGH" : score >= 60 ? "MEDIUM" : "LOW";
  const cur = CONFIG.currency.code;
  const reasoning = REASONS[node] ||
    `A target of ${cur} ${(amount / 1e6).toFixed(1)}M for ${node} implies ${(growth * 100).toFixed(1)}% growth on the Q3-forecast run-rate (${cur} ${(base / 1e6).toFixed(1)}M). ` +
    (label === "HIGH" ? "This is within historical growth and supported by the ML forecast." : label === "MEDIUM" ? "This needs price or mix actions beyond the ML volume forecast." : "This is well above trend and needs named initiatives to close the gap.");
  return NextResponse.json({ score, label, reasoning });
}

export const GET = withLineage(GET_impl);
