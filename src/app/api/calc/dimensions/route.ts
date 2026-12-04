import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { CONFIG } from "@/lib/industry-config-data";

import { withLineage } from "@/lib/lineage";
// Mock fallback derived from the IndustryConfig (used only when DIM_DIMENSION_MEMBER is unavailable)
const _members = (vals: string[]) => vals.map(v => ({ code: v, name: v, level: 0 }));
const MOCK_DIMENSIONS: Record<string, { code: string; name: string; level: number }[]> = {
  dim_primary: _members(CONFIG.dimensions.primary.values),
  dim_secondary: _members(CONFIG.dimensions.secondary.values),
  dim_tertiary: _members(CONFIG.dimensions.tertiary.values),
  dim_quaternary: _members(CONFIG.dimensions.quaternary.values),
  ...(CONFIG.dimensions.quinary ? { dim_5: _members(CONFIG.dimensions.quinary.values) } : {}),
  period: [
    { code: "2026-Q1", name: "Q1 2026", level: 0 },
    { code: "2026-Q2", name: "Q2 2026", level: 0 },
    { code: "2026-Q3", name: "Q3 2026", level: 0 },
    { code: "2026-Q4", name: "Q4 2026", level: 0 },
  ],
};

const MOCK_VERSIONS = CONFIG.versions.map(v => ({ id: v.id, name: v.label }));

async function GET_impl() {
  let rows: any[] = [];
  try {
    rows = await executeQuery<any>(
      `SELECT DIMENSION_NAME, MEMBER_CODE, MEMBER_NAME, LEVEL_NUMBER, SORT_ORDER
       FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER
       WHERE IS_ACTIVE = TRUE
       ORDER BY DIMENSION_NAME, SORT_ORDER`
    );
  } catch { /* DIM_DIMENSION_MEMBER may not exist yet */ }

  if (rows.length === 0) {
    return NextResponse.json({ status: "ok", dimensions: MOCK_DIMENSIONS, versions: MOCK_VERSIONS, _empty: true });
  }

  const byName: Record<string, { code: string; name: string; level: number }[]> = {};
  for (const r of rows) {
    const dim = r.DIMENSION_NAME;
    if (!byName[dim]) byName[dim] = [];
    byName[dim].push({ code: r.MEMBER_CODE, name: r.MEMBER_NAME, level: r.LEVEL_NUMBER });
  }
  // DIM_DIMENSION_MEMBER stores slugs of the config labels ("Legal Entity" -> legal_entity);
  // the page expects the slot keys used by FACT_PLAN_ENTRY (dim_primary .. dim_5).
  const slug = (l: string) => l.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  const SLOTS: [string, { label: string; values: string[] } | undefined][] = [
    ["dim_primary", CONFIG.dimensions.primary], ["dim_secondary", CONFIG.dimensions.secondary],
    ["dim_tertiary", CONFIG.dimensions.tertiary], ["dim_quaternary", CONFIG.dimensions.quaternary],
    ["dim_5", (CONFIG.dimensions as any).quinary],
  ];
  const dimensions: Record<string, { code: string; name: string; level: number }[]> = { ...byName };
  const labels: Record<string, { label: string; allLabel: string }> = {};
  for (const [slot, cfg] of SLOTS) {
    if (!cfg) continue;
    dimensions[slot] = byName[slug(cfg.label)] || cfg.values.map(v => ({ code: v, name: v, level: 0 }));
    labels[slot] = { label: cfg.label, allLabel: (cfg as any).allLabel || `All ${cfg.label}` };
  }

  let versions = MOCK_VERSIONS;
  try {
    const versionRows = await executeQuery<any>(
      `SELECT VERSION_ID, VERSION_NAME FROM SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION ORDER BY VERSION_ID`
    );
    if (versionRows.length > 0) {
      versions = versionRows.map((v: any) => ({ id: v.VERSION_ID, name: v.VERSION_NAME }));
    }
  } catch { /* FACT_PLAN_VERSION may not exist yet */ }

  return NextResponse.json({ status: "ok", dimensions, labels, versions });
}

export const GET = withLineage(GET_impl);
