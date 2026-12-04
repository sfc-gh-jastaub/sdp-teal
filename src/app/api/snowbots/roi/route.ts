import { ok } from "@/lib/api-envelope";
import { computeRoi } from "@/lib/snowbots/roi";
import { seedRuns } from "@/lib/snowbots/seed-runs";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  return ok({ roi: computeRoi(seedRuns()) });
}

export const GET = withLineage(GET_impl);
