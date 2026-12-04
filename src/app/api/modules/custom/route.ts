import { NextRequest } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl() {
  try {
    const rows = await executeQuery<any>(
      `SELECT module_id, module_name, description, icon, nav_order, layout_json, required_permission, ai_agent_id, is_active, created_by, created_at
       FROM SDP_INSUREME.PUBLIC.DIM_CUSTOM_MODULE ORDER BY nav_order`
    );
    return ok((rows || []).map((r: any) => ({
      moduleId: r.MODULE_ID, moduleName: r.MODULE_NAME, description: r.DESCRIPTION,
      icon: r.ICON, navOrder: r.NAV_ORDER, layout: r.LAYOUT_JSON, isActive: r.IS_ACTIVE,
    })));
  } catch (e) { return serverErr(e); }
}

async function POST_impl(req: NextRequest) {
  try {
    const { moduleName, icon, description, layout, requiredPermission, aiAgentId } = await req.json();
    if (!moduleName) return err("INVALID_INPUT", "moduleName is required");
    const moduleId = moduleName.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    const maxOrder = await executeQuery<any>(
      `SELECT COALESCE(MAX(nav_order), 0) + 1 AS next_order FROM SDP_INSUREME.PUBLIC.DIM_CUSTOM_MODULE`
    );
    await executeQuery<any>(
      `INSERT INTO SDP_INSUREME.PUBLIC.DIM_CUSTOM_MODULE (module_id, module_name, description, icon, nav_order, layout_json, required_permission, ai_agent_id, created_by)
       VALUES ('${moduleId}', '${moduleName.replace(/'/g, "''")}', '${(description || "").replace(/'/g, "''")}', '${icon || "layout-dashboard"}', ${maxOrder?.[0]?.NEXT_ORDER || 0}, PARSE_JSON('${JSON.stringify(layout || {}).replace(/'/g, "\\'")}'), ${requiredPermission ? `'${requiredPermission}'` : "NULL"}, ${aiAgentId ? `'${aiAgentId}'` : "NULL"}, CURRENT_USER())`
    );
    return ok({ moduleId, action: "created" });
  } catch (e) { return serverErr(e); }
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
