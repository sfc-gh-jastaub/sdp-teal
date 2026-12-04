"use client";
// Client helpers for InsureMe API routes (envelope: { status, data, meta: { role, ms } }).
import { useCallback, useEffect, useState } from "react";

export interface Meta { role: string; ms: number; evaluatedAt: string }
export interface Envelope<T> { status: "ok" | "error"; data?: T; meta?: Meta; error?: { code: string; message: string } }

export async function getJson<T>(url: string): Promise<Envelope<T>> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    return (await res.json()) as Envelope<T>;
  } catch (e: any) {
    return { status: "error", error: { code: "NETWORK", message: String(e?.message || e) } };
  }
}

export async function postJson<T>(url: string, body?: unknown): Promise<Envelope<T>> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    return (await res.json()) as Envelope<T>;
  } catch (e: any) {
    return { status: "error", error: { code: "NETWORK", message: String(e?.message || e) } };
  }
}

/** Fetch on mount (and when `url` changes). `reload()` refetches. Pass null to skip. */
export function useInsureMe<T>(url: string | null) {
  const [state, setState] = useState<{ data?: T; meta?: Meta; error?: string; loading: boolean }>({ loading: !!url });
  const load = useCallback(async () => {
    if (!url) return;
    setState((s) => ({ ...s, loading: true }));
    const r = await getJson<T>(url);
    if (r.status === "ok") setState({ data: r.data, meta: r.meta, loading: false });
    else setState({ error: r.error?.message || "Request failed", loading: false });
  }, [url]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

export const fmtInt = (n: number | null | undefined) =>
  n == null || Number.isNaN(n) ? "—" : Math.round(n).toLocaleString("en-SG");

export const fmtSgd = (n: number | null | undefined, digits = 0) => {
  if (n == null || Number.isNaN(n)) return "—";
  const a = Math.abs(n);
  if (a >= 1e6) return `S$${(n / 1e6).toFixed(a >= 1e7 ? 1 : 2)}m`;
  if (a >= 1e3) return `S$${(n / 1e3).toFixed(digits || (a >= 1e5 ? 0 : 1))}k`;
  return `S$${n.toFixed(digits)}`;
};

export const fmtPct = (n: number | null | undefined, digits = 1) =>
  n == null || Number.isNaN(n) ? "—" : `${n.toFixed(digits)}%`;

/** Clock time only (screens never show the real date; the story date is fixed). */
export const fmtClock = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleTimeString("en-SG", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Singapore" });
};
