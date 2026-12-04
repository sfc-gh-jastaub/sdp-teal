export const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** True when running on the static GitHub Pages build (no API server). */
export const IS_PAGES = Boolean(process.env.NEXT_PUBLIC_BASE_PATH);

/**
 * Fetch wrapper that prefixes NEXT_PUBLIC_BASE_PATH and fails safe.
 * On the Pages build the static-api fetch shim serves build-time snapshots; misses return null
 * so the caller keeps its mock useState value.
 */
export async function apiFetch<T = unknown>(
  path: string,
  init?: RequestInit
): Promise<T | null> {
  try {
    const res = await fetch(`${BASE}${path}`, init);
    if (!res.ok) return null;
    const json = await res.json();
    if (json.error) return null;
    return json.data !== undefined ? json.data : json;
  } catch {
    return null;
  }
}

/** Snapshot file key for an /api URL — MUST match scripts/snapshot-api.mjs. */
export function staticApiKey(url: string): string {
  const u = new URL(url, "http://local");
  const route = u.pathname.replace(/^.*?\/api\//, "").replace(/\/+$/, "").replace(/\//g, "_");
  const query = [...u.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}-${v}`).join("_");
  return (route + (query ? `__${query}` : "")).replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 180);
}
