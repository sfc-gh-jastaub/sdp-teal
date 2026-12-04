"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, BarChart3, ShieldCheck, Sparkles, Database, History, Pin, Trash2, MessageSquare, LayoutGrid, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Zap, RotateCcw } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { InsightAnswerView, InsightThinking, THINKING_STAGES } from "@/components/insight-answer";
import { apiFetch, IS_PAGES } from "@/lib/api-fetch";
import { ANALYST_SUGGESTIONS, ANALYST_FALLBACK, ANALYST_ANSWERS, matchAnalystAnswer } from "@/lib/page-content";
import { groundedInsight, getPinnedInsights, unpinInsight, type InsightAnswer, type PinnedInsight } from "@/lib/insight";
import { CONFIG } from "@/lib/industry-config-data";
import { narrativeToParts } from "@/lib/editorial";

interface Turn { question: string; answer?: InsightAnswer; error?: string }

const PROMPT_COLORS = ["var(--chart-1)", "#8B5CF6", "var(--chart-5)", "var(--warning)", "#EC4899", "var(--chart-2)"];
function promptTag(q: string): string {
  if (/\b(flood|KL|cars?|motor)\b/i.test(q)) return "Flood & motor";
  if (/\b(haze|PM2\.5|A&E|respiratory|inhalers?)\b/i.test(q)) return "Haze & health";
  if (/\bpolicies\b|\bportfolio\b/i.test(q)) return "Portfolio";
  if (/\bpremium\b/i.test(q)) return "Premium";
  return "Claims";
}

interface SemanticSummary { semanticView: string; agent: string; tables: { name: string; label: string; dimensions: number; metrics: number }[]; dimensions: number; metrics: number }
const AGENT_STAGES = [
  "Cortex Agent INSUREME_ADVISOR is planning the answer",
  "Cortex Analyst is reading the semantic view SV_INSUREME",
  "Running the generated SQL on Snowflake as your role",
  "Building the chart and the answer",
];

export default function AnalystPage() {
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState(0);
  const [view, setView] = useState<"chat" | "board">("chat");
  const [pins, setPins] = useState<PinnedInsight[]>([]);
  // Insight Board: ids of expanded cards. null = default (all open up to 3 pins, else only the newest).
  const [openPins, setOpenPins] = useState<Set<string> | null>(null);
  const newestPin = pins.reduce<PinnedInsight | null>((a, p) => (!a || p.pinnedAt > a.pinnedAt ? p : a), null);
  const isOpen = (id: string) => openPins ? openPins.has(id) : (pins.length <= 3 || id === newestPin?.id);
  const togglePin = (id: string) => setOpenPins(() => { const n = new Set(pins.filter(p => isOpen(p.id)).map(p => p.id)); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const pinSummary = (a: InsightAnswer) => {
    const e = narrativeToParts(a.narrative || "");
    const value = a.headline?.value || e.value || a.highlights?.[0]?.value || "";
    const sub = (a.headline?.subtitle || e.subtitle || e.bullets[0] || e.rest[0] || "").replace(/\*\*/g, "");
    return { value, sub };
  };
  const scrollRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const [sv, setSv] = useState<SemanticSummary | null>(null);

  useEffect(() => {
    if (IS_PAGES) return;
    // apiFetch unwraps the { status, data } envelope
    apiFetch<SemanticSummary>("/api/insureme/semantic").then((d) => { if (d?.tables) setSv(d); });
  }, []);

  useEffect(() => {
    const load = () => setPins(getPinnedInsights());
    load();
    window.addEventListener("sdp-insights-changed", load);
    return () => window.removeEventListener("sdp-insights-changed", load);
  }, []);

  // Staged progress while the agent works (stages advance on a timer; final answer replaces them)
  useEffect(() => {
    if (!loading) return;
    setStage(0);
    const id = setInterval(() => setStage(s => Math.min(s + 1, AGENT_STAGES.length - 1)), 2200);
    return () => clearInterval(id);
  }, [loading]);

  const scrollDown = () => setTimeout(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }), 80);

  const ask = async (text?: string) => {
    const q = (text ?? input).trim();
    if (!q || loading) return;
    setView("chat");
    setInput("");
    const history = turns.flatMap(t => [{ role: "user", content: t.question }, ...(t.answer ? [{ role: "agent", content: t.answer.narrative }] : [])]);
    setTurns(prev => [...prev, { question: q }]);
    setLoading(true);
    scrollDown();
    let answer: InsightAnswer | undefined; let error: string | undefined;
    if (IS_PAGES) {
      await new Promise(r => setTimeout(r, 1400));
      answer = groundedInsight(matchAnalystAnswer(q) || ANALYST_FALLBACK);
    } else {
      const data = await apiFetch<any>("/api/analyst", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: q, history }) });
      if (data?.insight?.narrative) answer = data.insight;
      else if (data?.narrative) answer = groundedInsight(data);
      else error = "The agent did not return an answer — try rephrasing, or pick one of the suggested questions.";
    }
    setTurns(prev => prev.map((t, i) => (i === prev.length - 1 ? { ...t, answer, error } : t)));
    setLoading(false);
    scrollDown();
    setTimeout(() => taRef.current?.focus(), 50);
  };

  const recent = [...turns].reverse().slice(0, 6).map(t => t.question);
  const dims = [CONFIG.dimensions.primary, CONFIG.dimensions.secondary, CONFIG.dimensions.tertiary, CONFIG.dimensions.quaternary].filter(Boolean);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 60px)", overflow: "hidden" }}>
      <div style={{ flexShrink: 0 }}>
        <PageHeader title="Ask Cortex Analyst" subtitle="Talk to your data: a Cortex Agent answers each question by calling Cortex Analyst on the InsureMe semantic view (SV_INSUREME)" badge="AI-Powered" sticky />
      </div>

      <div className="an-layout" style={{ flex: 1, minHeight: 0 }}>
        <div style={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
          <div ref={scrollRef} className="custom-scroll" style={{ flex: 1, overflow: "auto", paddingBottom: 12 }}>
            {turns.length === 0 && view === "chat" && (
              <>
                <div className="an-hero">
                  <h2>What do you want to know about {CONFIG.company.short}?</h2>
                  <p>Ask in plain language. The Cortex Agent INSUREME_ADVISOR plans the answer, Cortex Analyst turns it into SQL on the semantic view, and you get the figures, a chart, the data and the SQL that ran.</p>
                  <div className="an-hero-stats">
                    <div className="an-hero-stat"><strong><Sparkles size={14} style={{ display: "inline", verticalAlign: -2 }} /> Agent</strong>Cortex Agent plans each answer</div>
                    <div className="an-hero-stat"><strong>{sv ? sv.tables.length : 7} tables</strong>in the semantic view SV_INSUREME</div>
                    <div className="an-hero-stat"><strong><Zap size={14} style={{ display: "inline", verticalAlign: -2 }} /> Live</strong>SQL written and run per question</div>
                    <div className="an-hero-stat"><strong><ShieldCheck size={14} style={{ display: "inline", verticalAlign: -2 }} /> Governed</strong>runs as OUTREACH_ANALYST, masked</div>
                  </div>
                </div>
                <div className="an-prompts">
                  {ANALYST_SUGGESTIONS.map((q, i) => (
                    <button key={i} className="an-prompt" onClick={() => ask(q)}>
                      <span className="an-prompt-icon" style={{ background: PROMPT_COLORS[i % PROMPT_COLORS.length] }}><BarChart3 size={14} /></span>
                      <span><span className="an-prompt-tag">{promptTag(q)}</span>{q}</span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {view === "chat" && turns.map((t, i) => (
              <div key={i}>
                <div className="an-user">{t.question}</div>
                {t.answer && <InsightAnswerView question={t.question} answer={t.answer} onAsk={ask} drillDimensionHint="by region" />}
                {t.error && <div className="ia-card" style={{ fontSize: 12, color: "var(--text-secondary)" }}>{t.error}</div>}
                {!t.answer && !t.error && loading && i === turns.length - 1 && <InsightThinking stages={AGENT_STAGES} current={stage} />}
              </div>
            ))}

            {view === "board" && (
              pins.length === 0
                ? <div className="ia-card" style={{ textAlign: "center", padding: 40, color: "var(--text-muted)", fontSize: 12 }}><Pin size={18} style={{ marginBottom: 8 }} /><div>Pin any answer to build your Insight Board — a live briefing you can share in the next meeting.</div></div>
                : <div>
                    <div className="an-board-bar">
                      <span>{pins.length} pinned insight{pins.length === 1 ? "" : "s"} · {pins.filter(p => isOpen(p.id)).length} expanded</span>
                      <button onClick={() => setOpenPins(new Set(pins.map(p => p.id)))}><ChevronsUpDown size={12} /> Expand all</button>
                      <button onClick={() => setOpenPins(new Set())}><ChevronsDownUp size={12} /> Collapse all</button>
                    </div>
                    <div className="an-board">
                    {[...pins].sort((a, b) => Number(isOpen(b.id)) - Number(isOpen(a.id))).map(p => {
                      const open = isOpen(p.id);
                      const sm = open ? null : pinSummary(p.answer);
                      return (
                      <div key={p.id} className={`an-board-item${open ? " open" : " collapsed"}`}>
                        <div className="an-board-q">
                          <button className="an-board-toggle" onClick={() => togglePin(p.id)} title={open ? "Collapse" : "Expand"}>{open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}<span>{p.question}</span></button>
                          <button onClick={() => unpinInsight(p.id)} title="Unpin"><Trash2 size={12} /></button>
                        </div>
                        {open
                          ? <InsightAnswerView question={p.question} answer={p.answer} compact onAsk={ask} />
                          : <button className="ia-card an-board-mini" onClick={() => togglePin(p.id)}>
                              {sm!.value && <div className="an-board-mini-v">{sm!.value}</div>}
                              <div className="an-board-mini-s">{sm!.sub || "Expand to see the full answer"}</div>
                              <div className="an-board-mini-f">{p.answer.sources?.[0] || p.answer.source} · {new Date(p.pinnedAt).toLocaleDateString()}</div>
                            </button>}
                      </div>);
                    })}
                    </div>
                  </div>
            )}
          </div>

          <div style={{ flexShrink: 0, padding: "8px 0 12px" }}>
            <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
              <button className={`ia-tab${view === "chat" ? " active" : ""}`} onClick={() => setView("chat")}><MessageSquare size={12} /> Conversation</button>
              <button className={`ia-tab${view === "board" ? " active" : ""}`} onClick={() => setView("board")}><LayoutGrid size={12} /> Insight Board{pins.length ? ` · ${pins.length}` : ""}</button>
              {turns.length > 0 && <button className="ia-tab" style={{ marginLeft: "auto" }} onClick={() => setTurns([])}><RotateCcw size={12} /> New conversation</button>}
            </div>
            <div className="an-composer">
              <Sparkles size={16} style={{ color: "#8B5CF6", margin: "0 0 9px 6px", flexShrink: 0 }} />
              <textarea
                ref={taRef} rows={1} value={input}
                onChange={e => { setInput(e.target.value); e.target.style.height = "auto"; e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`; }}
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(); } }}
                placeholder={`Ask anything about ${CONFIG.company.short} — e.g. "${ANALYST_SUGGESTIONS[0] ?? "Where do we land versus budget?"}"`}
              />
              <button className="an-send" onClick={() => ask()} disabled={loading || !input.trim()} aria-label="Ask"><ArrowUp size={16} /></button>
            </div>
          </div>
        </div>

        <aside className="an-side custom-scroll" style={{ overflow: "auto" }}>
          <div className="an-side-card">
            <h4><Sparkles size={11} /> Suggested</h4>
            {ANALYST_SUGGESTIONS.map((q, i) => <button key={i} className="an-side-item" onClick={() => ask(q)}>{q}</button>)}
          </div>
          {recent.length > 0 && (
            <div className="an-side-card">
              <h4><History size={11} /> This session</h4>
              {recent.map((q, i) => <button key={i} className="an-side-item" onClick={() => ask(q)}>{q}</button>)}
            </div>
          )}
          <div className="an-side-card">
            <h4><Database size={11} /> How it answers</h4>
            {["You ask in plain language", "Cortex Agent INSUREME_ADVISOR", "Cortex Analyst", "Semantic view SV_INSUREME", "SQL on SDP_INSUREME_WH, as OUTREACH_ANALYST"].map((step, i) => (
              <div key={step} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--text-secondary)", padding: "3px 0" }}>
                <span style={{ width: 16, height: 16, borderRadius: 8, background: "rgba(41,181,232,0.12)", color: "var(--accent)", fontSize: 9, fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{i + 1}</span>{step}
              </div>
            ))}
          </div>
          <div className="an-side-card">
            <h4><Database size={11} /> Semantic view</h4>
            {(sv?.tables ?? []).map(t => (
              <div key={t.name} title={`${t.name} · ${t.dimensions} dimensions · ${t.metrics} metrics`} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--text-secondary)", padding: "3px 0" }}>
                <span style={{ width: 6, height: 6, borderRadius: 3, background: "var(--success)" }} />{t.label}<span style={{ marginLeft: "auto", color: "var(--text-muted)" }}>{t.dimensions + t.metrics}</span>
              </div>
            ))}
            <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginTop: 6, lineHeight: 1.45 }}>
              {sv ? `${sv.semanticView} · ${sv.dimensions} dimensions · ${sv.metrics} metrics · read from Snowflake` : "Reading the semantic view…"}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
