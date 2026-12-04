import { NextRequest } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(
      `SELECT plugin_id, plugin_name, version, author, description, is_active, installed_at
       FROM SDP_INSUREME.PUBLIC.DIM_PLUGIN ORDER BY plugin_name`
    );
    return ok((rows || []).map((r: any) => ({
      pluginId: r.PLUGIN_ID, pluginName: r.PLUGIN_NAME, version: r.VERSION,
      author: r.AUTHOR, description: r.DESCRIPTION, isActive: r.IS_ACTIVE, installedAt: r.INSTALLED_AT,
    })));
  } catch (e) { return serverErr(e); }
}

async function PUT_impl(req: NextRequest) {
  try {
    const { pluginId, isActive } = await req.json();
    await executeQuery<any>(
      `UPDATE SDP_INSUREME.PUBLIC.DIM_PLUGIN SET is_active = ${isActive ? "TRUE" : "FALSE"} WHERE plugin_id = '${pluginId.replace(/'/g, "''")}'`
    );
    return ok({ pluginId, isActive });
  } catch (e) { return serverErr(e); }
}

export const GET = withLineage(GET_impl);
export const PUT = withLineage(PUT_impl);
