"use client";
// GitHub Pages fetch shim: the static export has no API routes, so every /api/* call is
// served from JSON snapshots captured from the real routes at build time (scripts/snapshot-api.mjs).
// POST /api/agent-chat and /api/analyst answer from snapshotted question/response pairs
// (best word-overlap match); other writes return a demo success.
import { BASE, IS_PAGES, staticApiKey } from "@/lib/api-fetch";

type QA = { q: string; r: any };
const qaCache: Record<string, Promise<QA[]>> = {};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function apiPath(input: RequestInfo | URL): string | null {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const u = new URL(raw, window.location.href);
  if (u.origin !== window.location.origin) return null;
  const p = u.pathname.startsWith(BASE) ? u.pathname.slice(BASE.length) : u.pathname;
  return p.startsWith("/api/") ? p + u.search : null;
}

const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9$.%/ ]/g, " ").split(/\s+/).filter(w => w.length > 2));
function bestMatch(list: QA[], text: string): QA | undefined {
  const t = words(text);
  let best: QA | undefined, score = 0;
  for (const qa of list) {
    const q = words(qa.q);
    let n = 0; q.forEach(w => { if (t.has(w)) n++; });
    const s = n / Math.max(q.size, 1);
    if (s > score) { score = s; best = qa; }
  }
  return score >= 0.34 ? best : list.find(x => x.q === "__fallback__");
}

if (IS_PAGES && typeof window !== "undefined" && !(window as any).__staticApi) {
  (window as any).__staticApi = true;
  const realFetch = window.fetch.bind(window);
  const snapshot = (key: string) => realFetch(`${BASE}/static-api/${key}.json`);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = apiPath(input);
    if (!path) return realFetch(input as any, init);
    const method = (init?.method || (typeof input === "object" && "method" in input ? (input as Request).method : "GET")).toUpperCase();

    if (method === "POST" && (path.startsWith("/api/agent-chat") || path.startsWith("/api/analyst"))) {
      const key = path.startsWith("/api/analyst") ? "analyst-qa" : "agent-chat-qa";
      qaCache[key] = qaCache[key] || snapshot(key).then(r => r.json()).catch(() => []);
      let body: any = {};
      try { body = JSON.parse(String(init?.body || "{}")); } catch {}
      const hit = bestMatch(await qaCache[key], String(body.message || body.question || ""));
      return hit ? json(hit.r) : json({ error: "not available in demo" }, 404);
    }
    if (method !== "GET") return json({ success: true, ok: true, demo: true, status: "demo" });

    let res = await snapshot(staticApiKey(path));
    if (!res.ok && path.includes("?")) res = await snapshot(staticApiKey(path.split("?")[0]));
    return res.ok ? res : json({ error: "not available in demo" }, 404);
  };
}

export {};
