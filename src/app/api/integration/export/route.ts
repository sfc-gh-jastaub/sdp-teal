import { NextRequest } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function POST_impl(req: NextRequest) {
  try {
    const { versionId, targetFormat } = await req.json();
    if (!versionId) return err("INVALID_INPUT", "versionId required");
    const result = await executeQuery<any>(
      `CALL SDP_INSUREME.PUBLIC.PROC_EXPORT_APPROVED_PLAN('${versionId.replace(/'/g, "''")}', '${(targetFormat || "JSON").replace(/'/g, "''")}')`
    );
    return ok(result);
  } catch (e) { return serverErr(e); }
}

export const POST = withLineage(POST_impl);
