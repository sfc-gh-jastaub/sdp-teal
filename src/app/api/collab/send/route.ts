import { NextRequest } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";
import { EVENT_TYPES, newId, type CollabEvent } from "@/lib/collab/events";
import { toSlack, toTeams } from "@/lib/collab/render";
import { T_CHANNEL, T_MESSAGE, collabMode, collabAppUrl, postWebhook, slackInteractive } from "@/lib/collab/server";

import { withLineage } from "@/lib/lineage";
export const dynamic = "force-dynamic";

const SEVERITIES = ["info", "success", "warning", "critical"];

function validEvent(e: any): e is CollabEvent {
  return e && typeof e === "object"
    && (EVENT_TYPES as string[]).includes(e.type)
    && typeof e.title === "string" && e.title.length <= 300
    && typeof e.summary === "string" && e.summary.length <= 3000
    && SEVERITIES.includes(e.severity)
    && (e.link === undefined || (typeof e.link === "string" && e.link.startsWith("/")));
}

/**
 * POST { event, channelIds? }  — log + (live mode) deliver to channel webhooks.
 * POST { test: true, channelId } — send a test card to one channel.
 */
async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    let event: CollabEvent;
    let channelIds: string[] | undefined;
    if (body.test) {
      if (typeof body.channelId !== "string") return err("INVALID_INPUT", "channelId required");
      event = { id: newId("test"), type: "share", severity: "info", source: "Collaborate settings", at: new Date().toISOString(), link: "/collaborate",
        title: "Test message from Snowplan Decision Platform", summary: "If you can read this, the channel is connected." };
      channelIds = [body.channelId];
    } else {
      if (!validEvent(body.event)) return err("INVALID_INPUT", "invalid event");
      event = body.event;
      channelIds = Array.isArray(body.channelIds) ? body.channelIds.filter((c: unknown) => typeof c === "string") : undefined;
    }

    const rows = await executeQuery<any>(`SELECT channel_id, platform, webhook_url, is_active FROM ${T_CHANNEL}`);
    const targets = rows.filter(r => r.IS_ACTIVE !== false && (!channelIds || channelIds.includes(r.CHANNEL_ID)));
    const mode = collabMode();
    const opts = { appUrl: collabAppUrl(), interactive: slackInteractive() };

    const results = [];
    for (const ch of targets) {
      const payload = ch.PLATFORM === "TEAMS" ? toTeams(event, opts) : toSlack(event, opts);
      let status = "SENT", http: number | null = null, error: string | null = null;
      if (mode === "live" && ch.WEBHOOK_URL) {
        const r = await postWebhook(ch.WEBHOOK_URL, payload);
        status = r.ok ? "SENT" : "FAILED"; http = r.status; error = r.error ?? null;
      } else if (mode === "live") {
        status = "SKIPPED"; error = "No webhook configured";
      }
      await executeQuery(
        `INSERT INTO ${T_MESSAGE} (message_id, channel_id, event_type, title, payload, mode, status, http_status, error)
         SELECT ?, ?, ?, ?, PARSE_JSON(?), ?, ?, ?, ?`,
        [newId("cm"), ch.CHANNEL_ID, event.type, event.title, JSON.stringify(payload), mode.toUpperCase(), status, http, error]
      );
      results.push({ channelId: ch.CHANNEL_ID, status, httpStatus: http, error });
    }
    return ok({ mode, delivered: results });
  } catch (e) { return serverErr(e); }
}

export const POST = withLineage(POST_impl);
