import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
// One-line rationale per chart suggestion via Cortex. The pane shows its own deterministic
// reason until this returns, so any failure simply returns no reasons.
type Item = { id: string; chart: string; suggestion: string; series: string[]; periods: number; fallback: string };

async function POST_impl(req: NextRequest) {
  try {
    const { page, items } = (await req.json()) as { page: string; items: Item[] };
    if (!Array.isArray(items) || !items.length) return NextResponse.json({ reasons: {} });
    const list = items.slice(0, 24).map(i => ({ id: String(i.id).slice(0, 120), chart: String(i.chart).slice(0, 80), suggestion: String(i.suggestion).slice(0, 80), series: (i.series || []).slice(0, 8).map(s => String(s).slice(0, 40)), periods: Number(i.periods) || 0 }));
    const prompt = `You are a finance data-visualisation advisor for a CFO planning app (page: ${String(page).slice(0, 40)}).
For each suggestion below, write ONE sentence (max 22 words) explaining why that chart helps a finance user read this data. Be concrete, mention the series where useful. No marketing language.
Return ONLY JSON: {"<id>": "<sentence>", ...}

${JSON.stringify(list)}`;
    const rows = await executeQuery<any>(`SELECT SNOWFLAKE.CORTEX.COMPLETE('mistral-large2', ?) AS ANSWER`, [prompt]);
    const raw: string = rows?.[0]?.ANSWER || "";
    const m = raw.match(/\{[\s\S]*\}/);
    const parsed = m ? JSON.parse(m[0]) : {};
    const ids = new Set(list.map(i => i.id));
    const reasons = Object.fromEntries(Object.entries(parsed).filter(([k, v]) => ids.has(k) && typeof v === "string").map(([k, v]) => [k, (v as string).slice(0, 220)]));
    return NextResponse.json({ reasons });
  } catch {
    return NextResponse.json({ reasons: {} });
  }
}

export const POST = withLineage(POST_impl);
