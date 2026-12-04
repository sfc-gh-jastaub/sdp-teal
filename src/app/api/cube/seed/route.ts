import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { generatePeriods, generateRevenueCube_local } from "@/lib/data-cube";
import { IS_ACCOUNTS, BS_ACCOUNTS, CF_ACCOUNTS } from "@/lib/statement-cube";
import crypto from "crypto";

import { withLineage } from "@/lib/lineage";
function makeFactId(entity: string, bu: string, category: string, channel: string, period: string, version: string, accountCode: string): string {
  const key = `${entity}|${bu}|${category}|${channel}|${period}|${version}|${accountCode}`;
  return crypto.createHash("sha256").update(key).digest("hex").slice(0, 32);
}

async function POST_impl(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const version = body.version || "actuals";
    const batchSize = 500;

    // ── 1. Generate the v2.0 cube data (client-side logic, preserved as seed) ──
    const periods = generatePeriods();
    const cube = generateRevenueCube_local(periods);

    // ── 2. Seed CUBE_FACT ──────────────────────────────────────────────────────
    // Transform each CubeCell into CUBE_FACT rows (one per metric per cell)
    const metrics = ["cases", "nrp", "revenue", "cogs", "grossProfit", "opex", "headcount"] as const;
    let cellsSeeded = 0;

    // v3.0: Sparse storage — skip zero-valued cells
    const nonZeroCube = cube.filter(cell =>
      cell.revenue !== 0 || cell.cogs !== 0 || cell.grossProfit !== 0
    );

    for (let i = 0; i < nonZeroCube.length; i += batchSize) {
      const batch = nonZeroCube.slice(i, i + batchSize);
      const valueRows: string[] = [];

      for (const cell of batch) {
        for (const metric of metrics) {
          const amount = cell[metric];
          if (amount === 0) continue; // Sparse: skip zero cells
          const factId = makeFactId(cell.entity, cell.bu, cell.category, cell.channel, cell.period, version, metric);
          valueRows.push(
            `('${factId}', '${cell.entity}', '${cell.bu}', '${cell.category}', '${cell.channel}', '${cell.period}', '${version}', '${metric}', ${amount}, 'USD', 'SEED', FALSE)`
          );
        }
      }

      if (valueRows.length > 0) {
        await executeQuery(`
          INSERT INTO CUBE_FACT (fact_id, entity, bu, category, channel, period, version, account_code, amount, currency, source, is_calculated)
          SELECT column1, column2, column3, column4, column5, column6, column7, column8, column9, column10, column11, column12
          FROM VALUES ${valueRows.join(",\n")}
        `);
        cellsSeeded += valueRows.length;
      }
    }

    // ── 3. Seed FORMULA_DEF from IS/BS/CF account definitions ──────────────────
    const allAccounts = [...IS_ACCOUNTS, ...BS_ACCOUNTS, ...CF_ACCOUNTS];
    const formulaRows: string[] = [];
    let formulasSeeded = 0;

    for (const acct of allAccounts) {
      const formulaId = `seed-${acct.id}`;
      const calcType = acct.isGroup ? "AGG" : (acct.source === "calc" ? "FORMULA" : "INPUT");
      const expression = acct.formula ? acct.formula.replace(/'/g, "''") : "";
      const deps = acct.children ? JSON.stringify(acct.children).replace(/'/g, "''") : "[]";

      formulaRows.push(
        `('${formulaId}', '${acct.id}', '${calcType}', ${expression ? `'${expression}'` : "NULL"}, NULL, NULL, 0, 'MANUAL', NULL, TRUE, PARSE_JSON('${deps}'), NULL)`
      );
    }

    if (formulaRows.length > 0) {
      for (let i = 0; i < formulaRows.length; i += batchSize) {
        const batch = formulaRows.slice(i, i + batchSize);
        await executeQuery(`
          INSERT INTO FORMULA_DEF (formula_id, account_code, calc_type, expression, time_operator, alloc_basis, sort_priority, formula_source, ai_confidence, is_active, dependencies, tier)
          SELECT column1, column2, column3, column4, column5, column6, column7, column8, column9, column10, column11, column12
          FROM VALUES ${batch.join(",\n")}
        `);
        formulasSeeded += batch.length;
      }
    }

    // ── 4. Seed SCENARIO_DEF from version multipliers ──────────────────────────
    const versionMults: Record<string, number> = {
      "actuals": 1.000,
      "aop-fy26": 1.076,
      "reforecast-q3": 1.038,
      "prior-year": 0.965,
      "actuals-fy26": 1.052,
      "downside-scenario": 1.012,
    };

    const scenarioRows: string[] = [];
    for (const [scenarioId, mult] of Object.entries(versionMults)) {
      scenarioRows.push(
        `('${scenarioId}', 'revenue_multiplier', ${mult}, 'ratio', NULL)`
      );
    }

    if (scenarioRows.length > 0) {
      await executeQuery(`
        INSERT INTO SCENARIO_DEF (scenario_id, assumption_name, assumption_value, assumption_unit, dimension_filter)
        SELECT column1, column2, column3, column4, column5
        FROM VALUES ${scenarioRows.join(",\n")}
      `);
    }

    return NextResponse.json({
      status: "ok",
      data: {
        cells_seeded: cellsSeeded,
        formulas_seeded: formulasSeeded,
        scenarios_seeded: scenarioRows.length,
        periods_count: periods.length,
        cube_cells: cube.length,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { status: "error", message: err?.message || "Failed to seed CUBE_FACT" },
      { status: 500 }
    );
  }
}

export const POST = withLineage(POST_impl);
