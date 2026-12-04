"use client";
// Client-side lineage registry. Wraps window.fetch (after the Pages static-api shim) and
// remembers every /api response on the current page with its x-sdp-lineage trace id.
// A chart/KPI panel then resolves "which response fed me" — declared (lineage prop) or
// matched by the numbers and labels it shows — and loads the server trace.
import { BASE, IS_PAGES, staticApiKey } from "@/lib/api-fetch";

export interface ApiCall {
  url: string;        // path + query, without BASE
  method: string;
  traceId?: string;
  at: number;
  page: string;       // pathname when called
  json?: unknown;
}

export type MatchKind = "declared" | "matched by values" | "all page queries";
export interface LineageMatch { calls: ApiCall[]; kind: MatchKind; score?: number }

const MAX_CALLS = 300;
const MAX_JSON_CHARS = 2_000_000;
const calls: ApiCall[] = [];

function currentPage(): string {
  const p = window.location.pathname;
  return (p.startsWith(BASE) ? p.slice(BASE.length) : p) || "/";
}

function apiPath(input: RequestInfo | URL): string | null {
  try {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const u = new URL(raw, window.location.href);
    if (u.origin !== window.location.origin) return null;
    const p = u.pathname.startsWith(BASE) ? u.pathname.slice(BASE.length) : u.pathname;
    return p.startsWith("/api/") && !p.startsWith("/api/lineage/") ? p + u.search : null;
  } catch { return null; }
}

if (typeof window !== "undefined" && !(window as any).__sdpLineage) {
  (window as any).__sdpLineage = true;
  const inner = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const res = await inner(input as any, init);
    const path = apiPath(input);
    if (!path) return res;
    const method = (init?.method || (typeof input === "object" && "method" in input ? (input as Request).method : "GET")).toUpperCase();
    const call: ApiCall = { url: path, method, traceId: res.headers.get("x-sdp-lineage") || undefined, at: Date.now(), page: currentPage() };
    calls.push(call);
    if (calls.length > MAX_CALLS) calls.shift();
    if ((res.headers.get("content-type") || "").includes("json")) {
      res.clone().text().then(t => { if (t.length < MAX_JSON_CHARS) { try { call.json = JSON.parse(t); } catch {} } }).catch(() => {});
    }
    return res;
  };
}

// ── value matching ────────────────────────────────────────────────────────────
const SCALES = [1, 1e3, 1e6, 1e9, 1e-3, 1e-6, 100, 0.01];
const UNIT: Record<string, number> = { pp: 1, bps: 1, k: 1e3, m: 1e6, mn: 1e6, b: 1e9, bn: 1e9, t: 1e12, "%": 1 };

/** "€1.2B", "-3.4%", "12,345", "£640M" → { n, tol } (tolerance from the digits shown). */
function parseFormatted(s: string): { n: number; tol: number } | null {
  const m = s.trim().match(/^[^\d+\-−]{0,4}([+\-−]?)\s*[^\d\s]{0,3}\s*(\d[\d,]*(?:\.\d+)?)\s*(bn|mn|pp|bps|[kmbt%])?(?![a-z])/i);
  if (!m || s.length > 24) return null;
  const digits = m[2].replace(/,/g, "");
  const dec = (digits.split(".")[1] || "").length;
  const mult = m[3] ? UNIT[m[3].toLowerCase()] ?? 1 : 1;
  const n = Number(digits) * mult * (m[1] === "-" || m[1] === "−" ? -1 : 1);
  return Number.isFinite(n) && n !== 0 ? { n, tol: 0.5 * Math.pow(10, -dec) * mult } : null;
}

type Num = { n: number; tol: number };
function collect(v: unknown, nums: Num[], strs: Set<string>, depth = 0) {
  if (depth > 8 || v == null) return;
  if (typeof v === "number") { if (Number.isFinite(v) && v !== 0) nums.push({ n: v, tol: Math.abs(v) * 0.005 }); return; }
  if (typeof v === "string") {
    const p = parseFormatted(v);
    if (p) nums.push(p);
    else if (v.length >= 2 && v.length <= 60) strs.add(v.toLowerCase());
    return;
  }
  if (Array.isArray(v)) { for (const x of v.slice(0, 2000)) collect(x, nums, strs, depth + 1); return; }
  if (typeof v === "object") for (const x of Object.values(v as object)) collect(x, nums, strs, depth + 1);
}

function score(chart: { nums: Num[]; strs: Set<string> }, json: unknown): number {
  const nums: Num[] = []; const strs = new Set<string>();
  collect(json, nums, strs);
  if (!nums.length && !strs.size) return 0;
  const pool = nums.map(x => x.n).sort((a, b) => a - b);
  const near = (target: number, tol: number) => {
    let lo = 0, hi = pool.length - 1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (pool[mid] < target - tol) lo = mid + 1; else hi = mid - 1; }
    return lo < pool.length && Math.abs(pool[lo] - target) <= tol;
  };
  let best = 0;
  for (const s of SCALES) {
    const hit = chart.nums.filter(({ n, tol }) => near(n * s, Math.max(tol * s, Math.abs(n * s) * 1e-6))).length;
    best = Math.max(best, chart.nums.length ? hit / chart.nums.length : 0);
  }
  const strHit = chart.strs.size ? [...chart.strs].filter(x => strs.has(x)).length / chart.strs.size : 0;
  return chart.nums.length ? 0.8 * best + 0.2 * strHit : strHit;
}

function pageCalls(): ApiCall[] {
  const page = currentPage();
  const seen = new Map<string, ApiCall>();
  // latest per URL+method; POSTs kept (agent chat / analyst answers carry chart data)
  for (const c of calls) if (c.page === page) seen.set(`${c.method} ${c.url}`, c);
  return [...seen.values()];
}

/** Which API response(s) fed a chart showing `data` (optionally declared via `declared`). */
export function resolveLineage(data: unknown, declared?: string | string[]): LineageMatch {
  const list = pageCalls();
  if (declared) {
    const want = (Array.isArray(declared) ? declared : [declared]).map(d => d.replace(BASE, ""));
    const hit = list.filter(c => want.some(w => c.url === w || c.url.split("?")[0] === w.split("?")[0]));
    if (hit.length) return { calls: hit, kind: "declared" };
  }
  const nums: Num[] = []; const strs = new Set<string>();
  collect(data, nums, strs);
  const ranked = list.map(c => ({ c, s: score({ nums, strs }, c.json) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
  if (ranked.length && ranked[0].s >= 0.35) {
    const top = ranked[0].s;
    return { calls: ranked.filter(x => x.s >= top - 0.05).slice(0, 3).map(x => x.c), kind: "matched by values", score: top };
  }
  return { calls: list.filter(c => c.method === "GET"), kind: "all page queries" };
}

// ── trace loading ─────────────────────────────────────────────────────────────
export interface TableInfo { name: string; type?: string; rows?: number; lastAltered?: string; comment?: string; semanticViews: string[] }
export interface QueryInfo { sql: string; binds: (string | number | null)[]; ms: number; rows: number; queryId?: string; tables: string[]; startedAt: string; error?: string; sample?: Record<string, unknown>[] }
export interface TraceInfo {
  id: string; route: string; method: string; params: Record<string, string>; startedAt: string; ms: number;
  kind: "snowflake" | "app-computed"; queries: QueryInfo[]; database?: string; warehouse?: string;
  tables: TableInfo[]; semanticViews: string[]; snapshot?: boolean; cachedFrom?: string;
}

export async function loadTrace(call: ApiCall): Promise<TraceInfo | null> {
  try {
    if (IS_PAGES) {
      const r = await fetch(`${BASE}/static-api/${staticApiKey(call.url)}.lineage.json`);
      if (!r.ok) return null;
      return { ...(await r.json()), snapshot: true };
    }
    if (!call.traceId) return null;
    const r = await fetch(`${BASE}/api/lineage/trace?id=${encodeURIComponent(call.traceId)}`);
    if (!r.ok) return null;
    return (await r.json()).data ?? null;
  } catch { return null; }
}
