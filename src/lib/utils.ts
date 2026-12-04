import { CURRENCY_CODE } from "./planning-constants";

export function formatCurrency(value: number, currency = CURRENCY_CODE): string {
  if (Math.abs(value) >= 1_000_000_000) {
    return `${currency} ${(value / 1_000_000_000).toFixed(1)}B`;
  }
  if (Math.abs(value) >= 1_000_000) {
    return `${currency} ${(value / 1_000_000).toFixed(0)}M`;
  }
  if (Math.abs(value) >= 1_000) return `${currency} ${(value / 1_000).toFixed(0)}K`;
  return `${currency} ${Math.round(value).toLocaleString("en-US")}`;
}

export function formatPercent(value: number, decimals = 1): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(decimals)}%`;
}

export function formatNumber(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return value.toLocaleString();
}

export function statusColor(status: string): string {
  switch (status) {
    case "ON_TRACK": return "var(--success)";
    case "ATTENTION": return "var(--warning)";
    case "CRITICAL": return "var(--error)";
    default: return "var(--text-muted)";
  }
}

export function cn(...classes: (string | false | undefined | null)[]): string {
  return classes.filter(Boolean).join(" ");
}

// Scale-aware amount formatter: picks B / M / K from the magnitude (works for €200M banks and €400B groups)
export function fmtMoney(value: number, currency = CURRENCY_CODE): string {
  const a = Math.abs(value), sign = value < 0 ? "-" : "";
  if (a >= 1_000_000_000) return `${sign}${currency} ${(a / 1_000_000_000).toFixed(2)}B`;
  if (a >= 1_000_000) return `${sign}${currency} ${(a / 1_000_000).toFixed(1)}M`;
  if (a >= 1_000) return `${sign}${currency} ${(a / 1_000).toFixed(0)}K`;
  return `${sign}${currency} ${a.toFixed(0)}`;
}

// Same, for amounts already expressed in millions
export function fmtMoneyM(valueM: number, currency = CURRENCY_CODE): string {
  return fmtMoney(valueM * 1_000_000, currency);
}
