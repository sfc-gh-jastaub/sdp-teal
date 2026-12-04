"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Approval, AutonomyLevel, BotRun, StepRun } from "./types";
import { BOT_BY_ID, CLOSE_CHAIN, SNOWBOT_STORY } from "./catalog";
import { seedRuns, seedApprovals, buildStepRuns } from "./seed-runs";
import { emit, stampDecision } from "../collab/store";
import { apiFetch, IS_PAGES } from "../api-fetch";

// Client-side Snowbot state (simulated execution). Seeded history + anything the user
// does in the demo (runs, approvals, autonomy changes), persisted in localStorage so it
// survives navigation and works identically on App Runtime and the static build.
interface State {
  runs: BotRun[];
  approvals: Approval[];
  autonomy: Record<string, AutonomyLevel>;
  enabled: Record<string, boolean>;
  live: { runId: string; botId: string; stepIdx: number } | null;
}

const KEY = "sdp-snowbots-v1";
let state: State | null = null;
const listeners = new Set<() => void>();

function initial(): State {
  return { runs: seedRuns(), approvals: seedApprovals(), autonomy: {}, enabled: {}, live: null };
}

function load(): State {
  if (state) return state;
  if (typeof window === "undefined") return initial();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<State>;
      const seeded = initial();
      const extraRuns = (saved.runs ?? []).filter(r => !seeded.runs.some(s => s.runId === r.runId));
      state = {
        ...seeded,
        runs: [...extraRuns, ...seeded.runs].sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
        approvals: saved.approvals ?? seeded.approvals,
        autonomy: saved.autonomy ?? {}, enabled: saved.enabled ?? {}, live: null,
      };
      return state;
    }
  } catch { /* corrupt storage → reseed */ }
  state = initial();
  return state;
}

function set(next: State) {
  state = next;
  if (typeof window !== "undefined") {
    const seededIds = new Set(seedRuns().map(r => r.runId));
    const persist = { ...next, runs: next.runs.filter(r => !seededIds.has(r.runId)), live: null };
    try { window.localStorage.setItem(KEY, JSON.stringify(persist)); } catch { /* quota */ }
  }
  listeners.forEach(l => l());
}

const SERVER_SNAPSHOT = initial();
export function useSnowbots(): State {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, load, () => SERVER_SNAPSHOT);
}

export function autonomyOf(s: State, botId: string): AutonomyLevel { return s.autonomy[botId] ?? BOT_BY_ID[botId].autonomy; }
export function isEnabled(s: State, botId: string) { return s.enabled[botId] ?? true; }

export function setAutonomy(botId: string, level: AutonomyLevel) { const s = load(); set({ ...s, autonomy: { ...s.autonomy, [botId]: level } }); }
export function toggleEnabled(botId: string) { const s = load(); set({ ...s, enabled: { ...s.enabled, [botId]: !isEnabled(s, botId) } }); }

export function decide(approvalId: string, status: "approved" | "rejected", note?: string, via: { by?: string; platform?: "SLACK" | "TEAMS" | "APP"; remote?: boolean } = {}) {
  const s = load();
  const a = s.approvals.find(x => x.id === approvalId);
  if (!a || a.status !== "pending") return;
  const by = via.by ?? SNOWBOT_STORY.approver;
  const platform = via.platform ?? "APP";
  const approvals = s.approvals.map(x => x.id === approvalId ? { ...x, status, note, decidedBy: by, decidedAt: new Date().toISOString() } : x);
  const runs = a ? s.runs.map(r => r.runId === a.runId ? {
    ...r, status: status === "approved" ? "succeeded" as const : "failed" as const,
    summary: `${r.summary} · ${status === "approved" ? "approved" : "rejected"} by ${by}${platform !== "APP" ? ` via ${platform === "SLACK" ? "Slack" : "Teams"}` : ""}`,
    steps: r.steps.map(st => st.status === "waiting" ? { ...st, status: status === "approved" ? "ok" as const : "failed" as const, result: status === "approved" ? `Approved → executed` : `Rejected${note ? `: ${note}` : ""}` } : st),
  } : r) : s.runs;
  set({ ...s, approvals, runs });
  // Collaborate: stamp the chat cards, tell the channels, keep the audit row.
  stampDecision(approvalId, status, by, platform);
  emit({ type: "approval.decided", severity: status === "approved" ? "success" : "warning", source: a.botName, link: "/autopilot/ledger",
    title: `${status === "approved" ? "Approved" : "Rejected"}: ${a.title}`,
    summary: `${by}${platform !== "APP" ? ` (${platform === "SLACK" ? "Slack" : "Teams"})` : ""} ${status} this item${note ? ` — "${note}"` : ""}.`,
    approvalId });
  if (!IS_PAGES && !via.remote) {
    void apiFetch("/api/collab/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approvalId, decision: status, note, decidedBy: by, platform }) });
  }
}

export function resetSnowbots() {
  if (typeof window !== "undefined") window.localStorage.removeItem(KEY);
  set(initial());
}

const SPEED = 1; // step durationMs are already demo-paced

/** Replay one bot as a live run. Resolves with the finished run. */
export function runBot(botId: string, opts: { retry?: boolean } = {}): Promise<BotRun> {
  const bot = BOT_BY_ID[botId];
  const s0 = load();
  const autonomy = autonomyOf(s0, botId);
  const stopAtGate = autonomy === 3 && !!bot.approval;
  const now = new Date();
  const planned = buildStepRuns(bot, now, { retry: opts.retry, stopAtGate });
  const runId = `${bot.id}-live-${now.getTime()}`;
  const pending: StepRun[] = planned.map(p => ({ ...p, status: "pending" as const, result: "" }));
  const run: BotRun = { runId, botId, botName: bot.name, startedAt: now.toISOString(), finishedAt: "", status: "running", trigger: "Run now (demo)", credits: 0, hoursSaved: 0, summary: "Running…", steps: pending };
  set({ ...s0, runs: [run, ...s0.runs], live: { runId, botId, stepIdx: 0 } });

  return new Promise(resolve => {
    let i = 0;
    const tick = () => {
      const s = load();
      const cur = s.runs.find(r => r.runId === runId)!;
      if (i >= planned.length) {
        const done: BotRun = {
          ...cur, steps: planned, finishedAt: new Date().toISOString(),
          status: stopAtGate ? "awaiting_approval" : opts.retry ? "succeeded_with_retry" : "succeeded",
          credits: +(bot.creditsPerRun * (opts.retry ? 1.3 : 1)).toFixed(2), hoursSaved: bot.hoursPerRun,
          summary: planned[planned.length - 1].result,
        };
        let approvals = s.approvals;
        if (stopAtGate && bot.approval) {
          approvals = [{ id: `apr-${runId}`, botId, botName: bot.name, runId, raisedAt: new Date().toISOString(), status: "pending", ...bot.approval }, ...s.approvals.filter(a => !(a.botId === botId && a.status === "pending"))];
        }
        set({ ...s, runs: s.runs.map(r => r.runId === runId ? done : r), approvals, live: null });
        if (stopAtGate && bot.approval) {
          emit({ type: "approval.requested", severity: "warning", source: bot.name, approvalId: `apr-${runId}`, link: `/autopilot/inbox?approval=apr-${runId}`,
            title: bot.approval.title, summary: bot.approval.detail, facts: [{ label: "Impact", value: bot.approval.impact }, { label: "Approver", value: SNOWBOT_STORY.approver }] });
        } else {
          emit({ type: "snowbot.finding", severity: opts.retry ? "warning" : "success", source: bot.name, link: "/autopilot/ledger",
            title: `${bot.name} finished${opts.retry ? " (with retry)" : ""}`, summary: done.summary,
            facts: [{ label: "Hours saved", value: String(bot.hoursPerRun) }, { label: "Credits", value: String(done.credits) }] });
        }
        resolve(done);
        return;
      }
      const steps = cur.steps.map((st, k) => k < i ? { ...planned[k] } : k === i ? { ...st, status: "running" as const } : st);
      set({ ...s, runs: s.runs.map(r => r.runId === runId ? { ...cur, steps } : r), live: { runId, botId, stepIdx: i } });
      const ms = (planned[i].durationMs / 40) * SPEED;
      i++;
      setTimeout(tick, ms);
    };
    setTimeout(tick, 250);
  });
}

/** "Drop <close> actuals": plays the close chain in Task-Graph order. */
export async function dropCloseActuals(onStage?: (botId: string) => void) {
  for (const id of CLOSE_CHAIN) {
    onStage?.(id);
    await runBot(id, { retry: id === "close-sentinel" });
  }
  const pending = load().approvals.filter(a => a.status === "pending").length;
  emit({ type: "close.status", severity: "info", source: "Close chain", link: "/autopilot/control-tower",
    title: `${SNOWBOT_STORY.closeLabel} close chain complete`, summary: SNOWBOT_STORY.overnightNarrative,
    facts: [{ label: "Close day", value: SNOWBOT_STORY.closeDayLabel }, { label: "Waiting for approval", value: String(pending) }] });
  onStage?.("");
}

export function useMounted() { const [m, setM] = useState(false); useEffect(() => setM(true), []); return m; }
