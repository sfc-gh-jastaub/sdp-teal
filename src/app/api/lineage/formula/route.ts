import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(`
      SELECT calc_id, account_code, expression, depends_on, rationale
      FROM SDP_INSUREME.PUBLIC.DIM_CALC_DEFINITION
      WHERE is_active = TRUE
      ORDER BY account_code
    `);
    const formulas = (rows || []).map((r: any) => ({
      calcId: r.CALC_ID,
      accountCode: r.ACCOUNT_CODE,
      expression: r.EXPRESSION,
      dependsOn: r.DEPENDS_ON,
      rationale: r.RATIONALE,
    }));
    return ok(formulas);
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
