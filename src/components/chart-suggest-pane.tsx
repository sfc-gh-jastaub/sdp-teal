"use client";
/**
 * Right-hand Chart Suggestions pane. Every ChartCard registers the live data it renders; the pane
 * proposes better types (live previews, one-click apply) and new charts from the same data
 * (pin to the page), each with a one-line Cortex AI rationale.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Sparkles, X, Plus, Check, Pin, Replace, Undo2 } from "lucide-react";
import { ChartCard, ChartType, SeriesConfig } from "@/components/chart-picker";
import { MultiChart } from "@/components/multi-chart";
import { useBrand } from "@/lib/brand-context";
import { ChartData, ChartIdea, chartIdeas, suggestTypes, learnFormat } from "@/lib/chart-suggest";
import { adaptCard, adaptable } from "@/lib/chart-adapt";
import { demoBase } from "@/components/chart-picker";
import { ALL_CHART_TYPES, ECHARTS_CHART_TYPES, GALLERY_CHART_TYPES } from "@/components/chart-picker";
import { ChartSuggestContext, ChartSuggestRegistry, RegisteredChart, ChartReplacement } from "@/lib/chart-suggest-context";
import { apiFetch } from "@/lib/api-fetch";
import { CURRENT_FY } from "@/lib/version-time";
import type { Cube } from "@/lib/report-cube";
import { buildFpaViews, viewsForPage, FpaView } from "@/lib/fpa-views";

const label = (t: string) => t === "standard" ? "Standard" : [...ALL_CHART_TYPES, ...ECHARTS_CHART_TYPES, ...GALLERY_CHART_TYPES].find(x => x.id === t)?.label || t;
// Pinned charts lose the source formatter (localStorage); a compact one keeps axes readable.
const compact = (v: number) => { const a = Math.abs(v); return a >= 1e9 ? `${(v / 1e9).toFixed(1)}B` : a >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : a >= 1e3 ? `${(v / 1e3).toFixed(1)}K` : `${Math.round(v)}`; };
const fmtFor = (p: ChartIdea) => p.fmtSrc ? (v: number) => p.fmtSrc!.replace("#", compact(v * (p.fmtScale || 1)).replace(/^-/, "−")) : compact;
const pinKey = (path: string) => `sdp.pinnedCharts.${path}`;
const replaceKey = (path: string) => `sdp.replacedCharts.${path}`;
type Replaced = ChartIdea & { prevType: string };

function Preview({ d, type, height = 130 }: { d: ChartData; type: string; height?: number }) {
  const { palette } = useBrand();
  const time = d.rows.length >= 6;
  const series: SeriesConfig[] = d.seriesNames.map((name, i) => ({ name, type: (time ? "line" : "bar") as ChartType, color: palette[i % palette.length] || "#64748b", hidden: false, showLabel: false }));
  return <div style={{ pointerEvents: "none" }}><MultiChart data={d.rows} series={series} globalType={type as ChartType} height={height} xKey={d.xKey} yTickFormatter={d.fmt} tooltipFormatter={d.fmt} autoYAxisWidth /></div>;
}

export function ChartSuggestProvider({ children }: { children: ReactNode }) {
  const path = usePathname() || "/";
  // No chart suggestions on admin pages (tab, pane, sample analyses).
  const isAdmin = /^\/(admin|reports\/snowcanvas)/.test(path);
  const [charts, setCharts] = useState<Record<string, RegisteredChart>>({});
  const [isOpen, setOpen] = useState(false);
  const [focus, setFocus] = useState<string | undefined>();
  const [pinned, setPinned] = useState<ChartIdea[]>([]);
  const [ai, setAi] = useState<Record<string, string>>({});
  const aiAsked = useRef(new Set<string>());
  // Cross-dimension FP&A views come from the SDP planning cube, which InsureMe doesn't use: its
  // figures would disagree with the demo's own numbers. Suggestions for each card's live data stay.
  const [fpa] = useState<FpaView[]>([]);
  const pageViews = useMemo(() => isAdmin ? [] : viewsForPage(fpa, path), [fpa, path, isAdmin]);

  useEffect(() => { setCharts({}); setOpen(false); try { setPinned(JSON.parse(localStorage.getItem(pinKey(path)) || "[]")); } catch { setPinned([]); } try { setReplaced(JSON.parse(localStorage.getItem(replaceKey(path)) || "{}")); } catch { setReplaced({}); } }, [path]);
  const savePins = (p: ChartIdea[]) => { setPinned(p); try { localStorage.setItem(pinKey(path), JSON.stringify(p)); } catch {} };
  // "Replace existing": a suggestion drawn in place of a page chart, restorable to the original.
  const [replaced, setReplaced] = useState<Record<string, Replaced>>({});
  const chartsRef = useRef(charts); chartsRef.current = charts;
  const saveReplaced = (r: Record<string, Replaced>) => { setReplaced(r); try { localStorage.setItem(replaceKey(path), JSON.stringify(r)); } catch {} };
  const replacedRef = useRef(replaced); replacedRef.current = replaced;
  const replace = (chartId: string, i: ChartIdea) => {
    const c = chartsRef.current[chartId]; if (!c) return;
    const prevType = replacedRef.current[chartId]?.prevType ?? c.type;
    saveReplaced({ ...replacedRef.current, [chartId]: { ...i, ...learnFormat(i.fmt), fmt: undefined, prevType } });
    c.apply(i.type);
  };
  const restore = (chartId: string) => {
    const r = replacedRef.current[chartId]; if (!r) return;
    const n = { ...replacedRef.current }; delete n[chartId]; saveReplaced(n);
    chartsRef.current[chartId]?.apply(r.prevType);
  };
  const replacements = useMemo(() => Object.fromEntries(Object.entries(replaced).map(([id, p]): [string, ChartReplacement] => [id, {
    title: p.title, type: p.type, seriesNames: p.seriesNames, restore: () => restore(id),
    render: (series, h, gt, lc) => <MultiChart data={p.rows} series={series} globalType={gt as ChartType} height={h} xKey={p.xKey} labelConfig={lc} yTickFormatter={fmtFor(p)} tooltipFormatter={fmtFor(p)} autoYAxisWidth />,
  }])), [replaced]); // eslint-disable-line react-hooks/exhaustive-deps

  const registry = useMemo<ChartSuggestRegistry>(() => ({
    register: c => setCharts(m => {
      const o = m[c.chartId];
      return o && o.type === c.type && o.title === c.title && o.data === c.data ? m : { ...m, [c.chartId]: c };
    }),
    unregister: id => setCharts(m => { if (!m[id]) return m; const n = { ...m }; delete n[id]; return n; }),
    open: id => { setFocus(id); setOpen(true); },
    replacement: id => replacements[id],
  }), [replacements]);

  // Pinned idea cards register too; keep them out of the suggestion list to avoid suggesting on suggestions.
  const list = Object.values(charts).filter(c => !/^(pinned|report|sample)-/.test(c.chartId) && (!focus || c.chartId === focus));
  const fpaIdeas = pageViews.filter(v => !pinned.some(p => p.key === `fpa:${v.key}`));
  const entries = list.map(c => ({ c, types: suggestTypes(c.type, c.data), ideas: chartIdeas(c.title, c.data, c.type).filter(i => !pinned.some(p => p.key === `${c.chartId}:${i.key}`)) }));

  // One Cortex call per newly seen set of suggestions; deterministic "why" is shown until it returns.
  useEffect(() => {
    if (!isOpen) return;
    const items = entries.flatMap(({ c, types, ideas }) => [
      ...types.map(t => ({ id: `${c.chartId}|${t.type}`, chart: c.title, suggestion: label(t.type), series: c.data.seriesNames, periods: c.data.rows.length, fallback: t.why })),
      ...ideas.map(i => ({ id: `${c.chartId}|${i.key}`, chart: c.title, suggestion: i.title, series: i.seriesNames, periods: i.rows.length, fallback: i.why })),
    ]).filter(i => !aiAsked.current.has(i.id));
    if (!items.length) return;
    items.forEach(i => aiAsked.current.add(i.id));
    fetch("/api/chart-suggest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ page: path, items }) })
      .then(r => r.ok ? r.json() : { reasons: {} })
      .then(j => setAi(a => ({ ...a, ...(j.reasons || {}) })))
      .catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, entries.map(e => e.c.chartId + e.c.type + e.types.length + e.ideas.length).join()]);

  const why = (id: string, fallback: string) => ai[id] || fallback;
  const pin = (i: ChartIdea, key: string) => savePins([...pinned, { ...i, ...learnFormat(i.fmt), fmt: undefined, key }]);
  const card = { border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 10, marginBottom: 10, background: "var(--bg-card)" } as const;
  const btn = { display: "flex", alignItems: "center", gap: 4, padding: "4px 10px", fontSize: 11, fontWeight: 600, borderRadius: 4, border: "1px solid var(--accent)", background: "var(--accent)", color: "#fff", cursor: "pointer" } as const;
  const ghost = { ...btn, background: "transparent", color: "var(--accent)" } as const;
  const targets = Object.values(charts).filter(c => !/^(pinned|report|sample)-/.test(c.chartId));
  /** The two actions on every suggestion card. `target` = the chart it came from (else pick one). */
  const actions = (i: ChartIdea, pinAs: string, target?: string, replaceFn?: () => void) => (
    <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
      <button onClick={() => pin(i, pinAs)} style={ghost} title="Add this chart below the page content"><Plus size={12} /> Add to page</button>
      {focus && (!target || target === focus) && (
        <button onClick={() => replaceFn ? replaceFn() : replace(focus, i)} style={btn} title={`Replace "${charts[focus]?.title}" with this chart`}><Replace size={12} /> Replace selected</button>
      )}
    </div>
  );

  return (
    <ChartSuggestContext.Provider value={registry}>
    <PinnedSlot.Provider value={{ pinned, unpin: key => savePins(pinned.filter(p => p.key !== key)), charts: Object.values(charts), views: pageViews, pin }}>
      {children}
      {!isOpen && !isAdmin && Object.keys(charts).length > 0 && (
        <button onClick={() => registry.open()} title="Chart suggestions for this page" style={{ position: "fixed", right: 0, bottom: 140, zIndex: 40, writingMode: "vertical-rl", transform: "rotate(180deg)", padding: "12px 6px", fontSize: 11, fontWeight: 600, display: "flex", alignItems: "center", gap: 6, background: "var(--accent)", color: "#fff", border: "none", borderRadius: "0 8px 8px 0", cursor: "pointer", boxShadow: "0 2px 8px rgba(0,0,0,0.2)" }}>
          <Sparkles size={13} style={{ transform: "rotate(90deg)" }} /> Chart Suggestions
        </button>
      )}
      {!isAdmin && <aside aria-hidden={!isOpen} style={{ position: "fixed", top: 0, right: 0, height: "100vh", width: 440, zIndex: 60, background: "var(--bg-primary)", borderLeft: "1px solid var(--bg-card-border)", boxShadow: "-6px 0 24px rgba(0,0,0,0.18)", transform: isOpen ? "translateX(0)" : "translateX(105%)", transition: "transform 0.25s ease", display: "flex", flexDirection: "column" }}>
        <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--bg-card-border)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 6 }}><Sparkles size={15} color="var(--accent)" /> Chart Suggestions</div>
            <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginTop: 2 }}>Based on the live data on this page · rationale by Cortex AI</div>
          </div>
          <button onClick={() => setOpen(false)} aria-label="Close" style={{ background: "transparent", border: "none", cursor: "pointer", color: "var(--text-secondary)" }}><X size={18} /></button>
        </div>
        {focus && (
          <div style={{ padding: "6px 16px", fontSize: 11, color: "var(--text-muted)", display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--bg-card-border)" }}>
            <span>Showing: {charts[focus]?.title}</span>
            <button onClick={() => setFocus(undefined)} style={{ background: "none", border: "none", color: "var(--accent)", cursor: "pointer", fontSize: 11 }}>All charts on page</button>
          </div>
        )}
        <div style={{ overflowY: "auto", padding: 16, flex: 1 }}>
          {entries.length === 0 && <div style={{ fontSize: 12, color: "var(--text-muted)" }}>No charts with data on this page yet.</div>}
          {entries.map(({ c, types, ideas }) => (
            <section key={c.chartId} style={{ marginBottom: 18 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>{c.title}</div>
              <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginBottom: 8 }}>Now: {label(c.type)} · {c.data.rows.length} rows × {c.data.seriesNames.length} series</div>
              {types.length === 0 && ideas.length === 0 && <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 8 }}>Already the best fit for this data.</div>}
              {types.map(t => (
                <div key={t.type} style={card}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4, gap: 6 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-primary)" }}>&#9733; {label(t.type)}</span>
                    {actions({ ...c.data, key: `type-${t.type}`, title: `${c.title} (${label(t.type)})`, type: t.type, why: t.why }, `${c.chartId}:type-${t.type}`, c.chartId, () => { if (replaced[c.chartId]) restore(c.chartId); c.apply(t.type); })}
                  </div>
                  <Preview d={c.data} type={t.type} />
                  <div style={{ fontSize: 10.5, color: "var(--text-secondary)", marginTop: 4 }}>{why(`${c.chartId}|${t.type}`, t.why)}</div>
                </div>
              ))}
              {ideas.map(i => (
                <div key={i.key} style={{ ...card, borderStyle: "dashed" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4, gap: 6 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-primary)" }}>New: {i.title.replace(`${c.title}: `, "")} <span style={{ fontWeight: 400, color: "var(--text-muted)" }}>· {label(i.type)}</span></span>
                    {actions(i, `${c.chartId}:${i.key}`, c.chartId)}
                  </div>
                  <Preview d={i} type={i.type} />
                  <div style={{ fontSize: 10.5, color: "var(--text-secondary)", marginTop: 4 }}>{why(`${c.chartId}|${i.key}`, i.why)}</div>
                </div>
              ))}
            </section>
          ))}
          {fpaIdeas.length > 0 && (
            <section style={{ marginBottom: 18 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>FP&amp;A views across dimensions</div>
              <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginBottom: 8 }}>Business lines, entities and P&amp;L lines on the axes · most relevant to this page first</div>
              {fpaIdeas.map(i => (
                <div key={i.key} style={{ ...card, borderStyle: "dashed" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4, gap: 8 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-primary)" }}>{i.title} <span style={{ fontWeight: 400, color: "var(--text-muted)" }}>· {label(i.type)}</span></span>
                    {actions(i, `fpa:${i.key}`)}
                  </div>
                  <Preview d={i} type={i.type} height={150} />
                  <div style={{ fontSize: 10.5, color: "var(--text-secondary)", marginTop: 4 }}>{i.why}</div>
                </div>
              ))}
            </section>
          )}
        </div>
      </aside>}
    </PinnedSlot.Provider>
    </ChartSuggestContext.Provider>
  );
}

const PinnedSlot = createContext<{ pinned: ChartIdea[]; unpin: (k: string) => void; charts: RegisteredChart[]; views: FpaView[]; pin: (i: ChartIdea, key: string) => void } | null>(null);

/** Placed by AppShell after the page content: renders charts added from the Suggestions pane. */
export function PinnedCharts() {
  const s = useContext(PinnedSlot);
  if (!s?.pinned.length) return null;
  return (
    <div style={{ marginTop: 20 }}>
      <div className="sdp-chart-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 16 }}>
        {s.pinned.map(p => (
          <div key={p.key} style={{ position: "relative" }}>
            <ChartCard onDelete={() => s.unpin(p.key)} title={p.title} chartId={`pinned-${p.key}`} defaultType={p.type} seriesNames={p.seriesNames} height={240}>
              {(series, _l, h, gt, lc) => <MultiChart data={p.rows} series={series} globalType={gt} height={h} xKey={p.xKey} labelConfig={lc} yTickFormatter={fmtFor(p)} tooltipFormatter={fmtFor(p)} autoYAxisWidth />}
            </ChartCard>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Sample Analyses: rows of three FP&A charts built from the report cube, with business lines,
 * entities and P&L lines on the axes (lib/fpa-views). Most relevant to the page first; "Show
 * more" adds another row. Each is a normal ChartCard, so the type picker works on them too.
 */
export function PlanningReport() {
  const s = useContext(PinnedSlot);
  const [open, setOpen] = useState(true);
  const [rows, setRows] = useState(1);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const views = (s?.views || []).filter(v => !dismissed.includes(v.key) && !s?.pinned.some(p => p.key === `fpa:${v.key}`));
  if (!views.length) return null;
  const shown = views.slice(0, rows * 3);
  return (
    <div style={{ marginTop: 20 }}>
      <button onClick={() => setOpen(!open)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 12, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 8, padding: 0 }}>{open ? "▾" : "▸"} Sample Analyses <span style={{ fontWeight: 400, color: "var(--text-muted)" }}>· FP&amp;A views across business lines, entities and P&amp;L lines</span></button>
      {open && <>
        <div className="sdp-chart-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 16 }}>
          {shown.map(v => (
            <div key={v.key} style={{ position: "relative", minWidth: 0 }}>
              <ChartCard onDelete={() => setDismissed(d => [...d, v.key])} title={v.title} chartId={`sample-${v.key}`} defaultType={v.type as ChartType} seriesNames={v.seriesNames} height={240}>
                {(series, _l, h, gt, lc) => <MultiChart data={v.rows} series={series} globalType={gt} height={h} xKey={v.xKey} labelConfig={lc} yTickFormatter={v.fmt} tooltipFormatter={v.fmt} autoYAxisWidth />}
              </ChartCard>
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8, margin: "6px 4px 0" }}>
                <span style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{v.why}</span>
                <button onClick={() => s?.pin(v, `fpa:${v.key}`)} title="Keep this chart on the page" style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 4, background: "transparent", border: "1px solid var(--bg-card-border)", borderRadius: 6, padding: "3px 8px", fontSize: 10.5, cursor: "pointer", color: "var(--accent)" }}><Pin size={11} /> Keep</button>
              </div>
            </div>
          ))}
        </div>
        {views.length > shown.length && (
          <button onClick={() => setRows(r => r + 1)} title={`${views.length - shown.length} more suggestions available`} style={{ display: "block", margin: "12px auto 0", background: "transparent", border: "1px solid var(--bg-card-border)", borderRadius: 6, padding: "6px 12px", fontSize: 11, color: "var(--accent)", cursor: "pointer" }}>Suggest 3 more</button>
        )}
      </>}
    </div>
  );
}
