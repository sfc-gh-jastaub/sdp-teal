"use client";
import { useState } from "react";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { LineageButton } from "@/components/lineage/lineage-panel";

export interface KpiCardProps {
  variant?: "hero" | "standard";
  label: string;
  value: string;
  delta?: number;
  deltaLabel?: string;
  /** Suffix after the delta number (default "%"; e.g. " pp" for ratio changes). */
  deltaUnit?: string;
  period?: string;
  status?: "positive" | "negative" | "neutral";
  sparkData?: number[];
  sparkType?: "area" | "bar";
  comparison?: string;
  progress?: number;
  aiForecast?: boolean;
  placeholder?: boolean;
  /** Source API route(s) for the lineage panel; otherwise matched by value. */
  lineage?: string | string[];
  /** Value not from Snowflake (illustrative / user input): shown as such in the lineage panel. */
  staticNote?: string;
  /** One muted caption line under the value, for KPIs with context but no delta. */
  note?: string;
}

/**
 * Callers often pass illustrative history with the live value appended. When that live point is
 * out of scale with the history (e.g. 21,300 → 73,946), rescale the history to end on it so the
 * card shows the trend shape instead of a flat line and a cliff.
 */
export function harmoniseSpark(raw: number[]): number[] {
  const data = raw.filter(Number.isFinite);
  if (data.length < 3) return data;
  const last = data[data.length - 1], prev = data[data.length - 2];
  if (!prev || !last || Math.sign(prev) !== Math.sign(last)) return data;
  const r = last / prev;
  if (r < 1.5 && r > 1 / 1.5) return data;
  return [...data.slice(0, -1).map(v => v * r), last];
}

function AreaSparkline({ data: raw, status, width = 100, height = 30 }: { data: number[]; status: string; width?: number; height?: number }) {
  const data = harmoniseSpark(raw);
  if (!data.length) return null;
  const w = width;
  const h = height;
  const pad = 1;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;

  const points = data.map((v, i) => {
    const x = pad + (i / Math.max(1, data.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / range) * (h - pad * 2);
    return `${x},${y}`;
  });

  const areaPoints = `${pad},${h} ${points.join(" ")} ${w - pad},${h}`;
  const linePoints = points.join(" ");
  const color = status === "positive" ? "var(--color-favorable, #22C55E)" : status === "negative" ? "var(--color-unfavorable, #EF4444)" : "var(--text-muted, #8899AA)";
  const gradientId = `spark-area-${status}-${Math.random().toString(36).slice(2, 6)}`;

  return (
    <svg width={w} height={h} style={{ display: "block" }}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.25" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <polygon points={areaPoints} fill={`url(#${gradientId})`} />
      <polyline points={linePoints} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function BarSparkline({ data, expanded }: { data: number[]; expanded: boolean }) {
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const w = expanded ? 140 : 80;
  const h = expanded ? 28 : 18;
  const barW = Math.floor(w / data.length) - 1;
  return (
    <svg width={w} height={h} style={{ display: "block", marginTop: expanded ? "var(--space-2)" : 4, transition: "all 0.25s var(--ease-out)" }}>
      {data.map((v, i) => {
        const barH = Math.max(2, ((v - min) / range) * (h - 2));
        return (
          <rect key={i} x={i * (barW + 1)} y={h - barH} width={barW} height={barH} rx={2}
            fill={i === data.length - 1 ? "var(--accent)" : "var(--accent-dark)"}
            opacity={i === data.length - 1 ? 1 : 0.25} />
        );
      })}
    </svg>
  );
}

export function KpiCard({
  variant = "standard",
  label, value, delta, deltaLabel = "vs LY", deltaUnit = "%", period,
  status = "positive", sparkData, sparkType,
  comparison, progress, aiForecast, placeholder, lineage, staticNote, note,
}: KpiCardProps) {
  const [expanded, setExpanded] = useState(false);
  const isHero = variant === "hero";
  const effectiveSparkType = sparkType ?? "area";

  const deltaColor = status === "positive" ? "var(--color-favorable)" : status === "negative" ? "var(--color-unfavorable)" : "var(--text-muted)";
  const DeltaIcon = delta !== undefined ? (delta > 0 ? TrendingUp : delta < 0 ? TrendingDown : Minus) : null;

  // Hero cards: always large, never expand. Standard: click to expand.
  const showLarge = isHero || expanded;
  const clickable = !isHero;

  return (
    <div
      className="kpi-card"
      onClick={clickable ? () => setExpanded(e => !e) : undefined}
      style={{
        position: "relative", overflow: "hidden",
        cursor: clickable ? "pointer" : undefined,
        padding: isHero ? "var(--space-4)" : expanded ? "var(--space-5)" : "var(--space-3) var(--space-4)",
        transition: "padding 0.25s var(--ease-out)",
        minWidth: 0,
      }}
    >
      <span className="lineage-corner" style={{ position: "absolute", top: 6, right: 6, zIndex: 2 }}>
        <LineageButton size={20} title={label} lineage={lineage} staticNote={staticNote}
          data={{ label, value, delta, period, comparison, ...(sparkData?.length ? { trend: sparkData.map(v => ({ value: v })) } : {}) }} />
      </span>
      <span style={{
        font: "var(--font-caption)", textTransform: "uppercase", letterSpacing: "0.06em",
        color: "var(--text-muted)", fontSize: isHero ? 11 : expanded ? 10 : 9,
        transition: "font-size 0.25s var(--ease-out)",
      }}>
        {label}
      </span>

      <div style={{
        fontSize: showLarge ? 28 : 18, fontWeight: 800,
        color: isHero ? "var(--text-primary)" : deltaColor,
        marginTop: showLarge ? 4 : 2,
        letterSpacing: "-0.02em", fontFeatureSettings: '"tnum"', lineHeight: 1.1,
        transition: "font-size 0.25s var(--ease-out), margin-top 0.25s var(--ease-out)",
      }}>
        {placeholder ? "—" : value}
      </div>

      {placeholder ? (
        <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 6, fontStyle: "italic" }}>Coming soon</div>
      ) : (
        <>
          {(delta !== undefined || period) && (
            <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: showLarge ? 6 : 2, flexWrap: "wrap" }}>
              {delta !== undefined && (
                <span style={{
                  display: "inline-flex", alignItems: "center", gap: 2,
                  fontSize: showLarge ? 11 : 10, fontWeight: 600, color: deltaColor,
                  transition: "font-size 0.25s var(--ease-out)",
                }}>
                  {DeltaIcon && <DeltaIcon size={showLarge ? 12 : 10} />}
                  {delta >= 0 ? "+" : ""}{delta.toFixed(1)}{deltaUnit}
                </span>
              )}
              {deltaLabel && <span style={{ fontSize: showLarge ? 10 : 9, color: "var(--text-muted)", transition: "font-size 0.25s var(--ease-out)" }}>{deltaLabel}</span>}
              {period && <span style={{ fontSize: showLarge ? 10 : 9, color: "var(--text-muted)", marginLeft: "auto", transition: "font-size 0.25s var(--ease-out)" }}>{period}</span>}
            </div>
          )}

          {note && (
            <div style={{ fontSize: showLarge ? 10 : 9, color: "var(--text-muted)", marginTop: showLarge ? 6 : 2, lineHeight: 1.35 }}>{note}</div>
          )}

          {sparkData && sparkData.length > 0 && (
            <div style={{ marginTop: 6 }}>
              {effectiveSparkType === "area"
                ? <AreaSparkline data={sparkData} status={status} width={showLarge ? 100 : 80} height={showLarge ? 30 : 18} />
                : <BarSparkline data={sparkData} expanded={showLarge} />
              }
            </div>
          )}

          {comparison && expanded && (
            <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: "var(--space-2)" }}>{comparison}</div>
          )}

          {progress !== undefined && (
            <div style={{ marginTop: showLarge ? "var(--space-3)" : 4 }}>
              {expanded && (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 3 }}>
                  <span style={{ font: "var(--font-caption)", color: "var(--text-muted)" }}>{progress}% of target</span>
                </div>
              )}
              <div style={{ width: "100%", height: showLarge ? 4 : 3, background: "var(--bg-secondary)", borderRadius: 2, overflow: "hidden" }}>
                <div style={{ width: `${Math.min(progress, 100)}%`, height: "100%", background: progress >= 90 ? "var(--color-baseline)" : progress >= 70 ? "var(--accent-dark)" : "var(--warning)", borderRadius: 2, transition: "width 0.3s" }} />
              </div>
            </div>
          )}
        </>
      )}

      {aiForecast && <div className="kpi-ai-rail" />}
    </div>
  );
}
