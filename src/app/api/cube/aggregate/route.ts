import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
async function GET_impl(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const version = searchParams.get("version") || "actuals";
    const groupBy = searchParams.get("groupBy") || "entity";
    const metric = searchParams.get("metric") || "revenue";
    const entities = searchParams.get("entities")?.split(",").filter(Boolean) || [];
    const bus = searchParams.get("bus")?.split(",").filter(Boolean) || [];
    const categories = searchParams.get("categories")?.split(",").filter(Boolean) || [];
    const channels = searchParams.get("channels")?.split(",").filter(Boolean) || [];

    const validGroupBy = ["entity", "bu", "category", "channel"];
    if (!validGroupBy.includes(groupBy)) {
      return NextResponse.json(
        { status: "error", message: `Invalid groupBy: ${groupBy}. Must be one of: ${validGroupBy.join(", ")}` },
        { status: 400 }
      );
    }

    const where: string[] = [`version = '${version}'`, `account_code = '${metric}'`];
    if (entities.length > 0) where.push(`entity IN (${entities.map(e => `'${e}'`).join(",")})`);
    if (bus.length > 0) where.push(`bu IN (${bus.map(b => `'${b}'`).join(",")})`);
    if (categories.length > 0) where.push(`category IN (${categories.map(c => `'${c}'`).join(",")})`);
    if (channels.length > 0) where.push(`channel IN (${channels.map(c => `'${c}'`).join(",")})`);

    const sql = `
      SELECT ${groupBy} AS key, ${groupBy} AS label, period,
             SUM(amount) AS value
      FROM CUBE_FACT
      WHERE ${where.join(" AND ")}
      GROUP BY ${groupBy}, period
      ORDER BY ${groupBy}, period
    `;

    const rows = await executeQuery<any>(sql);

    // Pivot rows into AggregatedRow format: { key, label, values: { period: amount } }
    const grouped: Record<string, { key: string; label: string; values: Record<string, number> }> = {};
    for (const row of rows ?? []) {
      const k = row.KEY || row.key;
      if (!grouped[k]) grouped[k] = { key: k, label: row.LABEL || row.label || k, values: {} };
      grouped[k].values[row.PERIOD || row.period] = parseFloat(row.VALUE || row.value || 0);
    }

    return NextResponse.json({ status: "ok", data: Object.values(grouped) });
  } catch (err: any) {
    return NextResponse.json(
      { status: "error", message: err?.message || "Failed to aggregate CUBE_FACT" },
      { status: 500 }
    );
  }
}

export const GET = withLineage(GET_impl);
