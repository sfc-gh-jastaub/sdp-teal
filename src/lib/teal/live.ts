// Live Snowflake data for the Teal demo (SDP_TEAL.DATA), loaded once by TealProvider from
// /api/teal/state. model.ts, signals.ts and messages.ts read it here and fall back to the config
// values when it has not loaded (or the API is down), so every screen always renders.
import type { BizId, Draft, Recipient } from "./types";

export interface LiveFact {
  cohort: number; excluded: number; eligible: number;
  l3: number; l2: number; l1: number; l3Cost: number; l2Cost: number; l1Cost: number;
  campaignCost: number; events: number; atRisk: number; atRiskLow: number; atRiskHigh: number;
  recovered: number; eventsRecovered: number; after: number; net: number; rangePct: number;
}

export interface LiveStep { stage: number; name: string; tool: string; at: string; key: string | null; reason: string | null }

export interface LiveRun {
  runId: string; status: string; at: string; secs: number | null;
  text: string | null; tools: string[]; error: string | null; ranAs: string | null;
  steps: LiveStep[];
}

export interface LiveBrief { summary: string; hazeRule: string; floodRule: string; floodDecision: string; model: string }

export interface LiveCampaign { hazeSetting: number | null; hazeSent: boolean; floodSetting: number | null; floodApproved: boolean; floodStatus: string | null }

export interface DemandPoint { ds: string; Forecast: number; Low: number; High: number; "Normal air": number }

/** The next best action email Snowflake sent the presenter when a campaign went out. */
export interface LiveEmail { to: string; subject: string; level: string; action: string; status: string; error: string | null }

export interface LiveData {
  facts: Record<string, LiveFact>;                    // "insurance|HAZE|7"
  psiActual: { ds: string; psi: number }[];           // real NEA PSI, 7-16 Oct
  psiPaths: Record<number, number[]>;                 // 14 days from 17 Oct, per setting
  demand: Record<string, DemandPoint[]>;              // "insurance|7"
  demandSeries: Record<BizId, string>;                // "Respiratory hospital visits"
  drafts: Record<string, Draft & { by: string }>;
  runs: Partial<Record<BizId, LiveRun>>;
  briefs: Partial<Record<BizId, LiveBrief>>;
  campaigns: Partial<Record<BizId, LiveCampaign>>;
  recipients: Record<string, Recipient[]>;            // "insurance|HAZE"
  rules: Record<string, { rule: string; action: string; unitCost: number }>;   // "insurance|HAZE|L3"
  emails: Record<string, LiveEmail>;                  // "insurance|FLOOD", only for campaigns that are active
  counts: Record<string, number>;                     // row counts for Under the hood
  role: string;
}

let LIVE: LiveData | null = null;

export function setLive(d: LiveData | null) { LIVE = d; }
export function live(): LiveData | null { return LIVE; }
export const factKey = (biz: BizId, scenario: string, setting: number) => `${biz}|${scenario}|${setting}`;

/** The agent's logged steps, shown on the story clock: the run starts at 05:42:00 and each step
 *  keeps its real elapsed time from the start of the run. */
export const AGENT_START = "05:42:00";
export function storyTime(msFromStart: number): string {
  const t = 5 * 3600 + 42 * 60 + Math.round(msFromStart / 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(t / 3600))}:${p(Math.floor((t % 3600) / 60))}:${p(t % 60)}`;
}
