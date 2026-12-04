"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Maximize2, Minimize2, Send, Sparkles } from "lucide-react";
import { postJson, useInsureMe, fmtClock } from "@/lib/insureme/client";
import { STORY_DATE_LABEL } from "@/lib/insureme/constants";

const GLOW_KEYFRAMES = `@keyframes advisorPulse { 0%,100% { box-shadow: 0 0 8px 1px rgba(41,181,232,0.25); } 50% { box-shadow: 0 0 18px 4px rgba(41,181,232,0.45), 0 0 30px 8px rgba(41,181,232,0.15); } }`;

type PanelState = "summary" | "expanded" | "maximized";

interface BriefTile {
  label: string;
  value: string;
  delta: string;
}

interface BriefSignal {
  source: string;
  headline: string;
}

interface BriefDecision {
  kind: string;
  campaign: string;
  title: string;
  body: string;
  ruleLine: string;
  preparedAt: string;
  status: string;
}

interface BriefChip {
  question: string;
  answeredAt?: string | null;
}

interface BriefResponse {
  greeting: string;
  summary: string;
  tiles: BriefTile[];
  signals: BriefSignal[];
  decisions: BriefDecision[];
  chips: BriefChip[];
}

interface ChatMessage {
  role: "user" | "agent";
  content: string;
  cachedAt?: string;
}

function AdvisorBadge({ size = 26 }: { size?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: 8, background: "var(--ai-gradient)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, boxShadow: "0 2px 8px rgba(37,99,235,0.25)" }}>
      <Sparkles size={size * 0.52} color="#fff" />
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 8 }}>{children}</div>;
}

export function CfoAdvisorPanel() {
  const [state, setState] = useState<PanelState>("summary");
  const [glowing, setGlowing] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const { data: brief, loading } = useInsureMe<BriefResponse>("/api/insureme/brief");

  useEffect(() => {
    const timer = setTimeout(() => setGlowing(false), 4000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const decisionNames = useMemo(() => {
    const open = (brief?.decisions ?? []).filter((decision) => decision.status === "OPEN");
    return open.map((decision) => decision.campaign === "HAZE" ? "haze outreach" : "KL flood");
  }, [brief?.decisions]);

  const barText = `Morning brief · ${decisionNames.length} decisions need you: ${decisionNames.join(", ") || "haze outreach, KL flood"}`;

  const send = async (question: string) => {
    const message = question.trim();
    if (!message || chatLoading) return;
    setInput("");
    setMessages((current) => [...current, { role: "user", content: message }]);
    setChatLoading(true);
    try {
      const response = await postJson<{ response?: string; cachedAt?: string }>("/api/agent-chat", { message, agentName: "InsureMe Advisor" });
      setMessages((current) => [...current, { role: "agent", content: response.data?.response || "Let me look into that.", cachedAt: response.data?.cachedAt }]);
    } catch {
      setMessages((current) => [...current, { role: "agent", content: "Connection issue — please try again." }]);
    } finally {
      setChatLoading(false);
    }
  };

  if (state === "summary") {
    return (
      <>
        {glowing ? <style>{GLOW_KEYFRAMES}</style> : null}
        <div
          onClick={() => setState("maximized")}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "8px 14px",
            background: "var(--bg-card)",
            border: "1px solid var(--bg-card-border)",
            borderLeft: "3px solid var(--accent)",
            borderRadius: 10,
            cursor: "pointer",
            boxShadow: glowing ? "0 0 12px 2px rgba(41,181,232,0.35), 0 0 24px 4px rgba(41,181,232,0.15)" : "var(--shadow-xs)",
            animation: glowing ? "advisorPulse 2s ease-in-out infinite" : "none",
          }}
        >
          <AdvisorBadge size={22} />
          <span style={{ fontSize: 12, fontWeight: 600, color: "var(--accent)" }}>{barText}</span>
          <ChevronDown size={14} style={{ marginLeft: "auto", color: "var(--text-muted)" }} />
        </div>
      </>
    );
  }

  const isMax = state === "maximized";

  return (
    <div
      style={isMax ? { position: "fixed", inset: 0, zIndex: 50, background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 32 } : undefined}
      onClick={isMax ? (event) => { if (event.target === event.currentTarget) setState("summary"); } : undefined}
    >
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: isMax ? 16 : 12, overflow: "hidden", display: "flex", flexDirection: "column", boxShadow: isMax ? "var(--shadow-xl)" : "var(--shadow-sm)", width: "100%", maxWidth: 1080, maxHeight: isMax ? "calc(100vh - 64px)" : undefined }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 18px", borderBottom: "1px solid var(--bg-card-border)", background: "linear-gradient(180deg, var(--ai-tint), transparent)", position: "relative" }}>
          <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 3, background: "var(--ai-gradient)" }} />
          <AdvisorBadge />
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>InsureMe Advisor · Morning brief</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{STORY_DATE_LABEL}</div>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
            <button onClick={() => setState(isMax ? "expanded" : "maximized")} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 4, display: "flex" }}>
              {isMax ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
            <button onClick={() => setState("summary")} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 4, display: "flex" }}>
              <ChevronUp size={13} />
            </button>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "20px 18px 16px", maxHeight: isMax ? undefined : 520 }}>
          {loading || !brief ? (
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Loading morning brief…</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div>
                <div style={{ fontSize: 17, fontWeight: 650, color: "var(--text-primary)", letterSpacing: "-0.01em" }}>{brief.greeting}</div>
                <div style={{ fontSize: 13, lineHeight: 1.6, color: "var(--text-secondary)", marginTop: 4, maxWidth: 760 }}>{brief.summary}</div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 10 }}>
                {brief.tiles.map((tile) => (
                  <div key={tile.label} style={{ padding: "12px 14px", borderRadius: 10, background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)" }}>
                    <div style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--text-muted)" }}>{tile.label}</div>
                    <div style={{ fontSize: 22, fontWeight: 700, color: "var(--text-primary)", marginTop: 4, letterSpacing: "-0.01em", fontFeatureSettings: '"tnum"' }}>{tile.value}</div>
                    <div style={{ fontSize: 11, color: "var(--accent)", marginTop: 2 }}>{tile.delta}</div>
                  </div>
                ))}
              </div>

              <div>
                <SectionLabel>Signals</SectionLabel>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                  {brief.signals.map((signal) => (
                    <div key={`${signal.source}-${signal.headline}`} style={{ padding: "10px 12px", borderRadius: 10, background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)", fontSize: 12, lineHeight: 1.5, color: "var(--text-secondary)" }}>
                      <span style={{ color: "var(--accent)", fontWeight: 700 }}>{signal.source}</span>
                      <span> · {signal.headline}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <SectionLabel>Needs your decision</SectionLabel>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
                  {brief.decisions.map((decision) => {
                    const href = decision.kind === "INVESTIGATE" ? "/campaigns/haze/scenario" : "/campaigns/flood";
                    const buttonText = decision.kind === "INVESTIGATE" ? "Investigate" : "Approve agentic campaign";
                    const title = decision.kind === "INVESTIGATE" ? "INVESTIGATE" : "APPROVE AGENTIC CAMPAIGN";
                    return (
                      <div key={decision.campaign} style={{ padding: "14px 16px", borderRadius: 10, border: "1px solid var(--bg-card-border)", background: decision.kind === "APPROVE" ? "linear-gradient(180deg, var(--ai-tint), var(--bg-card))" : "var(--bg-secondary)" }}>
                        <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: decision.kind === "APPROVE" ? "var(--ai-spark)" : "var(--text-muted)" }}>{title}</div>
                        <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", marginTop: 6 }}>{decision.title}</div>
                        <div style={{ fontSize: 12, lineHeight: 1.6, color: "var(--text-secondary)", marginTop: 6 }}>{decision.body}</div>
                        <div style={{ font: "var(--font-caption)", letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--text-muted)", marginTop: 10 }}>{decision.ruleLine}</div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>Prepared at {fmtClock(decision.preparedAt)}</div>
                        <Link href={href} className="btn-primary" style={{ display: "inline-block", marginTop: 12, textDecoration: "none" }}>{buttonText}</Link>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {brief.chips.map((chip) => (
                  <button key={chip.question} onClick={() => send(chip.question)} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, padding: "6px 12px", borderRadius: 999, background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", color: "var(--text-secondary)", cursor: "pointer" }}>
                    <Sparkles size={11} style={{ color: "var(--accent)" }} />
                    {chip.question}
                    {chip.answeredAt ? <span style={{ color: "var(--text-muted)" }}>answered {fmtClock(chip.answeredAt)}</span> : null}
                  </button>
                ))}
              </div>

              {messages.length ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 12, borderTop: "1px solid var(--bg-card-border)", paddingTop: 16 }}>
                  {messages.map((message, index) => (
                    <div key={index} style={{ display: "flex", flexDirection: message.role === "user" ? "row-reverse" : "row", gap: 10 }}>
                      {message.role === "agent" ? <AdvisorBadge size={22} /> : null}
                      <div style={{ maxWidth: "85%", padding: "10px 12px", borderRadius: 10, background: message.role === "agent" ? "var(--bg-secondary)" : "var(--accent)", color: message.role === "agent" ? "var(--text-secondary)" : "#fff", fontSize: 13, lineHeight: 1.6 }}>
                        <div>{message.content}</div>
                        {message.cachedAt ? <div style={{ fontSize: 11, color: message.role === "agent" ? "var(--text-muted)" : "rgba(255,255,255,0.8)", marginTop: 6 }}>Answered at {fmtClock(message.cachedAt)}</div> : null}
                      </div>
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>
              ) : null}
            </div>
          )}
        </div>

        <div style={{ padding: "12px 18px 16px", borderTop: "1px solid var(--bg-card-border)", background: "var(--bg-secondary)" }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => event.key === "Enter" && send(input)} placeholder="Ask about your business..." style={{ flex: 1, fontSize: 13, padding: "10px 12px", background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, color: "var(--text-primary)", outline: "none" }} />
            <button onClick={() => send(input)} disabled={!input.trim() || chatLoading} style={{ width: 38, height: 38, borderRadius: 8, border: "none", background: input.trim() ? "var(--ai-gradient)" : "var(--bg-hover)", color: input.trim() ? "#fff" : "var(--text-muted)", display: "flex", alignItems: "center", justifyContent: "center", cursor: input.trim() ? "pointer" : "default" }}>
              <Send size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}