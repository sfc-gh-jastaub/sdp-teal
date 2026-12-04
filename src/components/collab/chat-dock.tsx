"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquare, X, Send, Hash, Users, Check, Ban, ExternalLink } from "lucide-react";
import { apiFetch, IS_PAGES } from "@/lib/api-fetch";
import { useCollab, setDockOpen, setPlatform, channelFor, emit, postText } from "@/lib/collab/store";
import { COLLAB_STORY } from "@/lib/collab/catalog";
import { EVENT_LABELS, type CollabEvent, type CollabMessage, type CollabPlatform } from "@/lib/collab/events";
import { decide, useSnowbots } from "@/lib/snowbots/store";
import type { InsightAnswer } from "@/lib/insight";

// Slack / Teams chat dock — the simulated channel that mirrors what SDP posts to the
// real workspace. Approval cards act on the Snowbots Inbox; "@SDP …" asks the finance agent.

const THEME: Record<CollabPlatform, { name: string; accent: string; header: string; headerText: string; bubble: string }> = {
  SLACK: { name: "Slack", accent: "#4A154B", header: "#3F0E40", headerText: "#fff", bubble: "#F8F8F8" },
  TEAMS: { name: "Teams", accent: "#5B5FC7", header: "#464775", headerText: "#fff", bubble: "#F5F5F5" },
};
const SEV_BAR: Record<string, string> = { info: "#1D9BD1", success: "#2BAC76", warning: "#E8A33D", critical: "#E01E5A" };

function hhmm(iso: string) { return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }); }

function MiniBars({ bars, unit, color }: { bars: { label: string; value: number }[]; unit?: string; color: string }) {
  const max = Math.max(...bars.map(b => Math.abs(b.value)), 1);
  return <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 3 }}>
    {bars.slice(0, 6).map(b => <div key={b.label} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10.5 }}>
      <span style={{ width: 92, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "#555" }}>{b.label}</span>
      <span style={{ flex: 1, background: "#eee", borderRadius: 3, height: 8 }}><span style={{ display: "block", width: `${(Math.abs(b.value) / max) * 100}%`, height: 8, borderRadius: 3, background: b.value < 0 ? "#E01E5A" : color }} /></span>
      <span style={{ width: 56, textAlign: "right", color: "#333" }}>{b.value.toLocaleString("en-GB", { maximumFractionDigits: 1 })}{unit ? ` ${unit}` : ""}</span>
    </div>)}
  </div>;
}

function EventCard({ m, platform, onAsk }: { m: CollabMessage; platform: CollabPlatform; onAsk: (q: string) => void }) {
  const e = m.event as CollabEvent;
  const t = THEME[platform];
  const s = useSnowbots();
  const approval = e.approvalId ? s.approvals.find(a => a.id === e.approvalId) : undefined;
  const isRequest = e.type === "approval.requested";
  const decided = m.decision ?? (approval && approval.status !== "pending" ? { status: approval.status as "approved" | "rejected", by: approval.decidedBy ?? "", at: approval.decidedAt ?? "", via: "APP" as const } : undefined);
  return <div style={{ border: "1px solid #ddd", borderLeft: `4px solid ${SEV_BAR[e.severity]}`, borderRadius: platform === "TEAMS" ? 6 : 4, background: "#fff", padding: "8px 10px", marginTop: 4 }}>
    <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: 0.4, color: "#888", marginBottom: 2 }}>{EVENT_LABELS[e.type]} · {e.source}</div>
    <div style={{ fontSize: 13, fontWeight: 700, color: "#1d1c1d" }}>{e.title}</div>
    <div style={{ fontSize: 12, color: "#333", lineHeight: 1.45, marginTop: 3, whiteSpace: "pre-wrap" }}>{e.summary}</div>
    {e.facts?.length ? <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px 10px", marginTop: 6 }}>
      {e.facts.map(f => <div key={f.label} style={{ fontSize: 11 }}><div style={{ color: "#888" }}>{f.label}</div><div style={{ fontWeight: 600, color: "#1d1c1d" }}>{f.value}</div></div>)}
    </div> : null}
    {e.bars?.length ? <MiniBars bars={e.bars} unit={e.unit} color={t.accent} /> : null}
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8, alignItems: "center" }}>
      {isRequest && !decided && approval?.status === "pending" && <>
        <button onClick={() => decide(approval.id, "approved", undefined, { by: COLLAB_STORY.me, platform })} style={btn("#007a5a", true)}><Check size={12} /> Approve</button>
        <button onClick={() => decide(approval.id, "rejected", undefined, { by: COLLAB_STORY.me, platform })} style={btn("#E01E5A")}><Ban size={12} /> Reject</button>
      </>}
      {isRequest && decided && <span style={{ fontSize: 11.5, fontWeight: 600, color: decided.status === "approved" ? "#007a5a" : "#E01E5A" }}>
        {decided.status === "approved" ? "✓ Approved" : "✕ Rejected"} by {decided.by}{decided.via !== "APP" ? ` in ${THEME[decided.via as CollabPlatform]?.name ?? decided.via}` : " in SDP"}{decided.at ? ` · ${hhmm(decided.at)}` : ""}
      </span>}
      {e.link && <Link href={e.link} style={{ ...btn(t.accent), textDecoration: "none" }}><ExternalLink size={11} /> Open in SDP</Link>}
    </div>
    {e.followUps?.length ? <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
      {e.followUps.slice(0, 3).map(q => <button key={q} onClick={() => onAsk(q)} style={{ fontSize: 10.5, border: `1px solid ${t.accent}55`, color: t.accent, background: "#fff", borderRadius: 10, padding: "2px 8px", cursor: "pointer" }}>{q}</button>)}
    </div> : null}
  </div>;
}

function btn(color: string, solid = false): React.CSSProperties {
  return { display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, fontWeight: 600, padding: "4px 10px", borderRadius: 4, cursor: "pointer",
    border: `1px solid ${color}`, background: solid ? color : "#fff", color: solid ? "#fff" : color };
}

function toBars(a: InsightAnswer): { bars?: { label: string; value: number }[]; unit?: string } {
  const c = a.chart;
  if (!c?.data?.length || !c.series?.length) return {};
  const key = c.series[0].key;
  const bars = c.data.map(r => ({ label: String(r[c.xKey] ?? ""), value: Number(r[key]) })).filter(b => Number.isFinite(b.value));
  return bars.length ? { bars, unit: c.unit } : {};
}

export function CollabDock() {
  const c = useCollab();
  const pathname = usePathname();
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const feedRef = useRef<HTMLDivElement>(null);
  const t = THEME[c.platform];
  const channel = channelFor(c.platform);
  const msgs = c.messages.filter(m => m.channelId === channel.id);

  useEffect(() => { feedRef.current?.scrollTo({ top: feedRef.current.scrollHeight }); }, [msgs.length, c.open, c.platform]);

  // Live mode: apply decisions taken in the real Slack/Teams (signed callbacks) to the Inbox.
  useEffect(() => {
    if (IS_PAGES) return;
    let since: string | null = null;
    const poll = async () => {
      const rows = await apiFetch<any[]>(`/api/collab/action${since ? `?since=${encodeURIComponent(since)}` : ""}`);
      for (const r of rows ?? []) {
        decide(r.approvalId, r.decision, r.note ?? undefined, { by: r.decidedBy, platform: r.platform, remote: true });
        since = r.decidedAt;
      }
      if (!since) since = new Date().toISOString();
    };
    void poll();
    const id = setInterval(poll, 20_000);
    return () => clearInterval(id);
  }, []);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    postText(channel.id, `${COLLAB_STORY.agentHandle} ${q.replace(/^@\w+\s*/, "")}`);
    setInput("");
    if (IS_PAGES) { emit({ type: "agent.answer", severity: "info", source: "Finance agent", title: "Agent unavailable in static mode", summary: "Connect to Snowflake to ask the Cortex Agent." }, { channelId: channel.id }); return; }
    setBusy(true);
    const data = await apiFetch<any>("/api/agent-chat", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: q.replace(/^@\w+\s*/, ""), page: pathname, history: [] }) });
    setBusy(false);
    const ins: InsightAnswer | undefined = data?.insight;
    const narrative = ins?.narrative || data?.response || "I couldn't answer that just now.";
    emit({ type: "agent.answer", severity: "info", source: "Cortex Agent", link: pathname, title: q.length > 90 ? q.slice(0, 87) + "…" : q,
      summary: narrative.length > 900 ? narrative.slice(0, 897) + "…" : narrative,
      facts: (ins?.highlights ?? data?.highlights ?? []).slice(0, 4).map((h: any) => ({ label: h.label, value: `${h.value}${h.delta ? ` (${h.delta})` : ""}` })),
      followUps: ins?.followUps, ...(ins ? toBars(ins) : {}) }, { channelId: channel.id });
  }

  function send() {
    const v = input.trim();
    if (!v) return;
    if (v.toLowerCase().startsWith(COLLAB_STORY.agentHandle.toLowerCase()) || v.endsWith("?")) void ask(v);
    else { postText(channel.id, v); setInput(""); }
  }

  if (!c.open) {
    return <button onClick={() => setDockOpen(true)} title={`Open ${t.name} channel`} aria-label="Open Slack / Teams channel"
      style={{ position: "fixed", right: 24, bottom: 44, zIndex: 45, width: 44, height: 44, borderRadius: 22, border: "none", background: t.accent, color: "#fff", cursor: "pointer", boxShadow: "0 4px 14px rgba(0,0,0,0.25)", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <MessageSquare size={18} />
      {c.unread > 0 && <span style={{ position: "absolute", top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, background: "#E01E5A", color: "#fff", fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 4px" }}>{c.unread > 9 ? "9+" : c.unread}</span>}
    </button>;
  }

  return <div role="dialog" aria-label={`${t.name} channel`} style={{ position: "fixed", right: 24, bottom: 24, zIndex: 60, width: 400, height: 580, maxHeight: "calc(100vh - 48px)", background: "#fff", borderRadius: 10, boxShadow: "0 12px 40px rgba(0,0,0,0.28)", display: "flex", flexDirection: "column", overflow: "hidden", fontFamily: "Lato, 'Segoe UI', system-ui, sans-serif" }}>
    <div style={{ background: t.header, color: t.headerText, padding: "10px 12px", display: "flex", alignItems: "center", gap: 8 }}>
      {c.platform === "SLACK" ? <Hash size={15} /> : <Users size={15} />}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 700 }}>{channel.name.replace(/^#/, "")}</div>
        <div style={{ fontSize: 10.5, opacity: 0.75, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{channel.purpose}</div>
      </div>
      <div style={{ display: "flex", background: "rgba(255,255,255,0.15)", borderRadius: 6, padding: 2 }}>
        {(["SLACK", "TEAMS"] as CollabPlatform[]).map(p => <button key={p} onClick={() => setPlatform(p)}
          style={{ fontSize: 10.5, fontWeight: 700, border: "none", borderRadius: 4, padding: "3px 8px", cursor: "pointer", background: c.platform === p ? "#fff" : "transparent", color: c.platform === p ? t.header : "#fff" }}>{THEME[p].name}</button>)}
      </div>
      <button onClick={() => setDockOpen(false)} aria-label="Close" style={{ background: "transparent", border: "none", color: "#fff", cursor: "pointer", display: "flex" }}><X size={16} /></button>
    </div>
    <div style={{ fontSize: 10, background: "#FFF8E5", color: "#7A5B00", padding: "4px 12px", borderBottom: "1px solid #F0E0B0" }}>
      Simulated {t.name} preview — the same cards post to the real channel in live mode. <Link href="/collaborate" style={{ color: "#7A5B00", fontWeight: 700 }}>Settings</Link>
    </div>
    <div ref={feedRef} style={{ flex: 1, overflowY: "auto", padding: "8px 12px", background: c.platform === "TEAMS" ? "#F5F5F5" : "#fff" }}>
      {msgs.map(m => <div key={m.id} style={{ display: "flex", gap: 8, padding: "6px 0" }}>
        <div style={{ width: 28, height: 28, borderRadius: c.platform === "SLACK" ? 5 : 14, flexShrink: 0, background: m.isBot ? t.accent : "#9AA5B1", color: "#fff", fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {m.isBot ? "SDP" : m.author.split(/\s+/).map(w => w[0]).slice(0, 2).join("")}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12 }}><b style={{ color: "#1d1c1d" }}>{m.author}</b>{m.isBot && <span style={{ fontSize: 9, background: "#ddd", color: "#555", borderRadius: 3, padding: "0 4px", marginLeft: 5 }}>APP</span>} <span style={{ color: "#999", fontSize: 10.5 }}>{hhmm(m.at)}</span></div>
          {m.text && <div style={{ fontSize: 12.5, color: "#1d1c1d", lineHeight: 1.45, ...(c.platform === "TEAMS" ? { background: "#fff", borderRadius: 6, padding: "6px 8px", marginTop: 2 } : {}) }}>{m.text}</div>}
          {m.event && <EventCard m={m} platform={c.platform} onAsk={ask} />}
        </div>
      </div>)}
      {busy && <div style={{ fontSize: 11.5, color: "#888", padding: "6px 0 6px 36px" }}>Cortex Agent is thinking…</div>}
    </div>
    <div style={{ display: "flex", gap: 4, flexWrap: "wrap", padding: "6px 12px 0" }}>
      {COLLAB_STORY.suggestions.map(q => <button key={q} onClick={() => ask(q)} disabled={busy} style={{ fontSize: 10.5, border: "1px solid #ddd", background: "#fafafa", borderRadius: 10, padding: "2px 8px", cursor: "pointer", color: "#333" }}>{COLLAB_STORY.agentHandle} {q}</button>)}
    </div>
    <div style={{ padding: 10, display: "flex", gap: 6 }}>
      <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter") send(); }} maxLength={500}
        placeholder={`Message ${channel.name} — ${COLLAB_STORY.agentHandle} asks the finance agent`}
        style={{ flex: 1, fontSize: 12.5, padding: "8px 10px", border: "1px solid #ccc", borderRadius: 6, outline: "none", color: "#1d1c1d", background: "#fff" }} />
      <button onClick={send} disabled={busy || !input.trim()} aria-label="Send" style={{ ...btn(t.accent, true), padding: "0 12px" }}><Send size={14} /></button>
    </div>
  </div>;
}

/** "Share to channel" button for any page element (run detail, report frame, comment). */
export function ShareToChannel({ title, summary, link, facts, label = "Share to channel" }: { title: string; summary: string; link?: string; facts?: { label: string; value: string }[]; label?: string }) {
  const [done, setDone] = useState(false);
  return <button onClick={() => { emit({ type: "share", severity: "info", source: COLLAB_STORY.me, title, summary, link, facts }); setDone(true); setTimeout(() => setDone(false), 2000); }}
    style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 600, padding: "5px 10px", borderRadius: 6, cursor: "pointer", border: "1px solid var(--bg-card-border)", background: "var(--bg-card)", color: "var(--text-secondary)" }}>
    <MessageSquare size={12} /> {done ? "Shared ✓" : label}
  </button>;
}
