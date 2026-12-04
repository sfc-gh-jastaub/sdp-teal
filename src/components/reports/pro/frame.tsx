"use client";
// Report frame for the Reports section: filters + drill path, slide canvas with editable action titles,
// AI copilot (insights / ask / drill / improve), present mode and native PPTX / PNG / CSV export.
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LineageTitleContext } from "@/components/lineage/lineage-panel";
import { Sparkles, Presentation, Download, Copy, FileSpreadsheet, Image as ImageIcon, X, ChevronLeft, ChevronRight, Send, Wand2, Search, Lightbulb, RefreshCw, Pencil, MessageSquare, ArrowDownRight, Filter } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Markdown } from "@/components/calc-studio/shared";
import { apiFetch, IS_PAGES } from "@/lib/api-fetch";
import { usePlanning } from "@/lib/planning-context";
import { useProReport, MONTHS, CAL_MONTHS, DIM_LABEL, DIM_ALL, LINE, Dim, Slice, Scen, fmtBig, fmtSignedBig, fmtPct, pct, aiTable, UNIT, View, Cmp } from "./cube";
import { HBars } from "./charts";
import { composeSvg, svgToPng, download, toCsv, buildPptx, PptSlide } from "./export";

export interface SlideSpec { id: string; title: string; subtitle?: string; body: ReactNode; legend?: ReactNode; csv?: (string | number)[][]; note?: string; wide?: boolean }
export interface Focus { label: string; line: string; slice?: Partial<Slice>; abs?: boolean }
export interface ReportAction { id: string; label: string; run: () => void }

interface Msg { role: "user" | "assistant"; content: string; followUps?: string[]; drills?: AiDrill[] }
interface AiDrill { label: string; dim: string; member: string }
interface Insights { headline?: string; bullets?: string[]; risks?: string[]; followUps?: string[]; drills?: AiDrill[] }
type Tab = "insights" | "ask" | "drill" | "improve";

/** Page-level panel state so charts on the page can open drills in the frame */
export function useReportPanel() {
  const [focus, setFocus] = useState<Focus | null>(null);
  const [tab, setTab] = useState<Tab>("insights");
  const [open, setOpen] = useState(true);
  const drill = useCallback((f: Focus) => { setFocus(f); setTab("drill"); setOpen(true); }, []);
  return { focus, setFocus, tab, setTab, open, setOpen, drill };
}
export type ReportPanel = ReturnType<typeof useReportPanel>;

interface CardProps {
  s: SlideSpec; title: string; aiTitle: boolean; editing: boolean; footer: string; total: number; big?: boolean;
  onEdit: () => void; onTitle: (t: string) => void; refCb?: (el: HTMLDivElement | null) => void;
  tools: { i: ReactNode; t: string; fn: () => void }[];
}

/** One report slide: white "paper" card with action title, subtitle, legend, body and source footer. */
function SlideCard({ s, title, aiTitle, editing, footer, big, onEdit, onTitle, refCb, tools }: CardProps) {
  return (
    <div ref={refCb} className="sp-slide"
      style={{ background: "#fff", color: "#1e293b", borderRadius: big ? 0 : 12, border: big ? "none" : "1px solid #e2e8f0", boxShadow: big ? "none" : "0 1px 3px rgba(15,23,42,0.06)", padding: big ? "40px 56px" : "20px 24px 14px", position: "relative", gridColumn: s.wide ? "1 / -1" : undefined, minWidth: 0 }}>
      {!big && (
        <div data-export-skip className="sp-slide-tools" style={{ position: "absolute", top: 12, right: 12, display: "flex", gap: 4 }}>
          {tools.map(b => (
            <button key={b.t} title={b.t} onClick={b.fn} style={{ border: "1px solid #e2e8f0", background: "#fff", color: "#475569", borderRadius: 6, padding: 5, cursor: "pointer", display: "flex" }}>{b.i}</button>
          ))}
        </div>
      )}
      <div style={{ display: "flex", alignItems: "flex-start", gap: 8, paddingRight: big ? 0 : 150 }}>
        {editing && !big ? (
          <input autoFocus defaultValue={title} onBlur={e => onTitle(e.target.value)} onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
            style={{ flex: 1, fontSize: 17, fontWeight: 800, border: "1px solid #93c5fd", borderRadius: 6, padding: "2px 6px", color: "#0f172a" }} />
        ) : (
          <div data-export-text data-export-role="title" onDoubleClick={onEdit} style={{ fontSize: big ? 30 : 17, fontWeight: 800, color: "#0f172a", lineHeight: 1.25, letterSpacing: -0.2 }}>{title}</div>
        )}
        {!big && !editing && <button data-export-skip title="Edit action title" onClick={onEdit} style={{ border: "none", background: "none", color: "#94a3b8", cursor: "pointer", padding: 2, marginTop: 2 }}><Pencil size={12} /></button>}
        {!big && aiTitle && <span data-export-skip style={{ fontSize: 9.5, fontWeight: 800, color: "#7c3aed", background: "#f3e8ff", borderRadius: 4, padding: "2px 5px", marginTop: 4 }}>EDITED</span>}
      </div>
      {s.subtitle && <div data-export-text data-export-role="subtitle" style={{ fontSize: big ? 15 : 11.5, color: "#64748b", marginTop: 3 }}>{s.subtitle}</div>}
      <svg data-export="rule" width="100%" height="2" style={{ display: "block", margin: big ? "16px 0 22px" : "10px 0 14px" }}><rect x="0" y="0" width="100%" height="1.2" fill="#1e293b" /></svg>
      {s.legend && <div style={{ marginBottom: 10 }}>{s.legend}</div>}
      <LineageTitleContext.Provider value={typeof title === "string" ? title : s.title}><div>{s.body}</div></LineageTitleContext.Provider>
      {s.note && <div data-export-text style={{ fontSize: 10.5, color: "#64748b", marginTop: 10, fontStyle: "italic" }}>{s.note}</div>}
      <div data-export-text data-export-role="footer" style={{ fontSize: 9.5, color: "#94a3b8", marginTop: 12 }}>{footer}</div>
    </div>
  );
}

const aiCache = new Map<string, any>();
async function askAi(payload: Record<string, unknown>) {
  const key = JSON.stringify(payload);
  if (aiCache.has(key)) return aiCache.get(key);
  const r = await apiFetch<any>("/api/reports/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  if (r) aiCache.set(key, r);
  return r;
}

const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, padding: "6px 10px", borderRadius: 7, border: "1px solid var(--bg-card-border)", background: "var(--bg-card)", color: "var(--text-primary)", cursor: "pointer", whiteSpace: "nowrap" };
const chip: React.CSSProperties = { fontSize: 11, padding: "4px 9px", borderRadius: 999, border: "1px solid var(--bg-card-border)", background: "var(--bg-hover)", color: "var(--text-primary)", cursor: "pointer", textAlign: "left" };

function Seg<T extends string>({ value, options, onChange }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void }) {
  return (
    <div style={{ display: "inline-flex", border: "1px solid var(--bg-card-border)", borderRadius: 7, overflow: "hidden" }}>
      {options.map(o => (
        <button key={o.v} onClick={() => onChange(o.v)} style={{ fontSize: 11.5, fontWeight: 700, padding: "5px 10px", border: "none", cursor: "pointer", background: value === o.v ? "var(--text-primary)" : "var(--bg-card)", color: value === o.v ? "var(--bg-card)" : "var(--text-secondary)" }}>{o.l}</button>
      ))}
    </div>
  );
}
const sel: React.CSSProperties = { fontSize: 12, padding: "5px 8px", borderRadius: 7, border: "1px solid var(--bg-card-border)", background: "var(--bg-card)", color: "var(--text-primary)", maxWidth: 220 };

export function ReportFrame({ report, subtitle, slides, context, autoInsights, suggested, actions = [], controls, panel }: {
  report: string; subtitle?: string; slides: SlideSpec[]; context: string; autoInsights: string[]; suggested: string[];
  actions?: ReportAction[]; controls?: ReactNode; panel: ReportPanel;
}) {
  const R = useProReport();
  const { cube, error, f, setF, cur, cmp, periodLabel, scope, slice } = R;
  const pc = usePlanning();
  const yr = pc.selectedYear, closeP = pc.closePeriod;
  const ym = Array.from({ length: 12 }, (_, i) => `${yr}-${String(i + 1).padStart(2, "0")}`);
  const pFrom = ym.includes(pc.periodFrom) ? pc.periodFrom : ym[0], pTo = ym.includes(pc.periodTo) ? pc.periodTo : ym[11];
  const vLabel = (id: number) => pc.versions.find(v => v.id === id)?.label || `Version ${id}`;
  const fcV = pc.versions.find(v => v.type === "FORECAST"), buV = pc.versions.find(v => v.type === "TARGET"), acV = pc.versions.find(v => v.type === "ACTUALS");
  const preset = new Set([`${buV?.id}@${yr}`, `${fcV?.id}@${yr}`, `${acV?.id}@${yr - 1}`]);
  const cmpOpts = [
    { v: "BU", l: `${vLabel(buV?.id ?? 2)} FY${yr}` },
    { v: "FC", l: `${vLabel(fcV?.id ?? 3)} FY${yr}` },
    { v: "PY", l: `${vLabel(acV?.id ?? 1)} FY${yr - 1}` },
    ...pc.versions.flatMap(v => pc.years.map(y => ({ v: `CX:${v.id}@${y}`, l: `${v.label} FY${y}`, k: `${v.id}@${y}` })))
      .filter(o => !preset.has(o.k) && !(o.k === `${pc.selectedVersion}@${yr}`)),
  ];
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [present, setPresent] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const slideRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const flash = (t: string) => { setToast(t); setTimeout(() => setToast(null), 2200); };

  // Reset AI-written titles when the data context changes
  useEffect(() => { setTitles({}); }, [context]);

  const lastM = cube?.last ?? 0;
  const footer = cube ? `Source: Snowflake (live) · ${cube.meta.versions.BU}, ${cube.meta.versions.FC}, actuals ${MONTHS[0]}–${MONTHS[Math.max(lastM, 1) - 1]} ${cube.meta.year} · ${scope} · ${UNIT}` : "";
  const titleOf = (s: SlideSpec) => titles[s.id] ?? s.title;

  // ── Export ────────────────────────────────────────────────────────────────
  const slidePng = async (s: SlideSpec, skipTitle: boolean) => {
    const el = slideRefs.current[s.id]; if (!el) throw new Error("slide not rendered");
    const { svg, w, h } = composeSvg(el, { skipRoles: skipTitle ? ["title", "subtitle", "footer"] : [] });
    return { blob: await svgToPng(svg, w, h, 2), w, h };
  };
  const exportPptx = async () => {
    setBusy("pptx");
    try {
      const deck: PptSlide[] = [];
      for (const [i, s] of slides.entries()) {
        const { blob, w, h } = await slidePng(s, true);
        deck.push({ title: titleOf(s), subtitle: s.subtitle, image: new Uint8Array(await blob.arrayBuffer()), imgW: w, imgH: h, footer, bullets: i === 0 ? (insights?.bullets?.length ? insights.bullets : autoInsights).slice(0, 4) : undefined });
      }
      download(buildPptx(deck), `${report.replace(/[^\w]+/g, "_")}_${periodLabel.replace(/\s+/g, "_")}.pptx`);
      flash(`PowerPoint exported · ${deck.length} slide${deck.length > 1 ? "s" : ""} with editable titles`);
    } catch (e: any) { flash(`Export failed: ${e?.message || e}`); } finally { setBusy(null); }
  };
  const copySlide = async (s: SlideSpec) => {
    try {
      const { blob } = await slidePng(s, false);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      flash("Slide copied — paste into PowerPoint, Teams or Outlook");
    } catch { const { blob } = await slidePng(s, false); download(blob, `${s.id}.png`); flash("Clipboard blocked — PNG downloaded instead"); }
  };
  const pngSlide = async (s: SlideSpec) => { const { blob } = await slidePng(s, false); download(blob, `${report.replace(/[^\w]+/g, "_")}_${s.id}.png`); };
  const csvSlide = (s: SlideSpec) => s.csv && download(toCsv(s.csv), `${report.replace(/[^\w]+/g, "_")}_${s.id}.csv`);

  // ── AI insights (auto) ───────────────────────────────────────────────────
  const [insights, setInsights] = useState<Insights | null>(null);
  const [insLoading, setInsLoading] = useState(false);
  const runInsights = useCallback(async (force = false) => {
    if (!context) return;
    if (force) aiCache.delete(JSON.stringify({ mode: "insights", report, context }));
    setInsLoading(true);
    const r = await askAi({ mode: "insights", report, context });
    setInsights(r || null); setInsLoading(false);
  }, [context, report]);
  useEffect(() => { setInsights(null); if (!context || !panel.open) return; const t = setTimeout(() => runInsights(), 500); return () => clearTimeout(t); }, [context, panel.open, runInsights]);

  // ── Ask ──────────────────────────────────────────────────────────────────
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [asking, setAsking] = useState(false);
  const ask = async (question: string, extra?: string) => {
    if (!question.trim()) return;
    panel.setTab("ask"); panel.setOpen(true);
    const next = [...msgs, { role: "user" as const, content: question }];
    setMsgs(next); setQ(""); setAsking(true);
    const r = await askAi({ mode: "ask", report, context, focus: extra || "", question, history: msgs.map(m => ({ role: m.role, content: m.content })) });
    setMsgs([...next, { role: "assistant", content: r?.answer || "The AI service did not respond — try again in a moment.", followUps: r?.followUps, drills: r?.drills }]);
    setAsking(false);
  };

  // ── Drill ────────────────────────────────────────────────────────────────
  const focus = panel.focus;
  const drillData = useMemo(() => {
    if (!cube || !focus) return null;
    const base: Slice = { ...slice, ...focus.slice } as Slice;
    const line = LINE[focus.line];
    const isRatio = !!line?.ratio;
    const people = focus.line === "people";
    const v = (s: Scen, sl: Slice) => people ? -cube.people(s, sl) : cube.val(focus.line, s, sl);
    const total = { cur: v(cur, base), cmp: v(cmp, base) };
    const dims: Dim[] = ([base.ent == null ? "entity" : null, base.cat == null ? "category" : null, base.months.length > 1 ? "month" : null].filter(Boolean)) as Dim[];
    const breakdowns = dims.map(dim => ({
      dim,
      rows: cube.members(dim).filter(m => dim !== "month" || base.months.includes(m.idx)).map(m => {
        const sl = cube.sliceFor(dim, m.idx, base);
        const a = v(cur, sl), b = v(cmp, sl);
        return { key: `${dim}-${m.idx}`, idx: m.idx, label: m.label, cur: a, cmp: b, delta: a - b };
      }).sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta)),
    }));
    return { base, total, breakdowns, isRatio };
  }, [cube, focus, slice, cur, cmp]);

  const [explain, setExplain] = useState<any>(null);
  const [explLoading, setExplLoading] = useState(false);
  const focusText = useMemo(() => {
    if (!drillData || !focus) return "";
    const f2 = (n: number) => drillData.isRatio ? `${n.toFixed(1)}%` : fmtBig(n);
    return [`Focus: ${focus.label} (${LINE[focus.line]?.label || "People cost"}) — ${cur} ${f2(drillData.total.cur)} vs ${cmp} ${f2(drillData.total.cmp)}, Δ ${drillData.isRatio ? (drillData.total.cur - drillData.total.cmp).toFixed(1) + "pp" : fmtSignedBig(drillData.total.cur - drillData.total.cmp)}`,
      ...drillData.breakdowns.map(b => `BREAKDOWN by ${DIM_LABEL[b.dim]}:\n${aiTable([DIM_LABEL[b.dim], cur, cmp, "Δ (fav +)"], b.rows.map(r => [r.label, r.cur, r.cmp, r.delta]))}`)].join("\n\n");
  }, [drillData, focus, cur, cmp]);
  useEffect(() => {
    setExplain(null);
    if (!focusText || panel.tab !== "drill") return;
    let live = true; setExplLoading(true);
    askAi({ mode: "explain", report, context, focus: focusText }).then(r => { if (live) { setExplain(r); setExplLoading(false); } });
    return () => { live = false; };
  }, [focusText, panel.tab, report, context]);

  const applyDrill = (dim: string, member: string | number) => {
    if (!cube) return;
    const d = dim.toLowerCase();
    if (d.startsWith("ent")) { const i = typeof member === "number" ? member : cube.meta.entities.findIndex(e => e.toLowerCase() === String(member).toLowerCase()); if (i >= 0) setF({ ent: i }); }
    else if (d.startsWith("cat") || d.startsWith("prod")) { const i = typeof member === "number" ? member : cube.meta.categories.findIndex(e => e.toLowerCase() === String(member).toLowerCase()); if (i >= 0) setF({ cat: i }); }
    else if (d.startsWith("mon")) { const i = typeof member === "number" ? member : MONTHS.findIndex(m => String(member).toLowerCase().startsWith(m.toLowerCase())) + 1; if (i >= 1) setF({ month: i, view: "MTD" }); }
    flash(`Drilled into ${typeof member === "number" && d.startsWith("mon") ? MONTHS[member - 1] : typeof member === "number" ? (d.startsWith("ent") ? cube.meta.entities[member] : cube.meta.categories[member]) : member}`);
  };

  // ── Improve ──────────────────────────────────────────────────────────────
  const [improve, setImprove] = useState<any[] | null>(null);
  const [impLoading, setImpLoading] = useState(false);
  const runImprove = async () => {
    setImpLoading(true);
    const r = await askAi({ mode: "improve", report, context, actions: actions.map(a => `${a.id}: ${a.label}`).join("\n") });
    setImprove(r?.improvements || []); setImpLoading(false);
  };
  useEffect(() => { if (panel.tab === "improve" && !improve && !impLoading) runImprove(); /* eslint-disable-next-line */ }, [panel.tab]);
  useEffect(() => { setImprove(null); }, [context]);

  // ── Present mode keys ────────────────────────────────────────────────────
  useEffect(() => {
    if (present == null) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPresent(null);
      if (e.key === "ArrowRight" || e.key === " ") setPresent(p => Math.min((p ?? 0) + 1, slides.length - 1));
      if (e.key === "ArrowLeft") setPresent(p => Math.max((p ?? 0) - 1, 0));
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [present, slides.length]);

  const [docked, setDocked] = useState(true);
  useEffect(() => {
    const on = () => setDocked(window.innerWidth >= 1600); on();
    if (window.innerWidth < 1600) panel.setOpen(false);
    window.addEventListener("resize", on); return () => window.removeEventListener("resize", on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) return <div style={{ padding: 32, color: "var(--error)" }}>{error}</div>;

  const drillChips = [
    f.ent != null && cube && { k: "ent", l: `${DIM_LABEL.entity}: ${cube.meta.entities[f.ent]}`, clear: () => setF({ ent: null }) },
    f.cat != null && cube && { k: "cat", l: `${DIM_LABEL.category}: ${cube.meta.categories[f.cat]}`, clear: () => setF({ cat: null }) },
    f.pl && { k: "pl", l: `Product Line: ${f.pl}`, clear: () => setF({ pl: null }) },
    f.rg && { k: "rg", l: `Region: ${f.rg}`, clear: () => setF({ rg: null }) },
    f.br && { k: "br", l: `Brand: ${f.br}`, clear: () => setF({ br: null }) },
  ].filter(Boolean) as { k: string; l: string; clear: () => void }[];

  const cardProps = (s: SlideSpec) => ({
    s, title: titleOf(s), aiTitle: !!titles[s.id], editing: editing === s.id, footer, total: slides.length,
    onEdit: () => setEditing(s.id), onTitle: (t: string) => { setTitles(x => ({ ...x, [s.id]: t })); setEditing(null); },
    refCb: (el: HTMLDivElement | null) => { slideRefs.current[s.id] = el; },
    tools: [{ i: <MessageSquare size={13} />, t: "Ask AI about this slide", fn: () => ask(`Explain the key message of "${titleOf(s)}" and what I should do about it.`) },
      { i: <Copy size={13} />, t: "Copy slide as image", fn: () => copySlide(s) },
      { i: <ImageIcon size={13} />, t: "Download PNG", fn: () => pngSlide(s) },
      ...(s.csv ? [{ i: <FileSpreadsheet size={13} />, t: "Download data (CSV)", fn: () => csvSlide(s) }] : []),
      { i: <Presentation size={13} />, t: "Present from here", fn: () => setPresent(slides.indexOf(s)) }],
  });

  const tabs: { id: Tab; l: string; i: ReactNode }[] = [
    { id: "insights", l: "Insights", i: <Lightbulb size={13} /> }, { id: "ask", l: "Ask", i: <MessageSquare size={13} /> },
    { id: "drill", l: "Drill", i: <Search size={13} /> }, { id: "improve", l: "Improve", i: <Wand2 size={13} /> },
  ];

  return (
    <div style={{ padding: "var(--space-6) var(--space-6) var(--space-8)" }}>
      <PageHeader title={report} subtitle={subtitle || `${periodLabel} · ${cur === "LE" ? `LE (AC ${lastM}+FC ${12 - lastM})` : cur} vs ${cmp} · ${scope}`} badge="Report" right={
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => setPresent(0)} style={{ ...btn, background: "rgba(255,255,255,0.15)", color: "#fff", border: "1px solid rgba(255,255,255,0.25)" }}><Presentation size={14} /> Present</button>
          <button onClick={() => { window.location.href = `/reports/snowcanvas?prompt=${encodeURIComponent(`Board deck on the ${report} for ${periodLabel} (${scope}): key messages, drivers, risks and asks`)}`; }} style={{ ...btn, background: "linear-gradient(135deg,#29B5E8,#11567F)", color: "#fff", border: "none" }}><Sparkles size={14} /> SnowCanvas deck</button>
        </div>
      } />

      {/* Filter bar */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", margin: "14px 0 12px", padding: "10px 12px", background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 10 }}>
        {/* Global Version × Fiscal Year × Period (shared with Financial Statements and planning pages) */}
        <select title="Version" value={pc.selectedVersion} onChange={e => pc.setSelectedVersion(Number(e.target.value))} style={sel}>
          {pc.versions.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
        </select>
        <select title="Fiscal year" value={pc.selectedYear} onChange={e => pc.setSelectedYear(Number(e.target.value))} style={sel}>
          {pc.years.map(y => <option key={y} value={y}>FY{y}</option>)}
        </select>
        <select title="Period from" value={pFrom} onChange={e => pc.setPeriodRange(e.target.value, e.target.value > pTo ? e.target.value : pTo)} style={sel}>
          {ym.map(k => <option key={k} value={k}>{CAL_MONTHS[Number(k.slice(5)) - 1]} {k.slice(2, 4)}{closeP && k <= closeP ? " · ACT" : " · FCST"}</option>)}
        </select>
        <span style={{ color: "var(--text-muted)" }}>–</span>
        <select title="Period to" value={pTo} onChange={e => pc.setPeriodRange(e.target.value < pFrom ? e.target.value : pFrom, e.target.value)} style={sel}>
          {ym.map(k => <option key={k} value={k}>{CAL_MONTHS[Number(k.slice(5)) - 1]} {k.slice(2, 4)}{closeP && k <= closeP ? " · ACT" : " · FCST"}</option>)}
        </select>
        <select title="Compare with" value={f.cmp === "CX" ? `CX:${f.cx}` : f.cmp} onChange={e => { const v = e.target.value; if (v.startsWith("CX:")) setF({ cmp: "CX", cx: v.slice(3) }); else setF({ cmp: v as Cmp, cx: null }); }} style={sel}>
          {cmpOpts.map(o => <option key={o.v} value={o.v}>vs {o.l}</option>)}
        </select>
        <select value={f.ent ?? ""} onChange={e => setF({ ent: e.target.value === "" ? null : Number(e.target.value) })} style={sel}>
          <option value="">{DIM_ALL.entity}</option>
          {cube?.meta.entities.map((e, i) => <option key={e} value={i}>{e}</option>)}
        </select>
        <select value={f.cat ?? ""} onChange={e => setF({ cat: e.target.value === "" ? null : Number(e.target.value) })} style={sel}>
          <option value="">{DIM_ALL.category}</option>
          {cube?.meta.categories.map((e, i) => <option key={e} value={i}>{e}</option>)}
        </select>
        {([["pl", "Product Line", cube?.meta.productLines], ["rg", "Region", cube?.meta.regions], ["br", "Brand", cube?.meta.brands]] as const).map(([k, l, opts]) => opts && opts.length > 0 && (
          <select key={k} value={(f as any)[k] ?? ""} onChange={e => setF({ [k]: e.target.value || null } as any)} style={sel}>
            <option value="">All {l === "Product Line" ? "Product Lines" : l + "s"}</option>
            {opts.map((o: string) => <option key={o} value={o}>{o}</option>)}
          </select>))}
        {cube?.meta.allocated && <span title="Revenue and COGS are planned at Product Line × Brand grain. OpEx, D&A, financial result and tax are planned at entity level and shown here allocated by gross-sales share." style={{ fontSize: 10.5, fontWeight: 700, padding: "3px 8px", borderRadius: 10, background: "rgba(245,158,11,0.15)", color: "#b45309", alignSelf: "center" }}>Below GM: allocated</span>}
        {controls}
        <div style={{ flex: 1 }} />
        {drillChips.map(c => (
          <span key={c.k} style={{ ...chip, cursor: "default", display: "inline-flex", alignItems: "center", gap: 5, background: "rgba(37,99,235,0.1)", borderColor: "rgba(37,99,235,0.3)" }}>
            <Filter size={11} />{c.l}<button onClick={c.clear} style={{ border: "none", background: "none", cursor: "pointer", color: "var(--text-muted)", padding: 0, display: "flex" }}><X size={12} /></button>
          </span>
        ))}
        <span style={{ fontSize: 10.5, color: "var(--text-muted)", display: "inline-flex", alignItems: "center", gap: 5 }}>
          <span style={{ width: 7, height: 7, borderRadius: 9, background: cube ? "#16a34a" : "#f59e0b" }} />{cube ? `${IS_PAGES ? "Demo snapshot" : "Live · Snowflake"} · AC ${MONTHS[0]}–${MONTHS[Math.max(lastM, 1) - 1]}` : "Loading from Snowflake…"}
        </span>
        <button onClick={() => panel.setOpen(!panel.open)} style={{ ...btn, background: panel.open ? "linear-gradient(135deg,#7c3aed,#2563eb)" : "var(--bg-card)", color: panel.open ? "#fff" : "var(--text-primary)", border: "none" }}><Sparkles size={13} /> AI analyst</button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: panel.open && docked ? "minmax(0,1fr) 380px" : "minmax(0,1fr)", gap: 16, alignItems: "start" }}>
        <div className="sp-grid" style={{ display: "grid", gap: 16, minWidth: 0 }}>
          {!cube ? [0, 1].map(i => <div key={i} style={{ height: 320, borderRadius: 12, background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", opacity: 0.6 }} />)
            : slides.map(s => <SlideCard key={s.id} {...cardProps(s)} />)}
        </div>

        {panel.open && (
          <aside style={{ ...(docked ? { position: "sticky", top: 12, maxHeight: "calc(100vh - 40px)" } : { position: "fixed", top: 16, right: 16, bottom: 16, width: 400, zIndex: 60, boxShadow: "0 20px 50px rgba(15,23,42,0.28)" }), background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 12, display: "flex", flexDirection: "column", overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", borderBottom: "1px solid var(--bg-card-border)", background: "linear-gradient(135deg,rgba(124,58,237,0.08),rgba(37,99,235,0.08))" }}>
              <Sparkles size={15} color="#7c3aed" />
              <div style={{ fontSize: 13, fontWeight: 800, color: "var(--text-primary)", flex: 1 }}>AI analyst <span style={{ fontWeight: 500, fontSize: 10.5, color: "var(--text-muted)" }}>· grounded in live Snowflake data</span></div>
              <button onClick={() => panel.setOpen(false)} style={{ border: "none", background: "none", cursor: "pointer", color: "var(--text-muted)", display: "flex" }}><X size={14} /></button>
            </div>
            <div style={{ display: "flex", borderBottom: "1px solid var(--bg-card-border)" }}>
              {tabs.map(t => (
                <button key={t.id} onClick={() => panel.setTab(t.id)} style={{ flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, fontSize: 11.5, fontWeight: 700, padding: "8px 4px", border: "none", cursor: "pointer", background: "transparent", color: panel.tab === t.id ? "#7c3aed" : "var(--text-muted)", borderBottom: panel.tab === t.id ? "2px solid #7c3aed" : "2px solid transparent" }}>{t.i}{t.l}</button>
              ))}
            </div>
            <div style={{ padding: 12, overflowY: "auto", flex: 1, fontSize: 12 }}>
              {panel.tab === "insights" && (<>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.6, color: "var(--text-muted)", marginBottom: 6 }}>CALCULATED FROM THE DATA</div>
                <ul style={{ margin: "0 0 14px", paddingLeft: 16, color: "var(--text-secondary)", lineHeight: 1.55 }}>{autoInsights.map((t, i) => <li key={i} style={{ marginBottom: 3 }}>{t}</li>)}</ul>
                <div style={{ display: "flex", alignItems: "center", marginBottom: 6 }}>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.6, color: "#7c3aed", flex: 1 }}>AI NARRATIVE</div>
                  <button onClick={() => runInsights(true)} title="Regenerate" style={{ border: "none", background: "none", cursor: "pointer", color: "var(--text-muted)", display: "flex" }}><RefreshCw size={12} className={insLoading ? "spin" : ""} /></button>
                </div>
                {insLoading && !insights && <div style={{ color: "var(--text-muted)" }}>Reading {slides.length} slide{slides.length > 1 ? "s" : ""} of live data…</div>}
                {insights && (<>
                  {insights.headline && (
                    <div style={{ padding: "10px 12px", borderRadius: 9, background: "rgba(124,58,237,0.07)", border: "1px solid rgba(124,58,237,0.2)", marginBottom: 10 }}>
                      <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: 13, lineHeight: 1.35 }}>{insights.headline}</div>
                      <button onClick={() => { setTitles(t => ({ ...t, [slides[0].id]: insights.headline! })); flash("Action title applied to slide 1"); }} style={{ ...chip, marginTop: 8, background: "#7c3aed", color: "#fff", border: "none" }}>Use as action title</button>
                    </div>
                  )}
                  {insights.bullets?.map((b, i) => <div key={i} style={{ display: "flex", gap: 7, marginBottom: 6, color: "var(--text-secondary)", lineHeight: 1.5 }}><span style={{ color: "#7c3aed", fontWeight: 800 }}>{i + 1}</span><span><Markdown text={b} /></span></div>)}
                  {!!insights.risks?.length && <div style={{ marginTop: 8, padding: "8px 10px", borderRadius: 8, background: "rgba(220,38,38,0.06)", border: "1px solid rgba(220,38,38,0.18)" }}>
                    <div style={{ fontSize: 10, fontWeight: 800, color: "#b91c1c", marginBottom: 4 }}>WATCH</div>
                    {insights.risks.map((r, i) => <div key={i} style={{ color: "var(--text-secondary)", marginBottom: 2 }}>{r}</div>)}
                  </div>}
                  {!!insights.drills?.length && <div style={{ marginTop: 12 }}>
                    <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.6, color: "var(--text-muted)", marginBottom: 6 }}>SUGGESTED DRILLS</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>{insights.drills.map((d, i) => <button key={i} onClick={() => d.member ? applyDrill(d.dim, d.member) : ask(`${d.label} — break it down and tell me what stands out.`)} style={chip}><ArrowDownRight size={11} style={{ verticalAlign: -2 }} /> {d.member ? `${d.member} — ${d.label}` : d.label}</button>)}</div>
                  </div>}
                  {!!insights.followUps?.length && <div style={{ marginTop: 12 }}>
                    <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.6, color: "var(--text-muted)", marginBottom: 6 }}>ASK NEXT</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>{insights.followUps.map((x, i) => <button key={i} onClick={() => ask(x)} style={chip}>{x}</button>)}</div>
                  </div>}
                </>)}
                {!insLoading && !insights && <div style={{ color: "var(--text-muted)" }}>AI narrative unavailable — the calculated insights above are still current.</div>}
              </>)}

              {panel.tab === "ask" && (<>
                {msgs.length === 0 && (<>
                  <div style={{ color: "var(--text-muted)", marginBottom: 8 }}>Ask anything about this report — answers use only the live figures on screen.</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>{suggested.map(s => <button key={s} onClick={() => ask(s)} style={chip}>{s}</button>)}</div>
                </>)}
                {msgs.map((m, i) => (
                  <div key={i} style={{ marginBottom: 12, ...(m.role === "user" ? { marginLeft: 30, padding: "7px 10px", borderRadius: 9, background: "rgba(37,99,235,0.08)", color: "var(--text-primary)", fontWeight: 600 } : {}) }}>
                    {m.role === "user" ? m.content : <Markdown text={m.content} />}
                    {m.role === "assistant" && (<>
                      {!!m.drills?.filter(d => d.member).length && <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 6 }}>{m.drills!.filter(d => d.member).map((d, k) => <button key={k} onClick={() => applyDrill(d.dim, d.member)} style={{ ...chip, background: "rgba(37,99,235,0.08)" }}><ArrowDownRight size={11} style={{ verticalAlign: -2 }} /> Drill: {d.member}</button>)}</div>}
                      {!!m.followUps?.length && i === msgs.length - 1 && <div style={{ display: "flex", flexDirection: "column", gap: 5, marginTop: 8 }}>{m.followUps.map((x, k) => <button key={k} onClick={() => ask(x)} style={chip}>{x}</button>)}</div>}
                    </>)}
                  </div>
                ))}
                {asking && <div style={{ color: "var(--text-muted)" }}>Analysing…</div>}
              </>)}

              {panel.tab === "drill" && (<>
                {!focus || !drillData ? (
                  <div style={{ color: "var(--text-muted)", lineHeight: 1.6 }}>Click any bar, cell, point or row in a slide to drill into it. You'll see what drives the number across {DIM_LABEL.entity.toLowerCase()}s, {DIM_LABEL.category.toLowerCase()}s and months — and the AI explains it.</div>
                ) : (<>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.6, color: "var(--text-muted)" }}>DRILLING INTO</div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: "var(--text-primary)", margin: "2px 0 6px" }}>{focus.label}</div>
                  <div style={{ display: "flex", gap: 14, marginBottom: 10 }}>
                    {[{ l: cur, v: drillData.total.cur }, { l: cmp, v: drillData.total.cmp }].map(x => <div key={x.l}><div style={{ fontSize: 10, color: "var(--text-muted)", fontWeight: 700 }}>{x.l}</div><div style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)" }}>{drillData.isRatio ? `${x.v.toFixed(1)}%` : fmtBig(focus.abs ? -x.v : x.v)}</div></div>)}
                    <div><div style={{ fontSize: 10, color: "var(--text-muted)", fontWeight: 700 }}>Δ {cmp}</div><div style={{ fontSize: 15, fontWeight: 800, color: drillData.total.cur - drillData.total.cmp >= 0 ? "#16a34a" : "#dc2626" }}>{drillData.isRatio ? `${(drillData.total.cur - drillData.total.cmp).toFixed(1)}pp` : `${fmtSignedBig(drillData.total.cur - drillData.total.cmp)} (${fmtPct(pct(drillData.total.cur, drillData.total.cmp))})`}</div></div>
                  </div>
                  <div style={{ padding: "9px 11px", borderRadius: 9, background: "rgba(124,58,237,0.06)", border: "1px solid rgba(124,58,237,0.18)", marginBottom: 12 }}>
                    <div style={{ fontSize: 10, fontWeight: 800, color: "#7c3aed", marginBottom: 4, display: "flex", gap: 5, alignItems: "center" }}><Sparkles size={11} /> AI EXPLANATION</div>
                    {explLoading ? <div style={{ color: "var(--text-muted)" }}>Decomposing the variance…</div> : explain ? (<>
                      {explain.headline && <div style={{ fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>{explain.headline}</div>}
                      <Markdown text={explain.answer || ""} />
                      {!!explain.followUps?.length && <div style={{ display: "flex", flexDirection: "column", gap: 5, marginTop: 8 }}>{explain.followUps.map((x: string, k: number) => <button key={k} onClick={() => ask(x, focusText)} style={chip}>{x}</button>)}</div>}
                    </>) : <div style={{ color: "var(--text-muted)" }}>AI unavailable — breakdown below is computed from Snowflake.</div>}
                  </div>
                  {drillData.breakdowns.map(b => (
                    <div key={b.dim} style={{ marginBottom: 14 }}>
                      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.6, color: "var(--text-muted)", marginBottom: 4 }}>Δ {cmp} BY {DIM_LABEL[b.dim].toUpperCase()} <span style={{ fontWeight: 500 }}>· click to drill in</span></div>
                      <div style={{ background: "#fff", borderRadius: 8, padding: "4px 6px" }}>
                        <HBars rows={b.rows.slice(0, 8).map(r => ({ key: r.key, label: r.label, value: drillData.isRatio ? r.cur - r.cmp : r.delta }))} labelW={120}
                          fmt={v => drillData.isRatio ? `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}pp` : fmtSignedBig(v)}
                          onPick={r => { const row = b.rows.find(x => x.key === r.key)!; applyDrill(b.dim, row.idx); panel.setFocus({ ...focus, label: `${focus.label.split(" · ")[0]} · ${row.label}` }); }} />
                      </div>
                    </div>
                  ))}
                  <button onClick={() => ask(`Why is ${focus.label} ${drillData.total.cur - drillData.total.cmp >= 0 ? "ahead of" : "behind"} ${cmp}, and what should we do?`, focusText)} style={{ ...chip, width: "100%", textAlign: "center", background: "#7c3aed", color: "#fff", border: "none", padding: "7px" }}>Discuss this with the AI analyst</button>
                </>)}
              </>)}

              {panel.tab === "improve" && (<>
                <div style={{ color: "var(--text-muted)", marginBottom: 10, lineHeight: 1.5 }}>The AI reviews this report like a CFO's chief of staff and proposes how to sharpen the story. Actions marked <b>Apply</b> change the report directly.</div>
                {impLoading && <div style={{ color: "var(--text-muted)" }}>Reviewing the report…</div>}
                {improve?.map((s, i) => {
                  const act = actions.find(a => a.id === s.apply);
                  return (
                    <div key={i} style={{ padding: "9px 11px", borderRadius: 9, border: "1px solid var(--bg-card-border)", marginBottom: 8 }}>
                      <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{s.title}</div>
                      <div style={{ color: "var(--text-secondary)", margin: "3px 0 6px", lineHeight: 1.45 }}>{s.why}</div>
                      {act ? <button onClick={() => { act.run(); flash(`Applied: ${act.label}`); }} style={{ ...chip, background: "#7c3aed", color: "#fff", border: "none" }}>Apply · {act.label}</button>
                        : <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>{s.action}</span>}
                    </div>
                  );
                })}
                {improve && <button onClick={runImprove} style={{ ...chip, marginTop: 4 }}><RefreshCw size={11} style={{ verticalAlign: -2 }} /> More ideas</button>}
                {!!actions.length && <div style={{ marginTop: 14 }}>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.6, color: "var(--text-muted)", marginBottom: 6 }}>QUICK VIEWS</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>{actions.map(a => <button key={a.id} onClick={a.run} style={chip}>{a.label}</button>)}</div>
                </div>}
              </>)}
            </div>
            <form onSubmit={e => { e.preventDefault(); ask(q, panel.tab === "drill" ? focusText : undefined); }} style={{ display: "flex", gap: 6, padding: 10, borderTop: "1px solid var(--bg-card-border)" }}>
              <input value={q} onChange={e => setQ(e.target.value)} placeholder={panel.tab === "drill" && focus ? `Ask about ${focus.label}…` : "Ask about this report…"} style={{ flex: 1, fontSize: 12, padding: "7px 9px", borderRadius: 7, border: "1px solid var(--bg-card-border)", background: "var(--bg-primary, var(--bg-card))", color: "var(--text-primary)" }} />
              <button type="submit" disabled={asking} style={{ ...btn, background: "#7c3aed", color: "#fff", border: "none", padding: "6px 9px" }}><Send size={13} /></button>
            </form>
          </aside>
        )}
      </div>

      {present != null && slides[present] && (
        <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: "#0f172a", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: "min(94vw, calc(88vh * 16 / 9))", maxHeight: "92vh", overflow: "auto", background: "#fff", borderRadius: 6 }}>
            <SlideCard {...cardProps(slides[present])} refCb={undefined} big />
          </div>
          <div style={{ position: "fixed", bottom: 18, left: "50%", transform: "translateX(-50%)", display: "flex", gap: 8, alignItems: "center", color: "#cbd5e1", fontSize: 12 }}>
            <button onClick={() => setPresent(Math.max(0, present - 1))} style={{ ...btn, background: "rgba(255,255,255,0.1)", color: "#fff", border: "none" }}><ChevronLeft size={14} /></button>
            {present + 1} / {slides.length}
            <button onClick={() => setPresent(Math.min(slides.length - 1, present + 1))} style={{ ...btn, background: "rgba(255,255,255,0.1)", color: "#fff", border: "none" }}><ChevronRight size={14} /></button>
            <button onClick={() => setPresent(null)} style={{ ...btn, background: "rgba(255,255,255,0.1)", color: "#fff", border: "none" }}><X size={14} /> Esc</button>
          </div>
        </div>
      )}

      {toast && <div style={{ position: "fixed", bottom: 24, right: 24, zIndex: 1100, background: "#0f172a", color: "#fff", fontSize: 12, padding: "9px 14px", borderRadius: 8, boxShadow: "0 8px 24px rgba(0,0,0,0.25)" }}>{toast}</div>}
      <style>{`.sp-grid{grid-template-columns:repeat(2,minmax(0,1fr))} @media (max-width:1180px){.sp-grid{grid-template-columns:minmax(0,1fr)}} .spin{animation:spin 1s linear infinite}@keyframes spin{to{transform:rotate(360deg)}} .sp-slide .sp-slide-tools{opacity:.35;transition:opacity .15s} .sp-slide:hover .sp-slide-tools{opacity:1}`}</style>
    </div>
  );
}
