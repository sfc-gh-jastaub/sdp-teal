import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { generateEntryId } from "@/lib/spread-back";

import { withLineage } from "@/lib/lineage";
// POST /api/plan/breakback/commit — Write breakback allocations as leaf entries
async function POST_impl(req: NextRequest) {
  try {
    const { version_id, module, allocations } = await req.json() as {
      version_id: number;
      module?: string;
      allocations: Array<{
        account_code: string;
        dim_primary: string;
        dim_secondary: string;
        dim_tertiary: string;
        dim_quaternary: string;
        period: string;
        new_value: number;
      }>;
    };

    const planModule = module || "revenue";

    if (!allocations || allocations.length === 0) {
      return NextResponse.json({ status: "error", message: "No allocations" }, { status: 400 });
    }

    const valuesList = allocations.map((a) => {
      const entryId = generateEntryId(version_id, planModule, a.account_code, a.dim_primary, a.dim_secondary, a.dim_tertiary + (a.dim_quaternary && a.dim_quaternary !== "ALL" ? "-" + a.dim_quaternary : ""), a.period);
      return `('${entryId}', ${version_id}, '${planModule}', '${a.account_code}', '${a.dim_primary}', '${a.dim_secondary}', '${a.dim_tertiary}', '${a.dim_quaternary}', '${a.period}', ${a.new_value}, 'BREAKBACK')`;
    }).join(",\n      ");

    const sql = `
      MERGE INTO SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY t
      USING (
        SELECT column1 AS entry_id, column2 AS version_id, column3 AS module, column4 AS account_code,
               column5 AS dim_primary, column6 AS dim_secondary,
               column7 AS dim_tertiary, column8 AS dim_quaternary, column9 AS period, column10 AS amount,
               column11 AS input_method
        FROM VALUES
          ${valuesList}
      ) s
      ON t.entry_id = s.entry_id
      WHEN MATCHED THEN UPDATE SET
        amount = s.amount, input_method = s.input_method, updated_at = CURRENT_TIMESTAMP()
      WHEN NOT MATCHED THEN INSERT
        (entry_id, version_id, module, account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, period, amount, input_method, created_by, updated_at)
      VALUES
        (s.entry_id, s.version_id, s.module, s.account_code, s.dim_primary, s.dim_secondary, s.dim_tertiary, s.dim_quaternary, s.period, s.amount, s.input_method, CURRENT_USER(), CURRENT_TIMESTAMP())
    `;

    await executeQuery(sql);

    return NextResponse.json({
      status: "ok",
      data: { committed: allocations.length, version_id },
    });
  } catch (err: any) {
    console.error("[breakback commit]", err.message);
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const POST = withLineage(POST_impl);
