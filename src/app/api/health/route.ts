import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    return ok({ connected: true, timestamp: new Date().toISOString() });
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
