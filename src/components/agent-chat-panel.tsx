"use client";
import { useState, useRef, useEffect } from "react";
import { usePathname } from "next/navigation";
import { Send, X, Sparkles, TrendingUp, Maximize2, Minimize2 } from "lucide-react";
import { apiFetch, IS_PAGES } from "@/lib/api-fetch";
import { CONFIG } from "@/lib/industry-config-data";
import { InsightAnswerView, InsightMarkdown, InsightThinking, THINKING_STAGES } from "@/components/insight-answer";
import { fromChatChart, type InsightAnswer } from "@/lib/insight";

interface ChartData {
  chartType: "bar" | "line" | "pie" | "horizontal-bar";
  label: string;
  data: Record<string, unknown>[];
  xKey: string;
  yKey: string;
}

interface ChatMessage {
  role: "user" | "agent";
  content: string;
  proposals?: boolean;
  highlights?: { label: string; value: string; delta?: string }[];
  chart?: ChartData;
  chartSaved?: boolean;
  insight?: InsightAnswer;
  question?: string;
}

interface PageContext {
  agentName: string;
  greeting: string;
  placeholder: string;
  suggestions: string[];
  followUps: Record<string, string[]>;
}

const PAGE_CONTEXT: Record<string, PageContext> = {
  "/autopilot": { agentName: "Snowbot Supervisor", greeting: "I orchestrate the Snowbots. Ask what ran, what is waiting for you, or how to build a new bot.", placeholder: "Ask about the bots...", suggestions: ["What did the bots do overnight?", "Which approvals are waiting for me?", "How many analyst hours do the bots save?"], followUps: {} },
  "/autopilot/control-tower": { agentName: "Snowbot Supervisor", greeting: "This is today's Task Graph. Ask about any run.", placeholder: "Ask about today's runs...", suggestions: ["What did the bots do overnight?", "Which runs needed a retry?"], followUps: {} },
  "/": {
    agentName: CONFIG.agents.commandCenter.name,
    greeting: CONFIG.agents.commandCenter.greeting,
    placeholder: "Ask about group KPIs...",
    suggestions: CONFIG.agents.commandCenter.capabilities.map(c => c.replace(/\?+$/, "") + "?"),
    followUps: {},
  },
  "/reports/cockpit": {
    agentName: `${CONFIG.company.short} CFO assistant`,
    greeting: "I answer from this page's numbers and the finance semantic model. Ask why the variance doesn't reach EBITDA, where it leaks, or run a what-if.",
    placeholder: "Ask the CFO assistant...",
    suggestions: ["Why does so little of the revenue upside reach EBITDA?", "Which entity drives the EBITDA gap?", "What if Q4 revenue drops by 5%?", "Draft the CFO commentary for the close"],
    followUps: {},
  },
  "/revenue": {
    agentName: CONFIG.agents.revenue.name,
    greeting: CONFIG.agents.revenue.greeting,
    placeholder: "Ask about revenue, pricing...",
    suggestions: CONFIG.agents.revenue.capabilities.map(c => c.replace(/\?+$/, "") + "?"),
    followUps: {},
  },
  "/scenarios": {
    agentName: CONFIG.agents.scenario.name,
    greeting: CONFIG.agents.scenario.greeting,
    placeholder: "Describe a scenario...",
    suggestions: CONFIG.agents.scenario.capabilities.map(c => c.replace(/\?+$/, "") + "?"),
    followUps: {},
  },
  "/headcount": {
    agentName: CONFIG.agents.workforce.name,
    greeting: CONFIG.agents.workforce.greeting,
    placeholder: "Ask about workforce...",
    suggestions: CONFIG.agents.workforce.capabilities.map(c => c.replace(/\?+$/, "") + "?"),
    followUps: {},
  },
  "/cogs": {
    agentName: CONFIG.agents.cost.name,
    greeting: CONFIG.agents.cost.greeting,
    placeholder: "Ask about costs...",
    suggestions: CONFIG.agents.cost.capabilities.map(c => c.replace(/\?+$/, "") + "?"),
    followUps: {},
  },
  "/workflow": {
    agentName: "Approval & Review Agent",
    greeting: "I'm the Approval & Review Agent. I can help with workflow status, pending approvals, and compliance checks.",
    placeholder: "Ask about approvals...",
    suggestions: [
      "What's pending my approval?",
      "Show me the approval pipeline status",
      "Which submissions have the highest risk flags?",
      "What are the overdue review items?",
    ],
    followUps: {},
  },
};

const DEFAULT_CONTEXT: PageContext = {
  agentName: `${CONFIG.company.short} SDP Agent`,
  greeting: `Hello! I'm the ${CONFIG.company.full} Snowflake Decision Platform advisor. Ask me about any planning dimension.`,
  placeholder: "Ask the SDP Agent...",
  suggestions: [
    "What are the key variances this period?",
    "Which formats need attention on gross margin?",
    "Show me the latest forecast changes",
    "What commodity price signals should I be aware of?",
  ],
  followUps: {},
};

const DEFAULT_FOLLOW_UPS = [
  "Can you generate a proposal for this?",
  "What market signals support this view?",
  "Push this to a new scenario version",
];

export function AgentChatPanel() {
  const pathname = usePathname();
  const ctx = PAGE_CONTEXT[pathname] || DEFAULT_CONTEXT;

  const [open, setOpen] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "agent", content: ctx.greeting },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState(0);
  const [suggestions, setSuggestions] = useState<string[]>(ctx.suggestions);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const prevPathRef = useRef(pathname);

  // Reset on page change
  useEffect(() => {
    if (pathname !== prevPathRef.current) {
      prevPathRef.current = pathname;
      const newCtx = PAGE_CONTEXT[pathname] || DEFAULT_CONTEXT;
      setMessages([{ role: "agent", content: newCtx.greeting }]);
      setSuggestions(newCtx.suggestions);
      setInput("");
    }
  }, [pathname]);

  // Other pages (e.g. the CFO Cockpit) open the panel and ask via window event "sdp-open-chat"
  const pendingAsk = useRef<string | null>(null);
  useEffect(() => {
    const onOpen = (e: Event) => { const q = (e as CustomEvent).detail?.question; setOpen(true); if (q) pendingAsk.current = q; };
    window.addEventListener("sdp-open-chat", onOpen);
    return () => window.removeEventListener("sdp-open-chat", onOpen);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (!loading) return;
    setStage(0);
    const id = setInterval(() => setStage(s => Math.min(s + 1, THINKING_STAGES.length - 1)), 2200);
    return () => clearInterval(id);
  }, [loading]);

  const sendMessage = async (text?: string) => {
    const msg = (text || input).trim();
    if (!msg || loading) return;

    const userMsg: ChatMessage = { role: "user", content: msg };
    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setInput("");
    setSuggestions([]);
    setLoading(true);

    try {
      if (IS_PAGES) { setMessages(prev => [...prev, { role: "agent", content: "Agent chat is unavailable in static mode." }]); setLoading(false); return; }
      const data = await apiFetch<any>("/api/agent-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: msg,
          agentName: ctx.agentName,
          page: pathname,
          history: updatedMessages.slice(1).map(m => ({ role: m.role, content: m.content })),
        }),
      });
      const content = data?.response || data?.message || "I couldn't process that request.";
      const insight: InsightAnswer | undefined = data?.insight?.narrative
        ? data.insight
        : data ? { narrative: content, highlights: data.highlights || undefined, chart: fromChatChart(data.chart), source: "grounded" } : undefined;
      const agentMsg: ChatMessage = {
        role: "agent",
        content,
        question: msg,
        proposals: !!(data?.generatesProposal || (data?.proposals && data?.proposals.length > 0)),
        highlights: data?.highlights,
        chart: data?.chart || undefined,
        insight,
      };
      setMessages(prev => [...prev, agentMsg]);
      // Insight cards carry their own follow-up chips; the bottom strip is for page defaults
      setSuggestions(insight?.followUps?.length ? [] : (ctx.followUps[msg] || DEFAULT_FOLLOW_UPS));
    } catch {
      setMessages(prev => [...prev, { role: "agent", content: "Connection error. Please try again." }]);
      setSuggestions(DEFAULT_FOLLOW_UPS);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && pendingAsk.current && !loading) { const q = pendingAsk.current; pendingAsk.current = null; sendMessage(q); }
  });

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <>
      {/* FAB button */}
      {!open && (
        <button className="chat-fab" onClick={() => setOpen(true)} aria-label="Open SDP Agent">
          <span style={{ fontSize: 22, lineHeight: 1 }}>✦</span>
        </button>
      )}

      {/* Chat panel */}
      {open && (
        <div className={`chat-panel${maximized ? " maximized" : ""}`}>
          {/* Glass gradient header */}
          <div className="chat-panel-header">
            <div>
              <h3><span className="chat-live-dot" />{pathname === "/reports/cockpit" ? "CFO assistant" : "Cortex Agent"}</h3>
              <p>{ctx.agentName}</p>
            </div>
            <div style={{ display: "flex", gap: 4 }}>
              <button
                onClick={() => setMaximized(!maximized)}
                style={{ background: "rgba(255,255,255,0.15)", border: "none", borderRadius: "var(--radius-sm)", width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#fff", transition: "background 100ms" }}
                onMouseOver={e => e.currentTarget.style.background = "rgba(255,255,255,0.25)"}
                onMouseOut={e => e.currentTarget.style.background = "rgba(255,255,255,0.15)"}
                title={maximized ? "Minimize" : "Maximize"}
              >
                {maximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              </button>
              <button
                onClick={() => { setOpen(false); setMaximized(false); }}
                style={{ background: "rgba(255,255,255,0.15)", border: "none", borderRadius: "var(--radius-sm)", width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#fff", transition: "background 100ms" }}
                onMouseOver={e => e.currentTarget.style.background = "rgba(255,255,255,0.25)"}
                onMouseOut={e => e.currentTarget.style.background = "rgba(255,255,255,0.15)"}
              >
                <X size={14} />
              </button>
            </div>
          </div>

          <div className="chat-context-strip">
            <Sparkles size={11} style={{ color: "#8B5CF6" }} />
            Answers only from <strong>{pathname === "/" ? "Executive dashboard" : pathname.replace(/^\//, "").replace(/[-/]/g, " ")}</strong> data and the {CONFIG.company.short} semantic model · every number computed in Snowflake
          </div>

          {/* Messages */}
          <div className="chat-messages custom-scroll">
            {messages.map((msg, idx) => msg.role === "agent" && msg.insight ? (
              <div key={idx}>
                <InsightAnswerView question={msg.question || ""} answer={msg.insight} compact onAsk={q => sendMessage(q)} />
                {msg.proposals && (
                  <div style={{ margin: "-4px 0 10px", padding: "8px 12px", background: "rgba(31,157,99,0.06)", border: "1px solid rgba(31,157,99,0.25)", borderRadius: "var(--radius-sm)", display: "flex", alignItems: "center", gap: 6 }}>
                    <Sparkles size={13} style={{ color: "var(--success)" }} />
                    <span style={{ fontSize: 12, fontWeight: 600, color: "var(--success)" }}>Proposal generated — review it in the AI Proposals panel</span>
                  </div>
                )}
              </div>
            ) : (
              <div key={idx} style={{ display: "flex", justifyContent: msg.role === "user" ? "flex-end" : "flex-start", marginBottom: 8 }}>
                <div className={msg.role === "user" ? "chat-msg-user" : "chat-msg-agent"}>
                  {msg.role === "user" ? msg.content : <InsightMarkdown text={msg.content} />}
                  {msg.highlights && msg.highlights.length > 0 && (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                      {msg.highlights.map((h, i) => (
                        <div key={i} style={{ background: "var(--bg-hover)", borderRadius: 8, padding: "6px 10px" }}>
                          <div style={{ fontSize: 9, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 2 }}>{h.label}</div>
                          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--accent)", fontFeatureSettings: '"tnum"' }}>{h.value}</div>
                          {h.delta && (
                            <div style={{ display: "flex", alignItems: "center", gap: 3, marginTop: 2, fontSize: 10, fontWeight: 600, color: h.delta.startsWith("-") ? "var(--error)" : "var(--success)" }}>
                              <TrendingUp size={10} /> {h.delta}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {msg.proposals && (
                    <div style={{ marginTop: 10, padding: "8px 12px", background: "rgba(31,157,99,0.06)", border: "1px solid rgba(31,157,99,0.25)", borderRadius: "var(--radius-sm)", display: "flex", alignItems: "center", gap: 6 }}>
                      <Sparkles size={13} style={{ color: "var(--success)" }} />
                      <span style={{ fontSize: 12, fontWeight: 600, color: "var(--success)" }}>Proposal Generated — view in AI Proposals panel</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && <div style={{ marginBottom: 8 }}><InsightThinking stages={THINKING_STAGES} current={stage} /></div>}
            <div ref={messagesEndRef} />
          </div>

          {/* Suggestion chips */}
          {suggestions.length > 0 && !loading && (
            <div style={{ padding: "8px 14px", borderTop: "1px solid var(--bg-card-border)", display: "flex", flexWrap: "wrap", gap: 6 }}>
              {suggestions.map((s, i) => (
                <button key={i} className="chat-suggestion-chip" onClick={() => sendMessage(s)}>
                  {s}
                </button>
              ))}
            </div>
          )}

          {/* Input bar */}
          <div className="chat-input-bar">
            <input
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={ctx.placeholder}
            />
            <button onClick={() => sendMessage()} disabled={loading || !input.trim()}>
              <Send size={15} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
