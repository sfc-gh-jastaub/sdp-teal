import { generateMockFilterOptions } from "@/lib/report-mock";
import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery(`
      SELECT 'version' AS dim_type, version_id::VARCHAR AS code, version_name AS label, version_type AS meta
      FROM SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION WHERE is_locked = FALSE
      UNION ALL
      SELECT 'version', version_id::VARCHAR, version_name, version_type
      FROM SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION WHERE is_locked = TRUE
      UNION ALL
      SELECT 'dim_primary', member_name, member_name, level_number::VARCHAR
      FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER WHERE dimension_name='dim_primary' AND is_active=TRUE
      UNION ALL
      SELECT 'dim_secondary', member_name, member_name, level_number::VARCHAR
      FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER WHERE dimension_name='dim_secondary' AND is_active=TRUE
      UNION ALL
      SELECT 'dim_tertiary', member_name, member_name, level_number::VARCHAR
      FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER WHERE dimension_name='dim_tertiary' AND is_active=TRUE
        AND member_name IN (SELECT DISTINCT dim_tertiary FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY WHERE dim_tertiary != 'ALL')
      UNION ALL
      SELECT 'dim_quaternary', member_name, member_name, level_number::VARCHAR
      FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER WHERE dimension_name='dim_quaternary' AND is_active=TRUE
        AND member_name IN (SELECT DISTINCT dim_quaternary FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY WHERE dim_quaternary != 'ALL')
      UNION ALL
      SELECT DISTINCT 'period', period,
        CASE
          WHEN LENGTH(period) = 7 THEN TO_CHAR(TO_DATE(period || '-01','YYYY-MM-DD'),'Mon YYYY')
          WHEN LENGTH(period) = 6 THEN TO_CHAR(TO_DATE(period || '01','YYYYMMDD'),'Mon YYYY')
          ELSE period
        END,
        NULL
      FROM SDP_INSUREME.PUBLIC.DIM_TIME
      ORDER BY 1, 3
    `);

    const data = rows.map((r: any) => ({
      dimType: r.DIM_TYPE,
      code: r.CODE,
      label: r.LABEL,
      meta: r.META,
    }));

    if (data.length === 0) {
      console.log("[REPORT:filter-options] Snowflake returned empty — using mock filter options");
      return NextResponse.json({ status: "ok", data: generateMockFilterOptions(), _fallback: true });
    }

    return NextResponse.json({ status: "ok", data });
  } catch (err: any) {
    console.error("[REPORT:filter-options] Snowflake error, using mock:", err?.message);
    return NextResponse.json({ status: "ok", data: generateMockFilterOptions(), _fallback: true });
  }
}

export const GET = withLineage(GET_impl);
