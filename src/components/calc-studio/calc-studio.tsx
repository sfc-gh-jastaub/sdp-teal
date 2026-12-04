"use client";
import React, { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { btn, CalcModel, Filters, fmt, fmtDelta, Markdown, nameOf, VERSION_SHORT } from "./shared";
import { REVENUE_LABEL } from "@/lib/planning-constants";
import { CONFIG } from "@/lib/industry-config-data";
const FCL = CONFIG.versions.find(v => v.type === "FORECAST")?.label ?? "Forecast";
const CY = CONFIG.fiscalYear.currentYear;

export type Intent = "review" | "redefine" | "add";
type Check = { id: string; label: string; status: "pass" | "warn" | "fail"; detail: string };
type FactCheck = { verified: string[]; unverified: string[]; total: number };
type Backtest = { valid: boolean; checks: Check[]; rows: { code: string; name: string; ratio: boolean; before: (number | null)[]; after: number[] }[]; proof: { sql: string; values: number[]; ok: boolean } | null; downstreamCount: number };
type Finding = { id: string; severity: "error" | "warn" | "info"; category: string; account: string; title: string; detail: string; intent: Intent; prompt: string };
type Turn = { role: "user" | "assistant"; content: string };

const INTENTS: { id: Intent; label: string; hint: string }[] = [
  { id: "review", label: "Review", hint: "Ask anything about the logic or the numbers — answered from Snowflake data, every figure fact-checked" },
  { id: "redefine", label: "Redefine", hint: "Describe the change in business terms — the agent writes the formula, Snowflake proves it" },
  { id: "add", label: "Add", hint: "Add a new line, subtotal or KPI to the model" },
];

async function post<T>(url: string, body: any): Promise<{ data: T | null; error?: string }> {
  try {
    const r = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${url}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok || j.status === "error") return { data: null, error: j.message || `Request failed (${r.status})` };
    return { data: j as T };
  } catch (e: any) { return { data: null, error: e.message }; }
}

export function CalcStudio({ model, version, selected, filters, prefill, onApplied, onSelect, onClose }: {
  model: CalcModel; version: string; selected: string; filters: Filters;
  prefill: { intent: Intent; prompt: string; n: number } | null;
  onApplied: (code: string, changeId: string) => void; onSelect: (c: string) => void; onClose: () => void;
}) {
  const [intent, setIntent] = useState<Intent>("review");
  const [prompt, setPrompt] = useState("");
  const [thread, setThread] = useState<Turn[]>([]);
  const [steps, setSteps] = useState<{ t: string; done: boolean }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<{ text: string; followUps: string[]; fact: FactCheck } | null>(null);
  const [proposal, setProposal] = useState<any>(null);
  const [fact, setFact] = useState<FactCheck | null>(null);
  const [bt, setBt] = useState<Backtest | null>(null);
  const [applied, setApplied] = useState<{ changeId: string; code: string } | null>(null);
  const [showSql, setShowSql] = useState(false);
  const [findings, setFindings] = useState<Finding[] | null>(null);
  const [lastPrompt, setLastPrompt] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const filterKey = JSON.stringify(filters);

  useEffect(() => {
    setFindings(null);
    const qs = new URLSearchParams(filters).toString();
    apiFetch<{ findings: Finding[] }>(`/api/calc/suggestions?${qs}`).then(d => setFindings(d?.findings || []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey, model]);

  useEffect(() => {
    if (!prefill) return;
    setIntent(prefill.intent); setPrompt(prefill.prompt);
    setTimeout(() => { inputRef.current?.focus(); const l = prefill.prompt.length; inputRef.current?.setSelectionRange(l, l); }, 50);
  }, [prefill]);

  const step = (t: string) => setSteps(s => [...s.map(x => ({ ...x, done: true })), { t, done: false }]);
  const reset = (keepThread = false) => { setAnswer(null); setProposal(null); setBt(null); setFact(null); setError(null); setApplied(null); setShowSql(false); if (!keepThread) setThread([]); };

  const run = async (refine = false) => {
    const text = prompt.trim();
    if (!text || busy) return;
    reset(refine);
    setBusy(true); setSteps([]); setLastPrompt(text);
    const nAcc = Object.keys(model.accounts).length;
    step(`Grounding: ${nAcc} accounts × 3 versions loaded from Snowflake as a fact table`);
    step(intent === "review" ? "Agent drafting the answer from facts only…" : "Agent translating your request into calculation logic…");
    const { data, error: err } = await post<any>("/api/calc/propose", { intent, prompt: text, accountCode: selected, filters, history: refine ? thread : [] });
    if (!data) { setError(err || "No response"); setBusy(false); setSteps(s => s.map(x => ({ ...x, done: true }))); return; }
    const r = data.result;
    const turns: Turn[] = [...(refine ? thread : []), { role: "user", content: text }];
    if (data.intent === "review") {
      step(`Fact check: ${data.factCheck.verified.length}/${data.factCheck.total} figures matched to Snowflake data`);
      setAnswer({ text: r.answer || "", followUps: r.follow_ups || [], fact: data.factCheck });
      turns.push({ role: "assistant", content: String(r.answer || "").slice(0, 3000) });
    } else {
      setProposal(r); setFact(data.factCheck);
      turns.push({ role: "assistant", content: JSON.stringify({ account_code: r.account_code, new_expression: r.new_expression, rationale: r.rationale }) });
      step(`Proposal: ${r.account_code} = ${r.new_expression}`);
      step("Deterministic validation + back-test on Actuals, Budget and Forecast in Snowflake…");
      const b = await post<Backtest>("/api/calc/backtest", { target: r.account_code, expression: r.new_expression, newAccounts: r.new_accounts || [], filters });
      if (b.data) {
        setBt(b.data);
        const fails = b.data.checks.filter(c => c.status === "fail").length;
        step(fails ? `${fails} check(s) failed — apply is blocked` : `All checks passed · ${b.data.downstreamCount} downstream line(s) recalculated${b.data.proof?.ok ? " · SQL proof matches" : ""}`);
      } else setError(b.error || "Back-test failed");
    }
    setThread(turns);
    setSteps(s => s.map(x => ({ ...x, done: true })));
    setPrompt("");
    setBusy(false);
  };

  const apply = async () => {
    if (!proposal || !bt?.valid) return;
    setBusy(true); step("Applying: new version, audit evidence stored in CALC_CHANGE_LOG…");
    const { data, error: err } = await post<any>("/api/calc/apply", {
      accountCode: proposal.account_code, newExpression: proposal.new_expression, newAccounts: proposal.new_accounts || [],
      rationale: proposal.rationale || proposal.plain_english, nlPrompt: lastPrompt, proof: bt.proof, factCheck: fact,
    });
    setBusy(false); setSteps(s => s.map(x => ({ ...x, done: true })));
    if (!data) { setError(err || "Apply failed"); return; }
    setApplied({ changeId: data.changeId, code: data.accountCode });
    onApplied(data.accountCode, data.changeId);
  };

  const suggestionsFor = (code: string) => {
    const n = nameOf(model, code);
    const ex: Record<Intent, string[]> = {
      review: [`Explain how ${n} is calculated and what drives the change from Budget to ${FCL}`, `Which input lines contribute most to ${n}, and how does it flow to EBITDA and Net Income?`],
      redefine: [`Exclude the smallest component from ${n}`, `Make ${n} net of a 1.5% provision on its largest component`],
      add: [`Add a Contribution Margin line = ${REVENUE_LABEL} minus direct costs`, `Add an Adjusted EBITDA KPI excluding restructuring, as a % of ${REVENUE_LABEL}`],
    };
    return ex[intent];
  };

  const sev = { error: "#dc2626", warn: "#b45309", info: "#2563eb" } as const;
  const vi = Number(version) - 1;

  return (
    <div style={{ width: 410, flexShrink: 0, display: "flex", flexDirection: "column", borderLeft: "1px solid var(--bg-card-border)", background: "var(--bg-card)", minHeight: 0 }}>
      <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--bg-card-border)", display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
        <span style={{ fontSize: 14, fontWeight: 800, color: "var(--text-primary)" }}>Calc Studio</span>
        <span style={{ fontSize: 10, fontWeight: 700, color: "#15803d", background: "rgba(21,128,61,0.1)", borderRadius: 8, padding: "1px 7px" }}>AI proposes · Snowflake proves</span>
        <span style={{ flex: 1 }} />
        <button onClick={onClose} style={{ border: "none", background: "transparent", fontSize: 18, cursor: "pointer", color: "var(--text-muted)" }}>×</button>
      </div>

      <div style={{ flex: 1, overflow: "auto", padding: 14, display: "flex", flexDirection: "column", gap: 10, minHeight: 0 }}>
        {/* Composer */}
        <div style={{ border: "1.5px solid var(--accent)", borderRadius: 10, padding: 10 }}>
          <div style={{ display: "flex", gap: 4, marginBottom: 6 }}>
            {INTENTS.map(i => <button key={i.id} onClick={() => setIntent(i.id)} style={btn(intent === i.id, "accent")}>{i.label}</button>)}
            <span style={{ flex: 1 }} />
            {selected && <span style={{ fontSize: 11, color: "var(--text-muted)", alignSelf: "center" }}>on <b style={{ color: "var(--text-primary)" }}>{nameOf(model, selected)}</b></span>}
          </div>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 6 }}>{INTENTS.find(i => i.id === intent)!.hint}</div>
          <textarea ref={inputRef} value={prompt} onChange={e => setPrompt(e.target.value)} rows={3}
            onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) run(thread.length > 0 && !!(proposal || answer)); }}
            placeholder={suggestionsFor(selected || "rev")[0]}
            style={{ width: "100%", boxSizing: "border-box", fontSize: 12, padding: 8, border: "1px solid var(--bg-card-border)", borderRadius: 8, resize: "vertical", fontFamily: "inherit", background: "var(--bg-card, #fff)", color: "var(--text-primary)" }} />
          <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
            <button onClick={() => run(false)} disabled={busy || !prompt.trim()} style={{ ...btn(true, "accent"), flex: 1, opacity: busy || !prompt.trim() ? 0.5 : 1 }}>{busy ? "Working…" : intent === "review" ? "Ask" : "Propose change"}</button>
            {thread.length > 0 && <button onClick={() => run(true)} disabled={busy || !prompt.trim()} style={btn(false, "accent")} title="Continue the conversation with the previous answer as context">Refine</button>}
          </div>
          {!proposal && !answer && (
            <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 8 }}>
              {suggestionsFor(selected || "rev").map((s, i) => <button key={i} onClick={() => setPrompt(s)} style={{ textAlign: "left", fontSize: 11, padding: "4px 8px", border: "1px dashed var(--bg-card-border)", borderRadius: 6, background: "transparent", color: "var(--text-secondary)", cursor: "pointer" }}>{s}</button>)}
            </div>
          )}
        </div>

        {/* Agent steps */}
        {steps.length > 0 && (
          <div style={{ background: "#0f172a", borderRadius: 8, padding: "8px 10px", fontFamily: "monospace", fontSize: 11, lineHeight: 1.55 }}>
            {steps.map((s, i) => <div key={i} style={{ color: s.done ? "rgba(226,232,240,0.7)" : "#7dd3fc" }}><span style={{ color: s.done ? "#4ade80" : "#7dd3fc", marginRight: 6 }}>{s.done ? "✓" : "›"}</span>{s.t}</div>)}
          </div>
        )}
        {error && <div style={{ border: "1px solid #dc2626", borderRadius: 8, padding: 8, fontSize: 12, color: "#b91c1c", background: "rgba(220,38,38,0.05)" }}>{error}</div>}

        {/* Review answer */}
        {answer && (
          <div style={{ border: "1px solid var(--bg-card-border)", borderRadius: 10, padding: 12 }}>
            <FactBadge fact={answer.fact} />
            <Markdown text={answer.text} highlight={answer.fact.unverified} />
            <FollowUps items={answer.followUps} onPick={p => { setPrompt(p); inputRef.current?.focus(); }} />
          </div>
        )}

        {/* Proposal */}
        {proposal && (
          <div style={{ border: `1.5px solid ${bt ? (bt.valid ? "var(--success)" : "#dc2626") : "var(--bg-card-border)"}`, borderRadius: 10, padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.5, color: "var(--text-muted)" }}>{proposal.current_expression ? "PROPOSED CHANGE" : "NEW LINE"}</span>
              <button onClick={() => onSelect(proposal.account_code)} style={{ ...btn(), padding: "1px 8px" }}>{proposal.account_name || nameOf(model, proposal.account_code)} <code>{proposal.account_code}</code></button>
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", lineHeight: 1.4 }}>{proposal.plain_english}</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}><b>Engine reading</b> (what will actually be computed): {proposal.new_plain_english_engine}</div>
            <div style={{ fontFamily: "monospace", fontSize: 11, background: "var(--bg-hover)", borderRadius: 6, padding: "6px 8px" }}>
              {proposal.current_expression && <div style={{ color: "#dc2626" }}>− {proposal.current_expression}</div>}
              <div style={{ color: "#15803d", fontWeight: 700 }}>+ {proposal.new_expression}</div>
            </div>
            {(proposal.new_accounts || []).length > 0 && (
              <div style={{ fontSize: 11 }}><b>New accounts:</b> {proposal.new_accounts.map((a: any) => `${a.account_name} (${a.account_code}, ${a.kind === "calc" ? "calculated" : "input"})`).join(" · ")}</div>
            )}
            {proposal.narrative && <div><Markdown text={proposal.narrative} highlight={fact?.unverified || []} />{fact && fact.total > 0 && <FactBadge fact={fact} />}</div>}
            {Array.isArray(proposal.risks) && proposal.risks.length > 0 && (
              <div style={{ fontSize: 11, background: "rgba(245,158,11,0.08)", borderRadius: 6, padding: "6px 8px", color: "#92400e" }}>
                <b>Reporting impact & risks</b>
                <ul style={{ margin: "3px 0 0", paddingLeft: 16 }}>{proposal.risks.map((r: string, i: number) => <li key={i}>{r}</li>)}</ul>
              </div>
            )}

            {!bt ? <div style={{ fontSize: 11 }}>Running deterministic checks…</div> : (
              <>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.5, color: "var(--text-muted)", marginBottom: 3 }}>DETERMINISTIC VALIDATION (no AI)</div>
                  {bt.checks.map(c => (
                    <div key={c.id} style={{ fontSize: 11, display: "flex", gap: 6, padding: "1px 0" }}>
                      <b style={{ width: 14, color: c.status === "pass" ? "var(--success)" : c.status === "warn" ? "#b45309" : "#dc2626" }}>{c.status === "pass" ? "✓" : c.status === "warn" ? "!" : "✗"}</b>
                      <span><b style={{ color: "var(--text-primary)" }}>{c.label}</b> — {c.detail}</span>
                    </div>
                  ))}
                  {bt.proof && <button onClick={() => setShowSql(!showSql)} style={{ ...btn(), marginTop: 4, padding: "1px 8px", fontSize: 10 }}>{showSql ? "Hide" : "Show"} proof SQL</button>}
                  {showSql && bt.proof && <pre style={{ margin: "4px 0 0", padding: 8, background: "#0f172a", color: "#e2e8f0", borderRadius: 6, fontSize: 10, overflow: "auto", maxHeight: 180 }}>{bt.proof.sql}</pre>}
                </div>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.5, color: "var(--text-muted)", marginBottom: 3 }}>IMPACT PREVIEW · BACK-TEST ON ACTUALS ({bt.rows.length} line{bt.rows.length === 1 ? "" : "s"})</div>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, fontFeatureSettings: '"tnum"' }}>
                    <thead><tr style={{ color: "var(--text-muted)", fontSize: 10 }}><th style={{ textAlign: "left" }}>Line</th>{["1", "2", "3"].map(v => <th key={v} style={{ textAlign: "right", padding: "0 4px", background: v === version ? "rgba(30,95,160,0.06)" : undefined }}>{VERSION_SHORT[v]} Δ</th>)}<th style={{ textAlign: "right" }}>New ({VERSION_SHORT[version]})</th></tr></thead>
                    <tbody>
                      {bt.rows.map(r => {
                        const ds = r.after.map((a, i) => r.before[i] === null ? null : a - (r.before[i] as number));
                        const changed = ds.some(d => d === null || Math.abs(d) > (r.ratio ? 0.005 : 1));
                        return (
                          <tr key={r.code} onClick={() => onSelect(r.code)} style={{ borderTop: "1px solid var(--bg-card-border)", cursor: "pointer", opacity: changed ? 1 : 0.55 }}>
                            <td style={{ padding: "2px 0", color: "var(--text-primary)", fontWeight: r.code === proposal.account_code ? 800 : 600, maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={r.name}>{r.name}</td>
                            {ds.map((d, i) => <td key={i} style={{ textAlign: "right", padding: "0 4px", color: d === null ? "var(--accent)" : d < 0 ? "#dc2626" : d > 0 ? "#15803d" : "var(--text-muted)", background: i === vi ? "rgba(30,95,160,0.06)" : undefined }}>{d === null ? "new" : Math.abs(d) < (r.ratio ? 0.005 : 1) ? "—" : fmtDelta(model, r.ratio ? "x-pct" : r.code, d)}</td>)}
                            <td style={{ textAlign: "right", fontWeight: 700 }}>{fmt(model, r.ratio ? "x-pct" : r.code, r.after[vi])}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {applied ? (
                  <div style={{ fontSize: 12, color: "#15803d", fontWeight: 700, background: "rgba(21,128,61,0.08)", borderRadius: 8, padding: 8 }}>
                    ✓ Applied as a new version — audit evidence stored (change {applied.changeId.slice(0, 8)}). Revert any time from the History tab.
                  </div>
                ) : (
                  <div style={{ display: "flex", gap: 6 }}>
                    <button onClick={apply} disabled={!bt.valid || busy} title={bt.valid ? "Persist as a new calc version" : "Fix the failed checks first"} style={{ ...btn(bt.valid, "success"), flex: 1, opacity: bt.valid ? 1 : 0.45, cursor: bt.valid ? "pointer" : "not-allowed" }}>Apply</button>
                    <button onClick={() => { setPrompt("Refine: "); inputRef.current?.focus(); }} style={btn(false, "accent")}>Refine</button>
                    <button onClick={() => reset()} style={btn()}>Discard</button>
                  </div>
                )}
              </>
            )}
            <FollowUps items={proposal.follow_ups || []} onPick={p => { setPrompt(p); inputRef.current?.focus(); }} />
          </div>
        )}

        {/* Suggestions rail */}
        <div style={{ borderTop: "1px solid var(--bg-card-border)", paddingTop: 10 }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.5, color: "var(--text-muted)", marginBottom: 6 }}>MODEL HEALTH · DETERMINISTIC FINDINGS {findings ? `(${findings.length})` : ""}</div>
          {!findings ? <div style={{ fontSize: 11 }}>Scanning model in Snowflake…</div> : findings.length === 0 ? <div style={{ fontSize: 11, color: "var(--success)" }}>✓ No integrity issues found.</div> : (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {findings.map(f => (
                <button key={f.id} onClick={() => { onSelect(f.account); setIntent(f.intent); setPrompt(f.prompt); inputRef.current?.focus(); }}
                  style={{ textAlign: "left", padding: "6px 8px", border: "1px solid var(--bg-card-border)", borderLeft: `3px solid ${sev[f.severity]}`, borderRadius: 6, background: "var(--bg-card, #fff)", cursor: "pointer" }}>
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <span style={{ fontSize: 9, fontWeight: 800, color: sev[f.severity], textTransform: "uppercase" }}>{f.category}</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>{f.title}</span>
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 1 }}>{f.detail}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function FactBadge({ fact }: { fact: FactCheck }) {
  if (!fact.total) return <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 6 }}>No figures cited.</div>;
  const ok = fact.unverified.length === 0;
  return (
    <div title={ok ? "Every figure in this text was matched against values computed deterministically in Snowflake" : `Not found in the fact table: ${fact.unverified.join(", ")}`}
      style={{ display: "inline-block", fontSize: 11, fontWeight: 800, marginBottom: 6, padding: "2px 8px", borderRadius: 8, color: ok ? "#15803d" : "#b45309", background: ok ? "rgba(21,128,61,0.1)" : "rgba(245,158,11,0.12)" }}>
      {ok ? "✓" : "!"} {fact.verified.length}/{fact.total} figures verified against Snowflake{ok ? "" : ` · ${fact.unverified.length} unverified (highlighted)`}
    </div>
  );
}

function FollowUps({ items, onPick }: { items: string[]; onPick: (p: string) => void }) {
  if (!items?.length) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
      {items.slice(0, 3).map((f, i) => <button key={i} onClick={() => onPick(f)} style={{ fontSize: 11, textAlign: "left", padding: "3px 8px", borderRadius: 10, border: "1px solid rgba(30,95,160,0.3)", background: "rgba(30,95,160,0.04)", color: "var(--accent)", cursor: "pointer" }}>{f}</button>)}
    </div>
  );
}
