import { ok, err } from "@/lib/api-envelope";
import { seedApprovals } from "@/lib/snowbots/seed-runs";
import type { Approval } from "@/lib/snowbots/types";

import { withLineage } from "@/lib/lineage";
let approvals: Approval[] | null = null;
const list = () => (approvals ??= seedApprovals());

async function GET_impl() {
  return ok({ approvals: list() });
}

async function POST_impl(req: Request) {
  const { id, status, note } = await req.json().catch(() => ({}));
  if (!id || (status !== "approved" && status !== "rejected")) return err("BAD_REQUEST", "id and status (approved|rejected) required");
  approvals = list().map(a => a.id === id ? { ...a, status, note, decidedAt: new Date().toISOString() } : a);
  return ok({ approval: approvals.find(a => a.id === id) ?? null });
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
