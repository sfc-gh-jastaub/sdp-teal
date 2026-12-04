import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { scenario_id, assumptions, blend } = body;

    // Save scenario assumptions
    if (scenario_id && assumptions && Array.isArray(assumptions)) {
      const values = assumptions.map((a: any) =>
        `('${scenario_id}', '${a.assumption_name}', ${a.assumption_value}, ${a.assumption_unit ? `'${a.assumption_unit}'` : "NULL"}, ${a.dimension_filter ? `PARSE_JSON('${JSON.stringify(a.dimension_filter).replace(/'/g, "''")}')` : "NULL"})`
      ).join(",\n");

      await executeQuery(`
        MERGE INTO SCENARIO_DEF t
        USING (
          SELECT column1 AS scenario_id, column2 AS assumption_name,
                 column3 AS assumption_value, column4 AS assumption_unit, column5 AS dimension_filter
          FROM VALUES ${values}
        ) s ON t.scenario_id = s.scenario_id AND t.assumption_name = s.assumption_name
        WHEN MATCHED THEN UPDATE SET
          t.assumption_value = s.assumption_value,
          t.assumption_unit = s.assumption_unit,
          t.dimension_filter = s.dimension_filter,
          t.updated_at = CURRENT_TIMESTAMP()
        WHEN NOT MATCHED THEN INSERT
          (scenario_id, assumption_name, assumption_value, assumption_unit, dimension_filter)
        VALUES (s.scenario_id, s.assumption_name, s.assumption_value, s.assumption_unit, s.dimension_filter)
      `);
    }

    // Save blend weights
    if (blend && blend.blend_id && blend.weights && Array.isArray(blend.weights)) {
      const blendValues = blend.weights.map((w: any) =>
        `('${blend.blend_id}', '${blend.blend_name || "Untitled"}', '${w.scenario_id}', ${w.weight})`
      ).join(",\n");

      await executeQuery(`
        MERGE INTO SCENARIO_BLEND t
        USING (
          SELECT column1 AS blend_id, column2 AS blend_name, column3 AS scenario_id, column4 AS weight
          FROM VALUES ${blendValues}
        ) s ON t.blend_id = s.blend_id AND t.scenario_id = s.scenario_id
        WHEN MATCHED THEN UPDATE SET
          t.blend_name = s.blend_name, t.weight = s.weight
        WHEN NOT MATCHED THEN INSERT
          (blend_id, blend_name, scenario_id, weight)
        VALUES (s.blend_id, s.blend_name, s.scenario_id, s.weight)
      `);
    }

    return NextResponse.json({ status: "ok" });
  } catch (err: any) {
    return NextResponse.json(
      { status: "error", message: err?.message || "Failed to save scenario" },
      { status: 500 }
    );
  }
}

export const POST = withLineage(POST_impl);
