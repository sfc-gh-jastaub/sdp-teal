import { NextRequest } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";
import { COLLAB_CHANNELS } from "@/lib/collab/catalog";
import { EVENT_TYPES } from "@/lib/collab/events";
import { T_CHANNEL, collabMode, isAllowedWebhook, maskUrl, slackInteractive, collabAppUrl } from "@/lib/collab/server";

import { withLineage } from "@/lib/lineage";
export const dynamic = "force-dynamic";

const PLATFORMS = ["SLACK", "TEAMS"];

function cleanEvents(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((e): e is string => typeof e === "string" && (EVENT_TYPES as string[]).includes(e)) : [];
}

async function GET_impl() {
  try {
    const rows = await executeQuery<any>(
      `SELECT channel_id, platform, name, webhook_url, events, is_active, created_by, created_at FROM ${T_CHANNEL} ORDER BY platform, name`
    );
    const fromDb = rows.length > 0;
    const channels = fromDb
      ? rows.map(r => ({
          channelId: r.CHANNEL_ID, platform: r.PLATFORM, name: r.NAME,
          webhook: maskUrl(r.WEBHOOK_URL), hasWebhook: Boolean(r.WEBHOOK_URL),
          events: typeof r.EVENTS === "string" ? JSON.parse(r.EVENTS) : (r.EVENTS ?? []),
          isActive: r.IS_ACTIVE, createdBy: r.CREATED_BY, createdAt: r.CREATED_AT,
        }))
      : COLLAB_CHANNELS.map(c => ({ channelId: c.id, platform: c.platform, name: c.name, webhook: null, hasWebhook: false, events: c.events, isActive: true, createdBy: "seed", createdAt: null }));
    return ok(channels, { mode: collabMode(), source: fromDb ? "snowflake" : "catalog", interactive: slackInteractive(), appUrl: Boolean(collabAppUrl()) });
  } catch (e) { return serverErr(e); }
}

async function POST_impl(req: NextRequest) {
  try {
    const { platform, name, webhookUrl, events } = await req.json();
    if (!PLATFORMS.includes(platform)) return err("INVALID_INPUT", "platform must be SLACK or TEAMS");
    if (typeof name !== "string" || !name.trim() || name.length > 120) return err("INVALID_INPUT", "name required (max 120 chars)");
    if (webhookUrl && !isAllowedWebhook(webhookUrl)) return err("INVALID_INPUT", "webhookUrl must be an https Slack or Microsoft webhook URL");
    const channelId = `CH_${platform}_${Date.now().toString(36).toUpperCase()}`;
    await executeQuery(
      `INSERT INTO ${T_CHANNEL} (channel_id, platform, name, webhook_url, events) SELECT ?, ?, ?, ?, PARSE_JSON(?)::ARRAY`,
      [channelId, platform, name.trim(), webhookUrl || null, JSON.stringify(cleanEvents(events))]
    );
    return ok({ channelId, action: "created" });
  } catch (e) { return serverErr(e); }
}

async function PUT_impl(req: NextRequest) {
  try {
    const { channelId, isActive, webhookUrl, events } = await req.json();
    if (typeof channelId !== "string" || !channelId) return err("INVALID_INPUT", "channelId required");
    if (typeof isActive === "boolean") {
      await executeQuery(`UPDATE ${T_CHANNEL} SET is_active = ?::BOOLEAN WHERE channel_id = ?`, [isActive ? "TRUE" : "FALSE", channelId]);
    }
    if (webhookUrl !== undefined) {
      if (webhookUrl && !isAllowedWebhook(webhookUrl)) return err("INVALID_INPUT", "webhookUrl must be an https Slack or Microsoft webhook URL");
      await executeQuery(`UPDATE ${T_CHANNEL} SET webhook_url = ? WHERE channel_id = ?`, [webhookUrl || null, channelId]);
    }
    if (events !== undefined) {
      await executeQuery(`UPDATE ${T_CHANNEL} SET events = PARSE_JSON(?)::ARRAY WHERE channel_id = ?`, [JSON.stringify(cleanEvents(events)), channelId]);
    }
    return ok({ channelId, action: "updated" });
  } catch (e) { return serverErr(e); }
}

async function DELETE_impl(req: NextRequest) {
  try {
    const { channelId } = await req.json();
    if (typeof channelId !== "string" || !channelId) return err("INVALID_INPUT", "channelId required");
    await executeQuery(`DELETE FROM ${T_CHANNEL} WHERE channel_id = ?`, [channelId]);
    return ok({ channelId, action: "deleted" });
  } catch (e) { return serverErr(e); }
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
export const PUT = withLineage(PUT_impl);
export const DELETE = withLineage(DELETE_impl);
