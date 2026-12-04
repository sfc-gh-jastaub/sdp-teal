import { NextRequest } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function POST_impl(req: NextRequest) {
  try {
    const { targetVersionId } = await req.json();
    if (!targetVersionId) return err("INVALID_INPUT", "targetVersionId is required");

    // Get the target version's config
    const target = await executeQuery<any>(
      `SELECT config_json, version_number FROM SDP_INSUREME.PUBLIC.FACT_CONFIG_VERSION WHERE config_version_id = '${targetVersionId.replace(/'/g, "''")}'`
    );
    if (!target || target.length === 0) return err("NOT_FOUND", "Version not found");

    // Create a new version (rollback = new version with old config)
    const maxVer = await executeQuery<any>(
      `SELECT COALESCE(MAX(version_number), 0) + 1 AS next_ver FROM SDP_INSUREME.PUBLIC.FACT_CONFIG_VERSION`
    );
    const nextVer = maxVer?.[0]?.NEXT_VER || 1;
    const newId = `CFG_V${nextVer}_${Date.now()}`;

    // Unset current flag on all versions
    await executeQuery<any>(
      `UPDATE SDP_INSUREME.PUBLIC.FACT_CONFIG_VERSION SET is_current = FALSE WHERE is_current = TRUE`
    );

    // Insert rollback version
    await executeQuery<any>(
      `INSERT INTO SDP_INSUREME.PUBLIC.FACT_CONFIG_VERSION (config_version_id, version_number, config_json, change_summary, changed_by, is_current, parent_version_id, change_type)
       VALUES ('${newId}', ${nextVer}, (SELECT config_json FROM SDP_INSUREME.PUBLIC.FACT_CONFIG_VERSION WHERE config_version_id = '${targetVersionId.replace(/'/g, "''")}'),
               'Rollback to v${target[0].VERSION_NUMBER}', CURRENT_USER(), TRUE, '${targetVersionId.replace(/'/g, "''")}', 'ROLLBACK')`
    );

    return ok({ newVersionId: newId, rolledBackTo: target[0].VERSION_NUMBER });
  } catch (e) { return serverErr(e); }
}

export const POST = withLineage(POST_impl);
