"use client";
import { useMemo, useState } from "react";
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, AreaChart, Area, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceLine, LabelList,
} from "recharts";
import { LineageButton } from "@/components/lineage/lineage-panel";
import {
  BarChart3, LineChart as LineIcon, AreaChart as AreaIcon, PieChart as PieIcon, AlignLeft, Layers,
  Table2, Code2, Route, Copy, Download, BookmarkPlus, Pin, ThumbsUp, ThumbsDown, Check,
  TrendingUp, TrendingDown, Minus, Database, Zap, ShieldCheck, Sparkles, MousePointerClick, Brain,
} from "lucide-react";
import { saveChartToLibrary } from "@/lib/card-registry";
import { ChartCard, type ChartType, type SeriesConfig } from "@/components/chart-picker";
import { MultiChart } from "@/components/multi-chart";
import { narrativeToParts, toneTokens } from "@/lib/editorial";
import { fmtNum, insightToCsv, pinInsight, type InsightAnswer, type InsightChart, type InsightChartType } from "@/lib/insight";

// ─── Lightweight markdown (bold, italic, code, bullets, numbered, tables) ───
function inline(text: string): React.ReactNode {
  const out: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let last = 0; let m: RegExpExecArray | null; let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(<strong key={k++}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith("`")) out.push(<code key={k++} className="ia-code">{t.slice(1, -1)}</code>);
    else out.push(<em key={k++}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out.length === 1 ? out[0] : <>{out}</>;
}

export function InsightMarkdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const els: React.ReactNode[] = [];
  let tbl: string[][] = [];
  const flush = () => {
    if (!tbl.length) return;
    const [h, ...rows] = tbl;
    els.push(
      <table key={`t${els.length}`} className="ia-md-table">
        <thead><tr>{h.map((c, i) => <th key={i}>{inline(c)}</th>)}</tr></thead>
        <tbody>{rows.map((r, ri) => <tr key={ri}>{r.map((c, ci) => <td key={ci}>{inline(c)}</td>)}</tr>)}</tbody>
      </table>,
    );
    tbl = [];
  };
  lines.forEach((line, i) => {
    const t = line.trim();
    if (t.startsWith("|") && t.endsWith("|")) {
      const cells = t.split("|").slice(1, -1).map(c => c.trim());
      if (!cells.every(c => /^[-:]+$/.test(c))) tbl.push(cells);
      return;
    }
    flush();
    if (!t) { els.push(<div key={i} style={{ height: 6 }} />); return; }
    const h = t.match(/^#{1,4}\s+(.*)/);
    if (h) { els.push(<div key={i} className="ia-md-h">{inline(h[1])}</div>); return; }
    const b = t.match(/^[-•*]\s+(.*)/);
    if (b) { els.push(<div key={i} className="ia-md-li"><span className="ia-md-dot" />{inline(b[1])}</div>); return; }
    const n = t.match(/^(\d+)\.\s+(.*)/);
    if (n) { els.push(<div key={i} className="ia-md-li"><span className="ia-md-num">{n[1]}</span>{inline(n[2])}</div>); return; }
    els.push(<p key={i} className="ia-md-p">{inline(t)}</p>);
  });
  flush();
  return <div className="ia-md">{els}</div>;
}

// ─── Chart ────────────────────────────────────────────────────
const PALETTE = ["var(--chart-1)", "var(--chart-5)", "var(--chart-2)", "#8B5CF6", "var(--warning)", "var(--chart-3)", "#EC4899", "var(--chart-6)"];

const TYPE_ICONS: { t: InsightChartType; icon: React.ReactNode; label: string; multi?: boolean }[] = [
  { t: "bar", icon: <BarChart3 size={13} />, label: "Columns" },
  { t: "horizontal-bar", icon: <AlignLeft size={13} />, label: "Bars" },
  { t: "stacked-bar", icon: <Layers size={13} />, label: "Stacked", multi: true },
  { t: "line", icon: <LineIcon size={13} />, label: "Line" },
  { t: "area", icon: <AreaIcon size={13} />, label: "Area" },
  { t: "pie", icon: <PieIcon size={13} />, label: "Donut" },
  { t: "waterfall", icon: <BarChart3 size={13} style={{ transform: "scaleY(-1)" }} />, label: "Waterfall" },
];

function GlassTooltip({ active, payload, label, unit }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="ia-tooltip">
      <div className="ia-tooltip-title">{label ?? payload[0]?.name}</div>
      {payload.filter((p: any) => p.dataKey !== "__base").map((p: any, i: number) => (
        <div key={i} className="ia-tooltip-row">
          <span className="ia-tooltip-dot" style={{ background: p.color || p.payload?.fill }} />
          <span>{p.name}</span>
          <strong>{typeof p.value === "number" ? `${fmtNum(p.value, 2)}${unit ? ` ${unit}` : ""}` : p.value}</strong>
        </div>
      ))}
      <div className="ia-tooltip-hint"><MousePointerClick size={10} /> Click to drill in</div>
    </div>
  );
}

export function InsightChartView(p: { chart: InsightChart; type: InsightChartType; height?: number; onDrill?: (member: string) => void }) {
  return (
    <div style={{ position: "relative" }}>
      <span className="lineage-corner" style={{ position: "absolute", top: 0, right: 0, zIndex: 3 }}>
        <LineageButton size={20} title={p.chart.title || "Answer chart"} data={p.chart.data} />
      </span>
      <InsightChartViewInner {...p} />
    </div>
  );
}

function InsightChartViewInner({ chart, type, height = 260, onDrill }: { chart: InsightChart; type: InsightChartType; height?: number; onDrill?: (member: string) => void }) {
  const { xKey, series, data, unit } = chart;
  const axis = { fontSize: 10, fill: "var(--text-muted)" };
  const fmtAxis = (v: number) => fmtNum(v, Math.abs(v) < 10 ? 1 : 0);
  const click = (d: any) => { const m = d?.activeLabel ?? d?.payload?.[xKey] ?? d?.[xKey] ?? d?.name; if (m != null && onDrill) onDrill(String(m)); };
  const multi = series.length > 1;
  const showLabels = data.length <= 8 && series.length <= 2;
  const common = { data, margin: { top: 18, right: 12, left: 0, bottom: 4 }, onClick: click, style: { cursor: onDrill ? "pointer" : "default" } };
  const grid = <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-card-border)" vertical={false} />;
  const tip = <Tooltip content={<GlassTooltip unit={unit} />} cursor={{ fill: "rgba(41,181,232,0.06)" }} />;
  const legend = multi ? <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, paddingTop: 4 }} /> : null;
  const tickLabel = (v: string) => (String(v).length > 14 ? `${String(v).slice(0, 13)}…` : v);

  if (type === "pie") {
    const s = series[0];
    const total = data.reduce((a, d) => a + (Number(d[s.key]) || 0), 0);
    return (
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie data={data} dataKey={s.key} nameKey={xKey} innerRadius="52%" outerRadius="80%" paddingAngle={2} onClick={(d: any) => onDrill?.(String(d?.[xKey] ?? d?.name))}
            label={({ percent }: any) => `${(percent * 100).toFixed(0)}%`} labelLine={false} isAnimationActive>
            {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} stroke="var(--bg-card)" strokeWidth={2} style={{ cursor: "pointer" }} />)}
          </Pie>
          <Tooltip content={<GlassTooltip unit={unit} />} />
          <Legend iconType="circle" iconSize={8} layout="vertical" align="right" verticalAlign="middle" wrapperStyle={{ fontSize: 11 }} />
          <text x="40%" y="50%" textAnchor="middle" dominantBaseline="middle" style={{ fontSize: 15, fontWeight: 800, fill: "var(--text-primary)" }}>{fmtNum(total)}</text>
        </PieChart>
      </ResponsiveContainer>
    );
  }

  if (type === "waterfall") {
    const s = series[0];
    let run = 0;
    const wf = data.map((d, i) => {
      const v = Number(d[s.key]) || 0;
      const isTotal = i === 0 || i === data.length - 1 && /total|land|forecast|budget|end/i.test(String(d[xKey]));
      const base = isTotal ? 0 : v >= 0 ? run : run + v;
      run = isTotal ? v : run + v;
      return { ...d, __base: base, __val: Math.abs(v), __pos: isTotal ? "total" : v >= 0 ? "up" : "down" };
    });
    // Zoom the axis onto the steps: a −€16M mover on a €1,040M bar is invisible from zero.
    const lvls = wf.flatMap((d: any) => d.__pos === "total" ? [Number(d[s.key]) || 0] : [d.__base, d.__base + d.__val]);
    const lo = Math.min(...lvls), hi = Math.max(...lvls), span = hi - lo || Math.abs(hi) || 1;
    const floor = lo > 0 && span < lo * 0.5 ? Math.max(0, lo - span * 0.6) : Math.min(0, lo);
    return (
      <ResponsiveContainer width="100%" height={height}>
        <BarChart {...common} data={wf}>
          {grid}
          <XAxis dataKey={xKey} tick={axis} tickFormatter={tickLabel} interval={0} />
          <YAxis tick={axis} tickFormatter={fmtAxis} width={44} domain={[floor, "auto"]} allowDataOverflow />
          {tip}
          <Bar dataKey="__base" stackId="w" fill="transparent" isAnimationActive={false} />
          <Bar dataKey="__val" name={s.label} stackId="w" radius={[4, 4, 0, 0]}>
            {wf.map((d, i) => <Cell key={i} fill={d.__pos === "total" ? "var(--chart-1)" : d.__pos === "up" ? "var(--success)" : "var(--error)"} />)}
            {showLabels && <LabelList dataKey={s.key} position="top" formatter={(v: number) => fmtNum(v)} style={{ fontSize: 10, fontWeight: 700, fill: "var(--text-secondary)" }} />}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
  }

  if (type === "line" || type === "area") {
    const Chart = type === "line" ? LineChart : AreaChart;
    return (
      <ResponsiveContainer width="100%" height={height}>
        <Chart {...common}>
          <defs>
            {series.map((s, i) => (
              <linearGradient key={s.key} id={`ia-g-${i}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={PALETTE[i % PALETTE.length]} stopOpacity={0.35} />
                <stop offset="100%" stopColor={PALETTE[i % PALETTE.length]} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          {grid}
          <XAxis dataKey={xKey} tick={axis} tickFormatter={tickLabel} />
          <YAxis tick={axis} tickFormatter={fmtAxis} width={44} />
          {tip}{legend}
          {series.map((s, i) => type === "line"
            ? <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={PALETTE[i % PALETTE.length]} strokeWidth={2.5} dot={{ r: 3, strokeWidth: 0, fill: PALETTE[i % PALETTE.length] }} activeDot={{ r: 6, strokeWidth: 2, stroke: "var(--bg-card)" }} strokeDasharray={/budget|plan|target/i.test(s.label) ? "5 4" : undefined} />
            : <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={PALETTE[i % PALETTE.length]} strokeWidth={2} fill={`url(#ia-g-${i})`} />)}
        </Chart>
      </ResponsiveContainer>
    );
  }

  const horizontal = type === "horizontal-bar";
  const stacked = type === "stacked-bar";
  const hasNeg = data.some(d => series.some(s => Number(d[s.key]) < 0));
  return (
    <ResponsiveContainer width="100%" height={horizontal ? Math.max(height, data.length * (multi ? 34 : 26) + 40) : height}>
      <BarChart {...common} layout={horizontal ? "vertical" : "horizontal"} barCategoryGap={multi ? "18%" : "28%"}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-card-border)" vertical={horizontal} horizontal={!horizontal} />
        {horizontal
          ? <><XAxis type="number" tick={axis} tickFormatter={fmtAxis} /><YAxis type="category" dataKey={xKey} tick={axis} width={130} tickFormatter={(v: string) => (String(v).length > 20 ? `${String(v).slice(0, 19)}…` : v)} /></>
          : <><XAxis dataKey={xKey} tick={axis} tickFormatter={tickLabel} interval={0} /><YAxis tick={axis} tickFormatter={fmtAxis} width={44} /></>}
        {tip}{legend}
        {hasNeg && <ReferenceLine {...(horizontal ? { x: 0 } : { y: 0 })} stroke="var(--text-muted)" />}
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.label} stackId={stacked ? "s" : undefined} fill={PALETTE[i % PALETTE.length]}
            fillOpacity={/budget|plan|target|prior/i.test(s.label) && multi ? 0.45 : 1}
            radius={stacked ? (i === series.length - 1 ? (horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]) : 0) as any : (horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0])}>
            {!multi && data.map((d, di) => <Cell key={di} fill={Number(d[s.key]) < 0 ? "var(--error)" : PALETTE[0]} />)}
            {showLabels && !stacked && <LabelList dataKey={s.key} position={horizontal ? "right" : "top"} formatter={(v: number) => fmtNum(v)} style={{ fontSize: 9, fontWeight: 700, fill: "var(--text-secondary)" }} />}
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

// ─── Editorial lead: headline figure, subtitle, toned bullets ───
function ToneText({ text }: { text: string }) {
  return <>{toneTokens(text).map((p, i) => p.tone ? <span key={i} className={p.tone === "pos" ? "ed-num-pos" : "ed-num-neg"}>{p.t}</span> : p.bold ? <b key={i}>{p.t}</b> : <span key={i}>{p.t}</span>)}</>;
}

export function EditorialLead({ answer }: { answer: InsightAnswer }) {
  const parts = useMemo(() => narrativeToParts(answer.narrative || ""), [answer.narrative]);
  const value = answer.headline?.value ?? parts.value;
  const subtitle = answer.headline?.subtitle ?? parts.subtitle;
  const bullets = answer.bullets ?? parts.bullets;
  if (!value || !bullets.length) return null;
  const tone = answer.headline?.tone;
  return (
    <div className="ed-lead">
      <p className="ed-ans-value" style={tone ? { color: `var(--ed-${tone})` } : undefined}>{value}</p>
      {subtitle && <p className="ed-ans-sub"><ToneText text={subtitle} /></p>}
      <ul className="ed-bullets">{bullets.slice(0, 4).map((b, i) => <li key={i}><ToneText text={b} /></li>)}</ul>
      {parts.rest.length > 0 && <InsightMarkdown text={parts.rest.join("\n")} />}
    </div>
  );
}

// ─── Answer card ──────────────────────────────────────────────
type Tab = "chart" | "table" | "sql" | "trace";

/** Stable id per question + source so chart-type / colour / label choices persist (and follow the answer onto the Insight Board). */
function insightChartId(question: string, chart: InsightChart, sources?: string[]): string {
  const key = `${question.trim().toLowerCase()}|${(sources || []).join(",")}|${chart.series.map(s => s.key).join(",")}`;
  let h = 5381; for (let i = 0; i < key.length; i++) h = ((h << 5) + h + key.charCodeAt(i)) | 0;
  return `ia-${(h >>> 0).toString(36)}`;
}

/** Agent chart on the shared ChartCard + MultiChart: full gallery picker, per-series colour/type, label formats, saved per answer. */
export function InsightConfigurableChart({ question, chart, sources, height, onDrill }: { question: string; chart: InsightChart; sources?: string[]; height: number; onDrill?: (member: string) => void }) {
  const names = chart.series.map(s => s.label || s.key);
  const rows = useMemo(() => chart.data.map(r => {
    const o: Record<string, string | number | null> = { [chart.xKey]: r[chart.xKey] };
    chart.series.forEach((s, i) => { const v = r[s.key]; o[names[i]] = v == null || v === "" ? null : Number(v); });
    return o;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [chart]);
  const fmt = (v: number) => `${fmtNum(v, Math.abs(v) < 10 ? 1 : 0)}${chart.unit ? ` ${chart.unit}` : ""}`;
  const members = rows.map(r => String(r[chart.xKey] ?? "")).filter(Boolean).slice(0, 8);
  return (
    <div className="ia-cfg-chart">
      <ChartCard embedded title={chart.title || question} subtitle={chart.unit} chartId={insightChartId(question, chart, sources)} defaultType={chart.type as ChartType} height={height} seriesNames={names}>
        {(series: SeriesConfig[], _l: boolean, h: number, gt: ChartType, lc: any) => (
          <MultiChart data={rows} series={series} globalType={gt} height={h} xKey={chart.xKey} labelConfig={lc} yTickFormatter={(v: number) => fmtNum(v, Math.abs(v) < 10 ? 1 : 0)} tooltipFormatter={fmt} autoYAxisWidth />
        )}
      </ChartCard>
      {onDrill && members.length > 1 && (
        <div className="ia-drill">Drill into:{members.map(m => <button key={m} onClick={() => onDrill(m)}>{m}</button>)}</div>
      )}
    </div>
  );
}

export interface InsightAnswerViewProps {
  question: string;
  answer: InsightAnswer;
  compact?: boolean;
  onAsk?: (q: string) => void;
  drillDimensionHint?: string;   // e.g. "by entity" — appended to drill questions
}

export function InsightAnswerView({ question, answer, compact, onAsk, drillDimensionHint }: InsightAnswerViewProps) {
  const a = answer;
  const hasChart = !!a.chart && a.chart.data.length > 0;
  const hasTable = !!a.table?.headers?.length;
  const tabs: { id: Tab; label: string; icon: React.ReactNode; show: boolean }[] = [
    { id: "chart", label: "Chart", icon: <BarChart3 size={12} />, show: hasChart },
    { id: "table", label: hasTable ? `Data · ${a.table!.rows.length}` : "Data", icon: <Table2 size={12} />, show: hasTable },
    { id: "sql", label: "SQL", icon: <Code2 size={12} />, show: !!a.sql },
    { id: "trace", label: "How I got this", icon: <Route size={12} />, show: !!a.steps?.length },
  ];
  const visible = tabs.filter(t => t.show);
  const [tab, setTab] = useState<Tab | null>(visible[0]?.id ?? null);
  const [type, setType] = useState<InsightChartType>(a.chart?.type ?? "bar");
  const [flash, setFlash] = useState<string | null>(null);
  const [vote, setVote] = useState<"up" | "down" | null>(null);
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<1 | -1>(-1);

  const editorial = useMemo(() => { const p = narrativeToParts(a.narrative || ""); return !!((a.headline?.value ?? p.value) && (a.bullets ?? p.bullets).length); }, [a]);
  const note = (m: string) => { setFlash(m); setTimeout(() => setFlash(null), 1800); };
  const multi = (a.chart?.series.length ?? 0) > 1;
  const typeOptions = TYPE_ICONS.filter(o => (o.multi ? multi : true) && !(o.t === "pie" && multi) && !(o.t === "waterfall" && multi));

  const sortedRows = useMemo(() => {
    if (!a.table || sortCol == null) return a.table?.rows ?? [];
    const num = (v: unknown) => { const n = parseFloat(String(v).replace(/[^0-9.\-−]/g, "").replace("−", "-")); const s = String(v); const mult = /B\b/.test(s) ? 1e9 : /M\b/.test(s) ? 1e6 : /K\b/.test(s) ? 1e3 : 1; return isNaN(n) ? null : n * mult; };
    return [...a.table.rows].sort((x, y) => {
      const nx = num(x[sortCol]), ny = num(y[sortCol]);
      if (nx != null && ny != null) return (nx - ny) * sortDir;
      return String(x[sortCol]).localeCompare(String(y[sortCol])) * sortDir;
    });
  }, [a.table, sortCol, sortDir]);

  const drill = (member: string) => onAsk?.(`Drill into ${member}: what is driving it${drillDimensionHint ? ` ${drillDimensionHint}` : ""} and how does it compare with budget?`);

  const copy = async () => {
    const txt = `${question}\n\n${a.narrative}${a.table ? `\n\n${insightToCsv(a)}` : ""}`;
    try { await navigator.clipboard.writeText(txt); note("Copied"); } catch { note("Copy blocked"); }
  };
  const csv = () => {
    const blob = new Blob([insightToCsv(a)], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const el = document.createElement("a");
    el.href = url; el.download = `${question.slice(0, 40).replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "insight"}.csv`; el.click();
    URL.revokeObjectURL(url); note("CSV downloaded");
  };
  const save = () => {
    if (!a.chart) return;
    const s = a.chart.series[0];
    saveChartToLibrary({ chartType: type === "line" || type === "area" ? "line" : "bar", label: a.chart.title || question, data: a.chart.data as Record<string, unknown>[], xKey: a.chart.xKey, yKey: s.key });
    note("Saved to Chart Library");
  };
  const pin = () => { pinInsight(question, { ...a, chart: a.chart ? { ...a.chart, type } : a.chart }); note("Pinned to Insight Board"); };

  const srcBadge = a.source === "live"
    ? <span className="ia-badge ia-badge-live"><Zap size={10} /> Live · Cortex Agent{a.elapsedMs ? ` · ${(a.elapsedMs / 1000).toFixed(1)}s` : ""}</span>
    : a.source === "grounded"
      ? <span className="ia-badge ia-badge-grounded"><ShieldCheck size={10} /> Verified answer · semantic model</span>
      : <span className="ia-badge"><Sparkles size={10} /> Guidance</span>;

  return (
    <div className={`ia-card ed${editorial ? " ed-answer-card" : ""}${compact ? " ia-compact" : ""}`}>
      <div className="ia-head">
        {srcBadge}
        {(a.sources?.length ?? 0) > 0 && <span className="ia-sources"><Database size={10} /> {a.sources!.map(s => s.split(".").pop()).join(", ")}</span>}
      </div>

      {editorial ? <EditorialLead answer={a} /> : <div className="ia-narrative"><InsightMarkdown text={a.narrative} /></div>}

      {a.highlights && a.highlights.length > 0 && (
        <div className="ia-kpis">
          {a.highlights.map((h, i) => {
            const dir = h.direction ?? (h.delta?.trim().startsWith("-") || h.delta?.trim().startsWith("−") ? "down" : h.delta ? "up" : "neutral");
            return (
              <div key={i} className={`ia-kpi ia-kpi-${dir}`} style={{ animationDelay: `${i * 70}ms` }}>
                <div className="ia-kpi-label">{h.label}</div>
                <div className="ia-kpi-value">{h.value}</div>
                {h.delta && (
                  <div className="ia-kpi-delta">
                    {dir === "up" ? <TrendingUp size={11} /> : dir === "down" ? <TrendingDown size={11} /> : <Minus size={11} />} {h.delta}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {visible.length > 0 && (
        <div className="ia-panel">
          <div className="ia-tabs">
            {visible.map(t => (
              <button key={t.id} className={`ia-tab${tab === t.id ? " active" : ""}`} onClick={() => setTab(tab === t.id && compact ? null : t.id)}>{t.icon}{t.label}</button>
            ))}
            {false && tab === "chart" && hasChart && (
              <div className="ia-type-switch">
                {typeOptions.map(o => (
                  <button key={o.t} title={o.label} className={type === o.t ? "active" : ""} onClick={() => setType(o.t)}>{o.icon}</button>
                ))}
              </div>
            )}
          </div>

          {tab === "chart" && hasChart && (
            <div className="ia-chart">
              <InsightConfigurableChart question={question} chart={a.chart!} sources={a.sources} height={compact ? 200 : 270} onDrill={onAsk ? drill : undefined} />
              {(a.sources?.length ?? 0) > 0 && <p className="ed-source"><b>Sources:</b> {a.sources!.map(x => x.split(".").pop()).join("; ")}.</p>}
            </div>
          )}

          {tab === "table" && hasTable && (
            <div className="ia-table-wrap custom-scroll">
              <table className="ia-table">
                <thead>
                  <tr>{a.table!.headers.map((h, i) => (
                    <th key={i} onClick={() => { setSortDir(sortCol === i ? (sortDir === 1 ? -1 : 1) : -1); setSortCol(i); }}>
                      {h}{sortCol === i ? (sortDir === 1 ? " ▲" : " ▼") : ""}
                    </th>
                  ))}</tr>
                </thead>
                <tbody>
                  {sortedRows.map((r, ri) => (
                    <tr key={ri} onClick={() => onAsk && drill(String(r[0]))} style={{ cursor: onAsk ? "pointer" : "default" }}>
                      {r.map((c, ci) => {
                        const s = String(c);
                        const tone = ci > 0 && /^[−-]/.test(s) ? "neg" : ci > 0 && /^\+/.test(s) ? "pos" : "";
                        return <td key={ci} className={tone}>{s}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === "sql" && a.sql && (
            <div className="ia-sql">
              <button className="ia-sql-copy" onClick={async () => { try { await navigator.clipboard.writeText(a.sql!); note("SQL copied"); } catch { /* clipboard blocked */ } }}><Copy size={11} /> Copy</button>
              <pre>{highlightSql(a.sql)}</pre>
            </div>
          )}

          {tab === "trace" && a.steps && (
            <ol className="ia-trace">
              {a.steps.map((s, i) => (
                <li key={i} className={`ia-step ia-step-${s.kind}`}>
                  <span className="ia-step-icon">{s.kind === "think" ? <Brain size={11} /> : s.kind === "semantic" ? <Database size={11} /> : s.kind === "sql" ? <Code2 size={11} /> : s.kind === "chart" ? <BarChart3 size={11} /> : s.kind === "skill" ? <Layers size={11} /> : <Check size={11} />}</span>
                  <div><div className="ia-step-label">{s.label}</div>{s.detail && <div className="ia-step-detail">{s.detail}</div>}</div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      <div className="ia-actions">
        <button onClick={copy} title="Copy answer"><Copy size={12} />{!compact && " Copy"}</button>
        {(hasTable || hasChart) && <button onClick={csv} title="Download CSV"><Download size={12} />{!compact && " CSV"}</button>}
        {hasChart && <button onClick={save} title="Save chart to dashboard library"><BookmarkPlus size={12} />{!compact && " Save chart"}</button>}
        <button onClick={pin} title="Pin to Insight Board"><Pin size={12} />{!compact && " Pin"}</button>
        <span style={{ flex: 1 }} />
        {flash && <span className="ia-flash"><Check size={11} /> {flash}</span>}
        <button className={vote === "up" ? "voted" : ""} onClick={() => { setVote("up"); note("Thanks — logged for agent tuning"); }} title="Helpful"><ThumbsUp size={12} /></button>
        <button className={vote === "down" ? "voted down" : ""} onClick={() => { setVote("down"); note("Logged — this question goes to the VQR backlog"); }} title="Not helpful"><ThumbsDown size={12} /></button>
      </div>

      {a.followUps && a.followUps.length > 0 && onAsk && (
        <div className="ia-followups">
          <span className="ia-followups-label"><Sparkles size={10} /> Keep exploring</span>
          {a.followUps.map((f, i) => <button key={i} onClick={() => onAsk(f)}>{f}</button>)}
        </div>
      )}
    </div>
  );
}

const SQL_KW = /\b(SELECT|FROM|WHERE|GROUP BY|ORDER BY|HAVING|JOIN|LEFT|RIGHT|INNER|OUTER|ON|AS|AND|OR|NOT|IN|IS|NULL|CASE|WHEN|THEN|ELSE|END|WITH|LIMIT|SUM|AVG|COUNT|MIN|MAX|IFF|DESC|ASC|DISTINCT|OVER|PARTITION BY|UNION|ALL|BY|ROUND|COALESCE|QUALIFY)\b/gi;
function highlightSql(sql: string): React.ReactNode {
  const parts: React.ReactNode[] = [];
  let last = 0; let m: RegExpExecArray | null; let k = 0;
  const re = new RegExp(`${SQL_KW.source}|('[^']*')|(--[^\\n]*)|(\\b\\d+(?:\\.\\d+)?\\b)`, "gi");
  while ((m = re.exec(sql))) {
    if (m.index > last) parts.push(sql.slice(last, m.index));
    const cls = m[2] ? "ia-sql-str" : m[3] ? "ia-sql-cmt" : m[4] ? "ia-sql-num" : "ia-sql-kw";
    parts.push(<span key={k++} className={cls}>{m[0]}</span>);
    last = m.index + m[0].length;
  }
  if (last < sql.length) parts.push(sql.slice(last));
  return parts;
}

// ─── Progressive thinking indicator ───────────────────────────
export function InsightThinking({ stages, current }: { stages: string[]; current: number }) {
  return (
    <div className="ia-thinking">
      <div className="ia-thinking-orb"><Sparkles size={14} /></div>
      <div className="ia-thinking-steps">
        {stages.map((s, i) => (
          <div key={i} className={`ia-thinking-step${i < current ? " done" : i === current ? " active" : ""}`}>
            <span className="ia-thinking-dot">{i < current ? <Check size={9} /> : null}</span>{s}
          </div>
        ))}
      </div>
    </div>
  );
}

export const THINKING_STAGES = [
  "Understanding the question",
  "Reading the finance semantic model",
  "Writing and running SQL on Snowflake",
  "Building the chart and insight",
];
