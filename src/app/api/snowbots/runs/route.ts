import { ok } from "@/lib/api-envelope";
import { seedRuns } from "@/lib/snowbots/seed-runs";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: Request) {
  const bot = new URL(req.url).searchParams.get("bot");
  const runs = seedRuns().filter(r => !bot || r.botId === bot);
  return ok({ runs: runs.slice(0, 200), total: runs.length, mode: "simulated" });
}

export const GET = withLineage(GET_impl);
