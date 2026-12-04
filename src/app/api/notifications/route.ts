import { NextRequest } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(
      `SELECT notification_id, event_type, title, body, link, is_read, created_at
       FROM SDP_INSUREME.PUBLIC.FACT_NOTIFICATION
       WHERE recipient_id = CURRENT_USER()
       ORDER BY created_at DESC LIMIT 50`
    );
    return ok((rows || []).map((r: any) => ({
      notificationId: r.NOTIFICATION_ID, eventType: r.EVENT_TYPE, title: r.TITLE,
      body: r.BODY, link: r.LINK, isRead: r.IS_READ, createdAt: r.CREATED_AT,
    })));
  } catch (e) { return serverErr(e); }
}

async function PUT_impl(req: NextRequest) {
  try {
    const body = await req.json();
    if (body.markAllRead) {
      await executeQuery<any>(
        `UPDATE SDP_INSUREME.PUBLIC.FACT_NOTIFICATION SET is_read = TRUE, read_at = CURRENT_TIMESTAMP()
         WHERE recipient_id = CURRENT_USER() AND is_read = FALSE`
      );
    } else if (body.notificationId) {
      await executeQuery<any>(
        `UPDATE SDP_INSUREME.PUBLIC.FACT_NOTIFICATION SET is_read = TRUE, read_at = CURRENT_TIMESTAMP()
         WHERE notification_id = '${body.notificationId.replace(/'/g, "''")}'`
      );
    }
    return ok({ action: "marked_read" });
  } catch (e) { return serverErr(e); }
}

export const GET = withLineage(GET_impl);
export const PUT = withLineage(PUT_impl);
