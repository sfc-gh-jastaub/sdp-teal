import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, serverErr } from "@/lib/api-envelope";

import { withLineage } from "@/lib/lineage";
const MAPPING_SOURCES = ["SAP", "ORACLE", "NETSUITE", "D365", "SAGE", "WORKDAY", "SUCCESSFACTORS"];

async function GET_impl() {
  try {
    const results: Record<string, unknown> = {};
    for (const source of MAPPING_SOURCES) {
      try {
        const rows = await executeQuery(
          `CALL SDP_INSUREME.PUBLIC.PROC_MAPPING_DIAGNOSTIC_${source}()`
        );
        results[source] = rows?.[0]?.["PROC_MAPPING_DIAGNOSTIC_" + source] ?? { status: "NOT_CONFIGURED" };
      } catch {
        results[source] = { status: "NOT_CONFIGURED", source_system: source };
      }
    }
    return ok(results);
  } catch (e: unknown) {
    return serverErr(e instanceof Error ? e.message : "Failed to fetch mapping statuses");
  }
}

export const GET = withLineage(GET_impl);
