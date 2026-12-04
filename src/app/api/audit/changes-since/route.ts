import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const hours = parseInt(sp.get("hours") || "48");
    const rows = await executeQuery(`
      SELECT module, COUNT(*) AS edit_count, COUNT(DISTINCT user_name) AS editors,
        SUM(CASE WHEN action = 'AI_ACCEPT' THEN 1 ELSE 0 END) AS ai_suggestions_accepted,
        SUM(delta) AS net_value_change, MAX(timestamp) AS latest_change
      FROM SDP_INSUREME.PUBLIC.FACT_AUDIT_TRAIL
      WHERE timestamp > DATEADD('hour', -${hours}, CURRENT_TIMESTAMP())
      GROUP BY module ORDER BY edit_count DESC
    `);
    if (!rows || rows.length === 0) {
      return NextResponse.json({ status: "ok", data: { editCount: 0, editors: 0, aiSuggestionsAccepted: 0, netValueChange: 0, latestChange: null } });
    }
    const totals = (rows as any[]).reduce((acc, r) => ({
      editCount: acc.editCount + (r.EDIT_COUNT || 0),
      editors: acc.editors + (r.EDITORS || 0),
      aiSuggestionsAccepted: acc.aiSuggestionsAccepted + (r.AI_SUGGESTIONS_ACCEPTED || 0),
      netValueChange: acc.netValueChange + (r.NET_VALUE_CHANGE || 0),
      latestChange: r.LATEST_CHANGE || acc.latestChange,
    }), { editCount: 0, editors: 0, aiSuggestionsAccepted: 0, netValueChange: 0, latestChange: null });
    return NextResponse.json({ status: "ok", data: totals });
  } catch (err: any) {
    return NextResponse.json({ status: "ok", data: { editCount: 0, editors: 0, aiSuggestionsAccepted: 0, netValueChange: 0, latestChange: null } });
  }
}

export const GET = withLineage(GET_impl);
