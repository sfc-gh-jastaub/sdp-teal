import { ok, err } from "@/lib/api-envelope";
import { compileBot } from "@/lib/snowbots/compile";

import { withLineage } from "@/lib/lineage";
async function POST_impl(req: Request) {
  const { text } = await req.json().catch(() => ({}));
  if (!text || typeof text !== "string" || text.length > 500) return err("BAD_REQUEST", "text (≤500 chars) required");
  return ok({ spec: compileBot(text) });
}

export const POST = withLineage(POST_impl);
