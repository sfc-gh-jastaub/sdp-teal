import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(
      `SELECT event_id, cycle_id, event_type, event_name, start_date, end_date,
              entity_id, module_id, responsible_role, notification_days_before, is_auto_lock, color_hex
       FROM SDP_INSUREME.PUBLIC.DIM_PLANNING_CALENDAR ORDER BY cycle_id, start_date`
    );
    return ok((rows || []).map((r: any) => ({
      eventId: r.EVENT_ID, cycleId: r.CYCLE_ID, eventType: r.EVENT_TYPE,
      eventName: r.EVENT_NAME, startDate: r.START_DATE, endDate: r.END_DATE,
      entityId: r.ENTITY_ID, responsibleRole: r.RESPONSIBLE_ROLE,
      isAutoLock: r.IS_AUTO_LOCK, colorHex: r.COLOR_HEX,
    })));
  } catch (e) { return serverErr(e); }
}

export const GET = withLineage(GET_impl);
