"use client";
// ═══════════════════════════════════════════════════════════════
// ForecastSketch — hand-drawn forecast editor (draw the curve, then fine-tune point by point).
// Actuals are read-only; only open (forecast) months can be redrawn. Values are in millions.
// onApply receives the new monthly totals for the changed forecast periods; the page spreads
// each total back to its rows (proportional breakback) and persists it as a human_breakback.
// ═══════════════════════════════════════════════════════════════
import { useMemo, useRef, useState, useEffect } from "react";
import { Pencil, MousePointer2, Waves, RotateCcw, Check, X } from "lucide-react";
import { LineageButton } from "@/components/lineage/lineage-panel";

export interface SketchPoint { key: string; label: string; isActual: boolean; value: number | null; baseline?: number | null; target?: number | null }

interface Props {
  points: SketchPoint[];
  currency: string;
  height?: number;
  onApply: (changes: Record<string, number>) => void;
  onCancel?: () => void;
}

type Mode = "draw" | "points";
const PAD = { l: 64, r: 16, t: 16, b: 30 };

export function ForecastSketch({ points, currency, height = 300, onApply, onCancel }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(900);
  const [mode, setMode] = useState<Mode>("draw");
  const original = useMemo(() => Object.fromEntries(points.filter(p => !p.isActual).map(p => [p.key, p.value ?? 0])), [points]);
  const [draft, setDraft] = useState<Record<string, number>>(original);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const drawing = useRef(false);
  const lastIdx = useRef<number | null>(null);

  useEffect(() => { setDraft(original); }, [original]);
  useEffect(() => {
    const el = svgRef.current?.parentElement;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.max(320, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fcKeys = points.filter(p => !p.isActual).map(p => p.key);
  // Fixed scale from the reference lines (±15%) so a stroke is drawn in proportion; drawn values are clamped to it
  const ref = points.flatMap(p => [p.value, p.baseline, p.target]).filter((v): v is number => typeof v === "number" && v > 0);
  const refMax = Math.max(...ref, 1), refMin = Math.min(...ref, refMax);
  const vMax = refMax * 1.15;
  const vMin = Math.max(0, refMin * 0.85);
  const iw = width - PAD.l - PAD.r, ih = height - PAD.t - PAD.b;
  const x = (i: number) => PAD.l + (points.length <= 1 ? iw / 2 : (i / (points.length - 1)) * iw);
  const y = (v: number) => PAD.t + ih - ((v - vMin) / (vMax - vMin)) * ih;
  const vOf = (py: number) => Math.min(vMax, Math.max(vMin, vMin + ((PAD.t + ih - py) / ih) * (vMax - vMin)));
  const idxOf = (px: number) => Math.round(((px - PAD.l) / iw) * (points.length - 1));

  const toLocal = (e: React.PointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { px: (e.clientX - r.left) * (width / r.width), py: (e.clientY - r.top) * (height / r.height) };
  };
  const setAt = (i: number, v: number, prev: Record<string, number>) => {
    const p = points[i];
    if (!p || p.isActual) return prev;
    return { ...prev, [p.key]: Math.round(v * 10) / 10 };
  };
  // Freehand: fill every forecast month the pointer passes over, interpolating between samples
  const paint = (px: number, py: number) => {
    const i = Math.min(points.length - 1, Math.max(0, idxOf(px)));
    const v = vOf(py);
    setDraft(prev => {
      let next = setAt(i, v, prev);
      const j = lastIdx.current;
      if (j !== null && Math.abs(i - j) > 1) {
        const vj = next[points[j]?.key] ?? v;
        const step = i > j ? 1 : -1;
        for (let k = j + step; k !== i; k += step) next = setAt(k, vj + (v - vj) * ((k - j) / (i - j)), next);
      }
      return next;
    });
    lastIdx.current = i;
  };

  const onDown = (e: React.PointerEvent) => {
    const { px, py } = toLocal(e);
    try { (e.target as Element).setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer (guided tour) */ }
    if (mode === "draw") { drawing.current = true; lastIdx.current = null; paint(px, py); return; }
    const i = idxOf(px);
    const p = points[i];
    if (p && !p.isActual) setDragKey(p.key);
  };
  const onMove = (e: React.PointerEvent) => {
    const { px, py } = toLocal(e);
    if (mode === "draw" && drawing.current) paint(px, py);
    else if (mode === "points" && dragKey) setDraft(prev => ({ ...prev, [dragKey]: Math.round(vOf(py) * 10) / 10 }));
  };
  const onUp = () => { drawing.current = false; lastIdx.current = null; setDragKey(null); };

  const smooth = () => setDraft(prev => {
    const next = { ...prev };
    fcKeys.forEach((k, i) => {
      const a = prev[fcKeys[i - 1]] ?? prev[k], b = prev[fcKeys[i + 1]] ?? prev[k];
      next[k] = Math.round(((a + 2 * prev[k] + b) / 4) * 10) / 10;
    });
    return next;
  });

  const changed = fcKeys.filter(k => Math.abs((draft[k] ?? 0) - (original[k] ?? 0)) >= 0.05);
  const totOrig = fcKeys.reduce((s, k) => s + (original[k] || 0), 0);
  const totNew = fcKeys.reduce((s, k) => s + (draft[k] || 0), 0);
  const delta = totNew - totOrig;
  const fmt = (v: number) => Math.abs(v) >= 1000 ? `${currency} ${(v / 1000).toFixed(2)}B` : `${currency} ${Math.round(v).toLocaleString()}M`;

  const path = (vals: (number | null | undefined)[]) => {
    let d = "", on = false;
    vals.forEach((v, i) => {
      if (typeof v !== "number" || v <= 0) { on = false; return; }
      d += `${on ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)} `; on = true;
    });
    return d;
  };
  const lastActual = points.map((p, i) => (p.isActual ? i : -1)).filter(i => i >= 0).pop() ?? -1;
  const draftSeries = points.map((p, i) => (p.isActual ? (i === lastActual ? p.value : null) : draft[p.key]));
  const ticks = Array.from({ length: 5 }, (_, i) => vMin + ((vMax - vMin) * i) / 4);
  const btn = (active: boolean): React.CSSProperties => ({ display: "inline-flex", alignItems: "center", gap: 5, padding: "4px 10px", fontSize: 11, fontWeight: 600, borderRadius: 6, cursor: "pointer", border: "1px solid var(--bg-card-border)", background: active ? "var(--accent)" : "var(--bg-card)", color: active ? "#fff" : "var(--text-secondary)" });

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 12px", flexWrap: "wrap" }}>
        <LineageButton size={24} title="Forecast sketch" data={points} />
        <button style={btn(mode === "draw")} onClick={() => setMode("draw")}><Pencil size={12} /> Draw</button>
        <button style={btn(mode === "points")} onClick={() => setMode("points")}><MousePointer2 size={12} /> Drag points</button>
        <button style={btn(false)} onClick={smooth}><Waves size={12} /> Smooth</button>
        <button style={btn(false)} onClick={() => setDraft(original)}><RotateCcw size={12} /> Reset</button>
        <span style={{ fontSize: 11, color: "var(--text-muted)", marginLeft: 6 }}>
          {mode === "draw" ? "Sketch the forecast across the open months — actuals are locked." : "Drag any forecast month up or down."}
        </span>
        <span style={{ marginLeft: "auto", fontSize: 11, color: "var(--text-secondary)" }}>
          Forecast {fmt(totOrig)} → <b style={{ color: "var(--text-primary)" }}>{fmt(totNew)}</b>{" "}
          <span style={{ color: delta >= 0 ? "var(--color-favorable)" : "var(--color-unfavorable)", fontWeight: 600 }}>({delta >= 0 ? "+" : "−"}{fmt(Math.abs(delta)).replace(`${currency} `, `${currency} `)}, {changed.length} months)</span>
        </span>
      </div>
      <svg ref={svgRef} data-sketch="forecast" width="100%" viewBox={`0 0 ${width} ${height}`} style={{ touchAction: "none", cursor: mode === "draw" ? "crosshair" : dragKey ? "grabbing" : "grab", userSelect: "none", display: "block" }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={PAD.l} x2={width - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--bg-card-border)" strokeDasharray="2 4" />
            <text x={PAD.l - 8} y={y(t)} fontSize={10} fill="var(--text-muted)" textAnchor="end" dominantBaseline="middle">{fmt(t)}</text>
          </g>
        ))}
        {lastActual >= 0 && lastActual < points.length - 1 && (
          <rect x={x(lastActual)} y={PAD.t} width={width - PAD.r - x(lastActual)} height={ih} fill="var(--accent)" opacity={0.04} />
        )}
        {points.map((p, i) => (i % Math.ceil(points.length / 12) === 0 || i === points.length - 1) && (
          <text key={p.key} x={x(i)} y={height - 10} fontSize={10} fill="var(--text-muted)" textAnchor="middle">{p.label}</text>
        ))}
        <path d={path(points.map(p => p.target))} fill="none" stroke="var(--chart-4, #9b59b6)" strokeWidth={1.5} strokeDasharray="6 4" opacity={0.8} />
        <path d={path(points.map((p, i) => (p.isActual && i !== lastActual ? null : p.baseline ?? null)))} fill="none" stroke="var(--text-muted)" strokeWidth={1.5} strokeDasharray="3 3" />
        <path d={path(points.map((p, i) => (p.isActual || i === lastActual ? p.value : null)))} fill="none" stroke="var(--text-primary)" strokeWidth={2} />
        <path d={path(points.map((p, i) => (p.isActual ? (i === lastActual ? p.value : null) : original[p.key])))} fill="none" stroke="var(--accent)" strokeWidth={1.5} opacity={0.35} />
        <path d={path(draftSeries)} fill="none" stroke="var(--accent)" strokeWidth={2.5} />
        {points.map((p, i) => !p.isActual && typeof draft[p.key] === "number" && (
          <circle key={p.key} cx={x(i)} cy={y(draft[p.key])} r={dragKey === p.key ? 6 : changed.includes(p.key) ? 4.5 : 3.5}
            fill={changed.includes(p.key) ? "var(--accent)" : "var(--bg-card)"} stroke="var(--accent)" strokeWidth={1.5} />
        ))}
      </svg>
      <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "6px 12px 10px", fontSize: 10, color: "var(--text-muted)" }}>
        <span>━ Actuals</span><span style={{ color: "var(--accent)" }}>━ Sketched forecast</span><span>┅ Baseline</span><span style={{ color: "var(--chart-4, #9b59b6)" }}>╍ Budget</span>
        <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
          {onCancel && <button style={btn(false)} onClick={onCancel}><X size={12} /> Close</button>}
          <button style={{ ...btn(changed.length > 0), opacity: changed.length ? 1 : 0.5, cursor: changed.length ? "pointer" : "default" }} disabled={!changed.length}
            onClick={() => onApply(Object.fromEntries(changed.map(k => [k, draft[k]])))}>
            <Check size={12} /> Apply to forecast ({changed.length})
          </button>
        </span>
      </div>
    </div>
  );
}
