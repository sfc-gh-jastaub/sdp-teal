// Collaborate — Slack / Microsoft Teams events. Pure types + helpers, safe on server and client.

export type CollabPlatform = "SLACK" | "TEAMS";

export type CollabEventType =
  | "snowbot.finding"
  | "approval.requested"
  | "approval.decided"
  | "close.status"
  | "variance.breach"
  | "forecast.published"
  | "agent.answer"
  | "share";

export const EVENT_LABELS: Record<CollabEventType, string> = {
  "snowbot.finding": "Snowbot finding",
  "approval.requested": "Approval requested",
  "approval.decided": "Approval decided",
  "close.status": "Close status",
  "variance.breach": "Variance breach",
  "forecast.published": "Forecast published",
  "agent.answer": "Agent answer",
  "share": "Shared from SDP",
};

export const EVENT_TYPES = Object.keys(EVENT_LABELS) as CollabEventType[];

export type Severity = "info" | "success" | "warning" | "critical";

export interface CollabEvent {
  id: string;
  type: CollabEventType;
  title: string;
  summary: string;
  severity: Severity;
  /** In-app path, e.g. /autopilot/inbox?approval=apr-… (no base path). */
  link?: string;
  /** Headline KPI shown as facts on the card. */
  facts?: { label: string; value: string }[];
  /** Present for approval.requested — renders Approve / Reject buttons. */
  approvalId?: string;
  /** Who / what raised it (bot name, user, agent). */
  source: string;
  at: string;
  /** Optional follow-up questions (agent.answer). */
  followUps?: string[];
  /** Mini bar chart shown in the simulated dock (live posts carry facts only). */
  bars?: { label: string; value: number }[];
  unit?: string;
}

/** One message in a (simulated) channel feed. */
export interface CollabMessage {
  id: string;
  channelId: string;
  author: string;
  isBot: boolean;
  text?: string;
  event?: CollabEvent;
  at: string;
  /** Decision stamped on an approval card after someone acted. */
  decision?: { status: "approved" | "rejected"; by: string; at: string; via: CollabPlatform | "APP" };
}

export function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function eventMatches(subscribed: string[] | null | undefined, type: CollabEventType) {
  return !subscribed || subscribed.length === 0 || subscribed.includes(type);
}
