"use client";
import { useSyncExternalStore } from "react";
import { apiFetch, IS_PAGES } from "../api-fetch";
import { COLLAB_CHANNELS, COLLAB_STORY, seedMessages } from "./catalog";
import { eventMatches, newId, type CollabEvent, type CollabMessage, type CollabPlatform } from "./events";

// Client-side Collaborate state: the simulated Slack/Teams feed shown in the chat dock.
// Every event is also sent to /api/collab/send, which logs it and — when COLLAB_MODE=live —
// posts it to the real channel webhooks. Persisted like the Snowbots store.

interface State {
  messages: CollabMessage[];
  platform: CollabPlatform;
  open: boolean;
  unread: number;
}

const KEY = "sdp-collab-v1";
let state: State | null = null;
const listeners = new Set<() => void>();

function initial(): State { return { messages: seedMessages(), platform: COLLAB_STORY.defaultPlatform, open: false, unread: 0 }; }

function load(): State {
  if (state) return state;
  if (typeof window === "undefined") return initial();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) { state = { ...initial(), ...(JSON.parse(raw) as Partial<State>), open: false }; return state; }
  } catch { /* corrupt → reseed */ }
  state = initial();
  return state;
}

function set(next: State) {
  state = next;
  if (typeof window !== "undefined") {
    try { window.localStorage.setItem(KEY, JSON.stringify({ ...next, messages: next.messages.slice(-200) })); } catch { /* quota */ }
  }
  listeners.forEach(l => l());
}

const SERVER_SNAPSHOT = initial();
export function useCollab(): State {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, load, () => SERVER_SNAPSHOT);
}

export function setDockOpen(open: boolean) { const s = load(); set({ ...s, open, unread: open ? 0 : s.unread }); }
export function setPlatform(platform: CollabPlatform) { const s = load(); set({ ...s, platform }); }
export function channelFor(platform: CollabPlatform) { return COLLAB_CHANNELS.find(c => c.platform === platform)!; }

function push(msgs: CollabMessage[]) {
  const s = load();
  set({ ...s, messages: [...s.messages, ...msgs], unread: s.open ? 0 : s.unread + msgs.length });
}

/** Publish an event to every subscribed channel (simulated feed + server log / live webhook). */
export function emit(event: Omit<CollabEvent, "id" | "at"> & { id?: string; at?: string }, opts: { channelId?: string } = {}) {
  const ev: CollabEvent = { ...event, id: event.id ?? newId("ev"), at: event.at ?? new Date().toISOString() };
  const targets = COLLAB_CHANNELS.filter(c => opts.channelId ? c.id === opts.channelId : eventMatches(c.events, ev.type));
  push(targets.map(c => ({ id: newId("msg"), channelId: c.id, author: COLLAB_STORY.botName, isBot: true, event: ev, at: ev.at })));
  if (!IS_PAGES) {
    void apiFetch("/api/collab/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event: ev, channelIds: targets.map(c => c.id) }) });
  }
  return ev;
}

/** A human message typed in the dock composer. */
export function postText(channelId: string, text: string, author = COLLAB_STORY.me) {
  push([{ id: newId("msg"), channelId, author, isBot: false, text, at: new Date().toISOString() }]);
}

/** Stamp a decision on every approval card for this approval (any channel). */
export function stampDecision(approvalId: string, status: "approved" | "rejected", by: string, via: CollabPlatform | "APP") {
  const s = load();
  const at = new Date().toISOString();
  set({ ...s, messages: s.messages.map(m => m.event?.approvalId === approvalId && m.event.type === "approval.requested" && !m.decision ? { ...m, decision: { status, by, at, via } } : m) });
}

export function resetCollab() {
  if (typeof window !== "undefined") window.localStorage.removeItem(KEY);
  set(initial());
}
