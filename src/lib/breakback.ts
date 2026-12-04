import { fiscalYearOf, fyStartPeriod, fyEndPeriod, FY_START_MONTH, fiscalQuarterKey, fiscalPeriods } from "@/lib/fiscal";
// SDP Break-Back Engine — Axis-agnostic allocation for top-down planning
// Handles: account hierarchy, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, period axes

export type SpreadAxis =
  | "account"
  | "dim_primary"
  | "dim_secondary"
  | "dim_tertiary"
  | "dim_quaternary"
  | "period";

export type AllocationMethod =
  | "equal"
  | "proportional_plan"
  | "proportional_actuals"
  | "spread_delta"
  | "fill_plug";

export interface SpreadTarget {
  key: string;
  label: string;
  account_code: string;
  dim_primary: string;
  dim_secondary: string;
  dim_tertiary: string;
  dim_quaternary: string;
  period: string;
  current_amount: number;
}

export interface AllocationResult {
  key: string;
  label: string;
  account_code: string;
  dim_primary: string;
  dim_secondary: string;
  dim_tertiary: string;
  dim_quaternary: string;
  period: string;
  current_amount: number;
  new_value: number;
  delta: number;
  share_pct: number;
}

export interface BreakbackPreview {
  parent_label: string;
  original_total: number;
  new_total: number;
  delta: number;
  spread_axis: SpreadAxis;
  allocation_method: AllocationMethod;
  allocations: AllocationResult[];
}

export interface CellContext {
  account_code: string;
  is_leaf: boolean;
  breakback_enabled: boolean;
  dim_primary: string;
  dim_secondary: string;
  dim_tertiary: string;
  dim_quaternary: string;
  period: string;
  view_mode: "PERIODIC" | "YTD" | "FULL_YEAR";
  version_locked: boolean;
}

export type CellInputType = "manual" | "formula" | "breakback" | "locked";

// Determine cell input type and available axes
export function getCellInputType(ctx: CellContext): { type: CellInputType; availableAxes: SpreadAxis[] } {
  if (ctx.version_locked) return { type: "locked", availableAxes: [] };

  const availableAxes: SpreadAxis[] = [];

  // Account axis: parent account with breakback enabled
  if (!ctx.is_leaf && ctx.breakback_enabled) availableAxes.push("account");

  // Dimension axes: when filter shows ALL
  if (ctx.dim_primary === "ALL") availableAxes.push("dim_primary");
  if (ctx.dim_secondary === "ALL") availableAxes.push("dim_secondary");
  if (ctx.dim_tertiary === "ALL") availableAxes.push("dim_tertiary");
  if (ctx.dim_quaternary === "ALL") availableAxes.push("dim_quaternary");

  // Period axis: when viewing YTD/FY (aggregate of months)
  if (ctx.view_mode !== "PERIODIC") availableAxes.push("period");

  if (availableAxes.length > 0) return { type: "breakback", availableAxes };
  if (ctx.is_leaf) return { type: "manual", availableAxes: [] };
  return { type: "formula", availableAxes: [] };
}

// Allocate a new_total across targets using the specified method
export function allocate(
  method: AllocationMethod,
  new_total: number,
  targets: SpreadTarget[],
  actualsValues?: SpreadTarget[],
  plugKey?: string
): AllocationResult[] {
  const currentTotal = targets.reduce((s, t) => s + t.current_amount, 0);
  const delta = new_total - currentTotal;

  switch (method) {
    case "equal": {
      const perTarget = new_total / targets.length;
      return targets.map((t) => ({
        ...t,
        new_value: Math.round(perTarget * 100) / 100,
        delta: Math.round((perTarget - t.current_amount) * 100) / 100,
        share_pct: Math.round((100 / targets.length) * 10) / 10,
      }));
    }

    case "proportional_plan": {
      if (currentTotal === 0) {
        return allocate("equal", new_total, targets);
      }
      return targets.map((t) => {
        const share = t.current_amount / currentTotal;
        const newVal = new_total * share;
        return {
          ...t,
          new_value: Math.round(newVal * 100) / 100,
          delta: Math.round((newVal - t.current_amount) * 100) / 100,
          share_pct: Math.round(share * 1000) / 10,
        };
      });
    }

    case "proportional_actuals": {
      if (!actualsValues || actualsValues.length === 0) {
        return allocate("proportional_plan", new_total, targets);
      }
      const actualsTotal = actualsValues.reduce((s, a) => s + a.current_amount, 0);
      if (actualsTotal === 0) return allocate("equal", new_total, targets);

      return targets.map((t) => {
        const actual = actualsValues.find((a) => a.key === t.key);
        const share = (actual?.current_amount ?? 0) / actualsTotal;
        const newVal = new_total * share;
        return {
          ...t,
          new_value: Math.round(newVal * 100) / 100,
          delta: Math.round((newVal - t.current_amount) * 100) / 100,
          share_pct: Math.round(share * 1000) / 10,
        };
      });
    }

    case "spread_delta": {
      if (currentTotal === 0) {
        return allocate("equal", new_total, targets);
      }
      return targets.map((t) => {
        const share = t.current_amount / currentTotal;
        const memberDelta = delta * share;
        const newVal = t.current_amount + memberDelta;
        return {
          ...t,
          new_value: Math.round(newVal * 100) / 100,
          delta: Math.round(memberDelta * 100) / 100,
          share_pct: Math.round(share * 1000) / 10,
        };
      });
    }

    case "fill_plug": {
      return targets.map((t) => {
        if (t.key === plugKey) {
          const newVal = t.current_amount + delta;
          return {
            ...t,
            new_value: Math.round(newVal * 100) / 100,
            delta: Math.round(delta * 100) / 100,
            share_pct: Math.round(((newVal) / new_total) * 1000) / 10,
          };
        }
        return {
          ...t,
          new_value: t.current_amount,
          delta: 0,
          share_pct: Math.round((t.current_amount / new_total) * 1000) / 10,
        };
      });
    }
  }
}

// Resolve period list from aggregate view mode
export function resolvePeriods(period: string, viewMode: string): string[] {
  if (viewMode === "PERIODIC") return [period];
  const all = fiscalPeriods(fiscalYearOf(period));
  if (viewMode === "YTD") return all.filter(p => p <= period);
  if (viewMode === "FULL_YEAR") return all;
  return [];
}

// Format period for display
export function formatPeriodLabel(period: string): string {
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const year = period.slice(0, 4);
  const month = parseInt(period.slice(5, 7)) - 1;
  return `${monthNames[month]} ${year}`;
}
