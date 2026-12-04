import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { allocate, resolvePeriods, SpreadAxis, AllocationMethod, SpreadTarget } from "@/lib/breakback";

import { withLineage } from "@/lib/lineage";
// POST /api/plan/breakback — Preview allocation without writing
async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      new_total,
      version_id,
      account_code,
      dim_primary,
      dim_secondary,
      dim_tertiary,
      dim_quaternary,
      period,
      view_mode,
      spread_axis,
      allocation_method,
      plug_member_code,
    } = body as {
      new_total: number;
      version_id: number;
      account_code: string;
      dim_primary: string;
      dim_secondary: string;
      dim_tertiary: string;
      dim_quaternary: string;
      period: string;
      view_mode: string;
      spread_axis: SpreadAxis;
      allocation_method: AllocationMethod;
      plug_member_code?: string;
    };

    // Resolve spread targets based on axis
    let targets: SpreadTarget[] = [];

    switch (spread_axis) {
      case "account": {
        // Get leaf descendants of this parent account
        const descendants = await executeQuery<any>(`
          SELECT account_code, account_name
          FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT
          WHERE parent_account_code = '${account_code}' AND is_leaf = TRUE
          ORDER BY sort_order
        `);
        const periods = resolvePeriods(period, view_mode);
        for (const d of descendants) {
          for (const p of periods) {
            targets.push({
              key: d.ACCOUNT_CODE,
              label: d.ACCOUNT_NAME,
              account_code: d.ACCOUNT_CODE,
              dim_primary: dim_primary === "ALL" ? "ALL" : dim_primary,
              dim_secondary: dim_secondary === "ALL" ? "ALL" : dim_secondary,
              dim_tertiary: dim_tertiary === "ALL" ? "ALL" : dim_tertiary,
              dim_quaternary: dim_quaternary === "ALL" ? "ALL" : dim_quaternary,
              period: p,
              current_amount: 0,
            });
          }
        }
        break;
      }

      case "dim_primary": {
        const members = await executeQuery<any>(`
          SELECT member_code, member_name
          FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER
          WHERE dimension_name = 'dim_primary' AND is_active = TRUE AND breakback_enabled = TRUE
          ORDER BY sort_order
        `);
        const periods = resolvePeriods(period, view_mode);
        for (const m of members) {
          for (const p of periods) {
            targets.push({
              key: m.MEMBER_CODE,
              label: m.MEMBER_NAME,
              account_code,
              dim_primary: m.MEMBER_CODE,
              dim_secondary: dim_secondary === "ALL" ? "ALL" : dim_secondary,
              dim_tertiary: dim_tertiary === "ALL" ? "ALL" : dim_tertiary,
              dim_quaternary: dim_quaternary === "ALL" ? "ALL" : dim_quaternary,
              period: p,
              current_amount: 0,
            });
          }
        }
        break;
      }

      case "dim_secondary": {
        const members = await executeQuery<any>(`
          SELECT member_code, member_name
          FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER
          WHERE dimension_name = 'dim_secondary' AND is_active = TRUE AND breakback_enabled = TRUE
          ORDER BY sort_order
        `);
        const periods = resolvePeriods(period, view_mode);
        for (const m of members) {
          for (const p of periods) {
            targets.push({
              key: m.MEMBER_CODE,
              label: m.MEMBER_NAME,
              account_code,
              dim_primary: dim_primary === "ALL" ? "ALL" : dim_primary,
              dim_secondary: m.MEMBER_CODE,
              dim_tertiary: dim_tertiary === "ALL" ? "ALL" : dim_tertiary,
              dim_quaternary: dim_quaternary === "ALL" ? "ALL" : dim_quaternary,
              period: p,
              current_amount: 0,
            });
          }
        }
        break;
      }

      case "dim_tertiary": {
        const members = await executeQuery<any>(`
          SELECT member_code, member_name
          FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER
          WHERE dimension_name = 'dim_tertiary' AND is_active = TRUE AND breakback_enabled = TRUE
          ORDER BY sort_order
        `);
        const periods = resolvePeriods(period, view_mode);
        for (const m of members) {
          for (const p of periods) {
            targets.push({
              key: m.MEMBER_CODE,
              label: m.MEMBER_NAME,
              account_code,
              dim_primary: dim_primary === "ALL" ? "ALL" : dim_primary,
              dim_secondary: dim_secondary === "ALL" ? "ALL" : dim_secondary,
              dim_tertiary: m.MEMBER_CODE,
              dim_quaternary: dim_quaternary === "ALL" ? "ALL" : dim_quaternary,
              period: p,
              current_amount: 0,
            });
          }
        }
        break;
      }

      case "dim_quaternary": {
        const members = await executeQuery<any>(`
          SELECT member_code, member_name
          FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER
          WHERE dimension_name = 'dim_quaternary' AND is_active = TRUE AND breakback_enabled = TRUE
          ORDER BY sort_order
        `);
        const periods = resolvePeriods(period, view_mode);
        for (const m of members) {
          for (const p of periods) {
            targets.push({
              key: m.MEMBER_CODE,
              label: m.MEMBER_NAME,
              account_code,
              dim_primary: dim_primary === "ALL" ? "ALL" : dim_primary,
              dim_secondary: dim_secondary === "ALL" ? "ALL" : dim_secondary,
              dim_tertiary: dim_tertiary === "ALL" ? "ALL" : dim_tertiary,
              dim_quaternary: m.MEMBER_CODE,
              period: p,
              current_amount: 0,
            });
          }
        }
        break;
      }

      case "period": {
        const periods = resolvePeriods(period, view_mode);
        const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        for (const p of periods) {
          const mi = parseInt(p.slice(5, 7)) - 1;
          targets.push({
            key: p,
            label: `${monthNames[mi]} ${p.slice(0, 4)}`,
            account_code,
            dim_primary: dim_primary === "ALL" ? "ALL" : dim_primary,
            dim_secondary: dim_secondary === "ALL" ? "ALL" : dim_secondary,
            dim_tertiary: dim_tertiary === "ALL" ? "ALL" : dim_tertiary,
            dim_quaternary: dim_quaternary === "ALL" ? "ALL" : dim_quaternary,
            period: p,
            current_amount: 0,
          });
        }
        break;
      }
    }

    // Fetch current values for all targets
    if (targets.length > 0) {
      // Build WHERE clause for each unique combo
      const combos = targets.map((t) =>
        `(account_code='${t.account_code}' AND dim_primary='${t.dim_primary}' AND dim_secondary='${t.dim_secondary}' AND dim_tertiary='${t.dim_tertiary}' AND dim_quaternary='${t.dim_quaternary}' AND period='${t.period}')`
      );
      // Group by key to sum across any remaining aggregated dims
      const currentRows = await executeQuery<any>(`
        SELECT account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, period, SUM(amount) as total
        FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY
        WHERE version_id = ${version_id}
          AND (${combos.join(" OR ")})
        GROUP BY account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, period
      `);

      for (const t of targets) {
        const match = currentRows.find((r: any) =>
          r.ACCOUNT_CODE === t.account_code &&
          r.DIM_PRIMARY === t.dim_primary &&
          r.DIM_SECONDARY === t.dim_secondary &&
          r.DIM_TERTIARY === t.dim_tertiary &&
          r.DIM_QUATERNARY === t.dim_quaternary &&
          r.PERIOD === t.period
        );
        t.current_amount = match?.TOTAL ?? 0;
      }
    }

    // If period axis with multiple months, aggregate targets by key for allocation
    // (allocation works on unique keys; for period, each month IS the key)
    const originalTotal = targets.reduce((s, t) => s + t.current_amount, 0);

    // Apply allocation
    const allocations = allocate(
      allocation_method,
      new_total,
      targets,
      undefined, // actuals for proportional_actuals would need separate query
      plug_member_code
    );

    return NextResponse.json({
      status: "ok",
      data: {
        parent_label: `${account_code} — ${spread_axis}`,
        original_total: originalTotal,
        new_total,
        delta: new_total - originalTotal,
        spread_axis,
        allocation_method,
        allocations,
      },
    });
  } catch (err: any) {
    console.error("[breakback preview]", err.message);
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const POST = withLineage(POST_impl);
