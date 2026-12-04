import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { generateEntryId } from "@/lib/spread-back";

import { withLineage } from "@/lib/lineage";
// POST /api/cube/write — Write cell values with full 4-dimensional breakback
async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { type, version_id, module, account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary = "ALL", period } = body;

    let affected = 0;

    if (type === "direct") {
      const { amount } = body;
      const entryId = generateEntryId(version_id, module, account_code, dim_primary, dim_secondary, dim_tertiary + (dim_quaternary !== "ALL" ? "-" + dim_quaternary : ""), period);
      await executeQuery(`
        MERGE INTO SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY t
        USING (SELECT '${entryId}' AS entry_id) s ON t.entry_id = s.entry_id
        WHEN MATCHED THEN UPDATE SET amount = ${amount}, input_method = 'MANUAL', updated_at = CURRENT_TIMESTAMP()
        WHEN NOT MATCHED THEN INSERT (entry_id, version_id, module, account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, period, amount, input_method, created_by, updated_at)
        VALUES ('${entryId}', ${version_id}, '${module}', '${account_code}', '${dim_primary}', '${dim_secondary}', '${dim_tertiary}', '${dim_quaternary}', '${period}', ${amount}, 'MANUAL', CURRENT_USER(), CURRENT_TIMESTAMP())
      `);
      affected = 1;

    } else if (type === "breakback") {
      // Breakback: distribute across ALL aggregated dimensions (cross-product)
      // If dim_primary=ALL, dim_tertiary=ALL, dim_quaternary=ALL → 5×4×4=80 base cells
      const { new_total, method = "proportional_plan" } = body;

      // Resolve base members for each aggregated dimension
      const primaryMembers = dim_primary === "ALL"
        ? (await executeQuery<any>(`SELECT member_code FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER WHERE dimension_name='dim_primary' AND is_active=TRUE AND breakback_enabled=TRUE ORDER BY sort_order`)).map((r: any) => r.MEMBER_CODE)
        : [dim_primary];

      const secondaryMembers = dim_secondary === "ALL"
        ? (await executeQuery<any>(`SELECT member_code FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER WHERE dimension_name='dim_secondary' AND is_active=TRUE AND breakback_enabled=TRUE ORDER BY sort_order`)).map((r: any) => r.MEMBER_CODE)
        : [dim_secondary];

      const tertiaryMembers = dim_tertiary === "ALL"
        ? (await executeQuery<any>(`SELECT member_code FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER WHERE dimension_name='dim_tertiary' AND is_active=TRUE AND breakback_enabled=TRUE ORDER BY sort_order`)).map((r: any) => r.MEMBER_CODE)
        : [dim_tertiary];

      const quaternaryMembers = dim_quaternary === "ALL"
        ? (await executeQuery<any>(`SELECT member_code FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER WHERE dimension_name='dim_quaternary' AND is_active=TRUE AND breakback_enabled=TRUE ORDER BY sort_order`)).map((r: any) => r.MEMBER_CODE)
        : [dim_quaternary];

      // Build full cross-product of ALL base cells
      type BaseCell = { dp: string; ds: string; dt: string; dq: string; current: number };
      const baseCells: BaseCell[] = [];
      for (const dp of primaryMembers) {
        for (const ds of secondaryMembers) {
          for (const dt of tertiaryMembers) {
            for (const dq of quaternaryMembers) {
              baseCells.push({ dp, ds, dt, dq, current: 0 });
            }
          }
        }
      }

      // Fetch current values for all base cells
      const currentRows = await executeQuery<any>(`
        SELECT dim_primary, dim_secondary, dim_tertiary, dim_quaternary, SUM(amount) AS amount
        FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY
        WHERE version_id = ${version_id} AND module = '${module}' AND account_code = '${account_code}'
          AND period = '${period}'
          AND dim_primary IN (${primaryMembers.map((c: string) => `'${c}'`).join(",")})
          AND dim_secondary IN (${secondaryMembers.map((c: string) => `'${c}'`).join(",")})
          AND dim_tertiary IN (${tertiaryMembers.map((c: string) => `'${c}'`).join(",")})
          AND dim_quaternary IN (${quaternaryMembers.map((c: string) => `'${c}'`).join(",")})
        GROUP BY dim_primary, dim_secondary, dim_tertiary, dim_quaternary
      `);

      for (const r of currentRows) {
        const cell = baseCells.find(c => c.dp === r.DIM_PRIMARY && c.ds === r.DIM_SECONDARY && c.dt === r.DIM_TERTIARY && c.dq === (r.DIM_QUATERNARY || "ALL"));
        if (cell) cell.current = r.AMOUNT || 0;
      }

      const currentTotal = baseCells.reduce((s, c) => s + c.current, 0);

      // Allocate proportionally across ALL base cells
      const allocatedCells = baseCells.map(cell => {
        let newVal: number;
        if (method === "equal") {
          newVal = new_total / baseCells.length;
        } else if (method === "spread_delta") {
          const delta = new_total - currentTotal;
          const weight = currentTotal > 0 ? cell.current / currentTotal : 1 / baseCells.length;
          newVal = cell.current + delta * weight;
        } else {
          const weight = currentTotal > 0 ? cell.current / currentTotal : 1 / baseCells.length;
          newVal = new_total * weight;
        }
        return { ...cell, amount: Math.round(newVal * 100) / 100 };
      });

      // Write all base cells in one MERGE (batch in chunks of 500 for large cross-products)
      const batchSize = 500;
      for (let i = 0; i < allocatedCells.length; i += batchSize) {
        const batch = allocatedCells.slice(i, i + batchSize);
        const valuesList = batch.map(c => {
          const eid = generateEntryId(version_id, module, account_code, c.dp, c.ds, c.dt + "-" + c.dq, period);
          return `('${eid}', ${version_id}, '${module}', '${account_code}', '${c.dp}', '${c.ds}', '${c.dt}', '${c.dq}', '${period}', ${c.amount}, 'BREAKBACK')`;
        }).join(",\n          ");

        await executeQuery(`
          MERGE INTO SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY t
          USING (
            SELECT column1 AS entry_id, column2 AS version_id, column3 AS module, column4 AS account_code,
                   column5 AS dim_primary, column6 AS dim_secondary, column7 AS dim_tertiary,
                   column8 AS dim_quaternary, column9 AS period, column10 AS amount, column11 AS input_method
            FROM VALUES ${valuesList}
          ) s ON t.entry_id = s.entry_id
          WHEN MATCHED THEN UPDATE SET amount = s.amount, input_method = s.input_method, updated_at = CURRENT_TIMESTAMP()
          WHEN NOT MATCHED THEN INSERT (entry_id, version_id, module, account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, period, amount, input_method, created_by, updated_at)
          VALUES (s.entry_id, s.version_id, s.module, s.account_code, s.dim_primary, s.dim_secondary, s.dim_tertiary, s.dim_quaternary, s.period, s.amount, s.input_method, CURRENT_USER(), CURRENT_TIMESTAMP())
        `);
      }
      affected = allocatedCells.length;
    }

    // Re-fetch aggregates for the response
    const aggRows = await executeQuery<any>(`
      SELECT dim_secondary, period, SUM(amount) AS amount
      FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY
      WHERE version_id = ${version_id} AND module = '${module}' AND account_code = '${account_code}'
        ${dim_primary !== "ALL" ? `AND dim_primary = '${dim_primary}'` : ""}
        ${dim_secondary !== "ALL" ? `AND dim_secondary = '${dim_secondary}'` : ""}
        ${dim_tertiary !== "ALL" ? `AND dim_tertiary = '${dim_tertiary}'` : ""}
        ${dim_quaternary !== "ALL" ? `AND dim_quaternary = '${dim_quaternary}'` : ""}
      GROUP BY dim_secondary, period
    `);

    const new_aggregates: Record<string, number> = {};
    const new_total_map: Record<string, number> = {};
    for (const r of aggRows) {
      const p = r.PERIOD;
      if (r.DIM_SECONDARY === dim_secondary || dim_secondary === "ALL") {
        new_aggregates[p] = (new_aggregates[p] || 0) + (r.AMOUNT || 0);
      }
      new_total_map[p] = (new_total_map[p] || 0) + (r.AMOUNT || 0);
    }

    return NextResponse.json({ status: "ok", affected, new_aggregates, new_total: new_total_map });
  } catch (err: any) {
    console.error("[cube/write]", err.message);
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const POST = withLineage(POST_impl);
