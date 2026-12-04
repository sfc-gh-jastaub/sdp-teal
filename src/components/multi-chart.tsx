"use client";
import { Fragment, useContext, useEffect, useMemo } from "react";
import { SeriesConfig, ChartType, isEChartsType, isGalleryType, demoBase, ChartDataContext, ChartTitleContext, ElementColorContext } from "@/components/chart-picker";
import { CHARTS } from "@/lib/chart-registry";
import { adaptCard } from "@/lib/chart-adapt";
import { EChart, useChartTheme, resolveColor } from "@/components/charts/echart";
import { seriesOption, SeriesType } from "@/lib/chart-series-option";
import { LabelConfig, LabelFormat } from "@/lib/use-chart-preferences";
import { CURRENCY_CODE } from "@/lib/planning-constants";
import { WaterfallChart, WaterfallStep } from "@/components/waterfall-chart";
import { getYAxisWidth, paretoFrontier } from "@/lib/chart-utils";
import {
  ComposedChart, Line, Bar, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, LabelList, PieChart, Pie, Cell,
  ScatterChart, Scatter, RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  BarChart, Treemap, Sankey, FunnelChart, Funnel,
  RadialBarChart, RadialBar, ZAxis, ReferenceLine
} from "recharts";
import { niceScale } from "@/lib/nice-scale";
import { fitChartType } from "@/lib/chart-fit";
import { LineageButton } from "@/components/lineage/lineage-panel";

/** Series whose peak is <1/8 of the largest peak go to a right axis so they are not flattened (e.g. 73K HC vs 500 TBH). */
function secondaryAxisSeries(rows: Record<string, any>[], names: string[]): Set<string> {
  const peak = (n: string) => rows.reduce((m, r) => { const v = Math.abs(Number(r[n])); return Number.isFinite(v) ? Math.max(m, v) : m; }, 0);
  const peaks = names.map(n => [n, peak(n)] as const);
  const top = Math.max(0, ...peaks.map(p => p[1]));
  const small = peaks.filter(([, v]) => v > 0 && v < top / 8).map(([n]) => n);
  // Only for small charts (≤3 series): with many lines a hidden second scale misleads more than it helps.
  return names.length <= 3 && small.length && small.length < names.length ? new Set(small) : new Set();
}

const vals = (rows: Record<string, any>[], names: string[]) => rows.flatMap(r => names.map(n => Number(r[n])).filter(Number.isFinite));
/** Rounded scale over per-row stack totals (positives and negatives stack separately). */
function stackScale(rows: Record<string, any>[], names: string[]) {
  const tot = rows.flatMap(r => { let pos = 0, neg = 0; names.forEach(n => { const v = Number(r[n]); if (Number.isFinite(v)) v >= 0 ? pos += v : neg += v; }); return [pos, neg]; });
  return niceScale(tot, true);
}


/** Horizontal (y) or vertical (x) target / threshold line. */
export interface ReferenceLineSpec {
  y?: number;
  x?: string | number;
  label?: string;
  color?: string;
  dash?: string;
}

/** Shaded uncertainty band between two numeric columns (e.g. P10–P90). */
export interface FanBandSpec {
  low: string;
  high: string;
  name?: string;
  color?: string;
  opacity?: number;
}

/** Options for the "frontier" chart type (x = series[0], y = series[1]). */
export interface FrontierSpec {
  /** Boolean row field: point meets the goal (coloured), else muted. */
  meetsKey?: string;
  /** Boolean row field: the chosen / optimised point (star marker). */
  selectedKey?: string;
  minimizeX?: boolean;
  maximizeY?: boolean;
  showFrontier?: boolean;
}

interface Props {
  data: Record<string, any>[];
  series: SeriesConfig[];
  globalType: ChartType;
  height: number;
  xKey: string;
  labelConfig?: LabelConfig;
  yTickFormatter?: (value: number) => string;
  tooltipFormatter?: (value: number) => string;
  /** Target / threshold lines. Rendered on default, fan, combo, bar-family and frontier charts. */
  referenceLines?: ReferenceLineSpec[];
  /** Explicit fan bands. If omitted, "fan" pairs series named "<X> P10" / "<X> P90" (or "P10"/"P90"). */
  bands?: FanBandSpec[];
  frontier?: FrontierSpec;
  /** "composition": parts that add up to the last row (BU → Group) — no base bar, no start→end delta badge. */
  waterfallMode?: "auto" | "composition";
  /** Size the Y-axis to the widest tick label instead of a fixed width. */
  autoYAxisWidth?: boolean;
}

const TOOLTIP_STYLE = { background: "rgba(255,255,255,0.94)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", border: "1px solid var(--bg-card-border)", borderRadius: 8, boxShadow: "var(--shadow-md)", color: "#1e293b", fontSize: 12 } as const;
const AXIS_TICK = { fill: "var(--text-muted)", fontSize: 11 };
const PALETTE = ["#29B5E8", "#11567F", "#FF9F36", "#2EAD6B", "#7D44CF", "#E8544E", "#71D3DC", "#D45B90", "#8A999E", "#FFC94D"];

function renderReferenceLines(lines: ReferenceLineSpec[] | undefined) {
  return (lines || []).map((r, i) => (
    <ReferenceLine key={`ref-${i}`} y={r.y} x={r.x} stroke={r.color || "var(--warning)"} strokeDasharray={r.dash ?? "4 4"} strokeWidth={1.5} ifOverflow="extendDomain"
      label={r.label ? { value: r.label, position: r.y !== undefined ? "insideTopRight" : "insideTopLeft", fill: r.color || "var(--warning)", fontSize: 11, fontWeight: 600 } : undefined} />
  ));
}

/** Pair "<X> P10" with "<X> P90" series into fan bands. */
function deriveBands(series: SeriesConfig[]): FanBandSpec[] {
  const out: FanBandSpec[] = [];
  for (const s of series) {
    const m = s.name.match(/^(.*?)\s*P10$/i);
    if (!m) continue;
    const prefix = m[1];
    const hi = series.find(o => new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*P90$`, "i").test(o.name));
    if (hi) out.push({ low: s.name, high: hi.name, name: `${prefix ? prefix + " " : ""}P10–P90`.trim(), color: s.color });
  }
  return out;
}

function formatLabel(value: any, format: LabelFormat): string {
  const v = Number(value);
  if (isNaN(v)) return String(value);
  switch (format) {
    case "raw": return v.toString();
    case "integer": return Math.round(v).toLocaleString();
    case "decimal1": return v.toFixed(1);
    case "decimal2": return v.toFixed(2);
    case "kilo": return v >= 1000 ? `${(v / 1000).toFixed(1)}K` : v.toFixed(0);
    case "million": return v >= 1000000 ? `${(v / 1000000).toFixed(1)}M` : v >= 1000 ? `${(v / 1000).toFixed(1)}K` : v.toFixed(0);
    case "meur": return `${Math.round(v).toLocaleString()} M${CURRENCY_CODE}`;
    case "keur": return `${Math.round(v).toLocaleString()} K${CURRENCY_CODE}`;
    case "percent1": return `${v.toFixed(1)}%`;
    case "percent2": return `${v.toFixed(2)}%`;
    case "bps": return `${v >= 0 ? "+" : ""}${Math.round(v)}bps`;
    case "delta_abs": return `${v >= 0 ? "+" : ""}${Math.round(v).toLocaleString()}`;
    case "delta_pct": return `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;
    case "auto":
    default:
      if (Math.abs(v) >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
      if (Math.abs(v) >= 1000) return `${(v / 1000).toFixed(1)}K`;
      return Number.isInteger(v) ? v.toLocaleString() : v.toFixed(1);
  }
}

function hexToRgba(hex: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return `rgba(41,181,232,${alpha})`;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

const Empty = ({ height, msg }: { height: number; msg: string }) => (
  <div style={{ height, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)", fontSize: 12 }}>{msg}</div>
);

// Per-series types the composed renderer draws natively; anything else is a whole-chart type.
const COMPOSABLE = new Set(["line", "bar", "area", "fan"]);

/** Outside a ChartCard (which has its own header button) the chart carries a hover lineage icon. */
export function MultiChart(props: Props & { lineage?: string | string[]; lineageTitle?: string }) {
  const inCard = useContext(ChartDataContext) != null;
  const cardTitle = useContext(ChartTitleContext);
  if (inCard) return <MultiChartFitted {...props} />;
  const title = props.lineageTitle || cardTitle || props.series.filter(s => !s.hidden).map(s => s.name).join(" · ") || "Chart";
  return (
    <div style={{ position: "relative" }}>
      <span className="lineage-corner" style={{ position: "absolute", top: 2, right: 2, zIndex: 3 }}>
        <LineageButton size={22} title={title} data={props.data || []} lineage={props.lineage} />
      </span>
      <MultiChartFitted {...props} />
    </div>
  );
}

function MultiChartFitted(props: Props) {
  const { data, series, globalType, height } = props;
  const visibleNames = series.filter(s => !s.hidden).map(s => s.name);
  const promoted = series.find(s => !s.hidden && s.type && !COMPOSABLE.has(s.type as string))?.type as string | undefined;
  const fit = useMemo(() => fitChartType(String(promoted || globalType), { rows: data || [], seriesNames: visibleNames }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [promoted, globalType, data, visibleNames.join("|")]);
  const report = useContext(ChartDataContext);
  useEffect(() => { report?.({ rows: data || [], seriesNames: visibleNames, xKey: props.xKey, fmt: props.yTickFormatter }); });
  if (!fit.reason) return <MultiChartInner {...props} />;
  const fitted = series.map(s => (s.type && !COMPOSABLE.has(s.type as string) ? { ...s, type: undefined as any } : s));
  return (
    <div>
      <MultiChartInner {...props} series={fitted} globalType={fit.type as Props["globalType"]} height={Math.max(120, height - 20)} />
      <div style={{ height: 20, fontSize: 10.5, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 4 }}>&#9432; {fit.reason}</div>
    </div>
  );
}

function MultiChartInner({ data, series, globalType: requestedType, height, xKey, labelConfig, yTickFormatter, tooltipFormatter, referenceLines, bands, frontier, autoYAxisWidth, waterfallMode = "auto" }: Props) {
  const visibleRaw = series.filter(s => !s.hidden);
  // A whole-chart type picked on any single series (Config panel) applies to the chart.
  const promoted = visibleRaw.find(s => s.type && !COMPOSABLE.has(s.type as string))?.type as string | undefined;
  const globalType = (promoted || requestedType) as typeof requestedType;
  // Series-level "fan": draw the series as a line with its own synthetic P10–P90 band.
  const fanSeries = visibleRaw.filter(s => (s.type as string) === "fan");
  const visible = visibleRaw.map(s => (s.type as string) === "fan" ? { ...s, type: "line" as typeof s.type } : s);
  const key = globalType + ":" + visible.map(s => s.name + s.type + s.color).join(",");
  const elem = useContext(ElementColorContext);
  const catColor = (name: string, i: number) => elem[`cat:${name}`] || PALETTE[i % PALETTE.length];
  // ECharts palette: series colours when several series, otherwise one (configurable) colour per row.
  const echartsPalette = visible.length > 1 ? [...visible.map(s => s.color), ...PALETTE] : (data || []).map((r, i) => elem[`cat:${String(r[xKey] ?? "")}`] || (i === 0 ? visible[0]?.color : undefined) || PALETTE[i % PALETTE.length]);

  const fmt = labelConfig?.format || "auto";
  const labelFontSize = labelConfig?.fontSize || 10;
  const labelFontWeight = labelConfig?.fontWeight || "normal";
  const labelColor = labelConfig?.color === "auto" ? undefined : labelConfig?.color;
  const formatter = yTickFormatter ? (v: any) => yTickFormatter(Number(v)) : (v: any) => formatLabel(v, fmt);
  const fv = (v: number) => (tooltipFormatter ? tooltipFormatter(v) : formatter(v));
  const tickFmt = yTickFormatter || ((v: number) => formatLabel(v, fmt));

  if (visible.length === 0) return <Empty height={height} msg="No visible series" />;
  if (!data || data.length === 0) return <Empty height={height} msg="No data for the current selection" />;

  // Chart Gallery types without a Recharts implementation render through ECharts (same builder as the gallery)
  if (isGalleryType(globalType as string)) {
    return <GalleryFromCard id={globalType as string} height={height} xKey={xKey} rows={data} names={visible.map(s => s.name)} palette={echartsPalette} labels={labelConfig?.visible ? { formatter, fontSize: labelFontSize, fontWeight: labelFontWeight, color: labelColor } : undefined} />;
  }
  if (isEChartsType(globalType as string)) {
    return <EChartsSeries type={globalType as SeriesType} height={height} palette={echartsPalette} labels={labelConfig?.visible ? { formatter, fontSize: labelFontSize, fontWeight: labelFontWeight, color: labelColor } : undefined}
      x={data.map((r, i) => String(r[xKey] ?? `#${i + 1}`))}
      series={visible.map(s => ({ name: s.name, color: s.color, values: data.map(r => { const v = Number(r[s.name]); return Number.isFinite(v) ? v : null; }) }))} />;
  }

  const tip = <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v: any) => (Array.isArray(v) ? v.map(x => fv(Number(x))).join(" – ") : fv(Number(v)))} />;
  const yWidthFor = (rows: Record<string, any>[], keys: string[]) => (autoYAxisWidth ? getYAxisWidth(rows, keys, tickFmt) : Math.max(56, getYAxisWidth(rows, keys, tickFmt)));
  const gid = (n: string) => `mc-${globalType}-${n.replace(/[^a-z0-9]/gi, "")}`;
  const gradDefs = (
    <defs>
      {visible.map(s => (
        <linearGradient key={s.name} id={gid(s.name)} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={s.color} stopOpacity={0.42} />
          <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
        </linearGradient>
      ))}
    </defs>
  );

  // Categorical view for part-to-whole charts: several series → one item per series total;
  // a single series → one item per row (per BU / cost centre / month).
  const cats = (): { name: string; value: number; color: string }[] => {
    const raw = visible.length > 1
      ? visible.map(s => ({ name: s.name, value: data.reduce((a, r) => a + (Number(r[s.name]) || 0), 0), color: s.color }))
      : data.map((r, i) => ({ name: String(r[xKey] ?? `#${i + 1}`), value: Number(r[visible[0].name]) || 0, color: catColor(String(r[xKey] ?? `#${i + 1}`), i) }));
    return raw.filter(d => Number.isFinite(d.value) && d.value !== 0).map(d => ({ ...d, value: Math.abs(d.value) }));
  };

  // ── Whole-chart modes ─────────────────────────────────────────────
  if (globalType === "pie") {
    const pieData = cats();
    if (!pieData.length) return <Empty height={height} msg="Nothing to split" />;
    const total = pieData.reduce((a, d) => a + d.value, 0) || 1;
    return (
      <div key={key} style={{ width: "100%", height, display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ flex: 1, height: "100%", position: "relative" }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius="86%" innerRadius="60%" paddingAngle={2} cornerRadius={4} stroke="var(--bg-card)" strokeWidth={2}>
                {pieData.map((d, i) => <Cell key={i} fill={d.color} />)}
              </Pie>
              {tip}
            </PieChart>
          </ResponsiveContainer>
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", maxWidth: "60%", textAlign: "center", lineHeight: 1.2 }}>{fv(total)}</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Total</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, width: "45%", maxWidth: 240, maxHeight: height, overflowY: "auto" }}>
          {pieData.map(d => (
            <div key={d.name} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
              <span style={{ width: 10, height: 10, borderRadius: 5, background: d.color, flexShrink: 0 }} />
              <span style={{ color: "var(--text-secondary)", flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d.name}</span>
              <b style={{ color: "var(--text-primary)" }}>{Math.round((d.value / total) * 100)}%</b>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (globalType === "scatter" || globalType === "bubble") {
    // x = series 1, y = series 2, size = series 3 (bubble). With one series, x = period order.
    const single = visible.length < 2;
    const xs = visible[0], ys = single ? visible[0] : visible[1], zs = visible[2] || ys;
    const pts = data.map((row, i) => ({ x: single ? i + 1 : Number(row[xs.name]) || 0, y: Number(row[ys.name]) || 0, z: Math.abs(Number(row[zs.name])) || 1, name: String(row[xKey] ?? "") }));
    const Tip = ({ active, payload }: any) => {
      if (!active || !payload?.length) return null;
      const p = payload[0].payload;
      return (
        <div style={{ ...TOOLTIP_STYLE, padding: "8px 10px" }}>
          <div style={{ fontWeight: 600 }}>{p.name}</div>
          {!single && <div>{xs.name}: {fv(p.x)}</div>}
          <div>{ys.name}: {fv(p.y)}</div>
          {globalType === "bubble" && visible[2] && <div>{zs.name}: {fv(p.z)}</div>}
        </div>
      );
    };
    return (
      <div key={key} style={{ width: "100%", height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 16, right: 24, left: 8, bottom: single ? 4 : 18 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-card-border)" strokeOpacity={0.4} />
            <XAxis type="number" dataKey="x" name={single ? "Period" : xs.name} tick={AXIS_TICK} domain={single ? [0.5, data.length + 0.5] : ["auto", "auto"]} allowDecimals={false}
              tickFormatter={single ? (v: number) => String(data[v - 1]?.[xKey] ?? "") : tickFmt}
              label={single ? undefined : { value: xs.name, position: "insideBottom", offset: -10, fill: "var(--text-muted)", fontSize: 11 }} />
            <YAxis type="number" dataKey="y" name={ys.name} tick={AXIS_TICK} domain={["auto", "auto"]} tickFormatter={tickFmt} width={yWidthFor(pts, ["y"])} />
            <ZAxis dataKey="z" range={globalType === "bubble" ? [80, 1100] : [80, 80]} />
            <Tooltip content={<Tip />} cursor={{ strokeDasharray: "3 3" }} />
            {renderReferenceLines(referenceLines)}
            <Scatter data={pts} fill={xs.color} stroke="var(--bg-card)" strokeWidth={1.5}>
              {pts.map((_, i) => <Cell key={i} fill={globalType === "bubble" ? catColor(String(pts[i]?.name ?? ""), i) : xs.color} fillOpacity={globalType === "bubble" ? 0.72 : 0.9} />)}
              {(xs.showLabel || labelConfig?.visible || globalType === "bubble") && pts.length <= 16 && <LabelList dataKey="name" position="top" fontSize={11} fill="var(--text-secondary)" />}
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (globalType === "radar") {
    return (
      <div key={key} style={{ width: "100%", height }}>
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart cx="50%" cy="52%" outerRadius="70%" data={data}>
            <PolarGrid stroke="var(--bg-card-border)" />
            <PolarAngleAxis dataKey={xKey} tick={{ fill: "var(--text-secondary)", fontSize: 11 }} />
            <PolarRadiusAxis tick={{ fill: "var(--text-muted)", fontSize: 10 }} tickFormatter={tickFmt} axisLine={false} />
            {visible.map(s => <Radar key={s.name} name={s.name} dataKey={s.name} stroke={s.color} strokeWidth={2} fill={s.color} fillOpacity={0.16} dot={{ r: 3, fill: s.color }} />)}
            {tip}
          </RadarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (globalType === "frontier") {
    const xs = visible[0], ys = visible[1] || visible[0];
    const pts = data.map(row => ({
      x: Number(row[xs.name]) || 0,
      y: Number(row[ys.name]) || 0,
      name: String(row[xKey] ?? ""),
      meets: frontier?.meetsKey ? Boolean(row[frontier.meetsKey]) : true,
      selected: frontier?.selectedKey ? Boolean(row[frontier.selectedKey]) : false,
    }));
    const front = frontier?.showFrontier === false ? [] : paretoFrontier(pts, { minimizeX: frontier?.minimizeX, maximizeY: frontier?.maximizeY });
    const fx = (v: number) => (yTickFormatter ? yTickFormatter(v) : formatLabel(v, fmt));
    const FrontierTip = ({ active, payload }: any) => {
      if (!active || !payload?.length) return null;
      const p = payload[0].payload;
      return (
        <div style={{ ...TOOLTIP_STYLE, padding: "8px 10px" }}>
          {p.name && <div style={{ fontWeight: 600, marginBottom: 2 }}>{p.name}</div>}
          <div>{xs.name}: {fx(p.x)}</div>
          <div>{ys.name}: {fx(p.y)}</div>
          {frontier?.meetsKey && <div style={{ color: p.meets ? "var(--success)" : "var(--text-muted)" }}>{p.meets ? "Meets goal" : "Misses goal"}</div>}
        </div>
      );
    };
    return (
      <div key={key} style={{ width: "100%", height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 16, right: 16, left: 8, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-card-border)" strokeOpacity={0.4} />
            <XAxis type="number" dataKey="x" name={xs.name} domain={["auto", "auto"]} tick={AXIS_TICK} tickFormatter={fx} label={{ value: xs.name, position: "insideBottom", offset: -4, fill: "var(--text-muted)", fontSize: 11 }} />
            <YAxis type="number" dataKey="y" name={ys.name} domain={["auto", "auto"]} tick={AXIS_TICK} tickFormatter={fx} width={autoYAxisWidth ? getYAxisWidth(pts, "y", fx) : 60} />
            <Tooltip content={<FrontierTip />} cursor={{ strokeDasharray: "3 3" }} />
            {renderReferenceLines(referenceLines)}
            <Scatter name="Other" data={pts.filter(p => !p.meets && !p.selected)} fill="var(--chart-6)" fillOpacity={0.35} />
            <Scatter name="Meets goal" data={pts.filter(p => p.meets && !p.selected)} fill={xs.color} fillOpacity={0.75} />
            {front.length > 1 && <Scatter name="Frontier" data={front} line={{ stroke: ys.color, strokeWidth: 2 }} lineType="joint" shape={() => null as any} legendType="none" isAnimationActive={false} />}
            <Scatter name="Selected" data={pts.filter(p => p.selected)} fill="var(--accent)" shape="star" />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (globalType === "horizontal-bar") {
    const catW = Math.min(180, Math.max(70, ...data.map(r => String(r[xKey] ?? "").length * 7 + 8)));
    return (
      <div key={key} style={{ width: "100%", height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 56, left: 4, bottom: 0 }} barCategoryGap="22%">
            <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-card-border)" strokeOpacity={0.4} horizontal={false} />
            <XAxis type="number" tick={AXIS_TICK} tickFormatter={tickFmt} axisLine={false} tickLine={false} />
            <YAxis dataKey={xKey} type="category" tick={{ fill: "var(--text-secondary)", fontSize: 11 }} width={catW} axisLine={false} tickLine={false} interval={0} />
            {tip}
            {renderReferenceLines(referenceLines)}
            {visible.map(s => (
              <Bar key={s.name} dataKey={s.name} fill={s.color} radius={[0, 5, 5, 0]} maxBarSize={22} background={visible.length === 1 ? ({ fill: "var(--bg-hover)", radius: 5 } as any) : undefined}>
                {(s.showLabel || labelConfig?.visible || visible.length === 1) && <LabelList dataKey={s.name} position="right" fontSize={labelFontSize + 1} fontWeight={labelFontWeight} fill={labelColor || "var(--text-secondary)"} formatter={formatter} />}
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (globalType === "bullet") {
    // Per row: bar = series 1 (actual), marker = series 2 (target), track = common max.
    const act = visible[0], tgt = visible[1];
    const max = Math.max(1e-9, ...data.flatMap(r => visible.map(s => Math.abs(Number(r[s.name]) || 0)))) * 1.08;
    const rows = data.slice(0, 16);
    return (
      <div key={key} style={{ width: "100%", height, overflowY: "auto", display: "flex", flexDirection: "column", justifyContent: "center", gap: 10, padding: "4px 2px" }}>
        {rows.map((r, i) => {
          const a = Math.abs(Number(r[act.name]) || 0), t = tgt ? Math.abs(Number(r[tgt.name]) || 0) : 0;
          const ok = !tgt || a >= t;
          return (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(70px,140px) 1fr 96px", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{String(r[xKey] ?? "")}</span>
              <div style={{ position: "relative", height: 16, borderRadius: 8, background: "var(--bg-hover)" }}>
                <div style={{ position: "absolute", left: 0, top: 3, bottom: 3, width: `${(a / max) * 100}%`, borderRadius: 6, background: act.color }} />
                {tgt && <div title={`${tgt.name}: ${fv(t)}`} style={{ position: "absolute", left: `calc(${(t / max) * 100}% - 1.5px)`, top: -3, bottom: -3, width: 3, borderRadius: 2, background: "var(--text-primary)" }} />}
              </div>
              <span style={{ fontSize: 12, fontWeight: 600, textAlign: "right", color: ok ? "var(--text-primary)" : "var(--error)" }}>{fv(a)}</span>
            </div>
          );
        })}
        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Bar = {act.name}{tgt ? ` · marker = ${tgt.name} (red value = below target)` : ""}</div>
      </div>
    );
  }

  if (globalType === "stacked-bar") {
    return (
      <div key={key} style={{ width: "100%", height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 12, right: 8, left: 4, bottom: 0 }} barCategoryGap="18%">
            <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-card-border)" strokeOpacity={0.4} vertical={false} />
            <XAxis dataKey={xKey} tick={AXIS_TICK} axisLine={false} tickLine={false} />
            {(() => { const n = stackScale(data, visible.map(s => s.name)); return <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} domain={n ? [n.min, n.max] : undefined} ticks={n?.ticks} tickFormatter={tickFmt} width={yWidthFor(data, visible.map(s => s.name))} />; })()}
            {tip}
            {renderReferenceLines(referenceLines)}
            {visible.map((s, i) => (
              <Bar key={s.name} dataKey={s.name} fill={s.color} stackId="stack" stroke="var(--bg-card)" strokeWidth={1} maxBarSize={44} radius={i === visible.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}>
                {(s.showLabel || labelConfig?.visible) && <LabelList dataKey={s.name} position="inside" fontSize={labelFontSize} fontWeight={labelFontWeight} fill={labelColor || "#fff"} formatter={formatter} />}
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (globalType === "treemap") {
    const treemapData = cats().sort((a, b) => b.value - a.value);
    if (!treemapData.length) return <Empty height={height} msg="Nothing to split" />;
    const total = treemapData.reduce((a, d) => a + d.value, 0) || 1;
    return (
      <div key={key} style={{ width: "100%", height }}>
        <ResponsiveContainer width="100%" height="100%">
          {/* @ts-expect-error recharts Treemap typings omit function-form content, which recharts supports */}
          <Treemap data={treemapData} dataKey="value" nameKey="name" isAnimationActive={false} content={({ x, y, width, height: h, name, value, color, depth }: any) => depth === 0 ? <g /> : (
            <g>
              <rect x={x + 1} y={y + 1} width={Math.max(0, width - 2)} height={Math.max(0, h - 2)} fill={color} rx={6} />
              {width > 60 && h > 30 && <text x={x + 10} y={y + 20} fill="#fff" fontSize={12} fontWeight={700}>{String(name).slice(0, Math.max(3, Math.floor(width / 7.5)))}</text>}
              {width > 60 && h > 48 && <text x={x + 10} y={y + 37} fill="rgba(255,255,255,0.9)" fontSize={11}>{fv(value)} · {Math.round((value / total) * 100)}%</text>}
            </g>
          )}>
            {tip}
          </Treemap>
        </ResponsiveContainer>
      </div>
    );
  }

  if (globalType === "heatmap") {
    // Diverging intensity grid; scaled on |value| so negatives (variances) read red, positives green.
    const vals = data.flatMap(row => visible.map(s => Number(row[s.name]) || 0));
    const maxAbs = Math.max(...vals.map(Math.abs), 1e-9);
    const hasNeg = vals.some(v => v < 0);
    return (
      <div key={key} style={{ width: "100%", height, overflow: "auto" }}>
        <div style={{ display: "grid", gridTemplateColumns: `minmax(90px,max-content) repeat(${visible.length}, minmax(64px,1fr))`, gap: 3, fontSize: 11 }}>
          <div />
          {visible.map(s => <div key={`h-${s.name}`} title={s.name} style={{ padding: "4px 6px", color: "var(--text-muted)", fontWeight: 600, textAlign: "center", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</div>)}
          {data.map((row, ri) => (
            <Fragment key={`r-${ri}`}>
              <div style={{ padding: "6px 8px", color: "var(--text-secondary)", display: "flex", alignItems: "center", whiteSpace: "nowrap" }}>{String(row[xKey] ?? "")}</div>
              {visible.map(s => {
                const v = Number(row[s.name]) || 0;
                const t = Math.abs(v) / maxAbs;
                const base = hasNeg ? (v < 0 ? (elem["hm:neg"] || "#E8544E") : (elem["hm:pos"] || "#2EAD6B")) : (elem["hm:pos"] || s.color);
                return <div key={`${ri}-${s.name}`} title={`${row[xKey]} · ${s.name}: ${fv(v)}`} style={{ padding: "6px 4px", background: hexToRgba(base, 0.08 + t * 0.82), borderRadius: 4, textAlign: "center", color: t > 0.55 ? "#fff" : "var(--text-primary)", fontWeight: t > 0.6 ? 600 : 400 }}>{formatter(v)}</div>;
              })}
            </Fragment>
          ))}
        </div>
      </div>
    );
  }

  if (globalType === "sankey") {
    // Rows with source/target/value render as given. Otherwise derive a flow from the page's data:
    // ≤8 rows: row (BU / period) → series (component) → Total; more rows: series → Total.
    const explicit = data.every(r => r.source != null && r.target != null);
    const nodeMap = new Map<string, number>();
    const idx = (n: string) => { if (!nodeMap.has(n)) nodeMap.set(n, nodeMap.size); return nodeMap.get(n)!; };
    const agg = new Map<string, number>();
    const add = (a: string, b: string, v: number) => { if (!(v > 0) || a === b) return; const k = `${idx(a)}|${idx(b)}`; agg.set(k, (agg.get(k) || 0) + v); };
    if (explicit) {
      data.forEach(r => add(String(r.source), String(r.target), Math.abs(Number(r.value) || 0)));
    } else if (visible.length > 1) {
      if (data.length <= 8) data.forEach(r => visible.forEach(s => add(String(r[xKey]), s.name, Math.abs(Number(r[s.name]) || 0))));
      visible.forEach(s => add(s.name, "Total", data.reduce((a, r) => a + Math.abs(Number(r[s.name]) || 0), 0)));
    } else {
      data.forEach(r => add(String(r[xKey]), visible[0].name, Math.abs(Number(r[visible[0].name]) || 0)));
    }
    const nodes = Array.from(nodeMap.keys()).map((name, i) => ({ name, color: visible.find(s => s.name === name)?.color || (name === "Total" ? "#11567F" : PALETTE[i % PALETTE.length]) }));
    const links = Array.from(agg.entries()).map(([k, value]) => { const [source, target] = k.split("|").map(Number); return { source, target, value }; });
    if (!links.length) return <Empty height={height} msg="No positive flows to display" />;
    const SankeyLink = (p: any) => {
      const { sourceX, targetX, sourceY, targetY, sourceControlX, targetControlX, linkWidth, payload } = p;
      const c = payload?.source?.color || "#29B5E8";
      return <path d={`M${sourceX},${sourceY}C${sourceControlX},${sourceY} ${targetControlX},${targetY} ${targetX},${targetY}`} fill="none" stroke={c} strokeOpacity={0.3} strokeWidth={Math.max(1, linkWidth)} />;
    };
    const sinks = new Set(nodes.filter((_, i) => !links.some(l => l.source === i)).map(n => n.name));
    const SankeyNode = (p: any) => {
      const { x, y, width: w, height: h, payload } = p;
      const labelLeft = sinks.has(payload?.name);
      return (
        <g>
          <rect x={x} y={y} width={w} height={Math.max(2, h)} fill={payload?.color || "#29B5E8"} rx={3} />
          {h >= 8 && (
            <text x={labelLeft ? x - 6 : x + w + 6} y={y + h / 2} textAnchor={labelLeft ? "end" : "start"} dominantBaseline="middle" fontSize={11} fontWeight={600} fill="var(--text-primary)">
              {payload?.name} <tspan fontWeight={400} fill="var(--text-muted)">{fv(payload?.value || 0)}</tspan>
            </text>
          )}
        </g>
      );
    };
    return (
      <div key={key} style={{ width: "100%", height }}>
        <ResponsiveContainer width="100%" height="100%">
          <Sankey data={{ nodes, links }} nodePadding={14} nodeWidth={12} linkCurvature={0.5} iterations={48} margin={{ top: 8, right: 16, bottom: 8, left: 16 }}
            link={<SankeyLink />} node={<SankeyNode />}>
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v: any) => fv(Number(v))} />
          </Sankey>
        </ResponsiveContainer>
      </div>
    );
  }

  if (globalType === "funnel") {
    const funnelData = cats().sort((a, b) => b.value - a.value).map(d => ({ ...d, fill: d.color, label: `${d.name} · ${fv(d.value)}` }));
    if (!funnelData.length) return <Empty height={height} msg="Nothing to show" />;
    return (
      <div key={key} style={{ width: "100%", height }}>
        <ResponsiveContainer width="100%" height="100%">
          <FunnelChart margin={{ top: 4, right: 180, left: 8, bottom: 4 }}>
            {tip}
            <Funnel dataKey="value" data={funnelData} nameKey="name" isAnimationActive={false} lastShapeType="rectangle" stroke="var(--bg-card)" strokeWidth={2}>
              <LabelList position="right" fill="var(--text-secondary)" fontSize={12} dataKey="label" />
              {funnelData.map((d, i) => <Cell key={i} fill={d.fill} />)}
            </Funnel>
          </FunnelChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (globalType === "radial-bar") {
    // Progress-ring view: each item as % of the largest.
    const items = cats().sort((a, b) => b.value - a.value).slice(0, 8);
    if (!items.length) return <Empty height={height} msg="Nothing to show" />;
    const max = Math.max(...items.map(d => d.value), 1e-9);
    const rbData = items.map(d => ({ ...d, pct: (d.value / max) * 100, fill: d.color })).reverse();
    return (
      <div key={key} style={{ width: "100%", height, display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ flex: 1, height: "100%" }}>
          <ResponsiveContainer width="100%" height="100%">
            <RadialBarChart cx="50%" cy="50%" innerRadius="24%" outerRadius="98%" data={rbData} startAngle={90} endAngle={-270} barSize={11}>
              <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
              <RadialBar background={{ fill: "var(--bg-hover)" }} dataKey="pct" cornerRadius={6} />
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(_v: any, _n: any, p: any) => [fv(p.payload.value), p.payload.name]} />
            </RadialBarChart>
          </ResponsiveContainer>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 160 }}>
          {items.map(d => (
            <div key={d.name} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
              <span style={{ width: 10, height: 10, borderRadius: 5, background: d.color, flexShrink: 0 }} />
              <span style={{ color: "var(--text-secondary)", flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d.name}</span>
              <b style={{ color: "var(--text-primary)" }}>{fv(d.value)}</b>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Version overlays (Actuals / Forecast / Budget / AOP) are alternatives, never additive
  const noStack = visible.some(v => /actual|forecast|baseline|budget|aop|target/i.test(v.name));
  if (globalType === "stacked-area") {
    return (
      <div key={key} style={{ width: "100%", height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 12, right: 8, left: 4, bottom: 0 }}>
            {gradDefs}
            <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-card-border)" strokeOpacity={0.4} vertical={false} />
            <XAxis dataKey={xKey} tick={AXIS_TICK} axisLine={false} tickLine={false} />
            {(() => { const n = noStack ? niceScale(vals(data, visible.map(s => s.name)), true) : stackScale(data, visible.map(s => s.name)); return <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} domain={n ? [n.min, n.max] : undefined} ticks={n?.ticks} tickFormatter={tickFmt} width={yWidthFor(data, visible.map(s => s.name))} />; })()}
            {tip}
            {renderReferenceLines(referenceLines)}
            {visible.map(s => (
              <Area key={s.name} type="monotone" dataKey={s.name} stroke={s.color} strokeWidth={2} fill={`url(#${gid(s.name)})`} fillOpacity={1} stackId={noStack ? undefined : "stack"} connectNulls>
                {(s.showLabel || labelConfig?.visible) && <LabelList dataKey={s.name} position="top" fontSize={labelFontSize} fontWeight={labelFontWeight} fill={labelColor} formatter={formatter} />}
              </Area>
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (globalType === "waterfall") {
    // Bridge data (first + middle steps ≈ last) renders as-is; a level series (monthly totals)
    // renders as a period-over-period change bridge from the first to the last value.
    const col = visible[0].name;
    const v = data.map(r => Number(r[col]) || 0);
    const names = data.map((r, i) => String(r[xKey] ?? `Step ${i + 1}`));
    if (v.length < 2) return <Empty height={height} msg="A bridge needs at least two points" />;
    const mid = v.slice(1, -1).reduce((a, x) => a + x, 0);
    const wfColors = { positive: elem["wf:increase"], negative: elem["wf:decrease"], base: elem["wf:total"], result: elem["wf:total"] };
    if (waterfallMode === "composition") {
      // No base step → WaterfallChart stacks from zero and draws no start→end difference badge.
      const steps: WaterfallStep[] = [...v.slice(0, -1).map((x, i) => ({ name: names[i], value: x })), { name: names[names.length - 1], value: 0, isResult: true }];
      return <div key={key} style={{ width: "100%", height }}><WaterfallChart noLineage data={steps} height={height} showLabels showPctLabels={false} formatValue={fv} colors={wfColors} /></div>;
    }
    const isBridge = v.length >= 3 && Math.abs(v[0] + mid - v[v.length - 1]) <= Math.max(1e-6, Math.abs(v[v.length - 1]) * 0.02);
    const steps: WaterfallStep[] = isBridge
      ? v.map((x, i) => i === 0 ? { name: names[i], value: x, isBase: true } : i === v.length - 1 ? { name: names[i], value: 0, isResult: true } : { name: names[i], value: x })
      : [{ name: names[0], value: v[0], isBase: true }, ...v.slice(1).map((x, i) => ({ name: `Δ ${names[i + 1]}`, value: x - v[i] })), { name: names[names.length - 1], value: 0, isResult: true }];
    return <div key={key} style={{ width: "100%", height }}><WaterfallChart noLineage data={steps} height={height} showLabels={labelConfig?.visible ?? true} formatValue={fv} colors={wfColors} /></div>;
  }

  if (globalType === "combo") {
    const comboRight = secondaryAxisSeries(data, visible.map(s => s.name));
    // Series 1 = bars, remaining series = lines (e.g. volume vs margin / target).
    return (
      <div key={key} style={{ width: "100%", height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 20, right: 12, left: 4, bottom: 0 }} barCategoryGap="22%">
            {gradDefs}
            <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-card-border)" strokeOpacity={0.4} vertical={false} />
            <XAxis dataKey={xKey} tick={AXIS_TICK} axisLine={false} tickLine={false} />
            {(() => {
              const right = secondaryAxisSeries(data, visible.map(s => s.name));
              const left = visible.filter(s => !right.has(s.name)).map(s => s.name), rt = [...right];
              const nl = niceScale(vals(data, left), true), nr = rt.length ? niceScale(vals(data, rt), true) : null;
              return [
                <YAxis key="yl" tick={AXIS_TICK} axisLine={false} tickLine={false} domain={nl ? [nl.min, nl.max] : undefined} ticks={nl?.ticks} tickFormatter={tickFmt} width={yWidthFor(data, left)} />,
                rt.length ? <YAxis key="yr" yAxisId="r" orientation="right" tick={AXIS_TICK} axisLine={false} tickLine={false} domain={nr ? [nr.min, nr.max] : undefined} ticks={nr?.ticks} tickFormatter={tickFmt} width={yWidthFor(data, rt)} /> : null,
              ];
            })()}
            {tip}
            {renderReferenceLines(referenceLines)}
            {visible.map((s, i) => i === 0
              ? <Bar key={s.name} yAxisId={comboRight.has(s.name) ? "r" : 0} dataKey={s.name} fill={s.color} fillOpacity={0.88} radius={[5, 5, 0, 0]} maxBarSize={36}>{(s.showLabel || labelConfig?.visible) && <LabelList dataKey={s.name} position="top" fontSize={labelFontSize} fontWeight={labelFontWeight} fill={labelColor} formatter={formatter} />}</Bar>
              : <Line key={s.name} yAxisId={comboRight.has(s.name) ? "r" : 0} type="monotone" dataKey={s.name} stroke={s.color} strokeWidth={2.5} dot={{ r: 3, fill: "var(--bg-card)", stroke: s.color, strokeWidth: 2 }} strokeDasharray={s.dash} connectNulls>{(s.showLabel || labelConfig?.visible) && <LabelList dataKey={s.name} position="top" fontSize={labelFontSize} fontWeight={labelFontWeight} fill={labelColor} formatter={formatter} />}</Line>)}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    );
  }

  // Default (and "fan"): ComposedChart with per-series line/bar/area + optional P10–P90 bands
  const derived = bands && bands.length ? bands : globalType === "fan" ? deriveBands(visible) : [];
  const bandSeries = new Set(globalType === "fan" ? derived.flatMap(b => [b.low, b.high]) : []);
  // No explicit P10/P90 series available → synthesise a widening ±band around the fan series.
  const synthTargets = fanSeries.length ? fanSeries : globalType === "fan" && !derived.length ? visible.slice(0, 1) : [];
  const synth: FanBandSpec[] = synthTargets.map(s => ({ low: `__p10_${s.name}`, high: `__p90_${s.name}`, name: `${s.name} P10–P90`, color: s.color }));
  const bandDefs: FanBandSpec[] = [...derived, ...synth];
  const lineSeries = visible.filter(s => !bandSeries.has(s.name));
  const chartData = bandDefs.length
    ? data.map((row, ri) => {
        const r: Record<string, any> = { ...row };
        synthTargets.forEach(s => {
          const v = Number(row[s.name]);
          const spread = 0.03 + 0.07 * (ri / Math.max(data.length - 1, 1));
          if (Number.isFinite(v) && row[s.name] !== null) { r[`__p10_${s.name}`] = v * (1 - spread); r[`__p90_${s.name}`] = v * (1 + spread); }
        });
        bandDefs.forEach((b, i) => {
          const lo = Number(r[b.low]), hi = Number(r[b.high]);
          r[`__band${i}`] = Number.isFinite(lo) && Number.isFinite(hi) ? [lo, hi] : null;
        });
        return r;
      })
    : data;
  const hasBars = lineSeries.some(s => s.type === "bar");
  const right = secondaryAxisSeries(chartData, lineSeries.map(s => s.name));
  const yVals: number[] = [], rVals: number[] = [];
  chartData.forEach((r: any) => {
    lineSeries.forEach(s => { const v = Number(r[s.name]); if (r[s.name] !== null && Number.isFinite(v)) (right.has(s.name) ? rVals : yVals).push(v); });
    bandDefs.forEach((_, i) => { const b = r[`__band${i}`]; if (Array.isArray(b)) yVals.push(...b.filter(Number.isFinite)); });
  });
  const nice = niceScale(yVals, hasBars);
  const rightBars = lineSeries.some(s => right.has(s.name) && s.type === "bar");
  const niceR = right.size ? niceScale(rVals, rightBars || hasBars) : null;
  const yDomain: [any, any] = nice ? [nice.min, nice.max] : hasBars ? [(dm: number) => Math.min(0, dm), "auto"] : ["auto", "auto"];
  const yWidth = yWidthFor(chartData, [...lineSeries.map(s => s.name), ...bandDefs.map((_, i) => `__band${i}`)]);
  return (
    <div key={key} style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={chartData} margin={{ top: 24, right: 12, left: 8, bottom: 4 }} barCategoryGap="20%">
          {gradDefs}
          <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-card-border)" strokeOpacity={0.4} vertical={false} />
          <XAxis dataKey={xKey} tick={AXIS_TICK} axisLine={false} tickLine={false} />
          <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} domain={yDomain} ticks={nice?.ticks} allowDataOverflow={false} tickFormatter={tickFmt} width={yWidth} />
          {right.size > 0 && <YAxis yAxisId="r" orientation="right" tick={AXIS_TICK} axisLine={false} tickLine={false} domain={niceR ? [niceR.min, niceR.max] : ["auto", "auto"]} ticks={niceR?.ticks} tickFormatter={tickFmt} width={yWidthFor(chartData, [...right])} />}
          {tip}
          {bandDefs.map((b, i) => (
            <Area key={`band-${i}`} dataKey={`__band${i}`} name={b.name || `${b.low}–${b.high}`} tooltipType="none" legendType="none" type="monotone"
              stroke="none" fill={b.color || lineSeries[0]?.color || "var(--chart-1)"} fillOpacity={b.opacity ?? 0.2} connectNulls isAnimationActive={false} />
          ))}
          {renderReferenceLines(referenceLines)}
          {lineSeries.map(s => {
            const isUplift = s.name === "Agent Uplift";
            const dash = s.dash || (isUplift ? "6 3" : undefined);
            if (s.type === "bar") return <Bar key={s.name} yAxisId={right.has(s.name) ? "r" : 0} dataKey={s.name} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={34} strokeDasharray={dash}>{(s.showLabel || labelConfig?.visible) && <LabelList dataKey={s.name} position="top" fontSize={labelFontSize} fontWeight={labelFontWeight} fill={labelColor} formatter={formatter} />}</Bar>;
            if (s.type === "area") return <Area key={s.name} yAxisId={right.has(s.name) ? "r" : 0} type="monotone" dataKey={s.name} stroke={s.color} fill={`url(#${gid(s.name)})`} fillOpacity={1} strokeDasharray={dash} strokeWidth={2} connectNulls>{(s.showLabel || labelConfig?.visible) && <LabelList dataKey={s.name} position="top" fontSize={labelFontSize} fontWeight={labelFontWeight} fill={labelColor} formatter={formatter} />}</Area>;
            return <Line key={s.name} yAxisId={right.has(s.name) ? "r" : 0} type="monotone" dataKey={s.name} stroke={s.color} strokeWidth={2.25} dot={isUplift || chartData.length <= 8 ? { fill: "var(--bg-card)", stroke: s.color, strokeWidth: 2, r: 3 } : false} activeDot={{ r: 5 }} strokeDasharray={dash} connectNulls>{(s.showLabel || labelConfig?.visible) && <LabelList dataKey={s.name} position="top" fontSize={labelFontSize} fontWeight={labelFontWeight} fill={labelColor} formatter={formatter} />}</Line>;
          })}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

type EcLabels = { formatter: (v: any) => string; fontSize: number; fontWeight: string; color?: string };
/** Card "Show data labels" applied to every series of an ECharts option. */
function withLabels(option: any, l?: EcLabels) {
  if (!l || !option?.series) return option;
  const val = (p: any) => { const v = Array.isArray(p.value) ? p.value[p.value.length - 1] : p.value; return v == null || v === "" ? "" : typeof v === "number" ? l.formatter(v) : String(v); };
  const label = { show: true, formatter: val, fontSize: l.fontSize, fontWeight: l.fontWeight, ...(l.color ? { color: l.color } : {}) };
  const series = (Array.isArray(option.series) ? option.series : [option.series]).map((x: any) => ({ ...x, label: { ...(x.label || {}), ...label } }));
  return { ...option, series };
}
function EChartsSeries({ type, x, series, height, palette, labels }: { type: SeriesType; x: string[]; series: { name: string; color?: string; values: (number | null)[] }[]; height: number; palette: string[]; labels?: EcLabels }) {
  const t0 = useChartTheme();
  const t = useMemo(() => t0 && { ...t0, palette: palette.map(c => resolveColor(c) || c) }, [t0, JSON.stringify(palette)]); // eslint-disable-line react-hooks/exhaustive-deps
  const option = useMemo(() => t ? withLabels({ color: t.palette, ...seriesOption(type, { x, series: series.map(s => ({ ...s, color: resolveColor(s.color) })) }, t), legend: { show: false } }, labels) : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, type, JSON.stringify(x), JSON.stringify(series), JSON.stringify(labels && { ...labels, formatter: 0 })]);
  if (!option) return <div style={{ height }} />;
  return <EChart option={option} height={height} />;
}

/** Any Chart Gallery type, drawn from this card's rows through lib/chart-adapt. */
function GalleryFromCard({ id, height, xKey, rows, names, palette, labels }: { id: string; height: number; xKey: string; rows: Record<string, any>[]; names: string[]; palette: string[]; labels?: EcLabels }) {
  const t0 = useChartTheme();
  const t = useMemo(() => t0 && { ...t0, palette: [...palette.map(c => resolveColor(c) || c), ...t0.palette] }, [t0, JSON.stringify(palette)]); // eslint-disable-line react-hooks/exhaustive-deps
  const title = useContext(ChartTitleContext);
  const built = useMemo(() => {
    const def = CHARTS.find(c => c.id === id);
    if (!t || !def) return null;
    try { const b = def.build(adaptCard({ rows, seriesNames: names, xKey }, title, demoBase()).data, t, height); return "option" in b ? { option: withLabels({ color: t.palette, ...b.option, legend: { ...((b.option as any).legend || {}), show: false } }, labels) } : b; } catch { return null; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, id, height, title, xKey, JSON.stringify(names), JSON.stringify(rows), JSON.stringify(labels && { ...labels, formatter: 0 })]);
  if (!built) return <Empty height={height} msg="This chart type does not fit the current data" />;
  return "option" in built ? <EChart option={built.option} height={height} /> : <div style={{ height, overflow: "hidden" }}>{built.node}</div>;
}
