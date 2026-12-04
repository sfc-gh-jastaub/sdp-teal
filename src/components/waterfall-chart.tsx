"use client";
import { useMemo, useState, useId, useRef, useLayoutEffect } from "react";
import { CURRENCY_CODE } from "@/lib/planning-constants";
import { LineageButton } from "@/components/lineage/lineage-panel";

/* ────────────────────────── Public types ────────────────────────── */

export interface WaterfallStep {
  name: string;
  value: number;
  isBase?: boolean;
  isResult?: boolean;
}

interface WaterfallChartProps {
  data: WaterfallStep[];
  height?: number;
  formatValue?: (v: number) => string;
  baseValue?: number;
  subtitle?: string;
  /** Rendered inside MultiChart/ChartCard (which carry their own lineage button). */
  noLineage?: boolean;
  lineageTitle?: string;
  showLabels?: boolean;
  showPctLabels?: boolean;
  colors?: {
    base?: string;
    result?: string;
    positive?: string;
    negative?: string;
  };
}

interface BarLayout {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  value: number;
  runningTotal: number;
  prevTotal: number;
  isBase: boolean;
  isResult: boolean;
  positive: boolean;
  pctOfBase: number;
}

/* Think-cell style palette: dark anchors, muted green / red deltas */
const C = {
  base: "#334155",
  result: "#0f172a",
  positive: "#16a34a",
  negative: "#dc2626",
  connector: "#94a3b8",
  grid: "#e2e8f0",
  labelMuted: "#64748b",
  labelStrong: "#0f172a",
};
const FONT = "Inter, -apple-system, sans-serif";

export function WaterfallChart({
  data,
  height = 280,
  formatValue,
  baseValue,
  showLabels = true,
  showPctLabels = true,
  colors,
  noLineage,
  lineageTitle,
}: WaterfallChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const animId = useId().replace(/:/g, "");
  const wrapRef = useRef<HTMLDivElement>(null);
  const [svgW, setSvgW] = useState(720);

  /* Measure real width so the bridge fills the card — no letterboxing */
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => { const w = el.clientWidth; if (w > 0) setSvgW(w); };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fmt = formatValue || ((v: number) => {
    if (Math.abs(v) >= 1_000_000_000) return `${CURRENCY_CODE} ${(v / 1_000_000_000).toFixed(1)}B`;
    if (Math.abs(v) >= 1_000_000) return `${CURRENCY_CODE} ${(v / 1_000_000).toFixed(0)}M`;
    if (Math.abs(v) >= 1_000) return `${CURRENCY_CODE} ${(v / 1_000).toFixed(0)}K`;
    return `${CURRENCY_CODE} ${v}`;
  });

  const logical = useMemo(() => {
    let runningTotal = 0;
    const base = baseValue || (data.find(d => d.isBase)?.value || 0);
    const bars: Omit<BarLayout, "x" | "y" | "w" | "h">[] = [];
    for (const step of data) {
      if (step.isBase) {
        runningTotal = step.value;
        bars.push({ name: step.name, value: step.value, runningTotal, prevTotal: 0, isBase: true, isResult: false, positive: true, pctOfBase: 100 });
      } else if (step.isResult) {
        bars.push({ name: step.name, value: runningTotal, runningTotal, prevTotal: runningTotal, isBase: false, isResult: true, positive: runningTotal >= 0, pctOfBase: base ? (runningTotal / base) * 100 : 0 });
      } else {
        const prevTotal = runningTotal;
        runningTotal += step.value;
        bars.push({ name: step.name, value: step.value, runningTotal, prevTotal, isBase: false, isResult: false, positive: step.value >= 0, pctOfBase: base ? (step.value / base) * 100 : 0 });
      }
    }
    return bars;
  }, [data, baseValue]);

  const baseBar0 = logical.find(b => b.isBase);
  const resultBar0 = logical.find(b => b.isResult);
  const hasDiff = !!(baseBar0 && resultBar0);

  /* ── Layout: wide, tight margins; reserve a right gutter for the difference arrow ── */
  const narrow = svgW < 520;
  const padTop = 30;
  const padBottom = narrow ? 46 : 42;
  const padLeft = 12;
  const padRight = hasDiff ? (narrow ? 92 : 118) : 12;
  const chartH = Math.max(height - padTop - padBottom, 60);

  /* Axis: zoom into the moving part when the base dominates (broken axis) */
  const totals = logical.flatMap(b => (b.isBase ? [b.runningTotal] : [b.runningTotal, b.prevTotal]));
  const rawMax = Math.max(...totals);
  const rawMin = Math.min(...totals);
  const deltaMax = Math.max(...logical.filter(b => !b.isBase && !b.isResult).map(b => Math.abs(b.value)), 1);
  const baseVal = baseBar0?.value || 0;
  const span = rawMax - rawMin || deltaMax;
  const shouldTruncate = baseVal > 0 && rawMin > 0 && rawMin > span * 2.5;
  const axisFloor = shouldTruncate ? rawMin - span * 1.1 : Math.min(rawMin, 0);
  const axisCeil = rawMax + span * 0.18;
  const range = axisCeil - axisFloor || 1;
  const scaleY = (v: number) => padTop + chartH * (1 - (v - axisFloor) / range);
  const bottomY = scaleY(shouldTruncate ? axisFloor : 0);

  /* Bars fill the available width (think-cell ~ 65% bar / 35% gap) */
  const n = logical.length;
  const area = svgW - padLeft - padRight;
  const slot = area / Math.max(n, 1);
  const barW = Math.min(slot * 0.66, 110);
  const bars: BarLayout[] = logical.map((b, i) => {
    const x = padLeft + i * slot + (slot - barW) / 2;
    if (b.isBase || b.isResult) {
      const topY = scaleY(b.runningTotal);
      return { ...b, x, y: topY, w: barW, h: Math.max(bottomY - topY, 2) };
    }
    const hi = Math.max(b.runningTotal, b.prevTotal), lo = Math.min(b.runningTotal, b.prevTotal);
    const topY = scaleY(hi);
    return { ...b, x, y: topY, w: barW, h: Math.max(scaleY(lo) - topY, 2) };
  });

  const barFill = (bar: BarLayout) => {
    if (bar.isBase) return colors?.base || C.base;
    if (bar.isResult) return colors?.result || colors?.base || C.result;
    return bar.positive ? (colors?.positive || C.positive) : (colors?.negative || C.negative);
  };

  const ariaLabel = (bar: BarLayout) => {
    if (bar.isBase || bar.isResult) return `${bar.name}: ${fmt(bar.value)}`;
    return `${bar.name}: ${bar.positive ? "plus" : "minus"} ${fmt(Math.abs(bar.value))}, ${Math.abs(bar.pctOfBase).toFixed(1)} percent`;
  };

  const valFont = narrow ? 11 : 13;
  const totFont = narrow ? 12 : 14;
  const catFont = narrow ? 10 : 12;
  const maxChars = Math.max(6, Math.floor(slot / (catFont * 0.56)));
  const wrap = (s: string): string[] => {
    if (s.length <= maxChars) return [s];
    const words = s.split(" ");
    const lines: string[] = [""];
    for (const w of words) {
      const cur = lines[lines.length - 1];
      if ((cur + " " + w).trim().length > maxChars && cur) lines.push(w);
      else lines[lines.length - 1] = (cur + " " + w).trim();
    }
    return lines.slice(0, 2);
  };

  return (
    <div ref={wrapRef} style={{ position: "relative", width: "100%" }}>
      {!noLineage && <span className="lineage-corner" style={{ position: "absolute", top: 0, right: 0, zIndex: 3 }}><LineageButton size={22} title={lineageTitle || "Bridge"} data={data} /></span>}
      <style>{`@keyframes wf-grow-${animId}{from{transform:scaleY(0)}to{transform:scaleY(1)}}`}</style>
      <svg width={svgW} height={height} style={{ display: "block" }} onMouseLeave={() => setHoverIdx(null)} role="img" aria-label="Waterfall bridge chart">
        {/* Baseline */}
        <line x1={padLeft} x2={svgW - padRight + 8} y1={bottomY} y2={bottomY} stroke={C.grid} strokeWidth={1} />
        {shouldTruncate && bars.filter(b => b.isBase || b.isResult).map(b => (
          /* axis-break marks on anchor bars (think-cell style) */
          <g key={`brk-${b.name}`}>
            <rect x={b.x - 2} y={bottomY - 14} width={b.w + 4} height={5} fill="var(--bg-card, #fff)" />
            <line x1={b.x - 2} x2={b.x + b.w + 2} y1={bottomY - 9} y2={bottomY - 13} stroke={C.connector} strokeWidth={1} />
            <line x1={b.x - 2} x2={b.x + b.w + 2} y1={bottomY - 5} y2={bottomY - 9} stroke={C.connector} strokeWidth={1} />
          </g>
        ))}

        {/* Connectors */}
        {bars.map((bar, i) => {
          const next = bars[i + 1];
          if (!next || bar.isResult) return null;
          const y = scaleY(bar.runningTotal);
          return <line key={`c-${i}`} x1={bar.x + bar.w} x2={next.x} y1={y} y2={y} stroke={C.connector} strokeWidth={1} strokeDasharray="3 2" />;
        })}

        {/* Bars + labels */}
        {bars.map((bar, i) => {
          const hov = hoverIdx === i;
          const fill = barFill(bar);
          const isTotal = bar.isBase || bar.isResult;
          const origin = !isTotal && !bar.positive ? bar.y : bar.y + bar.h;
          const label = isTotal ? fmt(bar.value) : `${bar.value >= 0 ? "+" : "−"}${fmt(Math.abs(bar.value))}`;
          const pct = `${bar.pctOfBase >= 0 ? "+" : "−"}${Math.abs(bar.pctOfBase).toFixed(1)}%`;
          const below = !isTotal && !bar.positive;
          const inside = !isTotal && bar.h > 36 && label.length * valFont * 0.6 + 8 < bar.w;
          const lines = wrap(bar.name);
          return (
            <g key={bar.name + i} onMouseEnter={() => setHoverIdx(i)} style={{ cursor: "pointer" }} aria-label={ariaLabel(bar)}>
              <rect x={padLeft + i * slot} y={padTop - 20} width={slot} height={chartH + 20 + padBottom} fill={hov ? "rgba(15,23,42,0.035)" : "transparent"} rx={6} />
              <rect x={bar.x} y={bar.y} width={bar.w} height={bar.h} rx={2} fill={fill}
                opacity={hoverIdx !== null && !hov ? 0.5 : 1}
                style={{ transition: "opacity .15s", transformOrigin: `${bar.x + bar.w / 2}px ${origin}px`, animation: `wf-grow-${animId} .45s cubic-bezier(.16,1,.3,1) ${i * 0.05}s both` }} />
              {showLabels && (inside ? (
                <>
                  <text x={bar.x + bar.w / 2} y={bar.y + bar.h / 2 + (showPctLabels ? -2 : 4)} textAnchor="middle" fill="#fff" fontSize={valFont} fontWeight={700} fontFamily={FONT} style={{ fontFeatureSettings: '"tnum"' }}>{label}</text>
                  {showPctLabels && <text x={bar.x + bar.w / 2} y={bar.y + bar.h / 2 + 13} textAnchor="middle" fill="rgba(255,255,255,.85)" fontSize={valFont - 2} fontWeight={500} fontFamily={FONT}>{pct}</text>}
                </>
              ) : below ? (
                <>
                  <text x={bar.x + bar.w / 2} y={bar.y + bar.h + valFont + 3} textAnchor="middle" fill={fill} fontSize={valFont} fontWeight={700} fontFamily={FONT} style={{ fontFeatureSettings: '"tnum"' }}>{label}</text>
                  {showPctLabels && <text x={bar.x + bar.w / 2} y={bar.y + bar.h + valFont * 2 + 4} textAnchor="middle" fill={C.labelMuted} fontSize={valFont - 2} fontWeight={500} fontFamily={FONT}>{pct}</text>}
                </>
              ) : (
                <>
                  <text x={bar.x + bar.w / 2} y={bar.y - (showPctLabels && !isTotal ? valFont + 4 : 7)} textAnchor="middle" fill={isTotal ? C.labelStrong : fill} fontSize={isTotal ? totFont : valFont} fontWeight={isTotal ? 800 : 700} fontFamily={FONT} style={{ fontFeatureSettings: '"tnum"' }}>{label}</text>
                  {showPctLabels && !isTotal && <text x={bar.x + bar.w / 2} y={bar.y - 5} textAnchor="middle" fill={C.labelMuted} fontSize={valFont - 2} fontWeight={500} fontFamily={FONT}>{pct}</text>}
                </>
              ))}
              {lines.map((ln, li) => (
                <text key={li} x={bar.x + bar.w / 2} y={height - padBottom + 18 + li * (catFont + 2)} textAnchor="middle"
                  fill={hov || isTotal ? C.labelStrong : C.labelMuted} fontSize={catFont} fontWeight={isTotal ? 700 : 500} fontFamily={FONT}>{ln}</text>
              ))}
            </g>
          );
        })}

        {/* Difference arrow (think-cell "total difference") in right gutter */}
        {hasDiff && (() => {
          const b = bars.find(x => x.isBase)!, r = bars.find(x => x.isResult)!;
          const delta = r.value - b.value;
          const pct = b.value ? (delta / b.value) * 100 : 0;
          const yB = scaleY(b.value), yR = scaleY(r.value);
          const gx = r.x + r.w + 14;
          const col = delta >= 0 ? C.positive : C.negative;
          const a = 5, dir = yR > yB ? 1 : -1;
          return (
            <g>
              <line x1={b.x + b.w} x2={gx + 4} y1={yB} y2={yB} stroke={C.connector} strokeWidth={1} strokeDasharray="2 3" />
              <line x1={r.x + r.w} x2={gx + 4} y1={yR} y2={yR} stroke={C.connector} strokeWidth={1} />
              <line x1={gx} x2={gx} y1={yB} y2={yR - dir * a} stroke={col} strokeWidth={1.6} />
              <polygon points={`${gx},${yR} ${gx - a},${yR - dir * a * 1.4} ${gx + a},${yR - dir * a * 1.4}`} fill={col} />
              <rect x={gx + 8} y={(yB + yR) / 2 - 20} width={padRight - 22} height={40} rx={6} fill={delta >= 0 ? "#f0fdf4" : "#fef2f2"} stroke={col} strokeOpacity={0.35} />
              <text x={gx + 8 + (padRight - 22) / 2} y={(yB + yR) / 2 - 3} textAnchor="middle" fill={col} fontSize={narrow ? 10 : 12} fontWeight={800} fontFamily={FONT} style={{ fontFeatureSettings: '"tnum"' }}>
                {delta >= 0 ? "+" : "−"}{fmt(Math.abs(delta))}
              </text>
              <text x={gx + 8 + (padRight - 22) / 2} y={(yB + yR) / 2 + 12} textAnchor="middle" fill={col} fontSize={narrow ? 9 : 11} fontWeight={600} fontFamily={FONT}>
                {delta >= 0 ? "+" : "−"}{Math.abs(pct).toFixed(1)}%
              </text>
            </g>
          );
        })()}
      </svg>

      {hoverIdx !== null && bars[hoverIdx] && (() => {
        const bar = bars[hoverIdx];
        const cx = bar.x + bar.w / 2;
        const leftAlign = cx > svgW * 0.6;
        const isTotal = bar.isBase || bar.isResult;
        return (
          <div style={{
            position: "absolute", top: 0,
            left: leftAlign ? undefined : cx + 12, right: leftAlign ? svgW - cx + 12 : undefined,
            background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: "8px 12px",
            boxShadow: "0 4px 16px rgba(0,0,0,0.12)", fontSize: 12, lineHeight: 1.7, color: "var(--text-primary)", zIndex: 10, pointerEvents: "none", minWidth: 180,
          }}>
            <div style={{ fontWeight: 700, marginBottom: 2, fontSize: 13 }}>{bar.name}</div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
              <span style={{ color: C.labelMuted }}>{isTotal ? "Value" : "Impact"}</span>
              <span style={{ fontWeight: 700, fontFeatureSettings: '"tnum"', color: isTotal ? C.labelStrong : barFill(bar) }}>
                {isTotal ? fmt(bar.value) : `${bar.value >= 0 ? "+" : "−"}${fmt(Math.abs(bar.value))}`}
              </span>
            </div>
            {!isTotal && (
              <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
                <span style={{ color: C.labelMuted }}>% of base</span>
                <span style={{ fontWeight: 600, color: barFill(bar) }}>{bar.pctOfBase >= 0 ? "+" : "−"}{Math.abs(bar.pctOfBase).toFixed(2)}%</span>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "space-between", gap: 16, borderTop: "1px solid var(--bg-card-border)", paddingTop: 3, marginTop: 3 }}>
              <span style={{ color: C.labelMuted }}>Running total</span>
              <span style={{ fontWeight: 700, fontFeatureSettings: '"tnum"' }}>{fmt(bar.runningTotal)}</span>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
