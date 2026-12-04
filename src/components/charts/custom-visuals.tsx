"use client";
// Custom SVG visuals for chart types ECharts has no native series for:
// IBCS bullet, KPI sparkline tiles, marimekko, waffle, convex treemap, circle packing, icicle, liquid gauge.
import { useId } from "react";
import { hierarchy, pack, partition } from "d3-hierarchy";
import type { ChartTheme } from "./echart";
import type { GalleryData } from "@/lib/chart-gallery-data";

const fmt = (v: number) => Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1);
const txt = (t: ChartTheme, size = 10) => ({ fill: t.text, fontSize: size });

// ─── Bullet (Stephen Few / IBCS): qualitative bands, actual bar, target tick ────
export function BulletChart({ d, t, h }: { d: GalleryData; t: ChartTheme; h: number }) {
  const rows = d.kpi, rowH = Math.min(36, (h - 8) / rows.length), W = 400, L = 120;
  return (
    <svg viewBox={`0 0 ${W} ${rows.length * rowH + 8}`} width="100%" height={h} role="img" aria-label="Bullet chart">
      {rows.map((k, i) => {
        const max = Math.max(k.target, k.value) * 1.15, x = (v: number) => L + (v / max) * (W - L - 10), y = 4 + i * rowH;
        return (
          <g key={k.name}>
            <text x={L - 8} y={y + rowH / 2 + 3} textAnchor="end" {...txt(t)}>{k.name}</text>
            {[1, 0.85, 0.7].map((b, j) => <rect key={j} x={L} y={y + 4} width={x(max * b) - L} height={rowH - 8} fill={t.palette[0]} opacity={0.08 + j * 0.07} />)}
            <rect x={L} y={y + rowH * 0.38} width={x(k.value) - L} height={rowH * 0.24} fill={k.value >= k.target ? t.palette[0] : t.neg} />
            <line x1={x(k.target)} x2={x(k.target)} y1={y + 6} y2={y + rowH - 6} stroke={t.text} strokeWidth={2} />
            <text x={x(k.value) + 4} y={y + rowH / 2 + 3} {...txt(t, 9)}>{fmt(k.value)}</text>
          </g>
        );
      })}
    </svg>
  );
}

// ─── KPI tiles with sparkline + variance vs plan ──────────────────────────────
export function KpiSparkTiles({ d, t, h }: { d: GalleryData; t: ChartTheme; h: number }) {
  const tiles = d.monthly.slice(0, 4).map((m, i) => ({ ...m, total: m.values.reduce((s, v) => s + v, 0), v: d.variance[i] }));
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, height: h }}>
      {tiles.map(tl => {
        const min = Math.min(...tl.values), max = Math.max(...tl.values), pts = tl.values.map((v, i) => `${(i / 11) * 100},${28 - ((v - min) / (max - min || 1)) * 24}`).join(" ");
        const dlt = tl.v && tl.v.plan ? (tl.v.actual - tl.v.plan) / Math.abs(tl.v.plan) * 100 : 0;
        return (
          <div key={tl.name} style={{ border: `1px solid ${t.border}`, borderRadius: 8, padding: "6px 8px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div style={{ fontSize: 10, color: t.muted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{tl.name}</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: t.text }}>{fmt(tl.total)} <span style={{ fontSize: 10, fontWeight: 600, color: dlt >= 0 ? t.pos : t.neg }}>{dlt >= 0 ? "▲" : "▼"} {Math.abs(dlt).toFixed(1)}%</span></div>
            <svg viewBox="0 0 100 30" width="100%" height={Math.max(16, h / 2 - 50)} preserveAspectRatio="none"><polyline points={pts} fill="none" stroke={t.palette[0]} strokeWidth={1.6} vectorEffect="non-scaling-stroke" /></svg>
          </div>
        );
      })}
    </div>
  );
}

// ─── Marimekko: column width = member total, segments = mix ───────────────────
export function Marimekko({ d, t, h }: { d: GalleryData; t: ChartTheme; h: number }) {
  const W = 400, H = h, top = 4, bottom = 18;
  const cols = d.hierarchy.map(c => ({ ...c, total: c.children.reduce((s, x) => s + x.value, 0) })).filter(c => c.total > 0);
  const grand = cols.reduce((s, c) => s + c.total, 0) || 1;
  const segNames = [...new Set(cols.flatMap(c => c.children.map(x => x.name)))];
  let x = 0;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={h} role="img" aria-label="Marimekko chart">
      {cols.map(c => {
        const w = (c.total / grand) * W, x0 = x; x += w; let y = top;
        return (
          <g key={c.name}>
            {c.children.map(s => { const sh = (s.value / c.total) * (H - top - bottom), y0 = y; y += sh; return <rect key={s.name} x={x0 + 0.5} y={y0} width={Math.max(0, w - 1)} height={Math.max(0, sh - 1)} fill={t.palette[segNames.indexOf(s.name) % t.palette.length]}><title>{`${c.name} · ${s.name}: ${fmt(s.value)}`}</title></rect>; })}
            <text x={x0 + w / 2} y={H - 5} textAnchor="middle" {...txt(t, 9)}>{w > 40 ? c.name.slice(0, Math.floor(w / 6)) : ""}</text>
          </g>
        );
      })}
    </svg>
  );
}

// ─── Waffle: 10×10 share grid ─────────────────────────────────────────────────
export function Waffle({ d, t, h }: { d: GalleryData; t: ChartTheme; h: number }) {
  const parts = d.variance.map(v => ({ name: v.name, v: Math.max(0, v.actual) }));
  const tot = parts.reduce((s, p) => s + p.v, 0) || 1;
  const cells: number[] = []; parts.forEach((p, i) => { const n = Math.round(p.v / tot * 100); for (let k = 0; k < n && cells.length < 100; k++) cells.push(i); });
  while (cells.length < 100) cells.push(parts.length - 1);
  const s = Math.min((h - 4) / 10, 18);
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "center", height: h }}>
      <svg viewBox={`0 0 ${s * 10} ${s * 10}`} width={s * 10} height={s * 10} role="img" aria-label="Waffle chart">
        {cells.map((c, i) => <rect key={i} x={(i % 10) * s + 1} y={Math.floor(i / 10) * s + 1} width={s - 2} height={s - 2} rx={2} fill={t.palette[c % t.palette.length]} />)}
      </svg>
      <div style={{ fontSize: 10, color: t.muted, display: "flex", flexDirection: "column", gap: 3 }}>
        {parts.map((p, i) => <span key={p.name}><span style={{ display: "inline-block", width: 8, height: 8, background: t.palette[i % t.palette.length], marginRight: 5, borderRadius: 2 }} />{p.name} {Math.round(p.v / tot * 100)}%</span>)}
      </div>
    </div>
  );
}

// ─── Convex treemap: recursive area-proportional bisection of a convex polygon ──
type Pt = [number, number];
const area = (p: Pt[]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
function clip(poly: Pt[], n: Pt, c: number): Pt[] {   // keep n·p <= c (Sutherland–Hodgman)
  const out: Pt[] = [], f = (p: Pt) => n[0] * p[0] + n[1] * p[1] - c;
  poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa <= 0) out.push(a);
    if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) { const k = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); } });
  return out;
}
function convexSplit(poly: Pt[], items: { name: string; value: number; color: string }[], depth: number, out: { poly: Pt[]; name: string; value: number; color: string }[]) {
  if (items.length === 1 || poly.length < 3) { if (items[0]) out.push({ poly, ...items[0] }); return; }
  const sorted = [...items].sort((a, b) => b.value - a.value), A: typeof items = [], B: typeof items = [];
  let sa = 0, sb = 0; for (const it of sorted) { if (sa <= sb) { A.push(it); sa += it.value; } else { B.push(it); sb += it.value; } }
  const frac = sa / (sa + sb || 1), ang = depth * 1.13 + 0.35, n: Pt = [Math.cos(ang), Math.sin(ang)];
  const proj = poly.map(p => n[0] * p[0] + n[1] * p[1]); let lo = Math.min(...proj), hi = Math.max(...proj); const total = area(poly);
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (area(clip(poly, n, mid)) / total < frac) lo = mid; else hi = mid; }
  const c = (lo + hi) / 2;
  convexSplit(clip(poly, n, c), A, depth + 1, out);
  convexSplit(clip(poly, [-n[0], -n[1]], -c), B, depth + 1, out);
}
export function ConvexTreemap({ d, t, h }: { d: GalleryData; t: ChartTheme; h: number }) {
  const W = 400, H = h, cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 4;
  const outer: Pt[] = Array.from({ length: 10 }, (_, i) => [cx + R * 1.35 * Math.cos(i / 10 * Math.PI * 2), cy + R * Math.sin(i / 10 * Math.PI * 2)]);
  const items = d.hierarchy.flatMap((p, pi) => p.children.map(c => ({ name: `${p.name} · ${c.name}`, value: c.value, color: t.palette[pi % t.palette.length] }))).filter(i => i.value > 0);
  const cells: { poly: Pt[]; name: string; value: number; color: string }[] = []; convexSplit(outer, items, 0, cells);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={h} role="img" aria-label="Convex treemap">
      {cells.map((c, i) => { const ctr = c.poly.reduce((s, p) => [s[0] + p[0] / c.poly.length, s[1] + p[1] / c.poly.length], [0, 0]);
        return <g key={i}><polygon points={c.poly.map(p => p.join(",")).join(" ")} fill={c.color} fillOpacity={0.55 + (i % 3) * 0.15} stroke={t.card} strokeWidth={1.5}><title>{`${c.name}: ${fmt(c.value)}`}</title></polygon>
          {area(c.poly) > 1800 && <text x={ctr[0]} y={ctr[1]} textAnchor="middle" fill="#fff" fontSize={8}>{c.name.split(" · ")[1]?.slice(0, 14)}</text>}</g>; })}
    </svg>
  );
}

// ─── Circle packing & icicle (d3-hierarchy layouts) ──────────────────────────
const root = (d: GalleryData) => hierarchy<{ name: string; value?: number; children?: any[] }>({ name: "Group", children: d.hierarchy }).sum(n => n.value || 0).sort((a, b) => (b.value || 0) - (a.value || 0));
export function CirclePack({ d, t, h }: { d: GalleryData; t: ChartTheme; h: number }) {
  const S = h, r = pack<any>().size([S, S]).padding(3)(root(d)), nodes = r.descendants();
  const topIdx = (n: typeof r) => { const a = n.ancestors().find(x => x.depth === 1); return a ? r.children!.indexOf(a) : 0; };
  return (
    <svg viewBox={`0 0 ${S} ${S}`} width="100%" height={h} role="img" aria-label="Circle packing">
      {nodes.map((n, i) => <circle key={i} cx={n.x} cy={n.y} r={n.r} fill={n.depth === 0 ? "none" : t.palette[topIdx(n) % t.palette.length]} fillOpacity={n.depth === 1 ? 0.18 : 0.8} stroke={n.depth === 0 ? t.border : "none"}><title>{`${n.data.name}: ${fmt(n.value || 0)}`}</title></circle>)}
      {nodes.filter(n => n.depth === 2 && n.r > 16).map((n, i) => <text key={i} x={n.x} y={n.y + 3} textAnchor="middle" fill="#fff" fontSize={8}>{n.data.name.slice(0, Math.floor(n.r / 3.5))}</text>)}
    </svg>
  );
}
export function Icicle({ d, t, h }: { d: GalleryData; t: ChartTheme; h: number }) {
  const W = 400, r = partition<any>().size([h, W]).padding(1)(root(d)), nodes = r.descendants();
  return (
    <svg viewBox={`0 0 ${W} ${h}`} width="100%" height={h} role="img" aria-label="Icicle chart">
      {nodes.map((n, i) => { const top = n.ancestors().find(a => a.depth === 1); const ci = top ? r.children!.indexOf(top) : 0;
        return <g key={i}><rect x={n.y0} y={n.x0} width={n.y1 - n.y0} height={n.x1 - n.x0} fill={n.depth === 0 ? t.palette[10] : t.palette[ci % t.palette.length]} fillOpacity={n.depth === 2 ? 0.65 : 1}><title>{`${n.data.name}: ${fmt(n.value || 0)}`}</title></rect>
          {n.x1 - n.x0 > 11 && <text x={n.y0 + 4} y={(n.x0 + n.x1) / 2 + 3} fill="#fff" fontSize={8}>{n.data.name.slice(0, 22)}</text>}</g>; })}
    </svg>
  );
}

// ─── Liquid fill gauge ───────────────────────────────────────────────────────
export function LiquidGauge({ d, t, h }: { d: GalleryData; t: ChartTheme; h: number }) {
  const id = useId().replace(/:/g, "");
  const k = d.kpi[1] || { name: "Attainment", value: 96, target: 100 }, pct = Math.max(0, Math.min(1, k.value / 100)), S = h, R = S / 2 - 6, level = S / 2 + R - pct * 2 * R;
  const wave = `M0 ${level} ${Array.from({ length: 9 }, (_, i) => `Q ${i * S / 4 + S / 8} ${level + (i % 2 ? 6 : -6)} ${(i + 1) * S / 4} ${level}`).join(" ")} V ${S} H 0 Z`;
  return (
    <svg viewBox={`0 0 ${S} ${S}`} width="100%" height={h} role="img" aria-label="Liquid gauge">
      <defs><clipPath id={`lq${id}`}><circle cx={S / 2} cy={S / 2} r={R} /></clipPath></defs>
      <circle cx={S / 2} cy={S / 2} r={R + 4} fill="none" stroke={t.palette[0]} strokeWidth={2} />
      <g clipPath={`url(#lq${id})`}><path d={wave} fill={t.palette[0]} opacity={0.85}><animateTransform attributeName="transform" type="translate" from="0 0" to={`${-S / 2} 0`} dur="3s" repeatCount="indefinite" /></path></g>
      <text x={S / 2} y={S / 2} textAnchor="middle" fontSize={S / 7} fontWeight={700} fill={pct > 0.55 ? "#fff" : t.text}>{k.value.toFixed(1)}%</text>
      <text x={S / 2} y={S / 2 + S / 10} textAnchor="middle" fontSize={S / 18} fill={pct > 0.45 ? "#fff" : t.muted}>{k.name}</text>
    </svg>
  );
}
