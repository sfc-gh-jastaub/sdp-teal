// Shared types for the SDP real-time calculation engine
// All planning data flows through Snowflake Hybrid Tables — no client-side generation

export interface CubeRow {
  key: string;        // dimension member code (e.g. "HR", "EU")
  label: string;      // display name (e.g. "Health & Protection", "Europe S.A.")
  values: Record<string, number>;  // period → amount
  isBase: boolean;    // true = single base member (direct edit), false = aggregate (breakback)
  inputMethods?: Record<string, string>;  // period → "SEED" | "MANUAL" | "BREAKBACK" | "ACTUAL"
  sources?: Record<string, "actuals" | "plan">;  // period → data source (for locking logic)
}

export interface CubeSlice {
  rows: CubeRow[];
  total: Record<string, number>;  // period → sum of all rows
  periods: string[];              // ordered period keys
  metadata: {
    version_id: number;
    module: string;
    account_code: string;
    group_by: string;
    baseMembers: Record<string, number>;  // dimension → count of base members
  };
}

export interface WriteRequest {
  type: "direct" | "breakback";
  version_id: number;
  module: string;
  account_code: string;
  dim_primary: string;
  dim_secondary: string;
  dim_tertiary: string;
  dim_quaternary: string;
  period: string;
  amount?: number;          // for direct writes
  new_total?: number;       // for breakback
  method?: string;          // allocation method for breakback
}

export interface WriteResponse {
  status: "ok" | "error";
  affected: number;
  new_aggregates: Record<string, number>;  // updated period totals for the affected row
  new_total: Record<string, number>;       // updated grand total across all rows
}
