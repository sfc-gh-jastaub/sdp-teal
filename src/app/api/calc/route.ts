import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { IS_ACCOUNTS, BS_ACCOUNTS, CF_ACCOUNTS } from "@/lib/statement-cube";

import { withLineage } from "@/lib/lineage";
// Fallback: convert statement-cube accounts to CalcDefinition shape when Snowflake is empty
function buildMockDefinitions() {
  const all = [...IS_ACCOUNTS, ...BS_ACCOUNTS, ...CF_ACCOUNTS].filter(a => !a.isPct);
  // Build parent lookup: for each group with children, every child's parent is that group
  const parentMap: Record<string, string> = {};
  for (const a of all) {
    if (a.children) {
      for (const childId of a.children) {
        parentMap[childId] = a.id;
      }
    }
  }
  return all.map(a => ({
    calcId: `mock-${a.id}`,
    accountCode: a.id,
    accountName: a.label,
    accountType: a.statement || "IS",
    isLeaf: !a.isGroup,
    expression: a.formula || (a.isGroup ? "CALC" : "LEAF"),
    dependsOn: a.children || [],
    statementSection: a.statement || "IS",
    parentAccountCode: parentMap[a.id] || null,
    calcVersion: 0,
    rationale: "",
    isActive: true,
    updatedBy: "mock",
    updatedAt: "",
  }));
}

// GET /api/calc — Fetch all calc definitions + leaf accounts + lineage edges
async function GET_impl() {
  try {
    // Calculated accounts (have definitions)
    let rows: any[] = [];
    try {
      rows = await executeQuery<any>(
        `SELECT c.calc_id, c.account_code, c.expression, c.depends_on, c.statement_section,
                c.calc_version, c.rationale, c.is_active, c.updated_by, c.updated_at,
                a.account_name, a.account_type, a.is_leaf
         FROM SDP_INSUREME.PUBLIC.DIM_CALC_DEFINITION c
         JOIN SDP_INSUREME.PUBLIC.DIM_ACCOUNT a ON c.account_code = a.account_code
         WHERE c.is_active = TRUE
         ORDER BY a.sort_order`
      );
    } catch { /* DIM_CALC_DEFINITION may not exist yet — fall through to mock */ }

    const definitions: any[] = rows.map(r => ({
      calcId: r.CALC_ID,
      accountCode: r.ACCOUNT_CODE,
      accountName: r.ACCOUNT_NAME,
      accountType: r.ACCOUNT_TYPE,
      isLeaf: r.IS_LEAF,
      expression: r.EXPRESSION,
      dependsOn: r.DEPENDS_ON || [],
      statementSection: r.STATEMENT_SECTION,
      calcVersion: r.CALC_VERSION,
      rationale: r.RATIONALE,
      isActive: r.IS_ACTIVE,
      updatedBy: r.UPDATED_BY,
      updatedAt: r.UPDATED_AT,
    }));

    // Also include all accounts not already in definitions (both leaf and non-leaf)
    const calcCodes = new Set(definitions.map((d: any) => d.accountCode));
    let allAccountRows: any[] = [];
    try {
      allAccountRows = await executeQuery<any>(
        `SELECT account_code, account_name, account_type, statement_section, parent_account_code, is_leaf, sort_order
         FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT
         WHERE is_active = TRUE
         ORDER BY sort_order`
      );
    } catch { /* DIM_ACCOUNT may not exist yet */ }

    // Fallback: if no calc definitions exist, use statement-cube mock accounts
    if (definitions.length === 0) {
      console.log("[API:calc] No Snowflake data — using statement-cube mock accounts");
      const mockDefs = buildMockDefinitions();
      const mockEdges = mockDefs
        .filter(d => d.dependsOn.length > 0)
        .flatMap(d => d.dependsOn.map((dep: string) => ({ source: dep, target: d.accountCode })));
      return NextResponse.json({ status: "ok", definitions: mockDefs, edges: mockEdges, _empty: true });
    }

    for (const lr of allAccountRows) {
      if (!calcCodes.has(lr.ACCOUNT_CODE)) {
        definitions.push({
          calcId: `acct-${lr.ACCOUNT_CODE}`,
          accountCode: lr.ACCOUNT_CODE,
          accountName: lr.ACCOUNT_NAME,
          accountType: lr.ACCOUNT_TYPE,
          isLeaf: lr.IS_LEAF,
          expression: lr.IS_LEAF ? "LEAF" : "CALC",
          dependsOn: [],
          statementSection: lr.STATEMENT_SECTION,
          parentAccountCode: lr.PARENT_ACCOUNT_CODE || null,
          calcVersion: 0,
          rationale: "",
          isActive: true,
          updatedBy: "",
          updatedAt: "",
        });
      }
    }
    // Backfill parentAccountCode for definitions from the account table
    const accountLookup = new Map(allAccountRows.map((r: any) => [r.ACCOUNT_CODE, r]));
    for (const def of definitions) {
      if (!(def as any).parentAccountCode) {
        const acct = accountLookup.get(def.accountCode);
        if (acct) (def as any).parentAccountCode = acct.PARENT_ACCOUNT_CODE || null;
      }
    }

    // Build lineage edges from depends_on
    const edges: { source: string; target: string }[] = [];
    for (const def of definitions) {
      const deps: string[] = Array.isArray(def.dependsOn) ? def.dependsOn : [];
      for (const dep of deps) {
        edges.push({ source: dep, target: def.accountCode });
      }
    }

    return NextResponse.json({ status: "ok", definitions, edges });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export const GET = withLineage(GET_impl);
