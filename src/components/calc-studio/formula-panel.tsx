"use client";
import React, { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { describe, operands, parseExpression, rollupPath, usersOf } from "@/lib/calc-studio-engine";
import { btn, CalcModel, CertaintyBadge, certaintyOf, fmt, Filters, hasFormula, nameOf, order, VERSION_LABEL, VERSION_SHORT } from "./shared";
import { CONFIG } from "@/lib/industry-config-data";
const FCL = CONFIG.versions.find(v => v.type === "FORECAST")?.label ?? "Forecast";
const CY = CONFIG.fiscalYear.currentYear;

export type ChangeEntry = { changeId: string; accountCode: string; nlPrompt: string; beforeExpression: string; afterExpression: string; beforeVersion: number; afterVersion: number; appliedBy: string; appliedAt: string; validation?: any };
export type GlDetail = { glAccounts: { glCode: string; glName: string; glGroup: string; sourceSystem: string; amount: number; count: number }[]; entries: { id: string; glCode: string; glName: string; period: string; dimPrimary: string; dimSecondary: string; amount: number; mappedAmount: number; currency: string; source: string }[] };
type Trace = { sql: string | null; recon: { version: number; engine: number; sql: number; ok: boolean }[]; terms: { code: string; coef: number; role?: string; values: number[] }[]; kind: string; scale: number; rows: number };

type Tab = "logic" | "trace" | "sql" | "source" | "history";

export function FormulaPanel({ model, version, code, filters, changeLog, gl, drivers, onSelect, onFocus, onUndo, onAsk, height }: {
  model: CalcModel; version: string; code: string; filters: Filters; changeLog: ChangeEntry[];
  gl: GlDetail | null; drivers: { name: string; formatted: string }[];
  onSelect: (c: string) => void; onFocus: (c: string) => void; onUndo: (id: string) => void;
  onAsk: (intent: "review" | "redefine", prompt: string) => void; height: number;
}) {
  const [tab, setTab] = useState<Tab>("logic");
  const [trace, setTrace] = useState<Trace | null>(null);
  const [traceKey, setTraceKey] = useState("");
  const [copied, setCopied] = useState(false);
  const leaf = !hasFormula(model, code);
  const key = `${code}|${JSON.stringify(filters)}|${model.defs[code] || ""}`;

  useEffect(() => {
    if (!code || (tab !== "trace" && tab !== "sql") || traceKey === key) return;
    setTrace(null);
    apiFetch<Trace>("/api/calc/trace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, filters }) })
      .then(t => { setTrace(t); setTraceKey(key); });
  }, [tab, key, code, filters, traceKey]);

  if (!code) return null;
  const names = Object.fromEntries(Object.values(model.accounts).map(a => [a.code, a.name]));
  const expr = model.defs[code];
  const meta = model.defMeta[code];
  const path = rollupPath(code, model.defs, order(model));
  const users = usersOf(code, model.defs);
  const history = changeLog.filter(c => c.accountCode === code);
  const vi = Number(version) - 1;

  const tabs: [Tab, string][] = [["logic", "Logic"], ["trace", "Trace"], ["sql", "Lineage SQL"], ["source", leaf ? "Source & Journal" : "Source"], ["history", `History${history.length ? ` (${history.length})` : ""}`]];

  return (
    <div style={{ height, display: "flex", flexDirection: "column", background: "var(--bg-card)", borderTop: "1px solid var(--bg-card-border)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 14px", borderBottom: "1px solid var(--bg-card-border)", flexShrink: 0 }}>
        <code style={{ fontSize: 11, color: "var(--text-muted)" }}>{code}</code>
        <span style={{ fontSize: 13, fontWeight: 800, color: "var(--text-primary)" }}>{nameOf(model, code)}</span>
        <span style={{ fontSize: 13, fontWeight: 800, color: "var(--accent)", fontFeatureSettings: '"tnum"' }}>{fmt(model, code, model.values[version]?.[code])}</span>
        <CertaintyBadge c={certaintyOf(model, version, code)} full />
        {meta && <span style={{ fontSize: 10, color: "var(--text-muted)" }}>v{meta.version} · {meta.updatedBy || "SEED"}</span>}
        <span style={{ flex: 1 }} />
        <div style={{ display: "flex", gap: 2, background: "var(--bg-hover)", borderRadius: 14, padding: 2 }}>
          {tabs.map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)} style={{ fontSize: 11, fontWeight: 700, padding: "3px 11px", borderRadius: 12, border: "none", cursor: "pointer", background: tab === id ? "var(--accent)" : "transparent", color: tab === id ? "#fff" : "var(--text-secondary)" }}>{label}</button>
          ))}
        </div>
      </div>

      <div style={{ flex: 1, overflow: "auto", padding: "10px 14px", fontSize: 12, color: "var(--text-secondary)" }}>
        {tab === "logic" && (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.5fr) minmax(0,1fr)", gap: 18 }}>
            <div>
              <Label>In plain English</Label>
              <div style={{ fontSize: 14, lineHeight: 1.45, color: "var(--text-primary)", fontWeight: 600 }}>{describe(code, expr, names)}</div>
              <Label style={{ marginTop: 10 }}>Formal definition</Label>
              <ExprChips model={model} expr={expr} version={version} onSelect={onSelect} />
              {meta?.rationale && <><Label style={{ marginTop: 10 }}>Business rationale</Label><div style={{ lineHeight: 1.45 }}>{meta.rationale}</div></>}
              <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
                <button style={btn(false, "accent")} onClick={() => onAsk("review", `Explain how ${nameOf(model, code)} is calculated, what drives it, and how it moved between Actuals, Budget and ${FCL}.`)}>Explain with AI</button>
                <button style={btn(false, "accent")} onClick={() => onAsk("redefine", `Change the calculation of ${nameOf(model, code)} so that `)}>Change this logic…</button>
              </div>
            </div>
            <div>
              <Label>Rolls up into</Label>
              {path.length ? (
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4 }}>
                  {path.map((c, i) => <React.Fragment key={c}>{i > 0 && <span style={{ color: "var(--text-muted)" }}>→</span>}<Chip onClick={() => onFocus(c)}>{nameOf(model, c)} <b>{fmt(model, c, model.values[version]?.[c])}</b></Chip></React.Fragment>)}
                </div>
              ) : <div>Top of the statement.</div>}
              <Label style={{ marginTop: 10 }}>Used by ({users.length})</Label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {users.length ? users.map(u => <Chip key={u.code} onClick={() => onFocus(u.code)}>{nameOf(model, u.code)}{u.ratio ? " (ratio)" : ""}</Chip>) : <span>Not referenced by any formula.</span>}
              </div>
              <Label style={{ marginTop: 10 }}>Values</Label>
              <div style={{ display: "flex", gap: 14 }}>
                {["1", "2", "3"].map(v => <div key={v}><div style={{ fontSize: 10, color: "var(--text-muted)" }}>{VERSION_SHORT[v]}</div><div style={{ fontWeight: 800, color: "var(--text-primary)", fontFeatureSettings: '"tnum"' }}>{fmt(model, code, model.values[v]?.[code])}</div></div>)}
              </div>
            </div>
          </div>
        )}

        {tab === "trace" && (!trace ? <div>Recomputing in Snowflake…</div> : (
          <div>
            <ReconBanner trace={trace} />
            {trace.terms.length > 0 ? (
              <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 8, fontFeatureSettings: '"tnum"' }}>
                <thead><tr style={{ fontSize: 10, color: "var(--text-muted)", textAlign: "right" }}>
                  <th style={{ textAlign: "left", padding: "3px 6px" }}>Operand</th><th style={{ padding: "3px 6px", textAlign: "center" }}>Op</th>
                  {["1", "2", "3"].map(v => <th key={v} style={{ padding: "3px 6px", background: v === version ? "rgba(30,95,160,0.06)" : undefined }}>{VERSION_SHORT[v]}</th>)}
                  {trace.kind === "sum" && <th style={{ padding: "3px 6px" }}>Share ({VERSION_SHORT[version]})</th>}
                </tr></thead>
                <tbody>
                  {trace.terms.map((t, i) => (
                    <tr key={i} style={{ borderTop: "1px solid var(--bg-card-border)", cursor: "pointer" }} onClick={() => onSelect(t.code)}>
                      <td style={{ padding: "4px 6px", color: "var(--text-primary)", fontWeight: 600 }}>{nameOf(model, t.code)} <code style={{ fontSize: 10, color: "var(--text-muted)" }}>{t.code}</code></td>
                      <td style={{ textAlign: "center", fontWeight: 800, color: t.coef < 0 ? "#dc2626" : "var(--text-secondary)" }}>{t.role === "denominator" ? "÷" : t.role ? "" : t.coef < 0 ? "−" : "+"}{Math.abs(t.coef) !== 1 ? ` ${Math.abs(t.coef)}×` : ""}</td>
                      {t.values.map((v, j) => <td key={j} style={{ padding: "4px 6px", textAlign: "right", background: j === vi ? "rgba(30,95,160,0.06)" : undefined }}>{fmt(model, t.code, v)}</td>)}
                      {trace.kind === "sum" && <td style={{ padding: "4px 6px", textAlign: "right" }}>{model.values[version]?.[code] ? `${((t.coef * t.values[vi]) / model.values[version][code] * 100).toFixed(1)}%` : "—"}</td>}
                    </tr>
                  ))}
                  <tr style={{ borderTop: "2px solid var(--text-muted)", fontWeight: 800, color: "var(--text-primary)" }}>
                    <td style={{ padding: "4px 6px" }}>= {nameOf(model, code)}</td><td />
                    {trace.recon.map((r, j) => <td key={j} style={{ padding: "4px 6px", textAlign: "right", background: j === vi ? "rgba(30,95,160,0.06)" : undefined }}>{fmt(model, code, r.engine)}</td>)}
                    {trace.kind === "sum" && <td style={{ textAlign: "right", padding: "4px 6px" }}>100%</td>}
                  </tr>
                  <tr style={{ fontSize: 11, color: "var(--success)" }}>
                    <td style={{ padding: "2px 6px" }}>Recomputed in Snowflake SQL</td><td />
                    {trace.recon.map((r, j) => <td key={j} style={{ padding: "2px 6px", textAlign: "right", color: r.ok ? "var(--success)" : "#dc2626", fontWeight: 700 }}>{r.ok ? "✓ " : "✗ "}{fmt(model, code, r.sql)}</td>)}
                    {trace.kind === "sum" && <td />}
                  </tr>
                </tbody>
              </table>
            ) : <div style={{ marginTop: 8 }}>Input line — value is the sum of {trace.rows.toLocaleString()} plan rows. See <a onClick={() => setTab("source")} style={{ color: "var(--accent)", cursor: "pointer" }}>Source & Journal</a> for drivers and GL postings.</div>}
          </div>
        ))}

        {tab === "sql" && (!trace ? <div>Generating lineage SQL…</div> : (
          <div>
            <ReconBanner trace={trace} />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "8px 0 4px" }}>
              <Label style={{ margin: 0 }}>Exact SQL executed in Snowflake — the formula flattened to its input lines</Label>
              <button style={btn(false, "accent")} onClick={() => { navigator.clipboard?.writeText(trace.sql || ""); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "Copied" : "Copy SQL"}</button>
            </div>
            <pre style={{ margin: 0, padding: 10, background: "#0f172a", color: "#e2e8f0", borderRadius: 8, fontSize: 11, lineHeight: 1.45, overflow: "auto" }}>{trace.sql || "-- not expressible as a single SQL statement"}</pre>
          </div>
        ))}

        {tab === "source" && <SourceTab model={model} version={version} code={code} leaf={leaf} gl={gl} drivers={drivers} onSelect={onSelect} />}

        {tab === "history" && (
          history.length === 0 ? <div>No changes recorded for {nameOf(model, code)} — current logic is the seeded definition (v{meta?.version ?? 1}).</div> : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {history.map(h => <HistoryRow key={h.changeId} h={h} onUndo={onUndo} />)}
            </div>
          )
        )}
      </div>
    </div>
  );
}

function HistoryRow({ h, onUndo }: { h: ChangeEntry; onUndo: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const checks: any[] = h.validation?.checks || [];
  return (
    <div style={{ border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: "6px 10px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <b style={{ color: "var(--text-primary)" }}>v{h.beforeVersion} → v{h.afterVersion}</b>
        <span style={{ fontSize: 11 }}>{h.appliedBy} · {String(h.appliedAt).slice(0, 16).replace("T", " ")}</span>
        {checks.length > 0 && <span style={{ fontSize: 10, fontWeight: 700, color: "var(--success)" }}>✓ {checks.filter(c => c.status === "pass").length}/{checks.length} checks</span>}
        <span style={{ flex: 1 }} />
        {checks.length > 0 && <button style={btn()} onClick={() => setOpen(!open)}>{open ? "Hide evidence" : "Audit evidence"}</button>}
        {!h.nlPrompt?.startsWith("UNDO:") && <button style={btn(false, "danger")} onClick={() => onUndo(h.changeId)}>Revert</button>}
      </div>
      {h.nlPrompt && <div style={{ marginTop: 3, fontStyle: "italic" }}>“{h.nlPrompt}”</div>}
      <div style={{ marginTop: 3, fontFamily: "monospace", fontSize: 11 }}>
        <span style={{ color: "#dc2626", textDecoration: "line-through" }}>{h.beforeExpression || "(new)"}</span>{"  →  "}<span style={{ color: "var(--success)" }}>{h.afterExpression}</span>
      </div>
      {open && (
        <div style={{ marginTop: 6 }}>
          {checks.map((c, i) => <div key={i} style={{ fontSize: 11 }}><b style={{ color: c.status === "pass" ? "var(--success)" : c.status === "warn" ? "#b45309" : "#dc2626" }}>{c.status === "pass" ? "✓" : c.status === "warn" ? "!" : "✗"} {c.label}</b> — {c.detail}</div>)}
          {h.validation?.proof?.sql && <pre style={{ marginTop: 6, padding: 8, background: "#0f172a", color: "#e2e8f0", borderRadius: 6, fontSize: 10, overflow: "auto", maxHeight: 160 }}>{h.validation.proof.sql}</pre>}
        </div>
      )}
    </div>
  );
}

function SourceTab({ model, version, code, leaf, gl, drivers, onSelect }: { model: CalcModel; version: string; code: string; leaf: boolean; gl: GlDetail | null; drivers: { name: string; formatted: string }[]; onSelect: (c: string) => void }) {
  if (!leaf) {
    const inputs = Object.keys(model.defs[code] ? flattenInputs(model, code) : {});
    return (
      <div>
        <Label>Input lines feeding {nameOf(model, code)} ({inputs.length})</Label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>{inputs.map(c => <Chip key={c} onClick={() => onSelect(c)}>{nameOf(model, c)} <b>{fmt(model, c, model.values[version]?.[c])}</b></Chip>)}</div>
        <div style={{ marginTop: 8 }}>Select an input line to see its drivers, input method and GL journal entries.</div>
      </div>
    );
  }
  const method = model.methods[version]?.[code] || "—";
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,2fr)", gap: 18 }}>
      <div>
        <Label>Input method · {VERSION_LABEL[version]}</Label>
        <div style={{ color: "var(--text-primary)", fontWeight: 700 }}>{version === "1" ? "Booked actuals (GL → plan account mapping)" : method === "SEED" ? "Plan input (seeded)" : method}</div>
        <div>{(model.counts[code] || 0).toLocaleString()} plan rows across versions</div>
        <Label style={{ marginTop: 10 }}>Driver rates</Label>
        {drivers.length ? drivers.map((d, i) => <div key={i}><b style={{ color: "var(--text-primary)" }}>{d.formatted}</b> {d.name}</div>) : <div>No driver defined.</div>}
      </div>
      <div>
        {version !== "1" ? <div><Label>GL journal entries</Label>Journal entries exist for Actuals only — switch the version to {VERSION_LABEL["1"]} to drill to transactions.</div> : !gl ? <div>Loading GL…</div> : (
          <>
            <Label>GL accounts mapped to {code} ({VERSION_LABEL["1"]})</Label>
            <table style={{ width: "100%", borderCollapse: "collapse", fontFeatureSettings: '"tnum"' }}>
              <tbody>{gl.glAccounts.map(g => <tr key={g.glCode} style={{ borderTop: "1px solid var(--bg-card-border)" }}><td style={{ padding: "3px 6px" }}><code>{g.glCode}</code> {g.glName}</td><td style={{ padding: "3px 6px" }}>{g.sourceSystem}</td><td style={{ padding: "3px 6px", textAlign: "right" }}>{g.count.toLocaleString()} entries</td><td style={{ padding: "3px 6px", textAlign: "right", fontWeight: 700 }}>{fmt(model, code, g.amount)}</td></tr>)}</tbody>
            </table>
            <Label style={{ marginTop: 10 }}>Journal entries (latest {Math.min(gl.entries.length, 50)})</Label>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, fontFeatureSettings: '"tnum"' }}>
              <thead><tr style={{ color: "var(--text-muted)", fontSize: 10 }}><th style={{ textAlign: "left" }}>Entry</th><th style={{ textAlign: "left" }}>Period</th><th style={{ textAlign: "left" }}>GL</th><th style={{ textAlign: "left" }}>Entity</th><th style={{ textAlign: "right" }}>Amount</th><th style={{ textAlign: "left", paddingLeft: 8 }}>Source</th></tr></thead>
              <tbody>{gl.entries.slice(0, 50).map(e => <tr key={e.id} style={{ borderTop: "1px solid var(--bg-card-border)" }}><td><code>{e.id}</code></td><td>{e.period}</td><td>{e.glCode}</td><td>{e.dimPrimary}</td><td style={{ textAlign: "right" }}>{e.currency} {Math.round(e.mappedAmount).toLocaleString()}</td><td style={{ paddingLeft: 8 }}>{e.source}</td></tr>)}</tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}

function flattenInputs(model: CalcModel, code: string, seen = new Set<string>()): Record<string, true> {
  const out: Record<string, true> = {};
  if (seen.has(code)) return out;
  seen.add(code);
  for (const o of operands(parseExpression(model.defs[code]))) {
    if (hasFormula(model, o)) Object.assign(out, flattenInputs(model, o, seen)); else out[o] = true;
  }
  return out;
}

function ReconBanner({ trace }: { trace: Trace }) {
  const ok = trace.recon.every(r => r.ok);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", borderRadius: 8, background: ok ? "rgba(21,128,61,0.08)" : "rgba(220,38,38,0.08)", color: ok ? "#15803d" : "#b91c1c", fontWeight: 700, fontSize: 12 }}>
      {ok ? "✓ Deterministic & reconciled" : "✗ Reconciliation difference"} — engine result and an independent Snowflake SQL recomputation {ok ? "match" : "differ"} on {trace.recon.filter(r => r.ok).length}/{trace.recon.length} versions
      <span style={{ fontWeight: 500, color: "var(--text-muted)" }}>· {trace.rows.toLocaleString()} source rows</span>
    </div>
  );
}

function ExprChips({ model, expr, version, onSelect }: { model: CalcModel; expr?: string; version: string; onSelect: (c: string) => void }) {
  const p = parseExpression(expr);
  if (p.kind === "leaf") return <code style={{ fontSize: 12 }}>INPUT — planned / booked at the lowest level</code>;
  if (p.kind === "invalid") return <code style={{ color: "#dc2626" }}>{expr}</code>;
  const chip = (c: string) => <Chip key={c} onClick={() => onSelect(c)} title={nameOf(model, c)}><code>{c}</code> <span style={{ color: "var(--text-muted)" }}>{fmt(model, c, model.values[version]?.[c])}</span></Chip>;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4, fontSize: 13, fontWeight: 800 }}>
      {p.kind === "ratio" ? <>{chip(p.num)}<span>÷</span>{chip(p.den)}{p.scale !== 1 && <span>× {p.scale}</span>}</> :
        p.terms.map((t, i) => <React.Fragment key={i}>{(i > 0 || t.coef < 0) && <span style={{ color: t.coef < 0 ? "#dc2626" : "var(--text-secondary)" }}>{t.coef < 0 ? "−" : "+"}</span>}{Math.abs(t.coef) !== 1 && <span>{Math.abs(t.coef)} ×</span>}{chip(t.code)}</React.Fragment>)}
      <code style={{ marginLeft: 8, fontSize: 11, fontWeight: 500, color: "var(--text-muted)" }}>{expr}</code>
    </div>
  );
}

const Label = ({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) =>
  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.5, textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 4, ...style }}>{children}</div>;

const Chip = ({ children, onClick, title }: { children: React.ReactNode; onClick?: () => void; title?: string }) =>
  <button onClick={onClick} title={title} style={{ fontSize: 11, padding: "2px 8px", borderRadius: 10, border: "1px solid var(--bg-card-border)", background: "var(--bg-card, #fff)", color: "var(--text-primary)", cursor: "pointer" }}>{children}</button>;

