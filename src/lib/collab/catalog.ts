import type { CollabMessage, CollabPlatform, CollabEventType } from "./events";
import { SNOWBOT_STORY, SNOWBOT_CCY } from "../snowbots/catalog";

// ─────────────────────────────────────────────────────────────────────────────
// CREATIVE FILE — Phase 4C-Collaborate rewrites channel names, people and seed
// messages with the customer storyline (see skill/template/13-collaborate.md).
// Approver / close label / currency come from the Snowbots catalog, so the two stay aligned.
// 4F check: grep -n "Sport Holding\|Intersport\|Erik\|Ingrid" must return empty after rewrite.
// ─────────────────────────────────────────────────────────────────────────────

export interface CollabChannel {
  id: string;
  platform: CollabPlatform;
  name: string;
  purpose: string;
  events: CollabEventType[];
}

export const COLLAB_CHANNELS: CollabChannel[] = [
  { id: "CH_SLACK_CLOSE", platform: "SLACK", name: "#group-fpa-close", purpose: "Group close cockpit — Snowbot findings, approvals, close status across the six markets",
    events: ["snowbot.finding", "approval.requested", "approval.decided", "close.status", "share", "agent.answer"] },
  { id: "CH_TEAMS_LEAD", platform: "TEAMS", name: "Group Finance Leadership", purpose: "CFO channel — approvals, NBP and CSM variance breaches, forecast releases",
    events: ["approval.requested", "approval.decided", "variance.breach", "forecast.published", "share", "agent.answer"] },
];

export const COLLAB_STORY = {
  /** Bot display name in the channel. */
  /** Platform the dock opens on (customer's primary collaboration tool). */
  defaultPlatform: "TEAMS" as "SLACK" | "TEAMS",
  botName: "SDP Autopilot",
  /** Agent mention handle used in the composer. */
  agentHandle: "@SDP",
  /** The human the demo user plays in the channel. */
  me: SNOWBOT_STORY.approver,
  /** Other humans that appear in the seeded thread. */
  people: ["Head of Group FP&A", "Group Financial Controller"],
  suggestions: [
    `Why is ${SNOWBOT_STORY.closeLabel} new business profit below budget?`,
    "Where does full-year adjusted operating profit land vs budget?",
    "Which markets drive the gap to double-digit NBP growth?",
  ],
};

/** Seeded channel history so the dock is never empty. Timestamps relative to SNOWBOT_STORY.demoNow. */
export function seedMessages(): CollabMessage[] {
  const t0 = new Date(SNOWBOT_STORY.demoNow).getTime();
  const at = (minAgo: number) => new Date(t0 - minAgo * 60_000).toISOString();
  return [
    { id: "seed-1", channelId: "CH_SLACK_CLOSE", author: COLLAB_STORY.botName, isBot: true, at: at(220),
      event: { id: "seed-ev-1", type: "close.status", severity: "info", source: "Close Sentinel", at: at(220), link: "/autopilot/control-tower",
        title: `${SNOWBOT_STORY.closeLabel} close started`, summary: `Actuals landed. ${SNOWBOT_STORY.sourceIssue}. Bots are reconciling now.`,
        facts: [{ label: "Close day", value: SNOWBOT_STORY.closeDayLabel }, { label: "Target", value: `WD+${SNOWBOT_STORY.closeDayTarget}` }] } },
    { id: "seed-2", channelId: "CH_SLACK_CLOSE", author: COLLAB_STORY.people[0], isBot: false, at: at(95),
      text: `Thanks — I'll review the variance commentary once it's drafted. Amounts in ${SNOWBOT_CCY}.` },
    { id: "seed-3", channelId: "CH_SLACK_CLOSE", author: COLLAB_STORY.botName, isBot: true, at: at(60),
      event: { id: "seed-ev-3", type: "snowbot.finding", severity: "success", source: "Variance Explainer", at: at(60), link: "/autopilot/ledger",
        title: "Overnight run complete", summary: SNOWBOT_STORY.overnightNarrative } },
    { id: "seed-4", channelId: "CH_TEAMS_LEAD", author: COLLAB_STORY.people[1], isBot: false, at: at(40),
      text: `Morning — please approve the ${SNOWBOT_STORY.closeLabel} items when the Inbox is ready (${SNOWBOT_STORY.approvalsHint}).` },
  ];
}
