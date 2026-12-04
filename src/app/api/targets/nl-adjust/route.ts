import { NextRequest, NextResponse } from "next/server";

import { withLineage } from "@/lib/lineage";
// POST /api/targets/nl-adjust — Natural language target adjustment
async function POST_impl(req: NextRequest) {
  const { instruction, current_cascade } = await req.json();

  if (!instruction || instruction.trim().length === 0) {
    return NextResponse.json({ error: "No instruction provided" }, { status: 400 });
  }

  const lower = instruction.toLowerCase();

  // Pattern matching for demo — in production calls SNOWFLAKE.CORTEX.COMPLETE
  // "Set X to Y% of Z" pattern
  const setPctMatch = lower.match(/set\s+(.+?)\s+to\s+([\d.]+)%/);
  if (setPctMatch) {
    const node = setPctMatch[1].trim();
    const pct = parseFloat(setPctMatch[2]);
    return NextResponse.json({
      patch: { node, field: "allocationPct", new_value: pct, rationale: `Setting ${node} allocation to ${pct}% as requested.` },
    });
  }

  // "Grow X by Y%" pattern
  const growMatch = lower.match(/grow\s+(.+?)\s+(?:by\s+)?([\d.]+)%/);
  if (growMatch) {
    const node = growMatch[1].trim();
    const growthPct = parseFloat(growMatch[2]);
    return NextResponse.json({
      patch: { node, field: "growthVsPY", new_value: growthPct, rationale: `Growing ${node} by ${growthPct}% vs prior year as requested.` },
    });
  }

  // "Increase X to USD Y" pattern
  const amountMatch = lower.match(/(?:set|increase|change)\s+(.+?)\s+to\s+(?:eur\s+)?([\d.]+)\s*(b|m|k)?/i);
  if (amountMatch) {
    const node = amountMatch[1].trim();
    let amount = parseFloat(amountMatch[2]);
    const unit = (amountMatch[3] || "").toLowerCase();
    if (unit === "b") amount *= 1_000_000_000;
    else if (unit === "m") amount *= 1_000_000;
    else if (unit === "k") amount *= 1_000;
    return NextResponse.json({
      patch: { node, field: "amount", new_value: amount, rationale: `Setting ${node} target to USD ${(amount / 1e9).toFixed(2)}B as requested.` },
    });
  }

  // "Balance evenly" pattern
  if (lower.includes("balance") && lower.includes("even")) {
    return NextResponse.json({
      patch: { node: "ALL", field: "balance_even", new_value: true, rationale: "Distributing target evenly across all nodes at this level." },
    });
  }

  return NextResponse.json({
    error: "I couldn't understand that. Try: 'Set [node] to [X]% of [parent]', 'Grow [node] by [X]%', or 'Balance evenly across all brands'.",
  });
}

export const POST = withLineage(POST_impl);
