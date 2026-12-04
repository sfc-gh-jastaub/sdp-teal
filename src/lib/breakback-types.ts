// Shared breakback types — safe to import from client components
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
