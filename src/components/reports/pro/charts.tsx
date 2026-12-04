"use client";
// IBCS / think-cell style SVG chart primitives for the Reports section.
// Pure SVG with literal colours so every chart exports 1:1 to PNG and PowerPoint.
// AC = solid dark, PY = solid grey, BU = outlined, FC = hatched. Green/red = favourable/adverse.
import { useContext, useEffect, useId, useRef, useState, ReactNode } from "react";
import { LineageButton, LineageTitleContext } from "@/components/lineage/lineage-panel";

export const INK = "#1e293b", GREY = "#a8b0bc", POS = "#16a34a", NEG = "#dc2626", TXT = "#334155", MUTED = "#64748b", RULE = "#e2e8f0", ACCENT = "#2563eb";
export const FONT = "Inter, -apple-system, 'Segoe UI', system-ui, sans-serif";
export type Kind = "AC" | "BU" | "FC" | "PY" | "LE" | "CX";

export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(e => setW(Math.floor(e[0].contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Responsive SVG wrapper. data-export marks the svg for PNG/PPTX export. */
function Frame({ height, children, title, minWidth = 0, data }: { height: number; title?: string; minWidth?: number; data?: unknown; children: (w: number) => ReactNode }) {
  const [ref, w0] = useWidth<HTMLDivElement>();
  const w = Math.max(w0, minWidth);
  const slideTitle = useContext(LineageTitleContext);
  return (
    <div ref={ref} style={{ width: "100%", overflowX: minWidth ? "auto" : undefined, position: "relative" }}>
      {data !== undefined && (
        <span className="lineage-corner" data-html2canvas-ignore style={{ position: "absolute", top: 0, right: 0, zIndex: 2 }}>
          <LineageButton size={22} title={title || slideTitle || "Report chart"} data={data} lineage="/api/reports/cube" />
        </span>
      )}
      {w0 > 0 && (
        <svg data-export={title || "chart"} width={w} height={height} viewBox={`0 0 ${w} ${height}`} style={{ display: "block", fontFamily: FONT, overflow: "visible" }}>
          {children(w)}
        </svg>
      )}
    </div>
  );
}

function Hatch({ id, color = INK }: { id: string; color?: string }) {
  return (
    <pattern id={id} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="5" height="5" fill="#fff" />
      <line x1="0" y1="0" x2="0" y2="5" stroke={color} strokeWidth="2.4" />
    </pattern>
  );
}

const fillFor = (k: Kind, hatchId: string) => k === "PY" ? GREY : k === "BU" || k === "CX" ? "#fff" : k === "FC" ? `url(#${hatchId})` : INK;
const strokeFor = (k: Kind) => k === "BU" || k === "CX" ? INK : k === "PY" ? GREY : INK;

const clip = (s: string, n: number) => s.length > n ? s.slice(0, Math.max(n - 1, 3)) + "…" : s;

function wrap(label: string, maxChars: number): string[] {
  if (label.length <= maxChars) return [label];
  const words = label.split(/\s+/); const out: string[] = []; let cur = "";
  for (const w of words) { if ((cur + " " + w).trim().length > maxChars && cur) { out.push(cur); cur = w; } else cur = (cur + " " + w).trim(); }
  if (cur) out.push(cur);
  if (out.length <= 2) return out.map(l => l.length > maxChars + 2 ? l.slice(0, maxChars) + "…" : l);
  const rest = out.slice(1).join(" ");
  return [out[0], rest.length > maxChars ? rest.slice(0, maxChars - 1) + "…" : rest];
}

export function Legend({ items }: { items: { kind: Kind | "POS" | "NEG"; label: string }[] }) {
  const id = useId().replace(/:/g, "");
  return (
    <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 10.5, color: MUTED, fontFamily: FONT }}>
      {items.map(it => (
        <span key={it.label} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <svg data-export="legend" width="14" height="10"><defs><Hatch id={`lg${id}${it.kind}`} /></defs>
            <rect x="0.5" y="0.5" width="13" height="9" fill={it.kind === "POS" ? POS : it.kind === "NEG" ? NEG : fillFor(it.kind as Kind, `lg${id}${it.kind}`)} stroke={it.kind === "POS" || it.kind === "NEG" ? "none" : strokeFor(it.kind as Kind)} />
          </svg><span data-export-text>{it.label}</span>
        </span>
      ))}
    </div>
  );
}

// ─── Columns with integrated variance (IBCS) ─────────────────────────────────
export interface ColItem { key: string; label: string; cur: number; cmp: number; kind: Kind; fav?: number; note?: string }
export function Columns({ items, cmpKind, height = 300, fmt, fmtDelta, onPick, selected, title }: {
  items: ColItem[]; cmpKind: Kind; height?: number; fmt: (v: number) => string; fmtDelta: (v: number) => string;
  onPick?: (it: ColItem) => void; selected?: string | null; title?: string;
}) {
  const hid = "h" + useId().replace(/:/g, "");
  const [hover, setHover] = useState<string | null>(null);
  return (
    <Frame height={height} title={title} data={items}>{w => {
      const n = Math.max(items.length, 1), slot = w / n, bw = Math.min(46, slot * 0.5), varH = 64, labH = 30;
      const top = varH + 22, mainH = height - top - labH - 14;
      const max = Math.max(1, ...items.flatMap(i => [Math.abs(i.cur), Math.abs(i.cmp)]));
      const dMax = Math.max(1, ...items.map(i => Math.abs(i.fav ?? i.cur - i.cmp)));
      const y = (v: number) => top + mainH - Math.abs(v) / max * mainH;
      const z = varH / 2 + 4;
      return (<>
        <defs><Hatch id={hid} /></defs>
        <line x1={0} x2={w} y1={z} y2={z} stroke={MUTED} strokeWidth={1} />
        <text x={0} y={10} fontSize={9.5} fill={MUTED} fontWeight={700}>Δ{cmpKind}</text>
        <line x1={0} x2={w} y1={top + mainH} y2={top + mainH} stroke={INK} strokeWidth={1.2} />
        {items.map((it, i) => {
          const cx = i * slot + slot / 2, d = it.fav ?? it.cur - it.cmp, dh = Math.abs(d) / dMax * (varH / 2 - 12);
          const on = hover === it.key || selected === it.key, kind = it.kind;
          return (
            <g key={it.key} style={{ cursor: onPick ? "pointer" : "default" }} onClick={() => onPick?.(it)} onMouseEnter={() => setHover(it.key)} onMouseLeave={() => setHover(null)}>
              <rect x={i * slot} y={0} width={slot} height={height} fill={on ? "rgba(37,99,235,0.06)" : "transparent"} />
              <rect x={cx - bw * 0.35} y={d >= 0 ? z - dh : z} width={bw * 0.7} height={Math.max(dh, 0.5)} fill={d >= 0 ? POS : NEG} />
              <text x={cx} y={d >= 0 ? z - dh - 3 : z + dh + 10} fontSize={9.5} textAnchor="middle" fill={d >= 0 ? POS : NEG} fontWeight={700}>{fmtDelta(d)}</text>
              <rect x={cx - bw / 2 + bw * 0.28} y={y(it.cmp)} width={bw} height={top + mainH - y(it.cmp)} fill={fillFor(cmpKind, hid)} stroke={strokeFor(cmpKind)} strokeWidth={1} />
              <rect x={cx - bw / 2 - bw * 0.12} y={y(it.cur)} width={bw} height={top + mainH - y(it.cur)} fill={fillFor(kind, hid)} stroke={INK} strokeWidth={1} />
              <text x={cx - bw * 0.12} y={y(Math.max(Math.abs(it.cur), Math.abs(it.cmp))) - 5} fontSize={10.5} textAnchor="middle" fill={TXT} fontWeight={700}>{fmt(it.cur)}</text>
              {wrap(it.label, Math.max(6, Math.floor(slot / 6.2))).map((l, k) => (
                <text key={k} x={cx} y={top + mainH + 14 + k * 11} fontSize={10.5} textAnchor="middle" fill={on ? ACCENT : TXT} fontWeight={on ? 700 : 500}>{l}</text>
              ))}
            </g>
          );
        })}
      </>);
    }}</Frame>
  );
}

// ─── Waterfall / bridge ──────────────────────────────────────────────────────
export interface WStep { key: string; label: string; value: number; total?: boolean; kind?: Kind; sub?: string }
export function Waterfall({ steps, height = 320, fmt, fmtDelta, onPick, title }: {
  steps: WStep[]; height?: number; fmt: (v: number) => string; fmtDelta: (v: number) => string; onPick?: (s: WStep) => void; title?: string;
}) {
  const hid = "w" + useId().replace(/:/g, "");
  const [hover, setHover] = useState<string | null>(null);
  return (
    <Frame height={height} title={title} data={steps}>{w => {
      let run = 0;
      const bars = steps.map(s => { const from = s.total ? 0 : run; const to = s.total ? s.value : run + s.value; run = to; return { s, from, to }; });
      const lo = Math.min(0, ...bars.flatMap(b => [b.from, b.to])), hi = Math.max(...bars.flatMap(b => [b.from, b.to]), 1);
      // Break the axis when all totals sit far above zero (think-cell axis break) so deltas stay legible
      const minTotal = Math.min(...bars.filter(b => b.s.total).map(b => b.to));
      const deltaLo = Math.min(...bars.filter(b => !b.s.total).flatMap(b => [b.from, b.to]), hi);
      const brk = lo >= 0 && minTotal > 0 && deltaLo > hi * 0.55 ? Math.max(0, deltaLo - (hi - deltaLo) * 0.9) : lo;
      const labH = 34, top = 22, H = height - top - labH;
      const y = (v: number) => top + H - (Math.max(v, brk) - brk) / (hi - brk) * H;
      const n = steps.length, slot = w / n, bw = Math.min(54, slot * 0.62);
      return (<>
        <defs><Hatch id={hid} /></defs>
        <line x1={0} x2={w} y1={y(brk)} y2={y(brk)} stroke={INK} strokeWidth={1.2} />
        {brk > lo && <g><path d={`M2 ${y(brk) - 8} l10 -4 M2 ${y(brk) - 3} l10 -4`} stroke={MUTED} strokeWidth={1.2} /></g>}
        {bars.map((b, i) => {
          const x = i * slot + (slot - bw) / 2, yt = y(Math.max(b.from, b.to)), yb = y(Math.min(b.from, b.to));
          const d = b.to - b.from, on = hover === b.s.key;
          const fill = b.s.total ? fillFor(b.s.kind || "AC", hid) : d >= 0 ? POS : NEG;
          const next = bars[i + 1];
          return (
            <g key={b.s.key} style={{ cursor: onPick ? "pointer" : "default" }} onClick={() => onPick?.(b.s)} onMouseEnter={() => setHover(b.s.key)} onMouseLeave={() => setHover(null)}>
              <rect x={i * slot} y={0} width={slot} height={height} fill={on ? "rgba(37,99,235,0.06)" : "transparent"} />
              <rect x={x} y={yt} width={bw} height={Math.max(yb - yt, 1)} fill={fill} stroke={b.s.total ? INK : "none"} strokeWidth={1} />
              {next && <line x1={x + bw} x2={x + slot} y1={y(b.to)} y2={y(b.to)} stroke={MUTED} strokeWidth={0.8} strokeDasharray="2 2" />}
              <text x={x + bw / 2} y={b.s.total || d >= 0 ? yt - 5 : yb + 12} fontSize={10.5} textAnchor="middle" fontWeight={700} fill={b.s.total ? TXT : d >= 0 ? POS : NEG}>
                {b.s.total ? fmt(b.to) : fmtDelta(d)}
              </text>
              {wrap(b.s.label, Math.max(7, Math.floor(slot / 5.8))).map((l, k) => (
                <text key={k} x={x + bw / 2} y={top + H + 14 + k * 11} fontSize={10} textAnchor="middle" fill={on ? ACCENT : b.s.total ? INK : TXT} fontWeight={b.s.total ? 700 : 500}>{l}</text>
              ))}
            </g>
          );
        })}
      </>);
    }}</Frame>
  );
}

// ─── Horizontal variance / ranking bars ──────────────────────────────────────
export interface HRow { key: string; label: string; value: number; right?: string; sub?: string }
export function HBars({ rows, fmt, signed = true, onPick, title, labelW = 170, color }: {
  rows: HRow[]; fmt: (v: number) => string; signed?: boolean; onPick?: (r: HRow) => void; title?: string; labelW?: number; color?: string;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const rh = 24, height = rows.length * rh + 8;
  return (
    <Frame height={height} title={title} data={rows}>{w => {
      const rightW = rows.some(r => r.right) ? 64 : 0, plotX = labelW, plotW = Math.max(40, w - labelW - rightW - 8);
      const max = Math.max(1, ...rows.map(r => Math.abs(r.value)));
      const zero = signed ? plotX + plotW / 2 : plotX, half = signed ? plotW / 2 - 50 : plotW - 60;
      return (<>
        <line x1={zero} x2={zero} y1={0} y2={height} stroke={INK} strokeWidth={1} />
        {rows.map((r, i) => {
          const y = 4 + i * rh, len = Math.abs(r.value) / max * half, pos = r.value >= 0, on = hover === r.key;
          const fill = color || (signed ? (pos ? POS : NEG) : INK);
          return (
            <g key={r.key} style={{ cursor: onPick ? "pointer" : "default" }} onClick={() => onPick?.(r)} onMouseEnter={() => setHover(r.key)} onMouseLeave={() => setHover(null)}>
              <rect x={0} y={y - 2} width={w} height={rh} fill={on ? "rgba(37,99,235,0.06)" : i % 2 ? "rgba(148,163,184,0.06)" : "transparent"} />
              <text x={labelW - 10} y={y + 14} fontSize={11} textAnchor="end" fill={on ? ACCENT : TXT} fontWeight={on ? 700 : 500}>{clip(r.label, Math.floor((labelW - 14) / 6.1))}</text>
              <rect x={pos ? zero : zero - len} y={y + 3} width={Math.max(len, 1)} height={rh - 10} fill={fill} />
              <text x={pos ? zero + len + 5 : zero - len - 5} y={y + 14} fontSize={10.5} textAnchor={pos ? "start" : "end"} fill={signed ? fill : TXT} fontWeight={700}>{fmt(r.value)}</text>
              {r.right && <text x={w - 4} y={y + 14} fontSize={10.5} textAnchor="end" fill={MUTED} fontWeight={600}>{r.right}</text>}
            </g>
          );
        })}
      </>);
    }}</Frame>
  );
}

// ─── Heatmap matrix ──────────────────────────────────────────────────────────
export function Heatmap({ rows, cols, cell, onPick, title, scale = 5 }: {
  rows: string[]; cols: string[]; cell: (r: number, c: number) => { v: number; text: string; sub?: string };
  onPick?: (r: number, c: number) => void; title?: string; scale?: number;
}) {
  const rh = 34, headH = 30, height = headH + rows.length * rh + 2;
  const [hover, setHover] = useState<string | null>(null);
  const colour = (v: number) => {
    const t = Math.max(-1, Math.min(1, v / scale));
    const [r, g, b] = t >= 0 ? [22, 163, 74] : [220, 38, 38];
    return `rgba(${r},${g},${b},${0.08 + Math.abs(t) * 0.55})`;
  };
  return (
    <Frame height={height} title={title} data={rows}>{w => {
      const lw = Math.min(200, w * 0.28), cw = (w - lw) / cols.length;
      return (<>
        {cols.map((c, j) => wrap(c, Math.floor(cw / 6)).map((l, k) => <text key={c + k} x={lw + j * cw + cw / 2} y={11 + k * 11} fontSize={10} textAnchor="middle" fill={MUTED} fontWeight={700}>{l}</text>))}
        {rows.map((r, i) => (
          <g key={r}>
            <text x={lw - 10} y={headH + i * rh + rh / 2 + 4} fontSize={11} textAnchor="end" fill={TXT} fontWeight={600}>{clip(r, Math.floor((lw - 14) / 6.3))}</text>
            {cols.map((_, j) => {
              const c = cell(i, j), k = `${i}-${j}`, on = hover === k;
              return (
                <g key={k} style={{ cursor: onPick ? "pointer" : "default" }} onClick={() => onPick?.(i, j)} onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover(null)}>
                  <rect x={lw + j * cw + 1} y={headH + i * rh + 1} width={cw - 2} height={rh - 2} rx={3} fill={colour(c.v)} stroke={on ? ACCENT : "none"} strokeWidth={1.5} />
                  <text x={lw + j * cw + cw / 2} y={headH + i * rh + (c.sub ? 15 : 21)} fontSize={11} textAnchor="middle" fill={INK} fontWeight={700}>{c.text}</text>
                  {c.sub && <text x={lw + j * cw + cw / 2} y={headH + i * rh + 27} fontSize={9.5} textAnchor="middle" fill={MUTED}>{c.sub}</text>}
                </g>
              );
            })}
          </g>
        ))}
      </>);
    }}</Frame>
  );
}

// ─── Trend lines (IBCS: AC solid, FC dashed, BU thin outline, PY grey) ───────
export interface TSeries { name: string; kind: Kind; values: (number | null)[] }
export function Trend({ labels, series, height = 280, fmt, splitAt, onPick, title }: {
  labels: string[]; series: TSeries[]; height?: number; fmt: (v: number) => string; splitAt?: number; onPick?: (i: number) => void; title?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  return (
    <Frame height={height} title={title} data={labels.map((l, i) => ({ period: l, ...Object.fromEntries(series.map(s => [s.name, s.values[i]])) }))}>{w => {
      const padL = 6, padR = 70, top = 16, bot = 26, H = height - top - bot, n = labels.length, step = (w - padL - padR) / Math.max(n - 1, 1);
      const all = series.flatMap(s => s.values.filter((v): v is number => v != null));
      const lo0 = Math.min(...all), hi0 = Math.max(...all), pad = (hi0 - lo0) * 0.15 || Math.abs(hi0) * 0.1 || 1;
      const lo = lo0 - pad, hi = hi0 + pad;
      const x = (i: number) => padL + i * step, y = (v: number) => top + H - (v - lo) / (hi - lo) * H;
      const style = (k: Kind) => k === "PY" ? { stroke: GREY, w: 2, dash: "" } : k === "BU" ? { stroke: "#64748b", w: 1.4, dash: "5 3" } : k === "FC" ? { stroke: INK, w: 2.2, dash: "3 3" } : { stroke: INK, w: 2.6, dash: "" };
      const ends = series.map(s => { const li = s.values.map((v, i) => v != null ? i : -1).filter(i => i >= 0).pop(); return { s, li, y: li != null ? y(s.values[li]!) : 0 }; })
        .filter(e => e.li != null).sort((a, b) => a.y - b.y);
      for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 12) ends[k].y = ends[k - 1].y + 12;
      const endY = new Map(ends.map(e => [e.s.name, e.y]));
      return (<>
        {splitAt != null && splitAt > 0 && splitAt < n && <>
          <rect x={x(splitAt - 0.5)} y={top} width={w - padR - x(splitAt - 0.5)} height={H} fill="rgba(148,163,184,0.10)" />
          <text x={x(splitAt - 0.5) + 4} y={top + 10} fontSize={9.5} fill={MUTED} fontWeight={700}>FORECAST</text>
        </>}
        {[0, 0.5, 1].map(t => <line key={t} x1={padL} x2={w - padR} y1={top + H * t} y2={top + H * t} stroke={RULE} />)}
        {series.map(s => {
          const st = style(s.kind); let d = "";
          s.values.forEach((v, i) => { if (v == null) return; d += `${d && s.values[i - 1] != null ? "L" : "M"}${x(i)},${y(v)}`; });
          const li = s.values.map((v, i) => v != null ? i : -1).filter(i => i >= 0).pop();
          return (
            <g key={s.name}>
              <path d={d} fill="none" stroke={st.stroke} strokeWidth={st.w} strokeDasharray={st.dash} />
              {s.kind === "AC" && s.values.map((v, i) => v != null && <circle key={i} cx={x(i)} cy={y(v)} r={2.6} fill={INK} />)}
              {li != null && <text x={x(li) + 6} y={(endY.get(s.name) ?? y(s.values[li]!)) + 4} fontSize={10} fill={st.stroke} fontWeight={700}>{s.name} {fmt(s.values[li]!)}</text>}
            </g>
          );
        })}
        {labels.map((l, i) => (
          <g key={i} style={{ cursor: onPick ? "pointer" : "default" }} onClick={() => onPick?.(i)} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <rect x={x(i) - step / 2} y={top} width={step} height={H + bot} fill={hover === i ? "rgba(37,99,235,0.07)" : "transparent"} />
            <text x={x(i)} y={height - 8} fontSize={10} textAnchor="middle" fill={hover === i ? ACCENT : MUTED} fontWeight={hover === i ? 700 : 500}>{l}</text>
            {hover === i && series.map((s, k) => s.values[i] != null && (
              <text key={s.name} x={x(i) + (i > n * 0.7 ? -6 : 6)} y={top + 12 + k * 12} fontSize={10} textAnchor={i > n * 0.7 ? "end" : "start"} fill={style(s.kind).stroke} fontWeight={700}>{s.name}: {fmt(s.values[i]!)}</text>
            ))}
          </g>
        ))}
      </>);
    }}</Frame>
  );
}

// ─── SVG statement table with integrated variance bars and sparklines ───────
export type TCell =
  | { t: "num"; text: string; tone?: "pos" | "neg" | "muted" }
  | { t: "bar"; v: number; max: number; text?: string }
  | { t: "bullet"; v: number; target: number; max: number }
  | { t: "spark"; values: number[]; split?: number }
  | { t: "text"; text: string };
export interface TCol { label: string; w: number; align?: "left" | "right" | "center"; group?: string }
export interface TRow { key: string; label: string; level?: "leaf" | "sub" | "total" | "ratio"; cells: TCell[] }
export function StatementTable({ cols, rows, onPick, title, labelW = 210 }: {
  cols: TCol[]; rows: TRow[]; onPick?: (row: TRow, col: number) => void; title?: string; labelW?: number;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const rh = 23, headH = cols.some(c => c.group) ? 34 : 22, height = headH + rows.reduce((s, r) => s + rh + (r.level === "total" ? 3 : 0), 0) + 4;
  return (
    <Frame height={height} title={title} data={rows.map(r => ({ line: r.label, ...Object.fromEntries(r.cells.map((c, i) => [cols[i]?.group ? `${cols[i].group} ${cols[i].label}` : cols[i]?.label ?? `col${i}`, c.t === "num" ? c.text : c.t === "bar" ? c.text ?? c.v : c.t === "bullet" ? `${c.v} / ${c.target}` : c.t === "spark" ? c.values.join(" ") : ""])) }))} minWidth={labelW + cols.reduce((s, c) => s + c.w, 0)}>{w => {
      const tw = cols.reduce((s, c) => s + c.w, 0), k = (w - labelW - 10) / tw;
      const xs: number[] = []; let acc = labelW; cols.forEach(c => { xs.push(acc); acc += c.w * k; });
      let yy = headH;
      const groups = cols.map((c, i) => ({ g: c.group, i })).filter((g, i, a) => g.g && (i === 0 || a[i - 1].g !== g.g));
      return (<>
        {groups.map(g => {
          const span = cols.slice(g.i).findIndex((c, j) => j > 0 && c.group !== g.g); const end = span < 0 ? cols.length : g.i + span;
          const x0 = xs[g.i] + 4, x1 = (xs[end - 1] + cols[end - 1].w * k) - 4;
          return <g key={g.i}><text x={(x0 + x1) / 2} y={10} fontSize={9.5} textAnchor="middle" fill={INK} fontWeight={800} letterSpacing={0.4}>{g.g}</text><line x1={x0} x2={x1} y1={14} y2={14} stroke={INK} strokeWidth={0.8} /></g>;
        })}
        {cols.map((c, i) => (
          <text key={i} x={c.align === "left" ? xs[i] + 6 : c.align === "center" ? xs[i] + c.w * k / 2 : xs[i] + c.w * k - 6} y={headH - 7} fontSize={9.5}
            textAnchor={c.align === "left" ? "start" : c.align === "center" ? "middle" : "end"} fill={MUTED} fontWeight={700} letterSpacing={0.3}>{c.label}</text>
        ))}
        <line x1={0} x2={w} y1={headH - 1} y2={headH - 1} stroke={INK} strokeWidth={1} />
        {rows.map((r, ri) => {
          const y0 = yy + (r.level === "total" ? 3 : 0); yy = y0 + rh;
          const bold = r.level === "total" ? 800 : r.level === "sub" ? 700 : 500, on = hover === r.key;
          return (
            <g key={r.key} onMouseEnter={() => setHover(r.key)} onMouseLeave={() => setHover(null)}>
              {r.level === "total" && <line x1={0} x2={w} y1={y0 - 1} y2={y0 - 1} stroke={INK} strokeWidth={1} />}
              <rect x={0} y={y0} width={w} height={rh} fill={on ? "rgba(37,99,235,0.06)" : r.level === "total" ? "rgba(30,41,59,0.045)" : ri % 2 ? "rgba(148,163,184,0.05)" : "transparent"} />
              <text x={r.level === "leaf" || r.level === "ratio" ? 16 : 6} y={y0 + 15.5} fontSize={11.5} fill={r.level === "ratio" ? MUTED : INK} fontWeight={bold} fontStyle={r.level === "ratio" ? "italic" : "normal"}>{(() => { const max = Math.floor((labelW - (r.level === "leaf" || r.level === "ratio" ? 22 : 12)) / 6.4); return r.label.length > max ? <>{r.label.slice(0, max - 1).trimEnd()}…<title>{r.label}</title></> : r.label; })()}</text>
              {r.cells.map((c, ci) => {
                const cw = cols[ci].w * k, x = xs[ci];
                const click = onPick ? { onClick: () => onPick(r, ci), style: { cursor: "pointer" } } : {};
                if (c.t === "num" || c.t === "text") {
                  const al = cols[ci].align || (c.t === "num" ? "right" : "left");
                  const fill = c.t === "num" && c.tone === "pos" ? POS : c.t === "num" && c.tone === "neg" ? NEG : c.t === "num" && c.tone === "muted" ? MUTED : INK;
                  return <g key={ci} {...click}><rect x={x} y={y0} width={cw} height={rh} fill="transparent" />
                    <text x={al === "left" ? x + 6 : al === "center" ? x + cw / 2 : x + cw - 6} y={y0 + 15.5} fontSize={11.5} textAnchor={al === "left" ? "start" : al === "center" ? "middle" : "end"} fill={fill} fontWeight={bold} style={{ fontVariantNumeric: "tabular-nums" }}>{c.text}</text></g>;
                }
                if (c.t === "bar") {
                  const mid = x + cw / 2, len = c.max ? Math.min(1, Math.abs(c.v) / c.max) * (cw / 2 - 4) : 0, pos = c.v >= 0;
                  return <g key={ci} {...click}><rect x={x} y={y0} width={cw} height={rh} fill="transparent" />
                    <line x1={mid} x2={mid} y1={y0 + 2} y2={y0 + rh - 2} stroke={MUTED} strokeWidth={0.8} />
                    <rect x={pos ? mid : mid - len} y={y0 + 6} width={Math.max(len, 0.5)} height={rh - 12} fill={pos ? POS : NEG} /></g>;
                }
                if (c.t === "bullet") {
                  const s = (v: number) => x + 6 + Math.min(1, Math.max(0, v / (c.max || 1))) * (cw - 12);
                  const good = c.v >= c.target;
                  return <g key={ci} {...click}><rect x={x + 6} y={y0 + 7} width={cw - 12} height={rh - 14} fill="#eef2f6" />
                    <rect x={x + 6} y={y0 + 9} width={Math.max(0, s(c.v) - x - 6)} height={rh - 18} fill={good ? INK : NEG} />
                    <line x1={s(c.target)} x2={s(c.target)} y1={y0 + 4} y2={y0 + rh - 4} stroke={INK} strokeWidth={2} /></g>;
                }
                const vals = c.values, lo = Math.min(...vals), hi = Math.max(...vals), sx = (cw - 12) / Math.max(vals.length - 1, 1);
                const py = (v: number) => y0 + rh - 5 - (hi > lo ? (v - lo) / (hi - lo) : 0.5) * (rh - 10);
                const pts = vals.map((v, i) => `${x + 6 + i * sx},${py(v)}`);
                const sp = c.split ?? vals.length;
                return <g key={ci}>
                  <polyline points={pts.slice(0, sp).join(" ")} fill="none" stroke={INK} strokeWidth={1.4} />
                  {sp < vals.length && <polyline points={pts.slice(Math.max(sp - 1, 0)).join(" ")} fill="none" stroke={INK} strokeWidth={1.2} strokeDasharray="2 2" />}
                  <circle cx={x + 6 + (sp - 1) * sx} cy={py(vals[sp - 1])} r={2} fill={INK} /></g>;
              })}
            </g>
          );
        })}
      </>);
    }}</Frame>
  );
}
