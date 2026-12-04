"use client";
// ═══════════════════════════════════════════════════════════════
// EDITORIAL KIT — insight headline, story KPI, annotated trend, narrative
// strip, checks badge, source line. Styles in app/editorial.css (scoped .ed).
// ═══════════════════════════════════════════════════════════════
import { ReactNode } from "react";
import { ResponsiveContainer, ComposedChart, Line, Area, XAxis, YAxis, CartesianGrid, ReferenceArea, ReferenceLine, Tooltip, LabelList } from "recharts";
import { TONE_VAR, type EdTone } from "@/lib/editorial";
import { LineageButton } from "@/components/lineage/lineage-panel";

export function InsightHeadline({ eyebrow, statement, twist, size }: { eyebrow?: ReactNode; statement: string; twist?: string; size?: "sm" }) {
  return (
    <div>
      {eyebrow && <p className="ed-eyebrow">{eyebrow}</p>}
      <h1 className={`ed-headline${size === "sm" ? " sm" : ""}`}>{statement}{twist && <span className="ed-twist">{twist}</span>}</h1>
    </div>
  );
}

export function StoryKpi({ label, value, tone = "ink", meaning, lineage }: { label: string; value: string; tone?: EdTone; meaning?: ReactNode; lineage?: string | string[] }) {
  return (
    <div className="ed-kpi" style={{ position: "relative" }}>
      <span className="lineage-corner" style={{ position: "absolute", top: 4, right: 4 }}><LineageButton size={20} title={label} data={{ label, value }} lineage={lineage} /></span>
      <p className="ed-kpi-label">{label}</p>
      <p className={`ed-kpi-value tone-${tone}`}>{value}</p>
      {meaning && <p className="ed-kpi-meaning">{meaning}</p>}
    </div>
  );
}

export function SourceLine({ caption, sources }: { caption?: ReactNode; sources?: string[] }) {
  return (
    <>
      {caption && <p className="ed-caption">{caption}</p>}
      {sources && sources.length > 0 && <p className="ed-source"><b>Sources:</b> {sources.join("; ")}.</p>}
    </>
  );
}

export interface TrendSeries {
  key: string;            // data key holding the value
  label: string;
  tone: EdTone;
  /** index of the last actual point: solid up to it, dashed after it */
  splitAt?: number;
  dashed?: boolean;       // whole series dashed (budget / plan)
  area?: boolean;         // light area under the solid part
  endLabels?: boolean;    // label the split point and the last point
}

/**
 * Annotated trend: actuals solid → estimate dashed, shaded estimate zone, values labelled
 * where they matter, no legend box (inline legend above). Values are already scaled.
 */
export function AnnotatedTrend({ data, xKey, series, zoneFrom, zoneLabel, fmt, height = 300, zeroLine = true, title, lineage }: {
  data: Record<string, string | number | null>[]; xKey: string; series: TrendSeries[];
  zoneFrom?: string; zoneLabel?: string; fmt: (v: number) => string; height?: number; zeroLine?: boolean;
  /** Lineage panel title (defaults to the series labels) and optional source route(s). */
  title?: string; lineage?: string | string[];
}) {
  // Split each series into a solid part (≤ splitAt) and a dashed part (≥ splitAt) so they join
  const rows = data.map((d, i) => {
    const r: Record<string, string | number | null> = { ...d };
    for (const s of series) {
      const v = d[s.key] as number | null;
      if (s.splitAt == null || s.dashed) { r[`${s.key}__a`] = v; continue; }
      r[`${s.key}__a`] = i <= s.splitAt ? v : null;
      r[`${s.key}__f`] = i >= s.splitAt ? v : null;
    }
    return r;
  });
  const last = data.length - 1;
  const zoneTo = data[last]?.[xKey] as string | undefined;
  const axis = { fontSize: 10.5, fill: "var(--ed-muted)" };
  const endLabel = (s: TrendSeries) => (props: any) => {
    const { x, y, index, value } = props;
    if (value == null || !s.endLabels || (index !== s.splitAt && index !== last)) return null;
    return <text x={x} y={y - 9} textAnchor={index === last ? "end" : "middle"} style={{ fontSize: 11, fontWeight: 700, fill: "var(--ed-ink)" }}>{fmt(Number(value))}</text>;
  };
  return (
    <div style={{ position: "relative" }}>
      <span className="lineage-corner" style={{ position: "absolute", top: -4, right: 0, zIndex: 2 }}><LineageButton size={22} title={title || series.map(s => s.label).join(" vs ")} data={data} lineage={lineage} /></span>
      <div className="ed-legend">
        {series.map(s => <span key={s.key}><i className={s.dashed ? "dash" : ""} style={{ borderTopColor: TONE_VAR[s.tone] }} />{s.label}</span>)}
      </div>
      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart data={rows} margin={{ top: 22, right: 18, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--ed-rule)" vertical={false} />
          {zoneFrom && zoneTo && <ReferenceArea x1={zoneFrom} x2={zoneTo} fill="var(--ed-zone)" fillOpacity={1} stroke="none"
            label={zoneLabel ? { value: zoneLabel, position: "insideTopLeft", style: { fontSize: 10.5, fill: "var(--ed-muted)" } } : undefined} />}
          {zeroLine && <ReferenceLine y={0} stroke="var(--ed-rule)" />}
          <XAxis dataKey={xKey} tick={axis} axisLine={false} tickLine={false} interval="preserveStartEnd" />
          <YAxis tick={axis} axisLine={false} tickLine={false} width={52} tickFormatter={(v: number) => fmt(v)} />
          <Tooltip formatter={(v: any, n: any) => [v == null ? "—" : fmt(Number(v)), String(n).replace(/ \((est\.)\)$/, "")]} contentStyle={{ fontSize: 11, borderRadius: 4, border: "1px solid var(--ed-rule)" }} />
          {series.map(s => [
            s.area && !s.dashed ? <Area key={`${s.key}-ar`} type="monotone" dataKey={`${s.key}__a`} stroke="none" fill={TONE_VAR[s.tone]} fillOpacity={0.08} isAnimationActive={false} legendType="none" tooltipType="none" connectNulls={false} /> : null,
            <Line key={`${s.key}-a`} type="monotone" dataKey={`${s.key}__a`} name={s.label} stroke={TONE_VAR[s.tone]} strokeWidth={2.2} strokeDasharray={s.dashed ? "5 4" : undefined} dot={false} connectNulls={false} isAnimationActive={false}>
              <LabelList content={endLabel(s)} />
            </Line>,
            s.splitAt != null && !s.dashed ? <Line key={`${s.key}-f`} type="monotone" dataKey={`${s.key}__f`} name={`${s.label} (est.)`} stroke={TONE_VAR[s.tone]} strokeWidth={2.2} strokeDasharray="5 4" connectNulls={false} isAnimationActive={false}
              dot={(p: any) => (p.index === s.splitAt || p.index === last) && p.value != null ? <circle key={p.index} cx={p.cx} cy={p.cy} r={3.5} fill={TONE_VAR[s.tone]} /> : <g key={p.index} />}>
              <LabelList content={endLabel(s)} />
            </Line> : null,
          ])}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function NarrativeStrip({ cards, active }: { cards: { title: string; body: ReactNode }[]; active?: number }) {
  return (
    <div className="ed-strip">
      {cards.map((c, i) => (
        <div key={c.title} className={`ed-strip-card${i === active ? " active" : ""}`}>
          <p className="ed-strip-title">{c.title}</p>
          <p className="ed-strip-body">{c.body}</p>
        </div>
      ))}
    </div>
  );
}

export interface Check { id: string; label: string; ok: boolean; detail: string }
export function ChecksBadge({ checks, onClick }: { checks: Check[]; onClick?: () => void }) {
  const pass = checks.filter(c => c.ok).length;
  return (
    <button className={`ed-check${pass < checks.length ? " warn" : ""}`} onClick={onClick} title={checks.map(c => `${c.ok ? "✓" : "✗"} ${c.label}`).join("\n")}>
      <span className="dot" />
      <span>{pass} of {checks.length} checks pass<small>computed live from the Snowflake cube</small></span>
    </button>
  );
}
