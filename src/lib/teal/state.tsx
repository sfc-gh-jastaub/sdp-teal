"use client";

// Demo state for the Teal story. The business that is open is kept in localStorage; everything
// else lives in Snowflake (SDP_TEAL.DATA) and is loaded from /api/teal/state: the figures, the
// agent's overnight run, the AI brief and drafts, and whether each campaign was sent or approved.
// Buttons call /api/teal/action and then reload. "Reset demo" on the landing page calls RESET_DEMO.
// Hosted demo (GitHub Pages, IS_PAGES): the state is a snapshot captured from Snowflake at build
// time (scripts/build-try.sh) and the buttons save progress in this browser only; nothing is sent.
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { IS_PAGES } from "@/lib/api-fetch";
import { BUSINESSES } from "./businesses";
import { live, setLive, type LiveData } from "./live";
import type { BizId, Business } from "./types";

export interface CampaignState {
  hazeSetting: number | null;   // set by "Create campaign for selected cohort"
  hazeSentAt: string | null;    // story clock time, set by Approve & Send
  floodApprovedAt: string | null;
}

const KEY = "teal-demo-v2";
const TRY_KEY = "teal-try-campaigns-v1";   // hosted demo: campaign progress in this browser
const EMPTY: CampaignState = { hazeSetting: null, hazeSentAt: null, floodApprovedAt: null };
const INITIAL_CAMPAIGNS: Record<BizId, CampaignState> = { insurance: EMPTY, automotive: EMPTY, energy: EMPTY };

function loadTryCampaigns(): Record<BizId, CampaignState> {
  try { return { ...INITIAL_CAMPAIGNS, ...JSON.parse(localStorage.getItem(TRY_KEY) || "{}") }; } catch { return INITIAL_CAMPAIGNS; }
}

// Story clock: the brief was written at 05:40 and the agent ran at 05:42, so the presenter's
// actions get fixed morning times rather than the real clock.
const HAZE_SENT_AT = "08:12";
const FLOOD_APPROVED_AT = "08:15";

interface TealContextValue {
  ready: boolean;
  /** Snowflake data loaded (false = config fallback, e.g. API down). */
  connected: boolean;
  /** Hosted demo (GitHub Pages): snapshot data, progress saved in this browser only. */
  hosted: boolean;
  version: number;
  role: string;
  biz: Business;
  bizId: BizId;
  campaign: CampaignState;
  setBiz: (id: BizId) => void;
  planHaze: (setting: number) => void;
  sendHaze: () => void;
  approveFlood: () => void;
  reset: () => Promise<void>;
  redraft: (recipientId: string) => Promise<void>;
  rerunAgent: () => Promise<void>;
  refresh: () => Promise<void>;
}

const TealContext = createContext<TealContextValue | null>(null);

async function action(body: Record<string, unknown>) {
  const res = await fetch("/api/teal/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.status !== "ok") throw new Error(json?.error?.message || `Action failed (${res.status})`);
  return json.data;
}

function campaignsFrom(d: LiveData): Record<BizId, CampaignState> {
  const out = { ...INITIAL_CAMPAIGNS };
  for (const id of Object.keys(out) as BizId[]) {
    const c = d.campaigns[id];
    out[id] = {
      hazeSetting: c?.hazeSetting ?? null,
      hazeSentAt: c?.hazeSent ? HAZE_SENT_AT : null,
      floodApprovedAt: c?.floodApproved ? FLOOD_APPROVED_AT : null,
    };
  }
  return out;
}

export function TealProvider({ children }: { children: ReactNode }) {
  const [bizId, setBizId] = useState<BizId>("insurance");
  const [campaigns, setCampaigns] = useState<Record<BizId, CampaignState>>(INITIAL_CAMPAIGNS);
  const [ready, setReady] = useState(false);
  const [connected, setConnected] = useState(false);
  const [version, setVersion] = useState(0);

  const refresh = useCallback(async () => {
    try {
      // Hosted demo: the static-api shim serves the build-time snapshot for this URL.
      const res = await fetch("/api/teal/state", { cache: "no-store" });
      const json = await res.json();
      if (json?.status !== "ok") throw new Error(json?.error?.message || "state failed");
      setLive(json.data as LiveData);
      setCampaigns(IS_PAGES ? loadTryCampaigns() : campaignsFrom(json.data));
      setConnected(!IS_PAGES);
    } catch (e) {
      console.warn("[teal] Snowflake state not loaded, using config values:", e);
    } finally {
      setVersion((v) => v + 1);
    }
  }, []);

  // Read after mount so server and first client render match.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === "insurance" || saved === "automotive" || saved === "energy") setBizId(saved);
    } catch {}
    refresh().finally(() => setReady(true));
  }, [refresh]);

  const patch = useCallback((change: Partial<CampaignState>) =>
    setCampaigns((c) => {
      const next = { ...c, [bizId]: { ...c[bizId], ...change } };
      if (IS_PAGES) { try { localStorage.setItem(TRY_KEY, JSON.stringify(next)); } catch {} }
      return next;
    }), [bizId]);

  const value = useMemo<TealContextValue>(() => {
    const persona = BUSINESSES[bizId].persona.name;
    const biz = bizId.toUpperCase();
    // Update the screen at once, then do the real work in Snowflake and reload (live app only).
    const run = (body: Record<string, unknown>) => {
      if (IS_PAGES) return;
      action(body).then(refresh).catch((e) => console.error("[teal]", e));
    };
    const liveOnly = async () => { throw new Error("This runs live on Snowflake. The hosted demo shows the captured result."); };
    return {
      ready, connected, hosted: IS_PAGES, version, role: live()?.role ?? "",
      biz: BUSINESSES[bizId],
      bizId,
      campaign: campaigns[bizId],
      setBiz: (id) => { setBizId(id); try { localStorage.setItem(KEY, id); } catch {} },
      planHaze: (setting) => { patch({ hazeSetting: setting }); run({ op: "plan", biz, setting, persona }); },
      sendHaze: () => { patch({ hazeSentAt: HAZE_SENT_AT }); run({ op: "send", biz }); },
      approveFlood: () => { patch({ floodApprovedAt: FLOOD_APPROVED_AT }); run({ op: "approve", biz }); },
      reset: async () => {
        setCampaigns(INITIAL_CAMPAIGNS);
        if (IS_PAGES) { try { localStorage.removeItem(TRY_KEY); } catch {} return; }
        await action({ op: "reset" }).catch((e) => console.error("[teal]", e)); await refresh();
      },
      redraft: IS_PAGES ? liveOnly : async (recipientId) => { await action({ op: "redraft", recipientId }); await refresh(); },
      rerunAgent: IS_PAGES ? liveOnly : async () => { await action({ op: "rerun", biz }); await refresh(); },
      refresh,
    };
  }, [bizId, campaigns, connected, patch, ready, refresh, version]);

  return <TealContext.Provider value={value}>{children}</TealContext.Provider>;
}

export function useTeal() {
  const ctx = useContext(TealContext);
  if (!ctx) throw new Error("useTeal must be used inside TealProvider");
  return ctx;
}
