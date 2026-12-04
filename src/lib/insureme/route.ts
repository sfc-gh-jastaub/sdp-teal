// Server-only route wrapper for InsureMe API routes.
// - traces every query (lineage "i" panel) via withLineage
// - returns { status: "ok", data, meta: { role, ms } } so panel footers can show
//   "evaluated as OUTREACH_ANALYST · 486 ms"
// - any thrown error becomes { status: "error", error } with HTTP 500 (never a silent empty panel)
import { NextResponse } from "next/server";
import { withLineage } from "@/lib/lineage";
import { getCurrentRole } from "@/lib/snowflake";

export interface InsureMeMeta {
  role: string;
  ms: number;
  evaluatedAt: string;
}

type Handler<T> = (req: Request, ctx?: any) => Promise<T>;

export function insuremeRoute<T>(handler: Handler<T>, routeName?: string) {
  return withLineage(async (req: Request, ctx?: any) => {
    const t0 = Date.now();
    try {
      const data = await handler(req, ctx);
      const role = await getCurrentRole().catch(() => "UNKNOWN");
      const meta: InsureMeMeta = { role, ms: Date.now() - t0, evaluatedAt: new Date().toISOString() };
      return NextResponse.json({ status: "ok", data, meta });
    } catch (e: any) {
      const message = e instanceof Error ? e.message : String(e);
      console.error("[InsureMe API]", routeName || req.url, message);
      return NextResponse.json(
        { status: "error", error: { code: "QUERY_FAILED", message } },
        { status: 500 }
      );
    }
  }, routeName);
}

/** Read a JSON body without throwing on empty bodies. */
export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

/** Snowflake returns VARIANT columns as JSON strings through the Node driver; parse defensively. */
export function parseVariant<T = any>(v: unknown): T {
  if (typeof v === "string") {
    try { return JSON.parse(v) as T; } catch { return v as unknown as T; }
  }
  return v as T;
}

/** CALL returns one row whose single column is named after the procedure: take it whatever its name. */
export function callResult<T = any>(rows: Record<string, unknown>[]): T | null {
  const row = rows?.[0];
  if (!row) return null;
  const first = Object.values(row)[0];
  return first == null ? null : parseVariant<T>(first);
}
