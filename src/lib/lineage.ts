// Server-side lineage tracing: every API route runs inside withLineage(), and every
// executeQuery() call inside it is recorded (SQL, binds, timing, rows, tables, query id).
// The response gets an `x-sdp-lineage` header; the client resolves it via /api/lineage/trace.
// Server-only (node:async_hooks) — never import from client components.
import { AsyncLocalStorage } from "node:async_hooks";

export interface QueryTrace {
  sql: string;
  binds: (string | number | null)[];
  ms: number;
  rows: number;
  queryId?: string;
  tables: string[];
  startedAt: string;
  error?: string;
  sample?: Record<string, unknown>[];
}

export interface RouteTrace {
  id: string;
  route: string;
  method: string;
  params: Record<string, string>;
  startedAt: string;
  ms: number;
  queries: QueryTrace[];
  kind: "snowflake" | "app-computed";
  /** Set when the response came from an app cache: when the underlying queries actually ran. */
  cachedFrom?: string;
}

const MAX_TRACES = 500;
const MAX_SQL = 20_000;

// One store shared by every route bundle in the process.
const g = globalThis as any;
const als: AsyncLocalStorage<RouteTrace> = g.__sdpLineageAls || (g.__sdpLineageAls = new AsyncLocalStorage<RouteTrace>());
const store: Map<string, RouteTrace> = g.__sdpLineageStore || (g.__sdpLineageStore = new Map());
// Last trace that actually queried Snowflake, per method + route + params.
const lastLive: Map<string, RouteTrace> = g.__sdpLineageLive || (g.__sdpLineageLive = new Map());

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Fully-qualified-ish object names after FROM / JOIN (CTE names excluded). */
export function extractTables(sql: string): string[] {
  const clean = sql.replace(/--[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ").replace(/'(?:[^']|'')*'/g, "''");
  const ctes = new Set<string>();
  for (const m of clean.matchAll(/(?:\bWITH\b|,)\s*([A-Za-z_][\w$]*)\s+AS\s*\(/gi)) ctes.add(m[1].toUpperCase());
  const out = new Set<string>();
  for (const m of clean.matchAll(/\b(?:FROM|JOIN|INTO|MERGE\s+INTO|UPDATE|SEMANTIC_VIEW\s*\()\s+((?:"[^"]+"|[A-Za-z_][\w$]*)(?:\.(?:"[^"]+"|[A-Za-z_][\w$]*)){0,2})/gi)) {
    const name = m[1].replace(/"/g, "").toUpperCase();
    if (ctes.has(name) || /^(LATERAL|TABLE|VALUES|SELECT)$/.test(name)) continue;
    out.add(name);
  }
  return [...out];
}

/** Called by executeQuery for each statement. No-op outside a traced route. */
export function recordQuery(q: Omit<QueryTrace, "tables" | "sql"> & { sql: string }): void {
  const t = als.getStore();
  if (!t) return;
  t.queries.push({
    ...q,
    sql: q.sql.length > MAX_SQL ? q.sql.slice(0, MAX_SQL) + "\n-- …truncated" : q.sql.trim(),
    tables: extractTables(q.sql),
    sample: q.sample?.slice(0, 50),
  });
}

export function getTrace(id: string): RouteTrace | undefined {
  return store.get(id);
}

function keep(t: RouteTrace) {
  store.set(t.id, t);
  while (store.size > MAX_TRACES) store.delete(store.keys().next().value as string);
}

type Handler = (req: any, ctx?: any) => Promise<Response> | Response;

/** Wrap a route handler so its Snowflake queries are traced and the response is tagged. */
export function withLineage<H extends Handler>(handler: H, routeName?: string): H {
  const wrapped = async (req: any, ctx?: any) => {
    let route = routeName || "";
    let params: Record<string, string> = {};
    try {
      const u = new URL(req?.url || "", "http://local");
      route = route || u.pathname.replace(/^.*?(\/api\/)/, "$1");
      params = Object.fromEntries(u.searchParams.entries());
    } catch {}
    const trace: RouteTrace = {
      id: newId(), route, method: String(req?.method || "GET"), params,
      startedAt: new Date().toISOString(), ms: 0, queries: [], kind: "app-computed",
    };
    const t0 = Date.now();
    const res = await als.run(trace, () => handler(req, ctx));
    trace.ms = Date.now() - t0;
    trace.kind = trace.queries.length ? "snowflake" : "app-computed";
    // Served from an in-process cache: inherit the queries of the request that filled it.
    const key = `${trace.method} ${route}?${new URLSearchParams(params).toString()}`;
    const routeKey = `${trace.method} ${route}`;
    if (trace.queries.length) {
      lastLive.delete(key); lastLive.set(key, trace); lastLive.set(routeKey, trace);
      while (lastLive.size > MAX_TRACES) lastLive.delete(lastLive.keys().next().value as string);
    } else {
      // exact params first; else the latest live run of the same route (cache keyed differently)
      const src = lastLive.get(key) || lastLive.get(routeKey);
      if (src) { trace.queries = src.queries; trace.kind = "snowflake"; trace.cachedFrom = src.startedAt; }
    }
    keep(trace);
    try {
      res.headers.set("x-sdp-lineage", trace.id);
    } catch {
      // Immutable headers (e.g. proxied Response): return a copy carrying the header.
      const h = new Headers(res.headers);
      h.set("x-sdp-lineage", trace.id);
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
    }
    return res;
  };
  return wrapped as unknown as H;
}
