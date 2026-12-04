// ═══════════════════════════════════════════════════════════════
// VERSION × TIME — two independent dimensions
// Versions are year-free (1 Actuals, 2 Budget, 3 Q3 Forecast …); the year lives
// in DIM_TIME. A "column" anywhere in the app is a (version, fiscal year) pair,
// written as a spec string "<versionId>@<year>", e.g. "3@2026".
// Server + client safe (no "use client", no Snowflake imports).
// ═══════════════════════════════════════════════════════════════
import { CONFIG } from "./industry-config-data";
import { fiscalPeriods, DEFAULT_CLOSE_PERIOD } from "./fiscal";

export const CURRENT_FY: number = CONFIG.fiscalYear.currentYear;
export const ACTUALS_VERSION_ID = 1;
export const BUDGET_VERSION_ID = 2;
export const FORECAST_VERSION_ID = 3;

/** Composed fact view: forecast versions show Actuals for closed months. */
export const PLAN_VIEW = "V_PLAN_COMPOSED";

export interface VersionYear { versionId: number; year: number }

// Legacy slugs from the year-in-version model, mapped onto version × year
const LEGACY: Record<string, (fy: number) => VersionYear> = {
  "actuals":       fy => ({ versionId: ACTUALS_VERSION_ID, year: fy - 1 }),
  "prior-year":    fy => ({ versionId: ACTUALS_VERSION_ID, year: fy - 2 }),
  "actuals-fy26":  fy => ({ versionId: ACTUALS_VERSION_ID, year: fy }),
  "actuals-ytd":   fy => ({ versionId: ACTUALS_VERSION_ID, year: fy }),
  "aop-fy26":      fy => ({ versionId: BUDGET_VERSION_ID, year: fy }),
  "budget":        fy => ({ versionId: BUDGET_VERSION_ID, year: fy }),
  "working":       fy => ({ versionId: BUDGET_VERSION_ID, year: fy }),
  "reforecast-q3": fy => ({ versionId: FORECAST_VERSION_ID, year: fy }),
  "forecast":      fy => ({ versionId: FORECAST_VERSION_ID, year: fy }),
};

export function vtSpec(versionId: number, year: number): string {
  return `${versionId}@${year}`;
}

/** Parse "3@2026", "3", or a legacy slug. Returns null when unrecognised. */
export function parseVersionYear(raw: string | null | undefined, yearRaw?: string | number | null): VersionYear | null {
  const yr = yearRaw != null && /^\d{4}$/.test(String(yearRaw)) ? Number(yearRaw) : null;
  if (!raw) return null;
  const m = /^(\d{1,4})(?:@(\d{4}))?$/.exec(raw);
  if (m) return { versionId: Number(m[1]), year: m[2] ? Number(m[2]) : yr ?? CURRENT_FY };
  const legacy = LEGACY[raw];
  if (!legacy) return null;
  const v = legacy(CURRENT_FY);
  return yr ? { ...v, year: yr } : v;
}

/** SQL predicate for a version × year on a V_PLAN_COMPOSED alias (values are validated ints). */
export function vtWhere(v: VersionYear, alias = ""): string {
  const a = alias ? `${alias}.` : "";
  return `${a}version_id = ${Math.trunc(v.versionId)} AND ${a}fiscal_year = ${Math.trunc(v.year)}`;
}

/** Strict YYYY-MM guard for period-range params. */
export function safePeriod(p: string | null | undefined): string | null {
  return p && /^\d{4}-(0[1-9]|1[0-2])$/.test(p) ? p : null;
}

export function periodRangeWhere(from: string | null, to: string | null, alias = ""): string {
  const a = alias ? `${alias}.` : "";
  const f = safePeriod(from), t = safePeriod(to);
  return [f ? `${a}period >= '${f}'` : "", t ? `${a}period <= '${t}'` : ""].filter(Boolean).join(" AND ") || "1=1";
}

export function fyLabel(year: number): string { return `FY${year}`; }

/** "Q3 Forecast FY2026" — version name first, then the time member. */
export function vtLabel(versionName: string | undefined, year: number, opts?: { ytd?: boolean }): string {
  return `${versionName ?? "Version"} ${fyLabel(year)}${opts?.ytd ? " YTD" : ""}`;
}

/** All 12 periods of a fiscal year, in fiscal order (see lib/fiscal.ts for the start month). */
export function fyPeriods(year: number): string[] {
  return fiscalPeriods(year);
}

export function monthLabel(period: string): string {
  const [y, m] = period.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleString("en-US", { month: "short" }) + " " + String(y).slice(2);
}

/** First month that is open for planning: the month after the actuals close month. */
export function firstOpenPeriod(closePeriod: string | null | undefined): string {
  if (!closePeriod) return firstOpenPeriod(DEFAULT_CLOSE_PERIOD);
  const [y, m] = closePeriod.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}
