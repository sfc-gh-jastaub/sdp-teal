import { NextRequest } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: NextRequest) {
  try {
    const source = req.nextUrl.searchParams.get("source");
    if (!source) return err("MISSING_PARAM", "Missing ?source= parameter");

    const validSources = [
      "PROC_MAPPING_DIAGNOSTIC_SAP", "PROC_MAPPING_DIAGNOSTIC_ORACLE",
      "PROC_MAPPING_DIAGNOSTIC_NETSUITE", "PROC_MAPPING_DIAGNOSTIC_D365",
      "PROC_MAPPING_DIAGNOSTIC_SAGE", "PROC_MAPPING_DIAGNOSTIC_WORKDAY",
      "PROC_MAPPING_DIAGNOSTIC_SUCCESSFACTORS",
    ];
    if (!validSources.includes(source)) return err("INVALID_SOURCE", `Invalid source: ${source}`);

    const rows = await executeQuery(`CALL SDP_INSUREME.PUBLIC.${source}()`);
    const result = rows?.[0]?.[source] ?? {};
    return ok(typeof result === "string" ? JSON.parse(result) : result);
  } catch (e: unknown) {
    return serverErr(e instanceof Error ? e.message : "Diagnostic failed");
  }
}

export const GET = withLineage(GET_impl);
