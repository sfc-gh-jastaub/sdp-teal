import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { safePeriod, BUDGET_VERSION_ID } from "@/lib/version-time";

import { withLineage } from "@/lib/lineage";
// GET /api/versions — List all plan versions
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(
      `SELECT version_id, version_name, version_type, is_locked, switchover_period, is_current, created_by, created_at
       FROM SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION ORDER BY version_id`
    );
    const TYPE_MAP: Record<string, string> = { ACTUAL: "ACTUALS", REFORECAST: "FORECAST" };
    const versions = rows.map(r => ({
      id: r.VERSION_ID,
      label: r.VERSION_NAME,
      type: TYPE_MAP[r.VERSION_TYPE] || r.VERSION_TYPE,
      locked: r.IS_LOCKED,
      switchoverPeriod: r.SWITCHOVER_PERIOD || null,
      isCurrent: r.IS_CURRENT || false,
      createdBy: r.CREATED_BY,
      createdAt: r.CREATED_AT,
    }));
    return NextResponse.json({ status: "ok", versions });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

// POST /api/versions — Create new version (copy from baseline)
async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, switchoverPeriod, copyFromVersionId } = body;

    if (!name || !safePeriod(switchoverPeriod) || (copyFromVersionId != null && !Number.isInteger(Number(copyFromVersionId)))) {
      return NextResponse.json({ status: "error", message: "name and switchoverPeriod required" }, { status: 400 });
    }

    // Get next version_id
    const maxRows = await executeQuery<any>(`SELECT MAX(version_id) AS max_id FROM SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION`);
    const nextId = (maxRows[0]?.MAX_ID || 0) + 1;

    // Insert the new version
    await executeQuery<any>(
      `INSERT INTO SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION (version_id, version_name, version_type, is_locked, switchover_period, created_by, created_at)
       VALUES (${nextId}, '${name.replace(/'/g, "''")}', 'FORECAST', FALSE, '${switchoverPeriod}', 'USER', CURRENT_TIMESTAMP())`
    );

    // Copy plan entries from source version (periods >= switchover only)
    if (copyFromVersionId) {
      await executeQuery<any>(
        `INSERT INTO SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY (entry_id, version_id, module, account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, period, amount, input_method, created_by, updated_at)
         SELECT UUID_STRING(), ${nextId}, module, account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, period, amount, 'COPY', 'USER', CURRENT_TIMESTAMP()
         FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY
         WHERE version_id = ${copyFromVersionId} AND period >= '${switchoverPeriod}'`
      );
    }

    return NextResponse.json({ status: "ok", versionId: nextId });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

// PATCH /api/versions — Update switchover or lock status
// When the switchover moves, trims closed months and seeds new open months from Budget
async function PATCH_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { versionId, switchoverPeriod, locked, isCurrent } = body;

    const vid = Number(versionId);
    if (!Number.isInteger(vid) || vid <= 0) {
      return NextResponse.json({ status: "error", message: "versionId required" }, { status: 400 });
    }
    if (switchoverPeriod !== undefined && !safePeriod(switchoverPeriod)) {
      return NextResponse.json({ status: "error", message: "switchoverPeriod must be YYYY-MM" }, { status: 400 });
    }

    // If setting as current, clear current flag from all others first
    if (isCurrent === true) {
      await executeQuery<any>(`UPDATE SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION SET is_current = FALSE WHERE is_current = TRUE`);
    }

    const sets: string[] = [];
    if (switchoverPeriod !== undefined) sets.push(`switchover_period = '${switchoverPeriod}'`);
    if (locked !== undefined) sets.push(`is_locked = ${locked === true}`);
    if (isCurrent !== undefined) sets.push(`is_current = ${isCurrent === true}`);

    if (sets.length === 0) {
      return NextResponse.json({ status: "error", message: "No fields to update" }, { status: 400 });
    }

    await executeQuery<any>(
      `UPDATE SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION SET ${sets.join(", ")} WHERE version_id = ${vid}`
    );

    // When the switchover moves on a FORECAST version: months before it are now
    // closed (served from Actuals by V_PLAN_COMPOSED) and are trimmed; open months
    // the forecast does not hold yet are seeded from Budget. Other months keep
    // their forecast values.
    if (switchoverPeriod !== undefined) {
      const vRows = await executeQuery<any>(
        `SELECT version_type FROM SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION WHERE version_id = ${vid}`
      );
      if (vRows[0]?.VERSION_TYPE === "FORECAST") {
        await executeQuery<any>(
          `DELETE FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY WHERE version_id = ${vid} AND period < '${switchoverPeriod}'`
        );
        await executeQuery<any>(
          `INSERT INTO SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY (entry_id, version_id, module, account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, period, amount, input_method, created_by, updated_at)
           SELECT UUID_STRING(), ${vid}, b.module, b.account_code, b.dim_primary, b.dim_secondary, b.dim_tertiary, b.dim_quaternary, b.period, b.amount, 'COPY', 'SYSTEM', CURRENT_TIMESTAMP()
           FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY b
           WHERE b.version_id = ${BUDGET_VERSION_ID} AND b.period >= '${switchoverPeriod}'
             AND b.period NOT IN (SELECT DISTINCT period FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY WHERE version_id = ${vid})`
        );
      }
    }

    return NextResponse.json({ status: "ok" });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
export const PATCH = withLineage(PATCH_impl);
