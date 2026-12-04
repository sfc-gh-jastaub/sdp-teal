import { NextRequest } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(
      `SELECT period_key, version_id, is_locked, locked_by, locked_at, lock_reason
       FROM SDP_INSUREME.PUBLIC.FACT_PERIOD_LOCK ORDER BY period_key, version_id`
    );
    const locks = (rows || []).map((r: any) => ({
      periodKey: r.PERIOD_KEY,
      versionId: r.VERSION_ID,
      isLocked: r.IS_LOCKED,
      lockedBy: r.LOCKED_BY,
      lockedAt: r.LOCKED_AT,
      lockReason: r.LOCK_REASON,
    }));

    const entityRows = await executeQuery<any>(
      `SELECT entity_id, version_id, is_locked, locked_by, locked_at, lock_reason
       FROM SDP_INSUREME.PUBLIC.FACT_ENTITY_LOCK ORDER BY entity_id, version_id`
    );
    const entityLocks = (entityRows || []).map((r: any) => ({
      entityId: r.ENTITY_ID,
      versionId: r.VERSION_ID,
      isLocked: r.IS_LOCKED,
      lockedBy: r.LOCKED_BY,
      lockedAt: r.LOCKED_AT,
      lockReason: r.LOCK_REASON,
    }));

    return ok({ periodLocks: locks, entityLocks });
  } catch (e) {
    return serverErr(e);
  }
}

async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { type, periodKey, entityId, versionId, lock, reason } = body;

    if (type === "period") {
      if (!periodKey || !versionId) return err("INVALID_INPUT", "periodKey and versionId required");
      await executeQuery<any>(
        `MERGE INTO SDP_INSUREME.PUBLIC.FACT_PERIOD_LOCK AS t
         USING (SELECT ? AS pk, ? AS vid, ? AS lk, ? AS rsn) AS s
         ON t.period_key = s.pk AND t.version_id = s.vid
         WHEN MATCHED THEN UPDATE SET is_locked = s.lk::BOOLEAN,
           locked_by = CURRENT_USER(), locked_at = CURRENT_TIMESTAMP(), lock_reason = s.rsn
         WHEN NOT MATCHED THEN INSERT (period_key, version_id, is_locked, locked_by, locked_at, lock_reason)
           VALUES (s.pk, s.vid, s.lk::BOOLEAN, CURRENT_USER(), CURRENT_TIMESTAMP(), s.rsn)`,
        [String(periodKey), String(versionId), lock ? "TRUE" : "FALSE", String(reason || "")]
      );
    } else if (type === "entity") {
      if (!entityId || !versionId) return err("INVALID_INPUT", "entityId and versionId required");
      await executeQuery<any>(
        `MERGE INTO SDP_INSUREME.PUBLIC.FACT_ENTITY_LOCK AS t
         USING (SELECT ? AS eid, ? AS vid, ? AS lk, ? AS rsn) AS s
         ON t.entity_id = s.eid AND t.version_id = s.vid
         WHEN MATCHED THEN UPDATE SET is_locked = s.lk::BOOLEAN,
           locked_by = CURRENT_USER(), locked_at = CURRENT_TIMESTAMP(), lock_reason = s.rsn
         WHEN NOT MATCHED THEN INSERT (entity_id, version_id, is_locked, locked_by, locked_at, lock_reason)
           VALUES (s.eid, s.vid, s.lk::BOOLEAN, CURRENT_USER(), CURRENT_TIMESTAMP(), s.rsn)`,
        [String(entityId), String(versionId), lock ? "TRUE" : "FALSE", String(reason || "")]
      );
    } else {
      return err("INVALID_INPUT", "type must be 'period' or 'entity'");
    }

    return ok({ type, lock });
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
