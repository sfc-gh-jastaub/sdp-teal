"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { card, Btn, SimBanner } from "@/components/snowbots/ui";
import { apiFetch, IS_PAGES, BASE } from "@/lib/api-fetch";
import { COLLAB_CHANNELS } from "@/lib/collab/catalog";
import { EVENT_LABELS, EVENT_TYPES, type CollabEventType } from "@/lib/collab/events";
import { toSlack, toTeams } from "@/lib/collab/render";
import { emit, setDockOpen, setPlatform, resetCollab } from "@/lib/collab/store";
import { SNOWBOT_STORY, SNOWBOT_CCY } from "@/lib/snowbots/catalog";

interface Channel { channelId: string; platform: "SLACK" | "TEAMS"; name: string; webhook: string | null; hasWebhook: boolean; events: string[]; isActive: boolean }
interface LogRow { messageId: string; channelId: string; eventType: string; title: string; mode: string; status: string; httpStatus: number | null; error: string | null; sentAt: string }

const th: React.CSSProperties = { textAlign: "left", fontSize: 10.5, textTransform: "uppercase", letterSpacing: 0.4, color: "var(--text-muted)", padding: "6px 8px", borderBottom: "1px solid var(--bg-card-border)" };
const td: React.CSSProperties = { fontSize: 12, padding: "7px 8px", borderBottom: "1px solid var(--bg-card-border)", color: "var(--text-primary)", verticalAlign: "top" };
const inp: React.CSSProperties = { fontSize: 12, padding: "6px 8px", borderRadius: 6, border: "1px solid var(--bg-card-border)", background: "var(--bg-card)", color: "var(--text-primary)" };
const h2: React.CSSProperties = { fontSize: 14, fontWeight: 700, color: "var(--text-primary)", marginBottom: 8 };

const SAMPLE = {
  type: "variance.breach" as CollabEventType, severity: "critical" as const, source: "Variance Sentinel", link: "/pnl",
  title: `${SNOWBOT_STORY.closeLabel} OpEx 6.2% above budget`,
  summary: `Operating expenses breached the ±5% tolerance. The Variance Explainer has drafted commentary; two entities explain 80% of the gap.`,
  facts: [{ label: "Variance", value: `+6.2% vs budget` }, { label: "Currency", value: SNOWBOT_CCY }],
};

export default function CollaboratePage() {
  const [channels, setChannels] = useState<Channel[]>(COLLAB_CHANNELS.map(c => ({ channelId: c.id, platform: c.platform, name: c.name, webhook: null, hasWebhook: false, events: c.events, isActive: true })));
  const [meta, setMeta] = useState<{ mode: string; source: string; interactive: boolean; appUrl: boolean }>({ mode: "simulated", source: "catalog", interactive: false, appUrl: false });
  const [log, setLog] = useState<LogRow[]>([]);
  const [hook, setHook] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string>("");
  const [add, setAdd] = useState<{ platform: "SLACK" | "TEAMS"; name: string; webhookUrl: string }>({ platform: "SLACK", name: "", webhookUrl: "" });
  const [preview, setPreview] = useState<"SLACK" | "TEAMS">("SLACK");

  const refresh = useCallback(async () => {
    if (IS_PAGES) return;
    const res = await fetch(`${BASE}/api/collab/channels`).then(r => r.ok ? r.json() : null).catch(() => null);
    if (res?.data) { setChannels(res.data); setMeta({ mode: res.mode, source: res.source, interactive: res.interactive, appUrl: res.appUrl }); }
    const l = await apiFetch<LogRow[]>("/api/collab/messages?limit=30");
    if (l) setLog(l);
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  async function call(method: string, body: object, done: string) {
    const r = await fetch(`${BASE}${method === "SEND" ? "/api/collab/send" : "/api/collab/channels"}`, { method: method === "SEND" ? "POST" : method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(x => x.json()).catch(() => null);
    setMsg(r?.status === "ok" ? done : `Failed: ${r?.error?.message ?? "no response"}`);
    void refresh();
    return r;
  }

  const toggleEvent = (ch: Channel, ev: string) => {
    const events = ch.events.includes(ev) ? ch.events.filter(e => e !== ev) : [...ch.events, ev];
    void call("PUT", { channelId: ch.channelId, events }, `Updated subscriptions for ${ch.name}`);
  };

  const previewPayload = preview === "SLACK" ? toSlack({ ...SAMPLE, id: "preview", at: new Date().toISOString() }, { appUrl: "https://<your-sdp-app-url>" })
    : toTeams({ ...SAMPLE, id: "preview", at: new Date().toISOString() }, { appUrl: "https://<your-sdp-app-url>" });

  return <>
    <PageHeader title="Collaborate — Slack & Teams" subtitle="Push Snowbot findings, close status and approvals to the channels where Finance already works, and ask the finance agent from chat. Data and decisions stay in Snowflake." badge="Collaborate" sticky />
    <SimBanner>{meta.mode === "live"
      ? <>LIVE mode — events post to channel webhooks{meta.appUrl ? "" : " (set COLLAB_APP_URL for Open-in-SDP buttons)"}. Every message is still shown in the in-app dock.</>
      : <>channels are previewed in the in-app dock. Set <code>COLLAB_MODE=live</code> and add webhook URLs to post to real Slack / Teams.</>}</SimBanner>

    <div style={{ display: "flex", gap: 8, margin: "var(--space-4) 0", flexWrap: "wrap" }}>
      <Btn primary onClick={() => { setPlatform("SLACK"); setDockOpen(true); }}>Open Slack channel</Btn>
      <Btn primary onClick={() => { setPlatform("TEAMS"); setDockOpen(true); }}>Open Teams channel</Btn>
      <Btn onClick={() => { emit(SAMPLE); setDockOpen(true); }}>Simulate variance breach</Btn>
      <Btn onClick={() => { emit({ type: "forecast.published", severity: "success", source: "Rolling Forecast", link: "/scenarios", title: "Rolling forecast published", summary: `The latest forecast is promoted and locked. Approver: ${SNOWBOT_STORY.approver}.` }); setDockOpen(true); }}>Simulate forecast release</Btn>
      <Link href="/autopilot/control-tower" style={{ fontSize: 12, alignSelf: "center", color: "var(--accent)" }}>Replay the {SNOWBOT_STORY.closeLabel} close → approval cards appear in chat</Link>
      <span style={{ flex: 1 }} />
      <Btn small onClick={() => { resetCollab(); setMsg("Channel history reset"); }}>Reset chat history</Btn>
    </div>
    {msg && <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 10 }}>{msg}</div>}

    <div style={{ ...card, marginBottom: "var(--space-5)" }}>
      <div style={h2}>Channels <span style={{ fontSize: 11, fontWeight: 400, color: "var(--text-muted)" }}>· source: {meta.source === "snowflake" ? "DIM_COLLAB_CHANNEL" : "catalog (run db/63_collab.sql)"}</span></div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>Platform</th><th style={th}>Channel</th><th style={th}>Events</th><th style={th}>Webhook</th><th style={th}>Active</th><th style={th}></th></tr></thead>
          <tbody>{channels.map(ch => <tr key={ch.channelId}>
            <td style={td}><b>{ch.platform === "SLACK" ? "Slack" : "Teams"}</b></td>
            <td style={td}>{ch.name}</td>
            <td style={td}><div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>{EVENT_TYPES.map(ev => {
              const on = ch.events.length === 0 || ch.events.includes(ev);
              return <button key={ev} disabled={IS_PAGES || meta.source !== "snowflake"} onClick={() => toggleEvent(ch, ev)}
                style={{ fontSize: 10, borderRadius: 10, padding: "2px 7px", cursor: "pointer", border: "1px solid var(--bg-card-border)", background: on ? "var(--accent)" : "transparent", color: on ? "#fff" : "var(--text-muted)" }}>{EVENT_LABELS[ev]}</button>;
            })}</div></td>
            <td style={td}>
              <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>{ch.webhook ?? "— simulated only"}</div>
              {meta.source === "snowflake" && <div style={{ display: "flex", gap: 4 }}>
                <input style={{ ...inp, width: 220 }} type="password" autoComplete="off" placeholder={ch.platform === "SLACK" ? "https://hooks.slack.com/services/…" : "https://…webhook.office.com/… or Workflows URL"}
                  value={hook[ch.channelId] ?? ""} onChange={e => setHook(h => ({ ...h, [ch.channelId]: e.target.value }))} />
                <Btn small onClick={() => { void call("PUT", { channelId: ch.channelId, webhookUrl: hook[ch.channelId] ?? "" }, `Webhook saved for ${ch.name}`); setHook(h => ({ ...h, [ch.channelId]: "" })); }}>Save</Btn>
              </div>}
            </td>
            <td style={td}><input type="checkbox" checked={ch.isActive} disabled={IS_PAGES || meta.source !== "snowflake"} onChange={() => void call("PUT", { channelId: ch.channelId, isActive: !ch.isActive }, `${ch.name} ${ch.isActive ? "paused" : "activated"}`)} /></td>
            <td style={td}><div style={{ display: "flex", gap: 4 }}>
              <Btn small disabled={IS_PAGES} onClick={() => void call("SEND", { test: true, channelId: ch.channelId }, `Test sent to ${ch.name} (${meta.mode})`)}>Send test</Btn>
              {meta.source === "snowflake" && <Btn small onClick={() => { if (confirm(`Remove ${ch.name}?`)) void call("DELETE", { channelId: ch.channelId }, `${ch.name} removed`); }}>Remove</Btn>}
            </div></td>
          </tr>)}</tbody>
        </table>
      </div>
      {meta.source === "snowflake" && !IS_PAGES && <div style={{ display: "flex", gap: 6, marginTop: 10, alignItems: "center", flexWrap: "wrap" }}>
        <select style={inp} value={add.platform} onChange={e => setAdd(a => ({ ...a, platform: e.target.value as "SLACK" | "TEAMS" }))}><option value="SLACK">Slack</option><option value="TEAMS">Teams</option></select>
        <input style={{ ...inp, width: 180 }} placeholder="Channel name" value={add.name} maxLength={120} onChange={e => setAdd(a => ({ ...a, name: e.target.value }))} />
        <input style={{ ...inp, width: 280 }} type="password" autoComplete="off" placeholder="Incoming webhook URL (optional)" value={add.webhookUrl} onChange={e => setAdd(a => ({ ...a, webhookUrl: e.target.value }))} />
        <Btn primary disabled={!add.name.trim()} onClick={() => { void call("POST", { ...add, events: [] }, `Channel ${add.name} added`); setAdd({ platform: add.platform, name: "", webhookUrl: "" }); }}>Add channel</Btn>
      </div>}
    </div>

    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-4)", marginBottom: "var(--space-5)" }}>
      <div style={card}>
        <div style={h2}>Ask the finance agent from Microsoft Teams <span style={{ fontSize: 10.5, fontWeight: 600, color: "#2BAC76" }}>GA</span></div>
        <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.6 }}>
          Snowflake&apos;s <b>Cortex Agents for Microsoft Teams &amp; M365 Copilot</b> app reuses this deployment&apos;s finance agent. You don&apos;t build a bot, and the agent runs with each user&apos;s own role, masking and row access policies.
          <ol style={{ paddingLeft: 18, margin: "8px 0" }}>
            <li>An Entra ID Global Admin grants consent to the two Snowflake apps (OAuth Resource and OAuth Client).</li>
            <li>ACCOUNTADMIN creates the <code>EXTERNAL_OAUTH</code> security integration (<code>db/63_collab.sql</code> section C).</li>
            <li>Each Entra user maps 1:1 to a Snowflake user (email or UPN). Their default (non-admin) role needs grants on the agent.</li>
            <li>Users install <b>Snowflake Cortex Agents</b> from the Teams store. A Snowflake admin connects the account, then users pick the finance agent.</li>
          </ol>
          <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Notes: requests are processed in Azure East US 2 (consent at setup); Entra ID is the only supported IdP (federate Okta); no Private Link; not available in sovereign regions.</span>
        </div>
      </div>
      <div style={card}>
        <div style={h2}>Slack</div>
        <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.6 }}>
          <ol style={{ paddingLeft: 18, margin: "0 0 8px" }}>
            <li>Create a Slack app with <b>Incoming Webhooks</b>, add it to the channel, and paste the webhook URL above.</li>
            <li>Allow egress to <code>hooks.slack.com</code> for the app (<code>db/63_collab.sql</code> section B), then set <code>COLLAB_MODE=live</code> and <code>COLLAB_APP_URL</code>.</li>
            <li>Optional: <b>Approve / Reject</b> buttons inside Slack. Enable Interactivity with the request URL <code>/api/collab/action</code>, and set <code>SLACK_SIGNING_SECRET</code> and <code>COLLAB_PUBLIC_CALLBACK=true</code>. This needs a public ingress, because App Runtime sits behind Snowflake SSO.</li>
          </ol>
          Without step 3, approval cards include <b>Review &amp; approve in SDP</b>, which opens the Inbox on that item after SSO. Interactive status: <b>{meta.interactive ? "enabled" : "off"}</b>.
        </div>
      </div>
    </div>

    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-4)" }}>
      <div style={card}>
        <div style={{ ...h2, display: "flex", gap: 8, alignItems: "center" }}>Payload preview
          {(["SLACK", "TEAMS"] as const).map(p => <button key={p} onClick={() => setPreview(p)} style={{ fontSize: 10.5, borderRadius: 10, padding: "2px 8px", cursor: "pointer", border: "1px solid var(--bg-card-border)", background: preview === p ? "var(--accent)" : "transparent", color: preview === p ? "#fff" : "var(--text-muted)" }}>{p === "SLACK" ? "Slack Block Kit" : "Teams Adaptive Card"}</button>)}
        </div>
        <pre style={{ fontSize: 10.5, maxHeight: 300, overflow: "auto", background: "var(--bg-primary)", padding: 10, borderRadius: 6, color: "var(--text-secondary)" }}>{JSON.stringify(previewPayload, null, 2)}</pre>
      </div>
      <div style={card}>
        <div style={h2}>Delivery log <span style={{ fontSize: 11, fontWeight: 400, color: "var(--text-muted)" }}>· FACT_COLLAB_MESSAGE</span></div>
        {log.length === 0 ? <div style={{ fontSize: 12, color: "var(--text-muted)" }}>No messages logged yet{IS_PAGES ? " (static demo)" : ""}.</div> :
          <div style={{ maxHeight: 300, overflowY: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Time</th><th style={th}>Channel</th><th style={th}>Event</th><th style={th}>Status</th></tr></thead>
            <tbody>{log.map(l => <tr key={l.messageId}>
              <td style={td}>{l.sentAt ? new Date(l.sentAt).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}</td>
              <td style={td}>{channels.find(c => c.channelId === l.channelId)?.name ?? l.channelId}</td>
              <td style={td}>{l.title}<div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{EVENT_LABELS[l.eventType as CollabEventType] ?? l.eventType}</div></td>
              <td style={td}><b style={{ color: l.status === "FAILED" ? "var(--error)" : l.status === "SKIPPED" ? "var(--text-muted)" : "#2BAC76" }}>{l.status}</b> <span style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{l.mode}{l.httpStatus ? ` · ${l.httpStatus}` : ""}</span>{l.error && <div style={{ fontSize: 10.5, color: "var(--error)" }}>{l.error}</div>}</td>
            </tr>)}</tbody>
          </table></div>}
      </div>
    </div>
  </>;
}
