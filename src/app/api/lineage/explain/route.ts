import { NextRequest, NextResponse } from "next/server";

import { withLineage } from "@/lib/lineage";
// POST /api/lineage/explain — Generate CFO-friendly explanation via Cortex AI
async function POST_impl(req: NextRequest) {
  const body = await req.json();
  const metric = body.metric;
  if (!metric) return NextResponse.json({ error: "metric required" }, { status: 400 });

  // In production: calls SNOWFLAKE.CORTEX.COMPLETE('llama3.1-70b', prompt)
  // Demo mode returns pre-built explanations
  const explanations: Record<string, string> = {
    "EBIT": "EBIT (Earnings Before Interest and Tax) represents the operating profit of the business after all cost of goods, operating expenses, and asset depreciation have been deducted from revenue. It is the primary measure of operational performance, excluding financing decisions and tax jurisdiction effects. For Prudential, EBIT is driven by business unit mix, volume and price versus the cost base.",
    "Net Revenue": "Net Revenue is what the company actually retains after customer discounts, rebates and other deductions. It's the true top-line that flows through to gross profit. A 1% improvement in net revenue flows almost entirely to EBITDA for Prudential when the cost base is fixed.",
    "Gross Revenue": "Gross Revenue represents total invoiced sales before any deductions. It is calculated as Units Sold × Average Unit Price (the P×Q driver model). This is the starting point of the income statement waterfall.",
    "Gross Profit": "Gross Profit is the margin remaining after deducting direct costs. For Prudential, gross margin is driven by price realisation, mix and the efficiency of the direct cost base.",
    "EBITDA": "EBITDA strips out non-cash charges (depreciation) from operating profit to show pure cash-generating performance. This is the metric that drives enterprise valuation multiples and covenant compliance.",
  };

  const explanation = explanations[metric] || `${metric} is a key financial metric in the P&L waterfall. In production, Cortex AI would generate a detailed explanation based on the formula registry, upstream dependencies, and current forecast context.`;
  return NextResponse.json({ metric, explanation });
}

export const POST = withLineage(POST_impl);
