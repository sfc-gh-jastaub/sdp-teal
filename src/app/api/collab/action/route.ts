import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";
import { ok, err, serverErr } from "@/lib/api-envelope";
import { newId } from "@/lib/collab/events";
import { T_ACTION, verifySlackSignature, postWebhook } from "@/lib/collab/server";

import { withLineage } from "@/lib/lineage";
export const dynamic = "force-dynamic";

const DECISIONS: Record<string, "approved" | "rejected"> = { sdp_approve: "approved", sdp_reject: "rejected", approved: "approved", rejected: "rejected" };

async function record(approvalId: string, decision: "approved" | "rejected", decidedBy: string, platform: string, note: string | null) {
  await executeQuery(
    `INSERT INTO ${T_ACTION} (action_id, approval_id, decision, decided_by, platform, note) SELECT ?, ?, ?, ?, ?, ?`,
    [newId("ca"), approvalId.slice(0, 160), decision, decidedBy.slice(0, 200), platform, note ? note.slice(0, 500) : null]
  );
}

/**
 * POST (application/x-www-form-urlencoded) — Slack interactivity callback. Verified with
 *   SLACK_SIGNING_SECRET; needs a public ingress (App Runtime is behind Snowflake SSO — see 13-collaborate.md).
 * POST (application/json) { approvalId, decision, note? } — decision taken inside SDP or the simulated dock (audit trail).
 */
async function POST_impl(req: NextRequest) {
  try {
    const ctype = req.headers.get("content-type") || "";
    if (ctype.includes("application/x-www-form-urlencoded")) {
      const raw = await req.text();
      const valid = verifySlackSignature(raw, req.headers.get("x-slack-request-timestamp"), req.headers.get("x-slack-signature"), process.env.SLACK_SIGNING_SECRET);
      if (!valid) return NextResponse.json({ error: "invalid signature" }, { status: 401 });
      const payload = JSON.parse(new URLSearchParams(raw).get("payload") || "{}");
      const action = payload.actions?.[0];
      const decision = DECISIONS[action?.action_id];
      if (!decision || typeof action?.value !== "string") return new NextResponse(null, { status: 200 }); // e.g. "Open in SDP" link click
      const by = payload.user?.name || payload.user?.username || payload.user?.id || "Slack user";
      await record(action.value, decision, `${by} (Slack)`, "SLACK", null);
      if (typeof payload.response_url === "string") {
        await postWebhook(payload.response_url, {
          replace_original: false,
          text: `${decision === "approved" ? ":white_check_mark: Approved" : ":x: Rejected"} by ${by}. SDP will apply it on next sync.`,
        });
      }
      return new NextResponse(null, { status: 200 });
    }

    const { approvalId, decision, note, decidedBy, platform } = await req.json();
    if (typeof approvalId !== "string" || !approvalId) return err("INVALID_INPUT", "approvalId required");
    const d = DECISIONS[decision];
    if (!d) return err("INVALID_INPUT", "decision must be approved or rejected");
    await record(approvalId, d, typeof decidedBy === "string" && decidedBy ? decidedBy : "SDP user", ["SLACK", "TEAMS"].includes(platform) ? platform : "APP", typeof note === "string" ? note : null);
    return ok({ approvalId, decision: d });
  } catch (e) { return serverErr(e); }
}

/** GET ?since=ISO — decisions taken in Slack/Teams, polled by the app to apply them to the Inbox. */
async function GET_impl(req: NextRequest) {
  try {
    const since = req.nextUrl.searchParams.get("since");
    const rows = await executeQuery<any>(
      `SELECT action_id, approval_id, decision, decided_by, platform, note, decided_at
         FROM ${T_ACTION}
        WHERE platform <> 'APP' AND (? IS NULL OR decided_at > TRY_TO_TIMESTAMP_NTZ(?))
        ORDER BY decided_at LIMIT 100`,
      [since, since]
    );
    return ok(rows.map(r => ({ actionId: r.ACTION_ID, approvalId: r.APPROVAL_ID, decision: r.DECISION, decidedBy: r.DECIDED_BY, platform: r.PLATFORM, note: r.NOTE, decidedAt: r.DECIDED_AT })));
  } catch (e) { return serverErr(e); }
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
