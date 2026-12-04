import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const version = searchParams.get("version") || "actuals";
    const entities = searchParams.get("entities")?.split(",").filter(Boolean) || [];
    const bus = searchParams.get("bus")?.split(",").filter(Boolean) || [];
    const categories = searchParams.get("categories")?.split(",").filter(Boolean) || [];
    const channels = searchParams.get("channels")?.split(",").filter(Boolean) || [];

    const where: string[] = [`version = '${version}'`];
    if (entities.length > 0) where.push(`entity IN (${entities.map(e => `'${e}'`).join(",")})`);
    if (bus.length > 0) where.push(`bu IN (${bus.map(b => `'${b}'`).join(",")})`);
    if (categories.length > 0) where.push(`category IN (${categories.map(c => `'${c}'`).join(",")})`);
    if (channels.length > 0) where.push(`channel IN (${channels.map(c => `'${c}'`).join(",")})`);

    const sql = `
      SELECT fact_id, entity, bu, category, channel, period, version,
             account_code, amount, currency, source, is_calculated
      FROM CUBE_FACT
      WHERE ${where.join(" AND ")}
      ORDER BY entity, bu, category, channel, period
      LIMIT 50000
    `;

    const rows = await executeQuery<any[]>(sql);
    return ok(rows);
  } catch (err: any) {
    return serverErr(err);
  }
}

export const GET = withLineage(GET_impl);
