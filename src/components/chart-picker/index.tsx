"use client";
import { useState, useRef, useEffect, useMemo, useCallback, useContext, createContext, ReactNode } from "react";
import { FitInput, dataShape, unsuitableReason, recommendTypes } from "@/lib/chart-fit";
import type { ChartData } from "@/lib/chart-suggest";
import { ChartSuggestContext } from "@/lib/chart-suggest-context";
import { usePathname } from "next/navigation";
import { useChartPreferences, LabelConfig, LabelFormat } from "@/lib/use-chart-preferences";
import { CURRENCY_CODE } from "@/lib/planning-constants";
import { useBrand, PRESET_SWATCHES } from "@/lib/brand-context";
import { Maximize2, Minimize2, Settings2, Sparkles, X, GripVertical, Trash2 } from "lucide-react";
import { LineageButton } from "@/components/lineage/lineage-panel";
import { applyOrder, moveCard, hideCard, resizeCard, currentSpan, snapOn, unitOf } from "@/lib/chart-order";
import { PICKER_CHARTS, CHARTS, FAMILIES, Family } from "@/lib/chart-registry";
import { NEEDS, adaptCard, adaptable } from "@/lib/chart-adapt";
import { demoData } from "@/lib/chart-gallery-data";
import type { SeriesType } from "@/lib/chart-series-option";

export type RechartsType = "line" | "bar" | "area" | "stacked-bar" | "stacked-area" | "horizontal-bar" | "waterfall" | "combo" | "pie" | "treemap" | "scatter" | "radar" | "bullet" | "heatmap" | "sankey" | "bubble" | "funnel" | "radial-bar" | "fan" | "frontier";
/** Chart types rendered by Apache ECharts via lib/chart-series-option (Chart Gallery registry) */
export type EChartsType = Exclude<SeriesType, RechartsType>;
export type ChartType = RechartsType | EChartsType;

export const ALL_CHART_TYPES: { id: ChartType; label: string }[] = [
  { id: "line", label: "Line" },
  { id: "bar", label: "Bar" },
  { id: "area", label: "Area" },
  { id: "stacked-bar", label: "Stacked Bar" },
  { id: "stacked-area", label: "Stacked Area" },
  { id: "horizontal-bar", label: "Horiz. Bar" },
  { id: "waterfall", label: "Waterfall" },
  { id: "combo", label: "Combo" },
  { id: "pie", label: "Pie/Donut" },
  { id: "treemap", label: "Treemap" },
  { id: "scatter", label: "Scatter" },
  { id: "radar", label: "Radar" },
  { id: "bullet", label: "Bullet" },
  { id: "heatmap", label: "Heatmap" },
  { id: "sankey", label: "Sankey" },
  { id: "bubble", label: "Bubble" },
  { id: "funnel", label: "Funnel" },
  { id: "radial-bar", label: "Radial Bar" },
  { id: "fan", label: "Fan (P10–P90)" },
  { id: "frontier", label: "Frontier" },
];
const RECHARTS_IDS = new Set<string>(ALL_CHART_TYPES.map(t => t.id));
/** Additional picker types from the Chart Gallery registry, grouped by family */
export const ECHARTS_CHART_TYPES: { id: EChartsType; label: string; family: string }[] = PICKER_CHARTS
  .filter(c => !RECHARTS_IDS.has(c.id))
  .map(c => ({ id: c.id as EChartsType, label: c.label, family: c.family }));
export const isEChartsType = (t: string): t is EChartsType => ECHARTS_CHART_TYPES.some(x => x.id === t);
/** Gallery types drawn from the card's own rows via lib/chart-adapt (KPIs, gauges, distribution, hierarchy, flow…). */
export const GALLERY_CHART_TYPES: { id: EChartsType; label: string; family: string }[] = CHARTS
  .filter(c => NEEDS[c.id] && !RECHARTS_IDS.has(c.id) && !ECHARTS_CHART_TYPES.some(x => x.id === c.id))
  .map(c => ({ id: c.id as EChartsType, label: c.label, family: c.family }));
const GALLERY_IDS = new Set<string>(GALLERY_CHART_TYPES.map(t => t.id));

/** Family of each original (Recharts) type, so every type lives in one catalogue. */
const RECHARTS_FAMILY: Record<RechartsType, Family> = {
  line: "Trend", area: "Trend", "stacked-area": "Trend", bar: "Comparison", "horizontal-bar": "Comparison",
  "stacked-bar": "Part-to-whole", pie: "Part-to-whole", treemap: "Part-to-whole", waterfall: "Finance / IBCS", combo: "Finance / IBCS",
  bullet: "Finance / IBCS", scatter: "Correlation", bubble: "Correlation", heatmap: "Matrix & time grid", sankey: "Flow", funnel: "Flow",
  radar: "KPI & gauges", "radial-bar": "KPI & gauges", fan: "Uncertainty & trade-off", frontier: "Uncertainty & trade-off",
};
/** Gallery types that duplicate an original type; hidden from the picker (saved prefs still render). */
const DUPLICATE_OF: Record<string, string> = { column: "bar", "stacked-column": "stacked-bar", donut: "pie" };
/** One deduplicated catalogue of every chart type, grouped by family. */
export const CHART_CATALOGUE: { family: Family; types: { id: ChartType; label: string }[] }[] = FAMILIES.map(family => ({
  family,
  types: [
    ...ALL_CHART_TYPES.filter(t => !(["line", "bar", "area"] as string[]).includes(t.id) && RECHARTS_FAMILY[t.id as RechartsType] === family),
    ...[...ECHARTS_CHART_TYPES, ...GALLERY_CHART_TYPES].filter(t => t.family === family && !DUPLICATE_OF[t.id]),
  ],
})).filter(f => f.types.length);
/** Types whose elements are categories (one colour per row) when drawn from a single series. */
const CATEGORY_TYPES = new Set(["pie", "donut", "half-donut", "rose", "treemap", "sunburst", "funnel", "radial-bar", "bubble", "marimekko", "waffle", "icicle", "circle-pack", "convex-treemap", "pareto", "tree", "radial-tree"]);
/** Per-element colours (categories, waterfall steps, heatmap poles) for the chart being drawn. */
export const ElementColorContext = createContext<Record<string, string>>({});
export const isGalleryType = (t: string) => GALLERY_IDS.has(t);
const NEED_LABEL: Record<string, string> = { kpi: "an actual and a plan series", variance: "an actual and a plan series", pnl: "one series across categories", hierarchy: "parts that add up to a total", flow: "two or more parts that add up", dist: "at least 8 values per series", points: "two different measures", rank: "three or more comparable series", matrix: "two or more series", monthly: "a series", daily: "daily data", ohlc: "daily price data", network: "relationship data" };
let DEMO: ReturnType<typeof demoData> | null = null;
export const demoBase = () => (DEMO ||= demoData());

/** MultiChart reports the dataset it renders so the picker can hide types that don't fit it. */
export const ChartDataContext = createContext<((input: ChartData) => void) | null>(null);
/** The card title, so gallery builders can tell balances (headcount, %) from flows. */
export const ChartTitleContext = createContext<string>("");
const SHOW_ALL_KEY = "sdp.chartPicker.showAll";

// Types that work per-series inside ComposedChart
const COMPOSED_TYPES: ChartType[] = ["line", "bar", "area"];
const SERIES_TYPES = ALL_CHART_TYPES.filter(t => COMPOSED_TYPES.includes(t.id));
// Chart-wide types. "standard" = composed chart where each series picks line/bar/area.
const STANDARD_TYPE: { id: "standard"; label: string } = { id: "standard", label: "Standard (line / bar / area)" };
// Chart-wide types that still render per-series line/bar/area styling.
const SERIES_STYLED: (ChartType | "standard")[] = ["standard", "fan"];

const LABEL_FORMAT_OPTIONS: { value: LabelFormat; label: string; example: string }[] = [
  { value: "auto", label: "Auto", example: "Smart-pick" },
  { value: "raw", label: "Raw", example: "2326.4" },
  { value: "integer", label: "Integer", example: "2,326" },
  { value: "decimal1", label: "1 Decimal", example: "2326.4" },
  { value: "decimal2", label: "2 Decimals", example: "2326.40" },
  { value: "kilo", label: "Thousands (K)", example: "2.3K" },
  { value: "million", label: "Millions (M)", example: "2.3M" },
  { value: "meur", label: `M${CURRENCY_CODE}`, example: `2,326 M${CURRENCY_CODE}` },
  { value: "keur", label: `K${CURRENCY_CODE}`, example: `2,326 K${CURRENCY_CODE}` },
  { value: "percent1", label: "Percent (1dp)", example: "15.3%" },
  { value: "percent2", label: "Percent (2dp)", example: "15.33%" },
  { value: "bps", label: "Basis Points", example: "+170bps" },
  { value: "delta_abs", label: "Delta (abs)", example: "+285" },
  { value: "delta_pct", label: "Delta (%)", example: "+12.3%" },
];

export interface SeriesConfig {
  name: string;
  type: ChartType;
  color: string;
  hidden: boolean;
  showLabel: boolean;
  dash?: string; // strokeDasharray e.g. "6 3" for dashed, "2 4" for dotted
}

interface ChartCardProps {
  title: string;
  subtitle?: string;
  chartId: string;
  defaultType?: string;
  height?: number;
  /** Bin action; defaults to hiding the card on this page (restore via the Maintain menu). */
  onDelete?: () => void;
  seriesNames?: string[];
  seriesDash?: Record<string, string>; // e.g. { "Forecast": "6 3", "AOP": "2 4" }
  allowedTypes?: ChartType[];
  /** Inside a chat answer / Insight Board: no drag, bin, width-resize or page-grid ordering; settings still persist per chartId. */
  embedded?: boolean;
  /** Source API route(s) feeding this chart (lineage panel); otherwise matched by values. */
  lineage?: string | string[];
  children: (series: SeriesConfig[], showLabels: boolean, height: number, globalType: ChartType, labelCfg: import("@/lib/use-chart-preferences").LabelConfig) => ReactNode;
}

export function ChartCard({ title: pageTitle, subtitle, chartId, defaultType = "line", height = 280, seriesNames: pageSeries = [], seriesDash = {}, children: pageChildren, onDelete, embedded = false, lineage }: ChartCardProps) {
  // A suggestion swapped in from the pane ("Replace existing") takes the card's place until restored.
  const suggestCtx = useContext(ChartSuggestContext);
  const suggest = embedded || /^\/(admin|reports\/snowcanvas)/.test(usePathname() || "") ? null : suggestCtx;
  const rep = suggest?.replacement?.(chartId);
  const title = rep?.title ?? pageTitle;
  const seriesNames = rep?.seriesNames ?? pageSeries;
  const children: ChartCardProps["children"] = rep ? (s, _l, h, gt, lc) => rep.render(s, h, gt, lc) : pageChildren;
  const { chartType, colors: customColors, seriesTypes, seriesDashes, seriesLabels, labelConfig, hidden, customHeight, setChartType, setColor, setSeriesType, setSeriesDash, setSeriesLabel, setLabelConfig, toggleHidden, resetPrefs, setCustomHeight } = useChartPreferences(chartId, defaultType);
  const { palette } = useBrand();
  const [maximized, setMaximized] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showLabelPanel, setShowLabelPanel] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const resizeRef = useRef<{ startY: number; startH: number } | null>(null);
  const [resizing, setResizing] = useState(false);
  // Drag-to-move: the grip arms native drag on the card; drops swap grid positions (lib/chart-order).
  const [dragging, setDragging] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = cardRef.current; if (!el || embedded) return; const r = requestAnimationFrame(() => applyOrder(el)); return () => cancelAnimationFrame(r); }, []);

  const baseHeight = customHeight || height;

  // Dataset shape reported by the chart inside; only re-set when the shape signature changes (no render loop).
  const [fitInput, setFitInput] = useState<ChartData | null>(null);
  const shapeSig = useRef("");
  const reportData = useCallback((input: ChartData) => {
    const s = dataShape(input);
    const total = input.rows.reduce((a, r) => a + input.seriesNames.reduce((b, n) => b + (Number(r[n]) || 0), 0), 0);
    const sig = `${s.rows}|${input.seriesNames.join(",")}|${s.timeSeries}|${s.hasNegative}|${Math.round(total)}`;
    if (sig !== shapeSig.current) { shapeSig.current = sig; setFitInput(input); }
  }, []);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => { try { setShowAll(localStorage.getItem(SHOW_ALL_KEY) === "1"); } catch {} }, []);
  const toggleShowAll = () => { const n = !showAll; setShowAll(n); try { localStorage.setItem(SHOW_ALL_KEY, n ? "1" : "0"); } catch {} };
  const reasons = useMemo(() => {
    const m: Record<string, string | undefined> = {};
    if (fitInput) [...ALL_CHART_TYPES, ...ECHARTS_CHART_TYPES].forEach(t => { m[t.id] = unsuitableReason(t.id, fitInput); });
    if (fitInput) {
      const a = adaptCard(fitInput, title, demoBase());
      GALLERY_CHART_TYPES.forEach(t => { if (!adaptable(t.id, a)) { const miss = NEEDS[t.id].find(k => !a.derived.has(k))!; m[t.id] = `Needs ${NEED_LABEL[miss] || miss}`; } });
    }
    return m;
  }, [fitInput, title]);
  const bestFit = useMemo(() => new Set(fitInput ? recommendTypes(fitInput) : []), [fitInput]);
  const hiddenCount = Object.values(reasons).filter(Boolean).length;

  // Close panels on outside click
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) setShowSettings(false);
      if (labelRef.current && !labelRef.current.contains(e.target as Node)) setShowLabelPanel(false);
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, []);

  const effectiveHeight = maximized ? (typeof window !== "undefined" ? window.innerHeight - 140 : 600) : baseHeight;

  // Resize from any edge/corner: height snaps to 20px, width to 12ths of the section (snap off: 1/24 and 1px).
  const resizeRef2 = useRef<{ dir: string; x: number; y: number; h: number; k: number; unitW: number } | null>(null);
  const startResize = (dir: string) => (e: React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation();
    const el = cardRef.current; if (!el) return;
    resizeRef2.current = { dir, x: e.clientX, y: e.clientY, h: baseHeight, k: currentSpan(chartId), unitW: unitOf(el).getBoundingClientRect().width };
    setResizing(true);
  };
  useEffect(() => {
    if (!resizing) return;
    const snap = snapOn();
    let lastK = resizeRef2.current?.k || 12;
    const move = (e: PointerEvent) => {
      const r = resizeRef2.current; if (!r) return;
      if (/[ns]/.test(r.dir)) {
        const dy = (r.dir.includes("n") ? -1 : 1) * (e.clientY - r.y);
        let h = Math.min(900, Math.max(120, r.h + dy)); if (snap) h = Math.round(h / 20) * 20;
        setCustomHeight(h);
      }
      if (/[ew]/.test(r.dir)) {
        const dx = (r.dir.includes("w") ? -1 : 1) * (e.clientX - r.x);
        const per = r.unitW / r.k, step = snap ? 1 : 0.5;
        const k = Math.max(2, Math.min(12, Math.round((r.k + dx / per) / step) * step));
        if (k !== lastK) { lastK = k; resizeCard(chartId, k); }
      }
    };
    const up = () => { const r = resizeRef2.current; if (r && /[ew]/.test(r.dir) && lastK !== r.k) resizeCard(chartId, lastK, true); setResizing(false); resizeRef2.current = null; document.body.classList.remove("chart-resizing"); };
    document.body.classList.add("chart-resizing");
    document.addEventListener("pointermove", move); document.addEventListener("pointerup", up);
    return () => { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); };
  }, [resizing, setCustomHeight, chartId]);

  // Move: pointer drag from the grip; the unit follows the cursor, drop on any other chart card.
  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    const el = cardRef.current; if (!el) return;
    const unit = unitOf(el), x0 = e.clientX, y0 = e.clientY;
    let target: HTMLElement | null = null;
    setDragging(true); document.body.classList.add("chart-moving");
    Object.assign(unit.style, { position: "relative", zIndex: "60", pointerEvents: "none", opacity: "0.85", transition: "none" });
    const move = (ev: PointerEvent) => {
      unit.style.transform = `translate(${ev.clientX - x0}px, ${ev.clientY - y0}px)`;
      const hit = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest("[data-chart-id]") as HTMLElement | null;
      const t = hit && hit !== el && !el.contains(hit) && !unit.contains(hit) ? hit : null;
      if (t !== target) { target?.classList.remove("chart-drop"); t?.classList.add("chart-drop"); target = t; }
    };
    const up = () => {
      document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up);
      Object.assign(unit.style, { transform: "", zIndex: "", pointerEvents: "", opacity: "", position: "" });
      document.body.classList.remove("chart-moving"); setDragging(false);
      if (target) { target.classList.remove("chart-drop"); moveCard(chartId, target.dataset.chartId!); }
    };
    document.addEventListener("pointermove", move); document.addEventListener("pointerup", up);
  };
  const del = () => { if (onDelete) onDelete(); else hideCard(chartId); }

  // Build per-series config
  const seriesConfig: SeriesConfig[] = useMemo(() => seriesNames.map((name, i) => {
    const isUplift = name === "Agent Uplift";
    const baseType = (COMPOSED_TYPES.includes(chartType as ChartType) ? chartType : COMPOSED_TYPES.includes(defaultType as ChartType) ? defaultType : "line") as ChartType;
    const rawType = isUplift ? "line" : ((seriesTypes[name] || baseType) as ChartType);
    // Legacy prefs may hold a whole-chart type on a series; fall back to the base type.
    const resolvedType = COMPOSED_TYPES.includes(rawType) ? rawType : baseType;
    return {
      name,
      type: resolvedType,
      color: isUplift ? (customColors[name] || "#10b981") : (customColors[name] || palette[i] || "#64748b"),
      hidden: hidden.includes(name),
      showLabel: seriesLabels[name] !== undefined ? seriesLabels[name] : labelConfig.visible,
      dash: seriesDashes[name] || seriesDash[name],
    };
  }), [seriesNames, seriesTypes, chartType, defaultType, customColors, hidden, seriesLabels, labelConfig.visible, seriesDashes, seriesDash]);

  const visibleSeries = useMemo(() => seriesConfig.filter(s => !s.hidden), [seriesConfig]);

  // Chart-wide type comes from the chart preference; line/bar/area mean "standard" (per-series).
  const derivedGlobalType: ChartType = (chartType || defaultType) as ChartType;
  const globalSel: ChartType | "standard" = COMPOSED_TYPES.includes(derivedGlobalType) ? "standard" : derivedGlobalType;
  const seriesStyled = SERIES_STYLED.includes(globalSel);
  const selectGlobal = (id: ChartType | "standard") =>
    setChartType(id === "standard" ? (COMPOSED_TYPES.includes(defaultType as ChartType) ? defaultType : "line") : id);

  // Unsuitable types are hidden unless "Show all" is on (then greyed with the reason); the selected one always shows.
  const visibleType = (id: string) => showAll || !reasons[id] || globalSel === id;
  const [typeQuery, setTypeQuery] = useState("");
  // Colourable elements beyond series: waterfall steps, heatmap poles, or one category per row.
  const elementKeys: [string, string][] = useMemo(() => {
    if (globalSel === "waterfall") return [["wf:increase", "Increase"], ["wf:decrease", "Decrease"], ["wf:total", "Start / total"]];
    if (globalSel === "heatmap") return [["hm:pos", "Positive"], ["hm:neg", "Negative"]];
    if (CATEGORY_TYPES.has(globalSel) && visibleSeries.length === 1 && fitInput)
      return [...new Set(fitInput.rows.map(r => String(r[fitInput.xKey] ?? "")))].filter(Boolean).slice(0, 16).map(n => [`cat:${n}`, n] as [string, string]);
    return [];
  }, [globalSel, visibleSeries.length, fitInput]);
  const typeButton = (t: { id: ChartType | "standard"; label: string }) => {
    const reason = reasons[t.id];
    const sel = globalSel === t.id;
    const best = bestFit.has(t.id) || (t.id === "standard" && (bestFit.has("line") || bestFit.has("area")));
    return (
      <button key={t.id} onClick={() => selectGlobal(t.id)} title={reason ? `Not ideal for this data: ${reason}` : best ? "Best fit for this data" : undefined} style={{ padding: "3px 4px", fontSize: 9, background: sel ? "var(--accent)" : "var(--bg-hover)", color: sel ? "#fff" : "var(--text-secondary)", border: `1px solid ${best && !sel ? "var(--accent)" : "var(--bg-card-border)"}`, borderRadius: 3, cursor: "pointer", textAlign: "center", opacity: reason && !sel ? 0.4 : 1 }}>
        {best && "\u2605 "}{t.label}
      </button>
    );
  };

  // Expose this chart's live data to the Chart Suggestions pane.
  const applyRef = useRef(selectGlobal); applyRef.current = selectGlobal;
  useEffect(() => {
    if (!suggest || !fitInput) return;
    suggest.register({ chartId, title, type: globalSel, data: fitInput, apply: t => applyRef.current(t as ChartType) });
  }, [suggest, fitInput, chartId, title, globalSel]);
  useEffect(() => () => suggest?.unregister(chartId), [suggest, chartId]);

  const content = (
    <ChartTitleContext.Provider value={title}>
    <ElementColorContext.Provider value={customColors}>
    <ChartDataContext.Provider value={reportData}>
    <div style={{ position: "relative" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>{title}</h3>
          {subtitle && !rep && <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>{subtitle}</p>}
          {rep && <button onClick={rep.restore} title={`Restore "${pageTitle}"`} style={{ marginTop: 2, padding: 0, background: "none", border: "none", cursor: "pointer", fontSize: 10.5, color: "var(--accent)" }}>{"\u21BA"} Restore original</button>}
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          {!maximized && !embedded && (
            <span onPointerDown={startDrag} title="Drag to move this chart onto another chart's place" className="chart-drag-handle" style={{ width: 20, height: 28, display: "flex", alignItems: "center", justifyContent: "center", cursor: dragging ? "grabbing" : "grab", color: "var(--text-muted)", touchAction: "none" }}>
              <GripVertical size={14} />
            </span>
          )}
          {suggest && fitInput && !chartId.startsWith("pinned-") && (
            <button onClick={() => suggest.open(chartId)} title="Chart suggestions for this data" style={{ background: "var(--bg-hover)", border: "1px solid var(--bg-card-border)", borderRadius: 6, width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "var(--accent)" }}>
              <Sparkles size={14} />
            </button>
          )}
          {/* Settings (per-series type + color + line style) */}
          <div style={{ position: "relative" }} ref={settingsRef}>
            <button onClick={() => { setShowSettings(!showSettings); setShowLabelPanel(false); }} title="Chart settings — change series type, color, line style" style={{ background: showSettings ? "var(--accent)" : "var(--bg-hover)", border: "1px solid var(--bg-card-border)", borderRadius: 6, padding: "4px 10px", height: 28, display: "flex", alignItems: "center", gap: 4, cursor: "pointer", color: showSettings ? "#fff" : "var(--text-secondary)", fontSize: 10, fontWeight: 500 }}>
              <Settings2 size={13} />
              <span>Config</span>
            </button>
            {showSettings && (
              <div style={{ position: "absolute", top: "100%", right: 0, zIndex: 30, background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 12, marginTop: 4, width: 300, maxHeight: 440, overflowY: "auto", boxShadow: "0 4px 16px rgba(0,0,0,0.25)" }}>
                {/* Chart type — applies to the whole chart */}
                <div style={{ marginBottom: 12, paddingBottom: 10, borderBottom: "2px solid var(--bg-card-border)" }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-primary)", marginBottom: 6 }}>Chart type</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 2 }}>
                    {typeButton(STANDARD_TYPE)}
                  </div>
                  <input value={typeQuery} onChange={e => setTypeQuery(e.target.value)} placeholder={`Search ${CHART_CATALOGUE.reduce((a, f) => a + f.types.length, 1)} chart types\u2026`} style={{ width: "100%", marginTop: 6, padding: "4px 6px", fontSize: 10, background: "var(--bg-primary)", color: "var(--text-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4 }} />
                  {CHART_CATALOGUE.map(f => ({ ...f, types: f.types.filter(x => visibleType(x.id) && (!typeQuery || x.label.toLowerCase().includes(typeQuery.toLowerCase()))) })).filter(f => f.types.length).map(f => (
                    <div key={f.family} style={{ marginTop: 8 }}>
                      <div style={{ fontSize: 9, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 3 }}>{f.family}</div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 2 }}>
                        {f.types.map(typeButton)}
                      </div>
                    </div>
                  ))}
                  {hiddenCount > 0 && (
                    <div style={{ marginTop: 8, display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 9, color: "var(--text-muted)" }}>
                      <span>{showAll ? `${hiddenCount} types greyed: not a good fit for this data` : `${hiddenCount} types hidden for this data`}</span>
                      <button onClick={toggleShowAll} style={{ padding: "2px 8px", fontSize: 9, background: "var(--bg-hover)", color: "var(--accent)", border: "1px solid var(--bg-card-border)", borderRadius: 3, cursor: "pointer" }}>{showAll ? "Hide unsuitable" : "Show all"}</button>
                    </div>
                  )}
                </div>
                {elementKeys.length > 0 && (
                  <div style={{ marginBottom: 12, paddingBottom: 10, borderBottom: "2px solid var(--bg-card-border)" }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-primary)", marginBottom: 8 }}>Element colours</div>
                    {elementKeys.map(([k, label]) => (
                      <div key={k} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 5 }}>
                        <span title={label} style={{ fontSize: 10, color: "var(--text-secondary)", width: 84, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
                        <div style={{ display: "flex", gap: 2, flexWrap: "wrap", flex: 1 }}>
                          {PRESET_SWATCHES.slice(0, 12).map(sw => (
                            <button key={sw} onClick={() => setColor(k, sw)} style={{ width: 13, height: 13, borderRadius: 3, background: sw, border: sw === customColors[k] ? "2px solid var(--text-primary)" : "1px solid var(--bg-card-border)", cursor: "pointer", padding: 0 }} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-primary)", marginBottom: 8 }}>Series style</div>
                {seriesConfig.some(s => s.hidden) && (
                  <div style={{ display: "flex", gap: 3, flexWrap: "wrap", marginBottom: 10 }}>
                    {seriesConfig.filter(s => s.hidden).map(s => (
                      <button key={s.name} onClick={() => toggleHidden(s.name)} title="Add this series back to the chart" style={{ padding: "2px 7px", fontSize: 9, background: "var(--bg-hover)", color: "var(--accent)", border: "1px dashed var(--accent)", borderRadius: 10, cursor: "pointer" }}>+ {s.name}</button>
                    ))}
                  </div>
                )}
                {visibleSeries.length === 0 && <div style={{ fontSize: 11, color: "var(--text-muted)" }}>No visible series. Click legend items to show.</div>}
                {visibleSeries.map((s) => {
                  const isUplift = s.name === "Agent Uplift";
                  return (
                    <div key={s.name} style={{ marginBottom: 12, paddingBottom: 10, borderBottom: "1px solid var(--bg-card-border)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 2, background: s.color }} />
                        <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)" }}>{s.name}</span>
                      </div>

                      {/* Series type — line / bar / area (only when the chart type composes series) */}
                      {!isUplift && seriesStyled && (
                        <div style={{ marginBottom: 6 }}>
                          <div style={{ fontSize: 9, color: "var(--text-muted)", marginBottom: 3, textTransform: "uppercase", letterSpacing: 0.5 }}>Type</div>
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 2 }}>
                            {SERIES_TYPES.map(t => (
                              <button key={t.id} onClick={() => { setSeriesType(s.name, t.id); }} style={{ padding: "3px 4px", fontSize: 9, background: s.type === t.id ? "var(--accent)" : "var(--bg-hover)", color: s.type === t.id ? "#fff" : "var(--text-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 3, cursor: "pointer", textAlign: "center" }}>
                                {t.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Line Style — solid / dashed / dotted */}
                      {!isUplift && seriesStyled && (s.type === "line" || s.type === "area") && (
                        <div style={{ marginBottom: 6 }}>
                          <div style={{ fontSize: 9, color: "var(--text-muted)", marginBottom: 3, textTransform: "uppercase", letterSpacing: 0.5 }}>Line Style</div>
                          <div style={{ display: "flex", gap: 3 }}>
                            {[{ id: "", label: "Solid", preview: "━━━" }, { id: "6 3", label: "Dashed", preview: "╌╌╌" }, { id: "2 4", label: "Dotted", preview: "┈┈┈" }].map(ls => (
                              <button key={ls.id} onClick={() => setSeriesDash(s.name, ls.id)} style={{ flex: 1, padding: "4px 6px", fontSize: 9, background: (seriesDashes[s.name] || "") === ls.id ? "var(--accent)" : "var(--bg-hover)", color: (seriesDashes[s.name] || "") === ls.id ? "#fff" : "var(--text-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 3, cursor: "pointer", textAlign: "center" }}>
                                <div style={{ fontSize: 11, letterSpacing: 1 }}>{ls.preview}</div>
                                <div style={{ fontSize: 8, marginTop: 1 }}>{ls.label}</div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Color */}
                      <div style={{ marginBottom: 6 }}>
                        <div style={{ fontSize: 9, color: "var(--text-muted)", marginBottom: 3, textTransform: "uppercase", letterSpacing: 0.5 }}>Color</div>
                        <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
                          {PRESET_SWATCHES.map(sw => (
                            <button key={sw} onClick={() => setColor(s.name, sw)} style={{ width: 16, height: 16, borderRadius: 3, background: sw, border: sw === s.color ? "2px solid var(--text-primary)" : "1px solid var(--bg-card-border)", cursor: "pointer" }} />
                          ))}
                        </div>
                      </div>

                      {/* Per-series label on/off */}
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <span style={{ fontSize: 9, color: "var(--text-muted)", textTransform: "uppercase" }}>Labels</span>
                        <button onClick={() => setSeriesLabel(s.name, !s.showLabel)} style={{ padding: "2px 8px", fontSize: 9, background: s.showLabel ? "var(--accent)" : "var(--bg-hover)", color: s.showLabel ? "#fff" : "var(--text-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 3, cursor: "pointer" }}>
                          {s.showLabel ? "On" : "Off"}
                        </button>
                      </div>
                    </div>
                  );
                })}
                <button onClick={() => { resetPrefs(); }} style={{ marginTop: 8, width: "100%", padding: "6px 0", fontSize: 10, fontWeight: 600, background: "var(--bg-hover)", color: "var(--text-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, cursor: "pointer" }}>
                  Reset to defaults
                </button>
              </div>
            )}
          </div>

          {/* Label settings (IBP-style "Aa" button) */}
          <div style={{ position: "relative" }} ref={labelRef}>
            <button onClick={() => { setShowLabelPanel(!showLabelPanel); setShowSettings(false); }} title="Data label settings" style={{ background: labelConfig.visible ? "rgba(41,181,232,0.15)" : "var(--bg-hover)", border: "1px solid var(--bg-card-border)", borderRadius: 6, width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: labelConfig.visible ? "var(--accent)" : "var(--text-secondary)", fontSize: 11, fontWeight: 700 }}>
              Aa
            </button>
            {showLabelPanel && (
              <div style={{ position: "absolute", top: "100%", right: 0, zIndex: 30, background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 12, marginTop: 4, width: 240, boxShadow: "0 4px 16px rgba(0,0,0,0.25)" }}>
                {/* Toggle */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                  <span style={{ fontSize: 12, fontWeight: 500, color: "var(--text-primary)" }}>Show data labels</span>
                  <button onClick={() => { const next = !labelConfig.visible; setLabelConfig({ ...labelConfig, visible: next }); seriesNames.forEach(name => setSeriesLabel(name, next)); }} style={{ width: 36, height: 20, borderRadius: 10, background: labelConfig.visible ? "#29B5E8" : "#64748b", border: "none", cursor: "pointer", position: "relative" }}>
                    <span style={{ position: "absolute", top: 3, left: labelConfig.visible ? 19 : 3, width: 14, height: 14, borderRadius: "50%", background: "#fff", transition: "left 0.15s" }} />
                  </button>
                </div>

                {labelConfig.visible && (
                  <>
                    {/* Format */}
                    <div style={{ marginBottom: 10 }}>
                      <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 3 }}>Format</div>
                      <select value={labelConfig.format} onChange={(e) => setLabelConfig({ ...labelConfig, format: e.target.value as LabelFormat })} style={{ width: "100%", padding: "4px 6px", fontSize: 10, background: "var(--bg-primary)", color: "var(--text-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4 }}>
                        {LABEL_FORMAT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label} — {o.example}</option>)}
                      </select>
                    </div>

                    {/* Font size */}
                    <div style={{ marginBottom: 10 }}>
                      <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 3 }}>Font size: {labelConfig.fontSize}px</div>
                      <input type="range" min={8} max={16} value={labelConfig.fontSize} onChange={(e) => setLabelConfig({ ...labelConfig, fontSize: Number(e.target.value) })} style={{ width: "100%", accentColor: "var(--accent)" }} />
                    </div>

                    {/* Bold */}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                      <span style={{ fontSize: 10, color: "var(--text-muted)" }}>Bold</span>
                      <button onClick={() => setLabelConfig({ ...labelConfig, fontWeight: labelConfig.fontWeight === "bold" ? "normal" : "bold" })} style={{ width: 36, height: 20, borderRadius: 10, background: labelConfig.fontWeight === "bold" ? "#29B5E8" : "#64748b", border: "none", cursor: "pointer", position: "relative" }}>
                        <span style={{ position: "absolute", top: 3, left: labelConfig.fontWeight === "bold" ? 19 : 3, width: 14, height: 14, borderRadius: "50%", background: "#fff", transition: "left 0.15s" }} />
                      </button>
                    </div>

                    {/* Color */}
                    <div>
                      <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 3 }}>Color</div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <button onClick={() => setLabelConfig({ ...labelConfig, color: "auto" })} style={{ padding: "2px 8px", fontSize: 10, border: `1px solid ${labelConfig.color === "auto" ? "var(--accent)" : "var(--bg-card-border)"}`, borderRadius: 4, background: labelConfig.color === "auto" ? "rgba(41,181,232,0.1)" : "transparent", color: "var(--text-secondary)", cursor: "pointer" }}>Auto</button>
                        <input type="color" value={labelConfig.color === "auto" ? "#374151" : labelConfig.color} onChange={(e) => setLabelConfig({ ...labelConfig, color: e.target.value })} style={{ width: 22, height: 22, border: "1px solid var(--bg-card-border)", borderRadius: 4, cursor: "pointer", padding: 0 }} />
                        {labelConfig.color !== "auto" && <span style={{ fontSize: 9, color: "var(--text-muted)" }}>{labelConfig.color}</span>}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {!maximized && !embedded && (
            <button onClick={del} title="Delete this chart from the page" className="chart-bin" style={{ background: "var(--bg-hover)", border: "1px solid var(--bg-card-border)", borderRadius: 6, width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "var(--text-secondary)" }}>
              <Trash2 size={13} />
            </button>
          )}
          {/* Data · Source · SQL */}
          <LineageButton title={title} data={fitInput?.rows ?? []} lineage={lineage} />
          {/* Maximize */}
          <button onClick={() => setMaximized(!maximized)} title={maximized ? "Minimize" : "Maximize"} style={{ background: "var(--bg-hover)", border: "1px solid var(--bg-card-border)", borderRadius: 6, width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "var(--text-secondary)" }}>
            {maximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </div>

      {/* Chart */}
      <div>{children(seriesConfig, labelConfig.visible, effectiveHeight, derivedGlobalType, labelConfig)}</div>

      {/* Legend — click to show/hide only */}
      {seriesNames.length > 0 && (
        <div style={{ marginTop: 10, paddingTop: 8, borderTop: "1px solid var(--bg-card-border)" }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {seriesConfig.map((s) => (
              <button key={s.name} onClick={() => toggleHidden(s.name)} style={{ display: "flex", alignItems: "center", gap: 5, background: "transparent", border: "1px solid transparent", borderRadius: 6, padding: "3px 8px", cursor: "pointer", opacity: s.hidden ? 0.35 : 1 }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: s.color }} />
                <span style={{ fontSize: 11, color: s.hidden ? "var(--text-muted)" : "var(--text-secondary)", textDecoration: s.hidden ? "line-through" : "none" }}>{s.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Resize handles: edges and corners */}
      {!maximized && (embedded ? ["s"] : ["n", "s", "e", "w", "ne", "nw", "se", "sw"]).map(d => (
        <div key={d} onPointerDown={startResize(d)} className={`chart-rz chart-rz-${d}${resizing ? " on" : ""}`} />
      ))}
    </div>
    </ChartDataContext.Provider>
    </ElementColorContext.Provider>
    </ChartTitleContext.Provider>
  );

  if (maximized) {
    return (
      <div style={{ position: "fixed", inset: 0, zIndex: 50, background: "var(--bg-primary)", padding: "2rem", display: "flex", flexDirection: "column" }}>
        <div style={{ position: "absolute", top: 16, right: 16 }}>
          <button onClick={() => setMaximized(false)} style={{ background: "var(--bg-hover)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 8, cursor: "pointer", color: "var(--text-primary)" }}>
            <X size={18} />
          </button>
        </div>
        <div style={{ flex: 1 }}>{content}</div>
      </div>
    );
  }

  return (
    <div ref={cardRef} className={embedded ? "chart-card chart-card-embedded" : `card chart-card${dragging ? " chart-dragging" : ""}`} data-chart-id={embedded ? undefined : chartId}
      style={{ position: "relative", paddingBottom: 12 }}>{content}</div>
  );
}
