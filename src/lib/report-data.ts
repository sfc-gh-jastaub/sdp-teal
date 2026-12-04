"use client";
import { cubeAsCalcValues } from "@/lib/data-cube";
import { useMemo, useState, useEffect } from "react";
import { usePlanning, useEffectiveEntityFilter } from "@/lib/planning-context";
import { apiFetch } from "@/lib/api-fetch";
import { CONFIG } from "@/lib/industry-config-data";
import { vtLabel, vtSpec, fyPeriods, CURRENT_FY, ACTUALS_VERSION_ID, BUDGET_VERSION_ID } from "@/lib/version-time";
const FCL = CONFIG.versions.find(v => v.type === "FORECAST")?.label ?? "Forecast";
const CY = CONFIG.fiscalYear.currentYear;

const _coaLabels: Record<string, string> = {};
for (const acct of [...CONFIG.coa.is, ...CONFIG.coa.bs, ...CONFIG.coa.cf]) {
  _coaLabels[acct.id] = acct.label;
}

// Legacy column keys → (version × year). Resolved server-side by parseVersionYear;
// labels are composed "Version FYyyyy" so the year is never part of a version name.
const VERSION_MAP: Record<number, string> = {
  1: "actuals",
  2: "aop-fy26",
  3: "reforecast-q3",
  4: "prior-year",
  5: "actuals-fy26",
};

const VERSION_LABELS: Record<string, string> = {
  actuals: vtLabel("Actuals", CURRENT_FY - 1),
  "aop-fy26": vtLabel("Budget", CURRENT_FY),
  "reforecast-q3": vtLabel(FCL, CURRENT_FY),
  "prior-year": vtLabel("Actuals", CURRENT_FY - 2),
  "actuals-fy26": vtLabel("Actuals", CURRENT_FY, { ytd: true }),
};

export interface ReportRow {
  accountCode: string;
  accountName: string;
  parentAccountCode: string | null;
  isLeaf: boolean;
  signConvention: string;
  sortOrder: number;
  actual: number;
  plan: number;
  delta: number;
  deltaPct: number;
  ytdActual: number;
  ytdPlan: number;
  ytdDeltaPct: number;
  sparkline: number[];
}

// Build REPORT_ACCOUNTS from the industry config CoA (IS only for P&L)
const REPORT_ACCOUNTS = CONFIG.coa.is.map((acct, i) => ({
  code: acct.id,
  name: acct.label,
  parent: (CONFIG.coa.is.find(p => p.children?.includes(acct.id)))?.id ?? null,
  isLeaf: !acct.isGroup,
  sign: acct.id.startsWith("cogs") || acct.id.startsWith("opex") || acct.id.startsWith("da") || acct.id === "tax" || acct.id.startsWith("nonop-ie") ? "REVERSED" : "NATURAL",
  sort: i * 10,
  cubeKeys: [acct.id],
}));

export { REPORT_ACCOUNTS, VERSION_MAP, VERSION_LABELS };

function pct(a: number, b: number) { return b !== 0 ? ((a - b) / Math.abs(b)) * 100 : 0; }
function spark(annual: number) { const b = annual / 12; return [0.92, 0.95, 0.98, 1.0, 1.02, 1.04].map(m => Math.round(b * m)); }

async function fetchCalcValues(version: string, entity: string, brand: string, range?: { from: string; to: string }): Promise<Record<string, number>> {
  const qs = new URLSearchParams({ version, entity, brand, ...(range || {}) });
  const json = await apiFetch<Record<string, number>>(`/api/coa/calc-values?${qs.toString()}`);
  if (json && typeof json === "object" && Object.keys(json).length > 0) return json;
  // Snowflake empty/unavailable → statement cube (same sign convention as the API)
  return cubeAsCalcValues({ entities: [entity], brands: [brand], version });
}

export function useReportPnlData(): { data: ReportRow[]; loading: boolean } {
  const effectiveEntities = useEffectiveEntityFilter();
  const { selectedBusinessUnits, selectedVersion, selectedYear, periodFrom, periodTo, closePeriod } = usePlanning();
  const [data, setData] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Actual column = Actuals for the selected year; plan column = selected version
    // for the same year (Budget when Actuals itself is selected). Same period range.
    const vActuals = vtSpec(ACTUALS_VERSION_ID, selectedYear);
    const vPlan = vtSpec(selectedVersion && selectedVersion !== ACTUALS_VERSION_ID ? selectedVersion : BUDGET_VERSION_ID, selectedYear);
    const range = { from: periodFrom, to: periodTo };
    const entity = effectiveEntities.includes("ALL") ? "ALL" : effectiveEntities[0] || "ALL";
    const brand = selectedBusinessUnits.includes("ALL") ? "ALL" : selectedBusinessUnits[0] || "ALL";

    setLoading(true);
    Promise.all([
      fetchCalcValues(vActuals, entity, brand, range),
      fetchCalcValues(vPlan, entity, brand, range),
    ]).then(([actuals, plan]) => {
      // Share of the selected range that is closed (actuals available)
      const months = fyPeriods(selectedYear).filter(p => p >= periodFrom && p <= periodTo);
      const closed = months.filter(p => closePeriod && p <= closePeriod).length;
      const ytdF = months.length ? closed / months.length : 0;
      const rows = REPORT_ACCOUNTS.map(acct => {
        const actual = acct.cubeKeys.reduce((s, k) => s + (actuals[k] || 0), 0);
        const planVal = acct.cubeKeys.reduce((s, k) => s + (plan[k] || 0), 0);
        const delta = actual - planVal;
        return {
          accountCode: acct.code,
          accountName: acct.name,
          parentAccountCode: acct.parent,
          isLeaf: acct.isLeaf,
          signConvention: acct.sign,
          sortOrder: acct.sort,
          actual, plan: planVal, delta,
          deltaPct: pct(actual, planVal),
          ytdActual: Math.round(actual * ytdF),
          ytdPlan: Math.round(planVal * ytdF),
          ytdDeltaPct: pct(Math.round(actual * ytdF), Math.round(planVal * ytdF)),
          sparkline: spark(actual),
        };
      });
      setData(rows);
      setLoading(false);
    });
  }, [effectiveEntities.join(","), selectedBusinessUnits.join(","), selectedVersion, selectedYear, periodFrom, periodTo, closePeriod]);  // stable keys — array identities change every render

  return { data, loading };
}

export function useVersionComparisonData() {
  const effectiveEntities = useEffectiveEntityFilter();
  const { selectedBusinessUnits } = usePlanning();
  const [data, setData] = useState<any[]>([]);

  useEffect(() => {
    const entity = effectiveEntities.includes("ALL") ? "ALL" : effectiveEntities[0] || "ALL";
    const brand = selectedBusinessUnits.includes("ALL") ? "ALL" : selectedBusinessUnits[0] || "ALL";

    Promise.all(
      Object.entries(VERSION_MAP).map(async ([vid, vSlug]) => {
        const d = await fetchCalcValues(vSlug, entity, brand);
        return {
          versionId: vSlug,
          versionLabel: VERSION_LABELS[vSlug] || vSlug,
          revenue: d["rev"] || 0,
          cogs: d["cogs"] || 0,
          grossProfit: d["gp"] || 0,
          opex: d["opex-excl"] || 0,
          ebitda: d["ebitda"] || 0,
          ebit: d["ebit"] || 0,
          ni: d["ni"] || 0,
        };
      })
    ).then(setData);
  }, [effectiveEntities.join(","), selectedBusinessUnits.join(",")]);

  return data;
}
