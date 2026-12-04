// Collaborate — render one CollabEvent as a Slack Block Kit payload and a Teams Adaptive Card.
// Single source for both the simulated dock (preview) and live webhook posts.
import type { CollabEvent, Severity } from "./events";

const SEV_EMOJI: Record<Severity, string> = { info: ":information_source:", success: ":white_check_mark:", warning: ":warning:", critical: ":rotating_light:" };
const SEV_TEAMS: Record<Severity, string> = { info: "Accent", success: "Good", warning: "Warning", critical: "Attention" };

/** Slack mrkdwn escaping (control characters only). */
export function slackEscape(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function absolute(appUrl: string | undefined, link?: string) {
  if (!link) return undefined;
  if (/^https?:\/\//.test(link)) return link;
  if (!appUrl) return undefined;
  return appUrl.replace(/\/+$/, "") + (link.startsWith("/") ? link : `/${link}`);
}

export interface RenderOpts {
  /** Public base URL of the SDP app (COLLAB_APP_URL). Without it, link buttons are omitted. */
  appUrl?: string;
  /** Slack interactive buttons need a public callback; otherwise approvals deep-link into SDP. */
  interactive?: boolean;
}

export function toSlack(e: CollabEvent, o: RenderOpts = {}) {
  const url = absolute(o.appUrl, e.link);
  const blocks: any[] = [
    { type: "header", text: { type: "plain_text", text: e.title.slice(0, 150), emoji: true } },
    { type: "section", text: { type: "mrkdwn", text: `${SEV_EMOJI[e.severity]} ${slackEscape(e.summary)}` } },
  ];
  if (e.facts?.length) {
    blocks.push({ type: "section", fields: e.facts.slice(0, 10).map(f => ({ type: "mrkdwn", text: `*${slackEscape(f.label)}*\n${slackEscape(f.value)}` })) });
  }
  const actions: any[] = [];
  if (e.approvalId && o.interactive) {
    actions.push(
      { type: "button", style: "primary", text: { type: "plain_text", text: "Approve" }, action_id: "sdp_approve", value: e.approvalId },
      { type: "button", style: "danger", text: { type: "plain_text", text: "Reject" }, action_id: "sdp_reject", value: e.approvalId },
    );
  }
  if (url) actions.push({ type: "button", text: { type: "plain_text", text: e.approvalId && !o.interactive ? "Review & approve in SDP" : "Open in SDP" }, url, action_id: "sdp_open" });
  if (actions.length) blocks.push({ type: "actions", elements: actions });
  blocks.push({ type: "context", elements: [{ type: "mrkdwn", text: `${slackEscape(e.source)} · Snowplan Decision Platform` }] });
  return { text: `${e.title}: ${e.summary}`.slice(0, 3000), blocks };
}

export function toTeams(e: CollabEvent, o: RenderOpts = {}) {
  const url = absolute(o.appUrl, e.link);
  const body: any[] = [
    { type: "TextBlock", text: e.title, weight: "Bolder", size: "Medium", wrap: true, color: SEV_TEAMS[e.severity] },
    { type: "TextBlock", text: e.summary, wrap: true },
  ];
  if (e.facts?.length) body.push({ type: "FactSet", facts: e.facts.map(f => ({ title: f.label, value: f.value })) });
  body.push({ type: "TextBlock", text: `${e.source} · Snowplan Decision Platform`, isSubtle: true, size: "Small", wrap: true });
  // Teams incoming webhooks / Workflows only support OpenUrl actions — approvals deep-link into SDP (SSO).
  const actions = url ? [{ type: "Action.OpenUrl", title: e.approvalId ? "Review & approve in SDP" : "Open in SDP", url }] : [];
  return {
    type: "message",
    attachments: [{
      contentType: "application/vnd.microsoft.card.adaptive",
      contentUrl: null,
      content: { $schema: "http://adaptivecards.io/schemas/adaptive-card.json", type: "AdaptiveCard", version: "1.4", body, actions },
    }],
  };
}
