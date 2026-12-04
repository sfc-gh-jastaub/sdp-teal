import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function POST_impl(request: Request) {
  try {
    const body = await request.json();
    const version = body.version || "actuals";
    const entity = body.entity || "ALL";
    const bu = body.bu || "ALL";
    const period = body.period || "ALL";
    const triggeredBy = body.triggered_by || null;

    const sql = `CALL recalculate_cube('${version}', '${entity}', '${bu}', '${period}', ${triggeredBy ? `'${triggeredBy}'` : 'NULL'})`;

    const rows = await executeQuery<any>(sql);
    const result: any = rows?.[0];

    // Parse the VARIANT result from the stored procedure
    let parsed: any = result;
    if (result && typeof result === "object") {
      const key = Object.keys(result)[0];
      if (key) {
        try {
          parsed = typeof result[key] === "string" ? JSON.parse(result[key]) : result[key];
        } catch {
          parsed = result[key];
        }
      }
    }

    return ok(parsed);
  } catch (err: any) {
    return serverErr(err);
  }
}

export const POST = withLineage(POST_impl);
