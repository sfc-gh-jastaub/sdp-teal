import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { getTrace } from "@/lib/lineage";

// GET /api/lineage/trace?id=<x-sdp-lineage header>
// Returns the recorded queries for one API response, enriched with table metadata
// and the semantic view(s) that govern those tables. Deliberately NOT wrapped in
// withLineage (it would trace itself).
export const dynamic = "force-dynamic";

const DB = process.env.SNOWFLAKE_DATABASE || "SDP_INSUREME";
const TTL = 10 * 60 * 1000;

interface TableMeta { name: string; type?: string; rows?: number; lastAltered?: string; comment?: string; semanticViews: string[] }
type Catalogue = { at: number; svByTable: Map<string, string[]>; meta: Map<string, any> };
// On globalThis: shared by route bundles and kept across dev recompiles.
const g = globalThis as { __sdpLineageCatalogue?: Catalogue };

async function catalogue(): Promise<Catalogue> {
  const hit = g.__sdpLineageCatalogue;
  if (hit && Date.now() - hit.at < TTL) return hit;
  const svByTable = new Map<string, string[]>();
  const svs = await executeQuery<any>(`SHOW SEMANTIC VIEWS IN DATABASE ${DB}`);
  for (const sv of svs) {
    const fqn = `${sv.database_name}.${sv.schema_name}.${sv.name}`;
    const rows = await executeQuery<any>(
      `DESCRIBE SEMANTIC VIEW ${fqn} ->> SELECT "property_value" AS V FROM $1 WHERE "object_kind"='TABLE' AND "property"='BASE_TABLE_NAME'`
    );
    for (const r of rows) {
      const t = String(r.V || "").toUpperCase();
      svByTable.set(t, [...(svByTable.get(t) || []), fqn]);
    }
  }
  const meta = new Map<string, any>();
  const info = await executeQuery<any>(
    `SELECT TABLE_SCHEMA, TABLE_NAME, TABLE_TYPE, ROW_COUNT, LAST_ALTERED, COMMENT
       FROM ${DB}.INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA <> 'INFORMATION_SCHEMA'`
  );
  for (const r of info) {
    meta.set(`${r.TABLE_SCHEMA}.${r.TABLE_NAME}`.toUpperCase(), r);
    if (!meta.has(String(r.TABLE_NAME).toUpperCase())) meta.set(String(r.TABLE_NAME).toUpperCase(), r);
  }
  return (g.__sdpLineageCatalogue = { at: Date.now(), svByTable, meta });
}

function describe(name: string, c: Catalogue): TableMeta {
  const parts = name.split(".");
  const short = parts[parts.length - 1];
  const key2 = parts.slice(-2).join(".");
  const m = c.meta.get(key2) || c.meta.get(short);
  const fqn = parts.length === 3 ? name : m ? `${DB}.${m.TABLE_SCHEMA}.${m.TABLE_NAME}` : name;
  return {
    name: fqn,
    type: m?.TABLE_TYPE,
    rows: m?.ROW_COUNT != null ? Number(m.ROW_COUNT) : undefined,
    lastAltered: m?.LAST_ALTERED ? new Date(m.LAST_ALTERED).toISOString() : undefined,
    comment: m?.COMMENT || undefined,
    semanticViews: c.svByTable.get(short) || [],
  };
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") || "";
  const trace = getTrace(id);
  if (!trace) {
    return NextResponse.json({ error: "trace not found (expired or app restarted — reload the page)" }, { status: 404 });
  }
  let tables: TableMeta[] = [];
  try {
    const c = await catalogue();
    const names = [...new Set(trace.queries.flatMap(q => q.tables))];
    tables = names.map(n => describe(n, c));
  } catch {
    tables = [...new Set(trace.queries.flatMap(q => q.tables))].map(name => ({ name, semanticViews: [] }));
  }
  return NextResponse.json({
    data: {
      ...trace,
      database: DB,
      warehouse: process.env.SNOWFLAKE_WAREHOUSE || "SDP_INSUREME_WH",
      tables,
      semanticViews: [...new Set(tables.flatMap(t => t.semanticViews))],
    },
  });
}
