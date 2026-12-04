// ═══════════════════════════════════════════════════════════════
// REPORT LAYOUT — Type system and defaults for dimension-aware reports
// ═══════════════════════════════════════════════════════════════

import { DIM_1_LABEL, DIM_2_LABEL, DIM_4_LABEL, DIM_5_LABEL } from "@/lib/planning-constants";

export interface ReportDimension {
  key: string;
  label: string;
  members: string[];
}

export type MeasureFormat = "number" | "percent" | "bar" | "sparkline" | "variance";

export interface ReportMeasure {
  key: string;
  label: string;
  format: MeasureFormat;
  accountId?: string;
  formula?: string;
}

export interface ReportLayout {
  id: string;
  name: string;
  rows: ReportDimension[];
  columns: ReportDimension[];
  measures: ReportMeasure[];
  filters: Record<string, string[]>;
  showZeroRows: boolean;
  showVariance: boolean;
  varianceBase?: string;
}

export const AVAILABLE_DIMENSIONS: ReportDimension[] = [
  { key: "entity", label: DIM_1_LABEL, members: [] },
  { key: "bu", label: DIM_2_LABEL, members: [] },
  { key: "category", label: DIM_4_LABEL, members: [] },
  { key: "channel", label: DIM_5_LABEL, members: [] },
  { key: "account", label: "Account", members: [] },
  { key: "period", label: "Period", members: [] },
  { key: "version", label: "Version", members: [] },
];

export const DEFAULT_IS_LAYOUT: ReportLayout = {
  id: "is-default",
  name: "Income Statement — Default",
  rows: [{ key: "account", label: "Account", members: [] }],
  columns: [{ key: "version", label: "Version", members: [] }],
  measures: [
    { key: "amount", label: "Amount", format: "number" },
    { key: "pct-rev", label: "% Revenue", format: "percent" },
    { key: "var-abs", label: "Variance", format: "variance" },
    { key: "var-pct", label: "Var %", format: "percent" },
  ],
  filters: {},
  showZeroRows: false,
  showVariance: true,
  varianceBase: "actuals",
};

export const DEFAULT_BS_LAYOUT: ReportLayout = {
  id: "bs-default",
  name: "Balance Sheet — Default",
  rows: [{ key: "account", label: "Account", members: [] }],
  columns: [{ key: "version", label: "Version", members: [] }],
  measures: [
    { key: "amount", label: "Balance", format: "number" },
    { key: "var-abs", label: "Change", format: "variance" },
  ],
  filters: {},
  showZeroRows: false,
  showVariance: true,
  varianceBase: "actuals",
};

export function swapRowsAndColumns(layout: ReportLayout): ReportLayout {
  return { ...layout, rows: layout.columns, columns: layout.rows };
}

const LAYOUTS_KEY = "snowplan-report-layouts";

export function getSavedLayouts(): ReportLayout[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(LAYOUTS_KEY) || "[]"); } catch { return []; }
}

export function saveLayout(layout: ReportLayout): void {
  const all = getSavedLayouts().filter(l => l.id !== layout.id);
  all.push(layout);
  localStorage.setItem(LAYOUTS_KEY, JSON.stringify(all));
}
