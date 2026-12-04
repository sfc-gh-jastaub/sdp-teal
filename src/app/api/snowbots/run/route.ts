import { ok, err } from "@/lib/api-envelope";
import { BOT_BY_ID } from "@/lib/snowbots/catalog";
import { buildStepRuns } from "@/lib/snowbots/seed-runs";

import { withLineage } from "@/lib/lineage";
// Simulated execution: returns the deterministic step plan the bot would run now.
async function POST_impl(req: Request) {
  const { botId } = await req.json().catch(() => ({}));
  const bot = BOT_BY_ID[botId];
  if (!bot) return err("BAD_REQUEST", `Unknown bot: ${botId}`);
  return ok({ botId, mode: "simulated", steps: buildStepRuns(bot, new Date(), { stopAtGate: bot.autonomy === 3 && !!bot.approval }) });
}

export const POST = withLineage(POST_impl);
