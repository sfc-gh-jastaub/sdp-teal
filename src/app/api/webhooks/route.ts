import { NextRequest } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(
      `SELECT w.webhook_id, w.event_type, w.target_url, w.is_active, w.last_triggered, w.failure_count, w.created_by,
              (SELECT COUNT(*) FROM SDP_INSUREME.PUBLIC.FACT_WEBHOOK_DELIVERY d WHERE d.webhook_id = w.webhook_id) AS delivery_count,
              (SELECT COUNT(*) FROM SDP_INSUREME.PUBLIC.FACT_WEBHOOK_DELIVERY d WHERE d.webhook_id = w.webhook_id AND d.is_success = TRUE) AS success_count
       FROM SDP_INSUREME.PUBLIC.DIM_WEBHOOK w ORDER BY w.event_type, w.created_at`
    );
    return ok((rows || []).map((r: any) => ({
      webhookId: r.WEBHOOK_ID, eventType: r.EVENT_TYPE, targetUrl: r.TARGET_URL,
      isActive: r.IS_ACTIVE, lastTriggered: r.LAST_TRIGGERED, failureCount: r.FAILURE_COUNT,
      createdBy: r.CREATED_BY, deliveryCount: r.DELIVERY_COUNT, successCount: r.SUCCESS_COUNT,
    })));
  } catch (e) { return serverErr(e); }
}

async function POST_impl(req: NextRequest) {
  try {
    const { eventType, targetUrl, secret } = await req.json();
    if (!eventType || !targetUrl) return err("INVALID_INPUT", "eventType and targetUrl required");
    const webhookId = 'WH_' + eventType + '_' + Date.now();
    await executeQuery<any>(
      `INSERT INTO SDP_INSUREME.PUBLIC.DIM_WEBHOOK (webhook_id, event_type, target_url, secret, created_by)
       VALUES ('${webhookId}', '${eventType.replace(/'/g, "''")}', '${targetUrl.replace(/'/g, "''")}', '${(secret || "").replace(/'/g, "''")}', CURRENT_USER())`
    );
    return ok({ webhookId, action: "created" });
  } catch (e) { return serverErr(e); }
}

async function PUT_impl(req: NextRequest) {
  try {
    const { webhookId, isActive } = await req.json();
    if (!webhookId) return err("INVALID_INPUT", "webhookId required");
    await executeQuery<any>(
      `UPDATE SDP_INSUREME.PUBLIC.DIM_WEBHOOK SET is_active = ${isActive ? "TRUE" : "FALSE"} WHERE webhook_id = '${webhookId.replace(/'/g, "''")}'`
    );
    return ok({ webhookId, isActive });
  } catch (e) { return serverErr(e); }
}

async function DELETE_impl(req: NextRequest) {
  try {
    const { webhookId } = await req.json();
    if (!webhookId) return err("INVALID_INPUT", "webhookId required");
    await executeQuery<any>(
      `DELETE FROM SDP_INSUREME.PUBLIC.DIM_WEBHOOK WHERE webhook_id = '${webhookId.replace(/'/g, "''")}'`
    );
    return ok({ webhookId, action: "deleted" });
  } catch (e) { return serverErr(e); }
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
export const PUT = withLineage(PUT_impl);
export const DELETE = withLineage(DELETE_impl);
