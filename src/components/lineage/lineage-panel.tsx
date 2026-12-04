"use client";
// Chart / KPI lineage panel: Data · Source · SQL · Calculation.
// <LineageButton title data lineage? /> — drop into any chart or KPI header.
import { createContext, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Info, X, Copy, Check, Database, Sparkles } from "lucide-react";
import { resolveLineage, loadTrace, type LineageMatch, type TraceInfo, type ApiCall } from "@/lib/lineage-client";
import { findFormula } from "@/lib/kpi-formulas";
import { BASE } from "@/lib/api-fetch";

type Tab = "data" | "source" | "sql" | "calc";

/** Title of the enclosing slide / section, for charts that have no title of their own. */
export const LineageTitleContext = createContext<string>("");

export interface LineageButtonProps {
  /** Card title / KPI label — used for the header and the Calculation lookup. */
  title: string;
  /** Exactly what the card renders (rows, or { label, value, … } for a KPI). */
  data: unknown;
  /** Optional declared source route(s), e.g. "/api/executive". Beats value matching. */
  lineage?: string | string[];
  /** Static (non-Snowflake) content: shown as such instead of resolving traces. */
  staticNote?: string;
  size?: number;
  className?: string;
}

export function LineageButton({ size = 28, ...p }: LineageButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`lineage-btn ${p.className || ""}`}
        title="Data, source & SQL behind this figure"
        onClick={e => { e.stopPropagation(); setOpen(true); }}
        onPointerDown={e => e.stopPropagation()}
        style={{
          background: "var(--bg-hover)", border: "1px solid var(--bg-card-border)", borderRadius: 6,
          width: size, height: size, display: "inline-flex", alignItems: "center", justifyContent: "center",
          cursor: "pointer", color: "var(--text-secondary)", flexShrink: 0,
        }}
      >
        <Info size={Math.round(size * 0.5)} />
      </button>
      {open && <LineagePanel {...p} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Zero-height anchor placed just above a chart: the hover icon sits on the card's heading row. */
export function LineageCorner(p: LineageButtonProps & { offset?: number }) {
  return (
    <div style={{ position: "relative", height: 0 }}>
      <span className="lineage-corner" style={{ position: "absolute", right: 0, top: -(p.offset ?? 28), zIndex: 3 }}>
        <LineageButton size={22} {...p} />
      </span>
    </div>
  );
}

/** Rows to show in the Data tab, whatever shape the card passed in. KPI objects: their trend array. */
function toRows(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return data.filter(r => r && typeof r === "object") as Record<string, unknown>[];
  if (data && typeof data === "object") {
    const arr = Object.values(data as Record<string, unknown>).find(v => Array.isArray(v) && v.length && typeof v[0] === "object");
    return (arr as Record<string, unknown>[]) || [];
  }
  return [];
}

/** Scalar fields of a KPI-style object (label, value, delta …), empties dropped. */
function toFigure(data: unknown): [string, unknown][] {
  if (!data || typeof data !== "object" || Array.isArray(data)) return [];
  return Object.entries(data as Record<string, unknown>).filter(([, v]) => v != null && v !== "" && typeof v !== "object");
}

const fmtCell = (v: unknown) =>
  typeof v === "number" ? (Number.isInteger(v) ? v.toLocaleString() : v.toLocaleString(undefined, { maximumFractionDigits: 2 }))
  : v == null ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v);

function ago(iso?: string) {
  if (!iso) return "";
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  const rel = s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`;
  return `${rel} (${new Date(iso).toLocaleString()})`;
}

/** Agent / analyst answers carry the generated semantic-view SQL and sources in their JSON. */
function agentGrounding(calls: ApiCall[]): { sql: string[]; sources: string[] } {
  const sql = new Set<string>(), sources = new Set<string>();
  const walk = (v: unknown, d = 0) => {
    if (!v || typeof v !== "object" || d > 6) return;
    const o = v as Record<string, unknown>;
    if (typeof o.sql === "string" && o.sql.trim().length > 10) sql.add(o.sql.trim());
    if (Array.isArray(o.sources)) o.sources.forEach(s => typeof s === "string" && sources.add(s));
    Object.values(o).forEach(x => walk(x, d + 1));
  };
  calls.forEach(c => walk(c.json));
  return { sql: [...sql], sources: [...sources] };
}

export function LineagePanel({ title, data, lineage, staticNote, onClose }: LineageButtonProps & { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("data");
  const match: LineageMatch = useMemo(() => resolveLineage(data, lineage), [data, lineage]);
  const grounding = useMemo(() => agentGrounding(match.calls), [match]);
  const [traces, setTraces] = useState<{ call: ApiCall; trace: TraceInfo | null }[] | null>(null);
  const rows = useMemo(() => toRows(data), [data]);
  const figure = useMemo(() => toFigure(data), [data]);
  const cols = useMemo(() => [...new Set(rows.slice(0, 50).flatMap(r => Object.keys(r)))].slice(0, 12), [rows]);
  const formula = findFormula(title);

  useEffect(() => {
    if (staticNote) { setTraces([]); return; }
    let live = true;
    Promise.all(match.calls.map(async call => ({ call, trace: await loadTrace(call) }))).then(t => { if (live) setTraces(t); });
    return () => { live = false; };
  }, [match, staticNote]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);

  if (typeof document === "undefined") return null;
  const tabs: { id: Tab; label: string }[] = [
    { id: "data", label: "Data" }, { id: "source", label: "Source" }, { id: "sql", label: "SQL" }, { id: "calc", label: "Calculation" },
  ];

  return createPortal(
    <div onClick={onClose} onPointerDown={e => e.stopPropagation()} style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.25)" }}>
      <div
        role="dialog" aria-label={`Lineage: ${title}`}
        onClick={e => e.stopPropagation()}
        style={{
          position: "absolute", top: 72, right: 24, width: "min(560px, calc(100vw - 48px))", maxHeight: "calc(100vh - 96px)",
          display: "flex", flexDirection: "column", background: "var(--bg-card)", border: "1px solid var(--bg-card-border)",
          borderRadius: "var(--radius-lg, 12px)", boxShadow: "var(--shadow-xl, 0 20px 50px rgba(0,0,0,.35))", color: "var(--text-primary)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px 10px" }}>
          <div style={{ fontSize: 15, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</div>
          <button onClick={onClose} title="Close" style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-secondary)" }}><X size={16} /></button>
        </div>
        <div style={{ display: "flex", gap: 4, margin: "0 16px", padding: 3, borderRadius: 999, background: "var(--bg-secondary)" }}>
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{
              flex: 1, padding: "6px 0", borderRadius: 999, border: "none", cursor: "pointer", fontSize: 12, fontWeight: 600,
              background: tab === t.id ? "var(--bg-card)" : "transparent", color: tab === t.id ? "var(--text-primary)" : "var(--text-muted)",
              boxShadow: tab === t.id ? "var(--shadow-sm)" : "none",
            }}>{t.label}</button>
          ))}
        </div>
        <div style={{ overflow: "auto", padding: 16, fontSize: 12 }}>
          {tab === "data" && <DataTab rows={rows} cols={cols} figure={figure} traces={traces} />}
          {tab === "source" && <SourceTab match={match} traces={traces} staticNote={staticNote} grounding={grounding} />}
          {tab === "sql" && <SqlTab traces={traces} staticNote={staticNote} grounding={grounding} />}
          {tab === "calc" && <CalcTab title={title} formula={formula} />}
        </div>
      </div>
    </div>,
    document.body
  );
}

const box: React.CSSProperties = { border: "1px solid var(--bg-card-border)", borderRadius: 8, overflow: "hidden" };
const label: React.CSSProperties = { fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--text-muted)", fontWeight: 600, margin: "14px 0 6px" };

function DataTab({ rows, cols, figure, traces }: { rows: Record<string, unknown>[]; cols: string[]; figure: [string, unknown][]; traces: { trace: TraceInfo | null }[] | null }) {
  const [raw, setRaw] = useState(false);
  const sample = traces?.flatMap(t => t.trace?.queries || []).find(q => q.sample?.length)?.sample;
  const shown = raw && sample ? sample : rows;
  const showCols = raw && sample ? Object.keys(sample[0]).slice(0, 12) : cols;
  const fig = !raw && figure.length > 0 && (
    <div style={{ ...box, padding: "8px 12px", marginBottom: 12 }}>
      {figure.map(([k, v]) => <Row key={k} k={k} v={<b>{fmtCell(v)}</b>} />)}
    </div>
  );
  if (!shown.length) return <>{fig || <Muted>No tabular data on this card.</Muted>}{sample && <button onClick={() => setRaw(true)} style={{ background: "none", border: "none", color: "var(--accent)", cursor: "pointer", fontSize: 12, padding: 0 }}>View query records</button>}</>;
  return (
    <>
      {fig}
      {fig && <div style={{ ...label, marginTop: 0 }}>Trend</div>}
      <div style={{ ...box, maxHeight: 360, overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead><tr>{showCols.map(c => <th key={c} style={{ position: "sticky", top: 0, background: "var(--bg-secondary)", textAlign: "left", padding: "6px 10px", fontWeight: 600, whiteSpace: "nowrap" }}>{c}</th>)}</tr></thead>
          <tbody>{shown.slice(0, 200).map((r, i) => (
            <tr key={i} style={{ borderTop: "1px solid var(--bg-card-border)" }}>
              {showCols.map(c => <td key={c} style={{ padding: "5px 10px", whiteSpace: "nowrap", textAlign: typeof r[c] === "number" ? "right" : "left", fontVariantNumeric: "tabular-nums" }}>{fmtCell(r[c])}</td>)}
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, color: "var(--text-muted)" }}>
        <span>{shown.length} row{shown.length === 1 ? "" : "s"}{shown.length > 200 ? " (first 200 shown)" : ""}</span>
        {sample && <button onClick={() => setRaw(!raw)} style={{ background: "none", border: "none", color: "var(--accent)", cursor: "pointer", fontSize: 12 }}>{raw ? "Show card values" : "View query records"}</button>}
      </div>
    </>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div style={{ display: "grid", gridTemplateColumns: "120px 1fr", gap: 8, padding: "3px 0" }}><span style={{ color: "var(--text-muted)" }}>{k}</span><span style={{ wordBreak: "break-word" }}>{v}</span></div>;
}
function Muted({ children }: { children: React.ReactNode }) { return <div style={{ color: "var(--text-muted)", padding: "8px 0" }}>{children}</div>; }

type Grounding = { sql: string[]; sources: string[] };

function SourceTab({ match, traces, staticNote, grounding }: { match: LineageMatch; traces: { call: ApiCall; trace: TraceInfo | null }[] | null; staticNote?: string; grounding: Grounding }) {
  if (staticNote) return <><div style={label}>Source</div><Muted>{staticNote}</Muted></>;
  if (!traces) return <Muted>Loading lineage…</Muted>;
  if (!traces.length) return <Muted>No API call recorded for this page yet. This card is computed in the browser (no Snowflake query).</Muted>;
  return (
    <>
      <Row k="Linked by" v={<>{match.kind}{match.score != null ? ` (${Math.round(match.score * 100)}% of values found)` : ""}</>} />
      {grounding.sources.length > 0 && <Row k="Grounded on" v={grounding.sources.join(", ")} />}
      {traces.map(({ call, trace }, i) => (
        <div key={i} style={{ ...box, padding: 12, marginTop: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, marginBottom: 6 }}><Database size={13} /> {call.url.split("?")[0]}</div>
          {!trace ? <Muted>Trace not available (expired after an app restart — reload the page).</Muted> : trace.kind === "app-computed" ? (
            <Muted>Computed in the app server — no Snowflake query ran for this response (demo fallback or derived values).</Muted>
          ) : (
            <>
              <div style={label}>Source</div>
              <Row k="Database" v={trace.database} />
              <Row k="Warehouse" v={trace.warehouse} />
              <Row k="Semantic view" v={trace.semanticViews.length ? trace.semanticViews.join(", ") : "— (direct table query)"} />
              <Row k="Tables" v={<div>{trace.tables.map(t => (
                <div key={t.name} style={{ marginBottom: 4 }}>
                  <code>{t.name}</code>{t.type ? <span style={{ color: "var(--text-muted)" }}> · {t.type === "BASE TABLE" ? "table" : t.type.toLowerCase()}</span> : null}
                  {t.rows != null && <span style={{ color: "var(--text-muted)" }}> · {t.rows.toLocaleString()} rows</span>}
                  {t.lastAltered && <span style={{ color: "var(--text-muted)" }}> · changed {ago(t.lastAltered)}</span>}
                  {t.comment && <div style={{ color: "var(--text-muted)", fontSize: 11 }}>{t.comment}</div>}
                </div>
              ))}</div>} />
              <div style={label}>Freshness</div>
              <Row k="Queried" v={trace.cachedFrom ? <>{ago(trace.cachedFrom)} <span style={{ color: "var(--text-muted)" }}>· served from app cache {ago(trace.startedAt).split(" (")[0]}</span></> : ago(trace.startedAt)} />
              <Row k="Statements" v={trace.queries.length} />
              <Row k="Rows returned" v={trace.queries.reduce((a, q) => a + q.rows, 0).toLocaleString()} />
              <Row k="Query time" v={`${trace.queries.reduce((a, q) => a + q.ms, 0)} ms (route ${trace.ms} ms)`} />
              {trace.snapshot && <Row k="Mode" v="Static snapshot (offline demo build)" />}
              <div style={label}>Filters</div>
              {Object.keys(trace.params).length
                ? Object.entries(trace.params).map(([k, v]) => <Row key={k} k={k} v={v} />)
                : <Muted>No request filters: this card uses every row the query selects.</Muted>}
              {trace.queries.some(q => q.binds.length) && <Row k="Bind values" v={trace.queries.flatMap(q => q.binds).map(String).join(", ")} />}
            </>
          )}
        </div>
      ))}
    </>
  );
}

function SqlTab({ traces, staticNote, grounding }: { traces: { call: ApiCall; trace: TraceInfo | null }[] | null; staticNote?: string; grounding: Grounding }) {
  const [copied, setCopied] = useState<number | null>(null);
  if (staticNote) return <Muted>{staticNote}</Muted>;
  if (!traces) return <Muted>Loading SQL…</Muted>;
  const qs = [
    ...grounding.sql.map(sql => ({ q: { sql, binds: [], ms: 0, rows: 0 } as QueryLite, route: "Cortex Analyst · semantic view SQL" })),
    ...traces.flatMap(t => (t.trace?.queries || []).map(q => ({ q: q as QueryLite, route: t.call.url.split("?")[0] }))),
  ];
  if (!qs.length) return <Muted>No Snowflake SQL ran for this card — the values are computed in the app.</Muted>;
  return (
    <>
      {qs.map(({ q, route }, i) => (
        <div key={i} style={{ marginBottom: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <span style={{ ...label, margin: 0 }}>{route.startsWith("Cortex") ? route : `Snowflake SQL · ${route} · ${q.ms} ms · ${q.rows} rows${q.queryId ? ` · ${q.queryId}` : ""}`}</span>
            <button onClick={() => { navigator.clipboard?.writeText(q.sql); setCopied(i); setTimeout(() => setCopied(null), 1500); }}
              style={{ display: "inline-flex", gap: 4, alignItems: "center", background: "none", border: "none", cursor: "pointer", color: "var(--text-secondary)", fontSize: 11 }}>
              {copied === i ? <Check size={12} /> : <Copy size={12} />} {copied === i ? "Copied" : "Copy"}
            </button>
          </div>
          <pre style={{ ...box, margin: 0, padding: 12, background: "var(--bg-secondary)", fontSize: 11.5, lineHeight: 1.5, whiteSpace: "pre-wrap", wordBreak: "break-word", maxHeight: 320, overflow: "auto", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>{q.sql}</pre>
          {q.binds.length > 0 && <div style={{ color: "var(--text-muted)", marginTop: 4 }}>Binds: {q.binds.map(b => JSON.stringify(b)).join(", ")}</div>}
          {q.error && <div style={{ color: "var(--color-unfavorable)", marginTop: 4 }}>Error: {q.error}</div>}
        </div>
      ))}
    </>
  );
}

type QueryLite = { sql: string; binds: (string | number | null)[]; ms: number; rows: number; queryId?: string; error?: string };

function CalcTab({ title, formula }: { title: string; formula: ReturnType<typeof findFormula> }) {
  const [ai, setAi] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const explain = async () => {
    setBusy(true);
    try {
      const r = await fetch(`${BASE}/api/lineage/explain`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ metric: formula?.name || title }) });
      setAi((await r.json()).explanation || null);
    } catch { setAi(null); } finally { setBusy(false); }
  };
  return (
    <>
      {formula ? (
        <>
          <div style={label}>Measure</div><div style={{ fontWeight: 600 }}>{formula.name}</div>
          <div style={label}>Formula</div>
          <pre style={{ ...box, margin: 0, padding: 12, background: "var(--bg-secondary)", whiteSpace: "pre-wrap", fontFamily: "ui-monospace, Menlo, monospace" }}>{formula.formula}</pre>
          <div style={label}>Inputs</div>
          <ul style={{ margin: 0, paddingLeft: 18 }}>{formula.inputs.map(i => <li key={i}>{i}</li>)}</ul>
          {formula.notes && <><div style={label}>Notes</div><div style={{ color: "var(--text-secondary)" }}>{formula.notes}</div></>}
        </>
      ) : <Muted>No registered formula for “{title}”. The SQL tab shows exactly how the figure was computed.</Muted>}
      <button onClick={explain} disabled={busy} style={{ marginTop: 14, display: "inline-flex", gap: 6, alignItems: "center", padding: "6px 12px", borderRadius: 6, border: "1px solid var(--bg-card-border)", background: "var(--bg-hover)", color: "var(--accent)", cursor: "pointer", fontSize: 12 }}>
        <Sparkles size={13} /> {busy ? "Explaining…" : "Explain in plain English"}
      </button>
      {ai && <div style={{ marginTop: 10, color: "var(--text-secondary)", lineHeight: 1.5 }}>{ai}</div>}
    </>
  );
}
