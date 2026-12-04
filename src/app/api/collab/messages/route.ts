import { NextRequest } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";
import { T_MESSAGE } from "@/lib/collab/server";

import { withLineage } from "@/lib/lineage";
export const dynamic = "force-dynamic";

/** GET ?channelId=&limit= — delivery log (newest first). */
async function GET_impl(req: NextRequest) {
  try {
    const channelId = req.nextUrl.searchParams.get("channelId");
    const limit = Math.min(Math.max(Number(req.nextUrl.searchParams.get("limit")) || 50, 1), 200);
    const rows = await executeQuery<any>(
      `SELECT message_id, channel_id, event_type, title, mode, status, http_status, error, sent_by, sent_at
         FROM ${T_MESSAGE}
        WHERE (? IS NULL OR channel_id = ?)
        ORDER BY sent_at DESC LIMIT ${limit}`,
      [channelId, channelId]
    );
    return ok(rows.map(r => ({
      messageId: r.MESSAGE_ID, channelId: r.CHANNEL_ID, eventType: r.EVENT_TYPE, title: r.TITLE, mode: r.MODE,
      status: r.STATUS, httpStatus: r.HTTP_STATUS, error: r.ERROR, sentBy: r.SENT_BY, sentAt: r.SENT_AT,
    })));
  } catch (e) { return serverErr(e); }
}

export const GET = withLineage(GET_impl);
