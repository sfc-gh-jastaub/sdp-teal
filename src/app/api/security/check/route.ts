import { NextRequest } from "next/server";
import { ok, serverErr } from "@/lib/api-envelope";
import { loadAuthContext, loadLockedCells } from "@/lib/auth/session";
import { canWriteCell } from "@/lib/auth/authorization";

import { withLineage } from "@/lib/lineage";
async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { entityId, periodKey, versionId, moduleId } = body;

    const ctx = await loadAuthContext();
    const { lockedPeriods, lockedEntities } = await loadLockedCells();

    const result = canWriteCell(ctx, entityId, periodKey, versionId, moduleId, lockedPeriods, lockedEntities);
    return ok({
      ...result,
      userId: ctx.userId,
      role: ctx.role,
    });
  } catch (e) {
    return serverErr(e);
  }
}

export const POST = withLineage(POST_impl);
