import "server-only";

import { executeQueryStrict } from "@/lib/snowflake";

export async function currentSession() {
  const rows = await executeQueryStrict<{ SESSION_ID: string }>(
    "SELECT COALESCE((SELECT SESSION_ID FROM SDP_INSUREME.OPS.CURRENT_SESSION), ?) AS SESSION_ID",
    ["NONE"]
  );
  return rows[0]?.SESSION_ID || "NONE";
}