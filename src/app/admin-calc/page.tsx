"use client";
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiFetch, IS_PAGES } from "@/lib/api-fetch";
import { CONFIG } from "@/lib/industry-config-data";
import { FormulaLibrary } from "@/components/formula-library";
import { rollupPath } from "@/lib/calc-studio-engine";
import { LineageGraph, type SourceInfo } from "@/components/calc-studio/lineage-graph";
import { FormulaPanel, type ChangeEntry, type GlDetail } from "@/components/calc-studio/formula-panel";
import { CalcStudio, type Intent } from "@/components/calc-studio/calc-studio";
import { btn, CalcModel, CERTAINTY, CertaintyBadge, childrenOf, fmt, hasFormula, nameOf, order, VERSION_LABEL } from "@/components/calc-studio/shared";

type Dim = { code: string; name: string };
const DIM_KEYS = [
  ["dim_primary", "primary"], ["dim_secondary", "secondary"], ["dim_tertiary", "tertiary"], ["dim_quaternary", "quaternary"], ["dim_5", "quinary"],
] as const;

const PARITY = ["Dependency graph", "Drill to journal", "Versioning & revert", "Driver-based logic", "Validation", "Audit trail", "Impact analysis"];
const ADVANTAGE = [
  ["Natural-language logic", "Review, redefine or add calculations in plain business language — no formula language to learn"],
  ["Back-test on actuals", "Every proposal is recomputed on Actuals, Budget and Forecast before it can be applied"],
  ["SQL lineage proof", "Every number is reproduced by an independent Snowflake SQL statement you can copy and run"],
  ["Fact-checked AI", "The AI only proposes; every figure it cites is matched against deterministic Snowflake results"],
  ["Zero data copy", "Logic runs where the governed data lives — no cube export, no reconciliation drift"],
] as const;

function AdminCalcPageInner() {
  const sp = useSearchParams();
  const urlTab = sp.get("tab");
  const [tab, setTab] = useState<"logic" | "library">(urlTab === "library" ? "library" : "logic");
  useEffect(() => { setTab(urlTab === "library" ? "library" : "logic"); }, [urlTab]);

  const [filters, setFilters] = useState<Record<string, string>>(() => {
    const f: Record<string, string> = {};
    for (const [k] of DIM_KEYS) f[k] = sp.get(k) || "ALL";
    f.period = sp.get("period") || "";
    return f;
  });
  const [version, setVersion] = useState(sp.get("version") || "3");
  const [dims, setDims] = useState<Record<string, Dim[]>>({});
  const [versions, setVersions] = useState<{ id: number; name: string }[]>([]);
  const [model, setModel] = useState<CalcModel | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [focus, setFocus] = useState(sp.get("account") || "ebitda");
  const [selected, setSelected] = useState(sp.get("account") || "ebitda");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [zoom, setZoom] = useState(1);
  const [studioOpen, setStudioOpen] = useState(true);
  const [prefill, setPrefill] = useState<{ intent: Intent; prompt: string; n: number } | null>(null);
  const [changeLog, setChangeLog] = useState<ChangeEntry[]>([]);
  const [sources, setSources] = useState<Record<string, SourceInfo | undefined>>({});
  const [gl, setGl] = useState<GlDetail | null>(null);
  const [drivers, setDrivers] = useState<{ name: string; formatted: string }[]>([]);
  const [panelH, setPanelH] = useState(240);
  const drag = useRef<{ y: number; h: number } | null>(null);

  const qs = useMemo(() => new URLSearchParams(Object.entries(filters).filter(([, v]) => v && v !== "ALL")).toString(), [filters]);

  const loadModel = useCallback(async () => {
    const m = await apiFetch<CalcModel>(`/api/calc/model?${qs}`);
    if (m?.defs) { setModel(m); setLoadError(false); } else setLoadError(true);
  }, [qs]);
  const loadLog = useCallback(async () => {
    const d = await apiFetch<{ changes: ChangeEntry[] }>("/api/calc/change-log");
    if (d?.changes) setChangeLog(d.changes);
  }, []);

  useEffect(() => { loadModel(); }, [loadModel]);
  useEffect(() => { loadLog(); }, [loadLog]);
  useEffect(() => {
    apiFetch<any>("/api/calc/dimensions").then(d => { if (d?.dimensions) { setDims(d.dimensions); setVersions(d.versions || []); } });
  }, []);
  useEffect(() => { setSources({}); }, [qs]);

  // Source info for leaf accounts (drivers for plan versions, GL accounts for Actuals)
  const fetchSource = useCallback(async (code: string, v: string) => {
    const dimQs = new URLSearchParams(Object.entries(filters).filter(([k, val]) => k !== "period" && val && val !== "ALL")).toString();
    const [drv, g] = await Promise.all([
      v === "1" ? Promise.resolve(null) : apiFetch<any>(`/api/calc/drivers?account=${encodeURIComponent(code)}&version=${v}&${qs}`),
      v === "1" ? apiFetch<GlDetail>(`/api/calc/gl-detail?account=${encodeURIComponent(code)}&${dimQs}`) : Promise.resolve(null),
    ]);
    const info: SourceInfo = {
      method: v === "1" ? "Booked actuals" : (model?.methods[v]?.[code] === "SEED" ? "Plan input (seeded)" : model?.methods[v]?.[code] || "Plan input"),
      rows: model?.counts[code] || 0,
      drivers: (drv?.drivers || []).map((d: any) => ({ name: d.name, formatted: d.formatted })),
      gl: ((g as any)?._empty ? [] : g?.glAccounts || []).map(x => ({ glCode: x.glCode, glName: x.glName, amount: x.amount })),
    };
    setSources(s => ({ ...s, [`${code}|${v}`]: info }));
    return { info, gl: (g as any)?._empty ? null : g };
  }, [filters, qs, model]);

  const selectedIsLeaf = model ? !hasFormula(model, selected) : false;
  useEffect(() => {
    setGl(null); setDrivers([]);
    if (!model || !selected || !selectedIsLeaf) return;
    fetchSource(selected, version).then(r => { setGl(r.gl || (version === "1" ? { glAccounts: [], entries: [] } : null)); setDrivers(r.info.drivers); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, version, qs, selectedIsLeaf, !!model]);

  const refocus = (code: string) => { setFocus(code); setSelected(code); setExpanded(new Set()); };
  const toggle = (id: string, code: string) => {
    setExpanded(prev => {
      const n = new Set(prev);
      if (n.has(id)) { for (const k of [...n]) if (k === id || k.startsWith(`${id}/`)) n.delete(k); }
      else n.add(id);
      return n;
    });
    if (model && !hasFormula(model, code) && !sources[`${code}|${version}`]) fetchSource(code, version);
  };
  const expandAll = () => {
    if (!model) return;
    const ids = new Set<string>();
    const walk = (code: string, id: string, depth: number, trail: Set<string>) => {
      if (depth > 6 || trail.has(code)) return;
      childrenOf(model, code).forEach((k, i) => {
        const cid = `${id}/${i}:${k.code}`;
        if (hasFormula(model, k.code)) { ids.add(cid); walk(k.code, cid, depth + 1, new Set(trail).add(code)); }
      });
    };
    walk(focus, "F", 0, new Set());
    setExpanded(ids);
  };

  const ask = (intent: Intent, prompt: string) => { setStudioOpen(true); setPrefill({ intent, prompt, n: Date.now() }); };
  const undo = async (changeId: string) => {
    if (!confirm("Revert this change? A new version is created and logged.")) return;
    const d = await apiFetch<any>("/api/calc/undo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ changeId }) });
    if (d) { loadModel(); loadLog(); }
  };

  // Bottom panel resize
  useEffect(() => {
    const mv = (e: MouseEvent) => { if (drag.current) setPanelH(Math.max(140, Math.min(window.innerHeight * 0.65, drag.current.h + drag.current.y - e.clientY))); };
    const up = () => { drag.current = null; document.body.style.userSelect = ""; };
    window.addEventListener("mousemove", mv); window.addEventListener("mouseup", up);
    return () => { window.removeEventListener("mousemove", mv); window.removeEventListener("mouseup", up); };
  }, []);

  const breadcrumb = useMemo(() => {
    if (!model) return [];
    const up = rollupPath(focus, model.defs, order(model)).reverse();
    // path from focus down to the selected account, if it is in the focus' drill-down
    const findPath = (code: string, trail: string[]): string[] | null => {
      if (code === selected) return trail;
      if (trail.length > 8) return null;
      for (const k of childrenOf(model, code)) { const r = findPath(k.code, [...trail, k.code]); if (r) return r; }
      return null;
    };
    const down = selected !== focus ? findPath(focus, []) || [] : [];
    return [...up.map(c => ({ c, kind: "up" })), { c: focus, kind: "focus" }, ...down.map(c => ({ c, kind: "down" }))];
  }, [model, focus, selected]);

  const accountGroups = useMemo(() => {
    if (!model) return [];
    const all = [...new Set([...Object.keys(model.accounts), ...Object.keys(model.defs)])];
    const o = order(model);
    const byType: Record<string, string[]> = {};
    for (const c of all) { const t = model.accounts[c]?.type || ""; if (["IS", "BS", "CF"].includes(t)) (byType[t] ||= []).push(c); }
    const label: Record<string, string> = { IS: "Income Statement", BS: "Balance Sheet", CF: "Cash Flow" };
    return Object.entries(byType).sort(([a], [b]) => ["IS", "BS", "CF"].indexOf(a) - ["IS", "BS", "CF"].indexOf(b))
      .map(([t, cs]) => ({ t: label[t], cs: cs.sort((a, b) => (o[a] ?? 9999) - (o[b] ?? 9999)) }));
  }, [model]);

  const selectStyle: React.CSSProperties = { fontSize: 12, padding: "4px 8px", border: "1px solid var(--bg-card-border)", borderRadius: 14, background: "var(--bg-card)", color: "var(--text-primary)" };
  const lbl: React.CSSProperties = { fontSize: 9, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.5px", textTransform: "uppercase" };

  const tabBar = (
    <div style={{ display: "flex", gap: 2, marginLeft: 12, background: "var(--bg-hover)", borderRadius: 16, padding: 2 }}>
      {([["logic", "Calculation Logic"], ["library", "Formula Library"]] as const).map(([id, label]) => (
        <button key={id} onClick={() => setTab(id)} style={{ fontSize: 11, fontWeight: 600, padding: "4px 12px", borderRadius: 14, border: "none", cursor: "pointer", background: tab === id ? "var(--accent)" : "transparent", color: tab === id ? "#fff" : "var(--text-secondary)" }}>{label}</button>
      ))}
    </div>
  );
  const title = (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span style={{ background: "var(--accent)", color: "#fff", borderRadius: 14, padding: "2px 9px", fontSize: 10, fontWeight: 700 }}>Admin</span>
      <h2 style={{ fontSize: 16, fontWeight: 800, color: "var(--text-primary)", margin: 0, whiteSpace: "nowrap" }}>Calculation Maintenance</h2>
      {tabBar}
    </div>
  );

  if (tab === "library") {
    return (
      <div style={{ height: "calc(100vh - 60px)", display: "flex", flexDirection: "column", gap: 10, overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>{title}
          <span style={{ fontSize: 11, color: "var(--text-muted)", marginLeft: 8 }}>Driver &amp; module formulas — edit, validate, test against plan values, save (versioned)</span>
        </div>
        <FormulaLibrary planValues={model?.values[version] || {}} />
      </div>
    );
  }

  return (
    <div style={{ height: "calc(100vh - 60px)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexShrink: 0, paddingBottom: 6 }}>
        {title}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <select value={focus} onChange={e => refocus(e.target.value)} style={{ ...selectStyle, minWidth: 240 }}>
            {accountGroups.map(g => <optgroup key={g.t} label={g.t}>{g.cs.map(c => <option key={c} value={c}>{model ? `${nameOf(model, c)} (${c})` : c}</option>)}</optgroup>)}
          </select>
          <button onClick={() => setStudioOpen(!studioOpen)} style={btn(studioOpen, "accent")}>{studioOpen ? "Calc Studio ✓" : "Calc Studio"}</button>
        </div>
      </div>

      {/* EPM parity + Snowflake advantage */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 5, fontSize: 10, paddingBottom: 6, flexShrink: 0 }}>
        <span style={{ fontWeight: 800, color: "var(--text-muted)", letterSpacing: 0.5 }}>EPM PARITY</span>
        {PARITY.map(p => <span key={p} style={{ padding: "1px 7px", borderRadius: 8, background: "var(--bg-hover)", color: "var(--text-secondary)", fontWeight: 600 }}>✓ {p}</span>)}
        <span style={{ fontWeight: 800, color: "#1e5fa0", letterSpacing: 0.5, marginLeft: 8 }}>SNOWFLAKE ADVANTAGE</span>
        {ADVANTAGE.map(([p, tip]) => <span key={p} title={tip} style={{ padding: "1px 7px", borderRadius: 8, background: "rgba(41,181,232,0.12)", color: "#0b6e99", fontWeight: 700, cursor: "help" }}>★ {p}</span>)}
      </div>

      {/* Filters */}
      <div style={{ display: "flex", alignItems: "flex-end", gap: 10, paddingBottom: 6, flexShrink: 0, flexWrap: "wrap" }}>
        {DIM_KEYS.filter(([, cfg]) => (CONFIG.dimensions as any)[cfg]).map(([k, cfg]) => {
          const d = (CONFIG.dimensions as any)[cfg];
          return (
            <div key={k} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={lbl}>{d.label}</span>
              <select value={filters[k]} onChange={e => setFilters(f => ({ ...f, [k]: e.target.value }))} style={selectStyle}>
                <option value="ALL">{d.allLabel}</option>
                {(dims[k] || []).map(m => <option key={m.code} value={m.code}>{m.name}</option>)}
              </select>
            </div>
          );
        })}
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={lbl}>Version</span>
          <select value={version} onChange={e => setVersion(e.target.value)} style={selectStyle}>
            {(versions.length ? versions.filter(v => v.id <= 3) : [1, 2, 3].map(id => ({ id, name: VERSION_LABEL[String(id)] }))).map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={lbl}>Period</span>
          <select value={filters.period} onChange={e => setFilters(f => ({ ...f, period: e.target.value }))} style={selectStyle}>
            <option value="">Full year</option>
            {(dims.period || []).map(m => <option key={m.code} value={m.code}>{m.name}</option>)}
          </select>
        </div>
      </div>

      {/* Breadcrumb */}
      {model && (
        <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap", fontSize: 12, padding: "5px 10px", background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: "10px 10px 0 0", flexShrink: 0 }}>
          <span style={{ fontSize: 10, fontWeight: 800, color: "var(--text-muted)", marginRight: 4 }}>PATH</span>
          {breadcrumb.map((b, i) => (
            <React.Fragment key={`${b.c}-${i}`}>
              {i > 0 && <span style={{ color: "var(--text-muted)" }}>›</span>}
              <button onClick={() => (b.kind === "down" ? setSelected(b.c) : refocus(b.c))} style={{ border: "none", background: b.c === selected ? "rgba(30,95,160,0.1)" : "transparent", borderRadius: 8, padding: "1px 6px", cursor: "pointer", fontSize: 12, fontWeight: b.kind === "focus" ? 800 : 600, color: b.kind === "focus" ? "var(--accent)" : "var(--text-secondary)" }}>
                {nameOf(model, b.c)} <span style={{ color: "var(--text-muted)", fontWeight: 500 }}>{fmt(model, b.c, model.values[version]?.[b.c])}</span>
              </button>
            </React.Fragment>
          ))}
          <span style={{ flex: 1 }} />
          <button onClick={expandAll} style={{ ...btn(), padding: "2px 9px" }}>Expand all</button>
          <button onClick={() => setExpanded(new Set())} style={{ ...btn(), padding: "2px 9px" }}>Collapse</button>
          <span style={{ display: "flex", alignItems: "center", gap: 2, marginLeft: 6 }}>
            <button onClick={() => setZoom(z => Math.max(0.5, +(z - 0.1).toFixed(2)))} style={{ ...btn(), padding: "0 8px" }}>−</button>
            <span style={{ fontSize: 11, minWidth: 36, textAlign: "center" }}>{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom(z => Math.min(1.5, +(z + 0.1).toFixed(2)))} style={{ ...btn(), padding: "0 8px" }}>+</button>
          </span>
        </div>
      )}

      {/* Main: graph + studio */}
      <div style={{ flex: 1, display: "flex", minHeight: 0, border: "1px solid var(--bg-card-border)", borderTop: model ? "none" : undefined, borderRadius: model ? "0 0 10px 10px" : 10, overflow: "hidden", background: "var(--bg-card)" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
          <div style={{ flex: 1, overflow: "auto", position: "relative", minHeight: 0, background: "repeating-linear-gradient(0deg, transparent, transparent 23px, rgba(148,163,184,0.06) 24px), repeating-linear-gradient(90deg, transparent, transparent 23px, rgba(148,163,184,0.06) 24px)" }}>
            {!model ? (
              <div style={{ padding: 40, textAlign: "center", color: "var(--text-muted)" }}>{IS_PAGES ? "Calculation Maintenance needs the live Snowflake backend." : loadError ? "Could not load the calculation model from Snowflake." : "Loading calculation model from Snowflake…"}</div>
            ) : (
              <LineageGraph model={model} version={version} focus={focus} selected={selected} expanded={expanded} zoom={zoom}
                sources={sources} onToggle={toggle} onSelect={setSelected} onFocus={refocus} />
            )}
          </div>
          {/* Legend */}
          {model && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "4px 10px", fontSize: 10, color: "var(--text-muted)", borderTop: "1px solid var(--bg-card-border)", flexShrink: 0 }}>
              {(["actual", "input", "ml", "hybrid", "det"] as const).map(c => <span key={c} title={CERTAINTY[c].tip} style={{ display: "flex", alignItems: "center", gap: 3 }}><CertaintyBadge c={c} /> {CERTAINTY[c].label}</span>)}
              <span>· edges: <b>+</b> added <b style={{ color: "#dc2626" }}>−</b> subtracted <b>÷</b> ratio</span>
              <span>· <b>◂</b> drill one level · <b>⤢</b> / double-click to center</span>
              <span style={{ marginLeft: "auto", color: "#15803d", fontWeight: 700 }}>ML is used for forecast inputs only — all roll-up arithmetic is deterministic SQL</span>
            </div>
          )}
          {/* Bottom formula panel */}
          {model && selected && (
            <>
              <div onMouseDown={e => { drag.current = { y: e.clientY, h: panelH }; document.body.style.userSelect = "none"; }}
                title="Drag to resize" style={{ height: 6, cursor: "ns-resize", background: "var(--bg-hover)", flexShrink: 0, display: "flex", justifyContent: "center", alignItems: "center" }}>
                <div style={{ width: 40, height: 2, borderRadius: 1, background: "var(--text-muted)", opacity: 0.5 }} />
              </div>
              <FormulaPanel model={model} version={version} code={selected} filters={filters} changeLog={changeLog} gl={gl} drivers={drivers}
                onSelect={setSelected} onFocus={refocus} onUndo={undo} onAsk={ask} height={panelH} />
            </>
          )}
        </div>
        {studioOpen && model && (
          <CalcStudio model={model} version={version} selected={selected} filters={filters} prefill={prefill}
            onApplied={code => { loadModel(); loadLog(); setSelected(code); }} onSelect={setSelected} onClose={() => setStudioOpen(false)} />
        )}
      </div>
    </div>
  );
}

export default function AdminCalcPage() {
  return <Suspense><AdminCalcPageInner /></Suspense>;
}
