import { ok } from "@/lib/api-envelope";
import { SNOWBOTS, deployableDdl } from "@/lib/snowbots/catalog";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  return ok({ bots: SNOWBOTS.map(b => ({ ...b, ddl: deployableDdl(b) })), mode: "simulated" });
}

export const GET = withLineage(GET_impl);
