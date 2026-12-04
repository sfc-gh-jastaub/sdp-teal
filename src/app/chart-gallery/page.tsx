"use client";
// Chart Gallery 2.0 — 84 chart types in 12 families, driven by lib/chart-registry.
// Finance-natural charts read the Snowflake report cube (Live); the rest use seeded demo data (Demo).
import { useEffect, useMemo, useRef, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { EChart, EChartHandle, useChartTheme } from "@/components/charts/echart";
import { CHARTS, FAMILIES, Family, ChartDef } from "@/lib/chart-registry";
import { demoData, liveFromCube, liveExtended, GalleryData } from "@/lib/chart-gallery-data";
import { apiFetch } from "@/lib/api-fetch";
import { CURRENT_FY } from "@/lib/version-time";
import { Search, Maximize2, X, Download, Code, Grid3x3, Square } from "lucide-react";

function useInView<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!ref.current || seen) return;
    const io = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: "300px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen]);
  return { ref, seen };
}

function ChartBody({ def, d, h, chartRef }: { def: ChartDef; d: GalleryData; h: number; chartRef?: React.Ref<EChartHandle> }) {
  const t = useChartTheme();
  const built = useMemo(() => {
    if (!t) return null;
    try { return def.build(d, t, h); } catch (e: any) { return { error: String(e?.message || e) }; }
  }, [def, d, t, h]);
  if (!t || !built) return <div style={{ height: h }} />;
  if ("error" in built) return <div style={{ height: h, display: "grid", placeItems: "center", fontSize: 11, color: "var(--error)" }}>Render error: {built.error}</div>;
  return "option" in built ? <EChart ref={chartRef} option={built.option} height={h} /> : <div style={{ height: h, overflow: "hidden" }}>{built.node}</div>;
}

function Card({ def, d, live, onFocus, h }: { def: ChartDef; d: GalleryData; live: boolean; onFocus: () => void; h: number }) {
  const { ref, seen } = useInView<HTMLDivElement>();
  const chart = useRef<EChartHandle>(null);
  const png = () => { const url = chart.current?.png(); if (!url) return; const a = document.createElement("a"); a.href = url; a.download = `${def.id}.png`; a.click(); };
  return (
    <div ref={ref} className="card" style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", margin: 0 }}>{def.label}</h3>
            <span title={live ? "Live from Snowflake report cube" : "Seeded demo data"} style={{ fontSize: 9, fontWeight: 700, padding: "1px 6px", borderRadius: 8, background: live ? "var(--success)" : "var(--bg-secondary)", color: live ? "#fff" : "var(--text-muted)" }}>{live ? "LIVE" : "DEMO"}</span>
            {def.picker && <span title="Selectable in the chart picker on report pages" style={{ fontSize: 9, fontWeight: 600, padding: "1px 6px", borderRadius: 8, border: "1px solid var(--bg-card-border)", color: "var(--text-muted)" }}>PICKER</span>}
          </div>
          <div style={{ fontSize: 10, color: "var(--accent)", fontWeight: 500, marginTop: 2 }}>{def.family}</div>
          <p style={{ fontSize: 10, color: "var(--text-muted)", margin: "2px 0 0" }}>{def.use}</p>
        </div>
        <div style={{ display: "flex", gap: 2 }}>
          <button className="icon-btn" title="Export PNG" aria-label={`Export ${def.label} as PNG`} onClick={png} style={btn}><Download size={13} /></button>
          <button className="icon-btn" title="Focus view" aria-label={`Open ${def.label} in focus view`} onClick={onFocus} style={btn}><Maximize2 size={13} /></button>
        </div>
      </div>
      {seen ? <ChartBody def={def} d={d} h={h} chartRef={chart} /> : <div style={{ height: h, borderRadius: 6, background: "var(--bg-secondary)", opacity: 0.4 }} />}
    </div>
  );
}

const btn: React.CSSProperties = { background: "transparent", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 4, borderRadius: 4, display: "grid", placeItems: "center" };

function FocusModal({ def, d, live, onClose, onStep }: { def: ChartDef; d: GalleryData; live: boolean; onClose: () => void; onStep: (dir: 1 | -1) => void }) {
  const [code, setCode] = useState(false);
  const t = useChartTheme();
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); if (e.key === "ArrowRight") onStep(1); if (e.key === "ArrowLeft") onStep(-1); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose, onStep]);
  const json = useMemo(() => {
    if (!t) return "";
    try { const b = def.build(d, t, 520); return "option" in b ? JSON.stringify(b.option, (k, v) => typeof v === "function" ? "[function]" : v, 2) : "// Custom SVG visual (components/charts/custom-visuals.tsx) — no ECharts option"; } catch { return ""; }
  }, [def, d, t]);
  return (
    <div role="dialog" aria-modal="true" aria-label={def.label} onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 1000, display: "grid", placeItems: "center", padding: 24 }}>
      <div className="card" onClick={e => e.stopPropagation()} style={{ width: "min(1200px, 96vw)", maxHeight: "92vh", overflow: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ flex: 1 }}>
            <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0, color: "var(--text-primary)" }}>{def.label} <span style={{ fontSize: 11, fontWeight: 500, color: "var(--accent)" }}>· {def.family} · {live ? "Live from Snowflake" : "Demo data"}</span></h2>
            <p style={{ fontSize: 11, color: "var(--text-muted)", margin: "2px 0 0" }}>{def.use}</p>
          </div>
          <button onClick={() => onStep(-1)} style={{ ...btn, fontSize: 12 }} aria-label="Previous chart">‹ Prev</button>
          <button onClick={() => onStep(1)} style={{ ...btn, fontSize: 12 }} aria-label="Next chart">Next ›</button>
          <button onClick={() => setCode(c => !c)} style={{ ...btn, color: code ? "var(--accent)" : "var(--text-muted)" }} title="Show chart spec" aria-label="Toggle chart spec"><Code size={15} /></button>
          {code && <button onClick={() => navigator.clipboard?.writeText(json)} style={{ ...btn, fontSize: 11 }}>Copy</button>}
          <button onClick={onClose} style={btn} aria-label="Close"><X size={16} /></button>
        </div>
        <ChartBody key={def.id} def={def} d={d} h={520} />
        {code && <pre style={{ fontSize: 10, background: "var(--bg-secondary)", color: "var(--text-secondary)", padding: 10, borderRadius: 6, maxHeight: 280, overflow: "auto", margin: 0 }}>{json}</pre>}
      </div>
    </div>
  );
}

export default function ChartGalleryPage() {
  const [d, setD] = useState<GalleryData>(() => demoData());
  const [q, setQ] = useState("");
  const [fam, setFam] = useState<Family | "All">("All");
  const [dense, setDense] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const [source, setSource] = useState<"loading" | "live" | "demo">("loading");

  useEffect(() => {
    let alive = true;
    apiFetch<any>(`/api/reports/cube?year=${CURRENT_FY}`).then(raw => {
      if (!alive) return;
      if (raw?.facts?.length) { setD(prev => liveFromCube(raw, prev)); setSource("live"); } else setSource("demo");
    }).catch(() => alive && setSource("demo"));
    apiFetch<any>(`/api/charts/extended`).then(x => { if (alive && x) setD(prev => liveExtended(x, prev)); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return CHARTS.filter(c => (fam === "All" || c.family === fam) && (!s || `${c.label} ${c.family} ${c.use} ${c.id}`.toLowerCase().includes(s)));
  }, [q, fam]);
  const counts = useMemo(() => Object.fromEntries(FAMILIES.map(f => [f, CHARTS.filter(c => c.family === f).length])), []);
  const isLive = (c: ChartDef) => !!(c.live && d.live[c.live]);
  const liveCount = CHARTS.filter(isLive).length;
  const fi = focus ? list.findIndex(c => c.id === focus) : -1;
  const step = (dir: 1 | -1) => { if (fi < 0 || !list.length) return; setFocus(list[(fi + dir + list.length) % list.length].id); };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <PageHeader title="Chart Gallery" subtitle={`${CHARTS.length} chart types · ${FAMILIES.length} families · ${source === "live" ? `${liveCount} live from Snowflake` : source === "loading" ? "connecting to Snowflake…" : "demo data (Snowflake unavailable)"} · ${CHARTS.filter(c => c.picker).length} in chart picker`} />

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10, position: "sticky", top: 0, zIndex: 5 }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 6, border: "1px solid var(--bg-card-border)", borderRadius: 6, padding: "4px 8px" }}>
            <Search size={14} color="var(--text-muted)" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search 84 chart types — e.g. variance, sankey, distribution, IBCS" aria-label="Search chart types" style={{ flex: 1, border: "none", outline: "none", background: "transparent", color: "var(--text-primary)", fontSize: 12 }} />
            {q && <button onClick={() => setQ("")} style={btn} aria-label="Clear search"><X size={12} /></button>}
          </div>
          <span style={{ fontSize: 11, color: "var(--text-muted)", whiteSpace: "nowrap" }}>{list.length} shown</span>
          <button onClick={() => setDense(v => !v)} style={{ ...btn, border: "1px solid var(--bg-card-border)", padding: "4px 8px", gap: 4, display: "flex", fontSize: 11 }} aria-pressed={dense} title="Toggle density">{dense ? <Square size={13} /> : <Grid3x3 size={13} />}{dense ? "Large" : "Compact"}</button>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {(["All", ...FAMILIES] as const).map(f => (
            <button key={f} onClick={() => setFam(f)} aria-pressed={fam === f} style={{ fontSize: 11, fontWeight: 600, padding: "3px 10px", borderRadius: 12, cursor: "pointer", border: "1px solid var(--bg-card-border)", background: fam === f ? "var(--accent)" : "transparent", color: fam === f ? "#fff" : "var(--text-secondary)" }}>
              {f} <span style={{ opacity: 0.7 }}>{f === "All" ? CHARTS.length : counts[f]}</span>
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${dense ? 300 : 440}px, 1fr))`, gap: 16 }}>
        {list.map(c => <Card key={c.id} def={c} d={d} live={isLive(c)} h={dense ? 200 : 260} onFocus={() => setFocus(c.id)} />)}
      </div>
      {!list.length && <div className="card" style={{ textAlign: "center", fontSize: 12, color: "var(--text-muted)" }}>No chart types match “{q}”.</div>}

      {fi >= 0 && <FocusModal def={list[fi]} d={d} live={isLive(list[fi])} onClose={() => setFocus(null)} onStep={step} />}
    </div>
  );
}
