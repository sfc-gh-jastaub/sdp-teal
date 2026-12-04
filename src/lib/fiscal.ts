// ═══════════════════════════════════════════════════════════════
// FISCAL CALENDAR — one place that maps calendar periods (YYYY-MM) to fiscal years.
// CONFIG.fiscalYearStartMonth (1–12, default 1 = calendar year). By default a fiscal year is
// named after the calendar year in which it ENDS: start month 10 → FY2027 = Oct 2026 … Sep 2027.
// CONFIG.fiscalYearNaming = "start" names it after the year it STARTS (Japanese convention,
// e.g. Takeda: start month 4 → FY2026 = Apr 2026 … Mar 2027). Months are unchanged; only the label shifts.
// Server + client safe (no "use client", no Snowflake imports).
// ═══════════════════════════════════════════════════════════════
import { CONFIG } from "./industry-config-data";

const raw = Number((CONFIG as any).fiscalYearStartMonth || 1);
export const FY_START_MONTH: number = raw >= 1 && raw <= 12 ? Math.trunc(raw) : 1;
/** 1 when fiscal years are named after their start year (only meaningful when FY_START_MONTH > 1). */
export const FY_NAME_OFFSET: number = (CONFIG as any).fiscalYearNaming === "start" && FY_START_MONTH > 1 ? 1 : 0;

const p2 = (n: number) => String(n).padStart(2, "0");
const split = (period: string) => { const [y, m] = period.split("-").map(Number); return { y, m }; };

/** Fiscal year a calendar period belongs to. */
export function fiscalYearOf(period: string): number {
  const { y, m } = split(period);
  return (FY_START_MONTH > 1 && m >= FY_START_MONTH ? y + 1 : y) - FY_NAME_OFFSET;
}

/** 1-based month within the fiscal year (Oct = 1 when the year starts in October). */
export function fiscalMonthOf(period: string): number {
  const { m } = split(period);
  return ((m - FY_START_MONTH + 12) % 12) + 1;
}

export function fiscalQuarterOf(period: string): number {
  return Math.ceil(fiscalMonthOf(period) / 3);
}

/** "FY27Q1"-style grouping key used by planning grids. */
export function fiscalQuarterKey(period: string): string {
  return `${fiscalYearOf(period)}Q${fiscalQuarterOf(period)}`;
}

/** First calendar period of a fiscal year. */
export function fyStartPeriod(year: number): string {
  const y = year + FY_NAME_OFFSET;
  return FY_START_MONTH === 1 ? `${y}-01` : `${y - 1}-${p2(FY_START_MONTH)}`;
}

/** Last calendar period of a fiscal year. */
export function fyEndPeriod(year: number): string {
  const y = year + FY_NAME_OFFSET;
  return FY_START_MONTH === 1 ? `${y}-12` : `${y}-${p2(FY_START_MONTH - 1)}`;
}

/** All 12 calendar periods of a fiscal year, in fiscal order. */
export function fiscalPeriods(year: number, n = 12): string[] {
  const out: string[] = [];
  let { y, m } = split(fyStartPeriod(year));
  for (let i = 0; i < n; i++) { out.push(`${y}-${p2(m)}`); m++; if (m > 12) { m = 1; y++; } }
  return out;
}

/** Last fiscal period up to and including the given fiscal month number (YTD end). */
export function fyPeriodAt(year: number, fiscalMonth: number): string {
  return fiscalPeriods(year)[Math.min(12, Math.max(1, fiscalMonth)) - 1];
}

/** Last closed month, derived from the forecast switchover in the config. */
export const DEFAULT_CLOSE_PERIOD: string = (() => {
  const fc = CONFIG.versions.find(v => v.type === "FORECAST" && v.switchoverPeriod);
  const sw = fc?.switchoverPeriod || "2026-10";
  const { y, m } = split(sw);
  return m === 1 ? `${y - 1}-12` : `${y}-${p2(m - 1)}`;
})();

/** Reorder a Jan–Dec array (e.g. seasonality) into fiscal-month order. */
export function toFiscalOrder<T>(janToDec: T[]): T[] {
  const s = FY_START_MONTH - 1;
  return [...janToDec.slice(s), ...janToDec.slice(0, s)];
}

/** "FY27" label for a calendar year + 0-based month (period generators in planning grids). */
export function fyShortOf(y: number, m0: number): string {
  return `FY${String(fiscalYearOf(`${y}-${p2(m0 + 1)}`)).slice(2)}`;
}
