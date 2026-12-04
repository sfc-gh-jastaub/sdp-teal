"use client";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { rollupPath, usersOf } from "@/lib/calc-studio-engine";
import { CalcModel, CertaintyBadge, certaintyOf, childrenOf, fmt, fmtDelta, hasFormula, isRatio, nameOf, order, VERSION_SHORT } from "./shared";

export type SourceInfo = {
  method: string; rows: number;
  drivers: { name: string; formatted: string }[];
  gl: { glCode: string; glName: string; amount: number }[];
};

type Node = { id: string; code: string; kind: "focus" | "child" | "source" | "rollup"; depth: number; coef: number; parentId?: string; parentCode?: string; y: number; childCount: number };

const W = 214, H = 84, GAP = 66, ROW = 98, PAD = 24;
const WR = 164, GR = 40; // compact roll-up chain
const wOf = (n: { kind: string }) => (n.kind === "rollup" ? WR : W);

export function LineageGraph({ model, version, focus, selected, expanded, zoom, sources, onToggle, onSelect, onFocus }: {
  model: CalcModel; version: string; focus: string; selected: string; expanded: Set<string>; zoom: number;
  sources: Record<string, SourceInfo | undefined>;
  onToggle: (id: string, code: string) => void; onSelect: (code: string) => void; onFocus: (code: string) => void;
}) {
  const vals = model.values[version] || {};
  const ord = useMemo(() => order(model), [model]);

  const layout = useMemo(() => {
    const nodes: Node[] = [];
    let slot = 0;
    // Left: drill-down tree (depth 1..n), mirrored so the inputs sit furthest left
    const place = (code: string, id: string, depth: number, coef: number, parentId: string | undefined, parentCode: string | undefined, trail: Set<string>): number => {
      const kids = trail.has(code) ? [] : childrenOf(model, code);
      const isLeaf = !hasFormula(model, code);
      const node: Node = { id, code, kind: depth === 0 ? "focus" : "child", depth, coef, parentId, parentCode, y: 0, childCount: isLeaf ? 1 : kids.length };
      nodes.push(node);
      const open = depth === 0 || expanded.has(id);
      const ys: number[] = [];
      if (open && !isLeaf) {
        const next = new Set(trail).add(code);
        kids.forEach((k, i) => ys.push(place(k.code, `${id}/${i}:${k.code}`, depth + 1, k.coef, id, code, next)));
      } else if (open && isLeaf && depth > 0) {
        const sid = `${id}/src`;
        nodes.push({ id: sid, code, kind: "source", depth: depth + 1, coef: 1, parentId: id, parentCode: code, y: slot, childCount: 0 });
        ys.push(slot++);
      }
      node.y = ys.length ? (ys[0] + ys[ys.length - 1]) / 2 : slot++;
      return node.y;
    };
    const fy = place(focus, "F", 0, 1, undefined, undefined, new Set());
    // Right: roll-up path to the top of the statement (Net Sales → GP → EBITDA → EBIT → EBT → NI)
    const path = rollupPath(focus, model.defs, ord);
    path.forEach((c, i) => nodes.push({ id: `R${i}`, code: c, kind: "rollup", depth: -(i + 1), coef: 1, parentId: i === 0 ? "F" : `R${i - 1}`, y: fy, childCount: 0 }));
    const maxDepth = Math.max(0, ...nodes.map(n => n.depth));
    const rows = Math.max(1, slot);
    return { nodes, maxDepth, rows, nPath: path.length };
  }, [model, focus, expanded, ord]);

  const xOf = (n: Node) => n.kind === "rollup"
    ? PAD + (layout.maxDepth + 1) * (W + GAP) + (-n.depth - 1) * (WR + GR)
    : PAD + (layout.maxDepth - n.depth) * (W + GAP);
  const yOf = (n: Node) => PAD + 22 + n.y * ROW;
  const width = PAD * 2 + (layout.maxDepth + 1) * (W + GAP) + layout.nPath * (WR + GR) - (layout.nPath ? GR : GAP);
  const height = PAD * 2 + 22 + layout.rows * ROW + 30;
  const byId = new Map(layout.nodes.map(n => [n.id, n]));

  // Keep the focus node in view when it changes
  const wrap = useRef<HTMLDivElement>(null);
  const focusNode = layout.nodes.find(n => n.kind === "focus");
  // Auto-fit: scale the graph down (to 85% at most, then scroll) so the whole lineage fits the viewport width
  const [avail, setAvail] = useState(0);
  useEffect(() => {
    const el = wrap.current?.parentElement;
    if (!el) return;
    const ro = new ResizeObserver(() => setAvail(el.clientWidth));
    ro.observe(el); setAvail(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const fit = avail ? Math.min(1, Math.max(0.85, (avail - 16) / width)) : 1;
  const z = zoom * fit;
  useLayoutEffect(() => {
    const el = wrap.current?.parentElement;
    if (!el || !focusNode) return;
    el.scrollTo({ left: Math.max(0, (xOf(focusNode) + W / 2) * z - el.clientWidth / 2), top: Math.max(0, (yOf(focusNode) + H / 2) * z - el.clientHeight / 2), behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, z]);

  const edges = layout.nodes.filter(n => n.parentId).map(n => {
    const p = byId.get(n.parentId!)!;
    // left nodes feed their parent (left → right); roll-up nodes are fed by their predecessor
    const [from, to] = n.kind === "rollup" ? [p, n] : [n, p];
    const x1 = xOf(from) + wOf(from), y1 = yOf(from) + H / 2, x2 = xOf(to), y2 = yOf(to) + H / 2;
    const mx = (x1 + x2) / 2;
    const ratioParent = n.kind === "child" && isRatio(model, p.code);
    const sign = n.kind === "source" ? "" : n.kind === "rollup" ? "" : ratioParent ? (n.id.endsWith(`/1:${n.code}`) ? "÷" : "") : n.coef < 0 ? "−" : n.coef !== 1 ? `×${+Math.abs(n.coef).toFixed(4)}` : "+";
    return { key: n.id, d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`, neg: n.coef < 0, source: n.kind === "source", rollup: n.kind === "rollup", sign, lx: mx, ly: (y1 + y2) / 2 };
  });

  const colHeader = (label: string, depth: number) => (
    <div key={label} style={{ position: "absolute", left: depth < 0 ? PAD + (layout.maxDepth + 1) * (W + GAP) : PAD + (layout.maxDepth - depth) * (W + GAP), top: PAD - 6, width: depth < 0 ? WR * 2 : W, textAlign: depth < 0 ? "left" : "center", fontSize: 10, fontWeight: 800, letterSpacing: 0.6, color: "var(--text-muted)", textTransform: "uppercase" }}>{label}</div>
  );

  return (
    <div ref={wrap} style={{ position: "relative", width: width * z, height: height * z }}>
      <div style={{ position: "absolute", left: 0, top: 0, width, height, transform: `scale(${z})`, transformOrigin: "0 0" }}>
        {layout.maxDepth > 0 && colHeader("◀ drill-down · made of", Math.min(1, layout.maxDepth))}
        {colHeader("selected", 0)}
        {layout.nodes.some(n => n.kind === "rollup") && colHeader("rolls up into ▶", -1)}
        <svg width={width} height={height} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}>
          <defs>
            <marker id="cs-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="rgba(100,116,139,0.6)" /></marker>
          </defs>
          {edges.map(e => (
            <g key={e.key}>
              <path d={e.d} fill="none" stroke={e.source ? "rgba(124,58,237,0.45)" : e.neg ? "rgba(220,38,38,0.55)" : e.rollup ? "rgba(217,119,6,0.6)" : "rgba(100,116,139,0.5)"} strokeWidth={e.rollup ? 2.2 : 1.6} strokeDasharray={e.source ? "5 4" : undefined} markerEnd="url(#cs-arrow)" />
              {e.sign && (
                <g transform={`translate(${e.lx},${e.ly})`}>
                  <circle r={9} fill="var(--bg-card, #fff)" stroke={e.neg ? "rgba(220,38,38,0.6)" : "rgba(100,116,139,0.45)"} />
                  <text textAnchor="middle" dominantBaseline="central" fontSize={e.sign.length > 1 ? 8 : 12} fontWeight={800} fill={e.neg ? "#dc2626" : "var(--text-secondary)"}>{e.sign}</text>
                </g>
              )}
            </g>
          ))}
        </svg>
        {layout.nodes.map(n => n.kind === "source"
          ? <SourceCard key={n.id} x={xOf(n)} y={yOf(n)} info={sources[`${n.code}|${version}`]} version={version} onClick={() => onSelect(n.code)} />
          : <NodeCard key={n.id} n={n} x={xOf(n)} y={yOf(n)} model={model} version={version} vals={vals}
              selected={selected === n.code} open={n.kind === "focus" || expanded.has(n.id)}
              onToggle={() => onToggle(n.id, n.code)} onSelect={() => onSelect(n.code)} onFocus={(c?: string) => onFocus(c || n.code)} />)}
      </div>
    </div>
  );
}

function NodeCard({ n, x, y, model, version, vals, selected, open, onToggle, onSelect, onFocus }: {
  n: Node; x: number; y: number; model: CalcModel; version: string; vals: Record<string, number>; selected: boolean; open: boolean;
  onToggle: () => void; onSelect: () => void; onFocus: (code?: string) => void;
}) {
  const v = vals[n.code];
  const ratio = isRatio(model, n.code);
  const focus = n.kind === "focus";
  const leaf = !hasFormula(model, n.code);
  const cert = certaintyOf(model, version, n.code);
  const parentVal = n.parentCode ? vals[n.parentCode] : undefined;
  const share = n.kind === "child" && !ratio && n.parentCode && !isRatio(model, n.parentCode) && parentVal ? (n.coef * (v || 0)) / parentVal : null;
  const cmp = version === "3" ? "2" : version === "2" ? "1" : null;
  const dv = cmp ? (v ?? 0) - (model.values[cmp]?.[n.code] ?? 0) : null;
  const ratios = (focus || n.kind === "rollup") ? usersOf(n.code, model.defs).filter(u => u.ratio && model.defs[u.code]?.trim().startsWith(n.code)) : [];
  const noData = leaf && !model.counts[n.code];

  const border = focus ? "var(--accent)" : selected ? "var(--accent)" : n.kind === "rollup" ? "rgba(217,119,6,0.55)" : leaf ? "rgba(148,163,184,0.7)" : "rgba(30,95,160,0.35)";
  return (
    <>
      <div onClick={onSelect} onDoubleClick={() => onFocus()} title={focus ? "Selected account" : "Click to inspect · double-click to center the graph here"}
        style={{ position: "absolute", left: x, top: y, width: wOf(n), height: H, boxSizing: "border-box", borderRadius: 12, cursor: "pointer",
          border: `${selected || focus ? 2 : 1.5}px ${noData ? "dashed" : "solid"} ${border}`,
          background: focus ? "var(--accent)" : n.kind === "rollup" ? "rgba(255,251,235,1)" : "var(--bg-card, #fff)",
          boxShadow: selected ? "0 0 0 4px rgba(30,95,160,0.15)" : "0 1px 3px rgba(0,0,0,0.06)", padding: "7px 10px", color: focus ? "#fff" : "var(--text-primary)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10, opacity: focus ? 0.85 : 1 }}>
          <code style={{ color: focus ? "#fff" : "var(--text-muted)", fontSize: 10 }}>{n.code}</code>
          {n.coef < 0 && n.kind === "child" && <span style={{ fontSize: 9, fontWeight: 800, color: focus ? "#fff" : "#dc2626" }}>subtracted</span>}
          <span style={{ flex: 1 }} />
          {focus ? <span style={{ background: "rgba(255,255,255,0.92)", borderRadius: 6, lineHeight: 0 }}><CertaintyBadge c={cert} /></span> : <CertaintyBadge c={cert} />}
        </div>
        <div style={{ fontSize: 12, fontWeight: 700, lineHeight: 1.2, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={nameOf(model, n.code)}>{nameOf(model, n.code)}</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 3 }}>
          <span style={{ fontSize: 14, fontWeight: 800, color: focus ? "#fff" : (v ?? 0) < 0 ? "#dc2626" : "var(--text-primary)", fontFeatureSettings: '"tnum"' }}>{noData ? "no data" : fmt(model, n.code, v)}</span>
          {dv !== null && Math.abs(dv) > (ratio ? 0.05 : 5e5) && !noData && (
            <span title={`vs ${VERSION_SHORT[cmp!]}`} style={{ fontSize: 10, fontWeight: 700, color: focus ? "rgba(255,255,255,0.85)" : "var(--text-muted)" }}>{fmtDelta(model, n.code, dv)} vs {VERSION_SHORT[cmp!][0]}</span>
          )}
        </div>
        {share !== null && Number.isFinite(share) && (
          <div title={`${(share * 100).toFixed(1)}% of ${nameOf(model, n.parentCode!)}`} style={{ position: "absolute", left: 10, right: 10, bottom: 6, height: 4, borderRadius: 2, background: "var(--bg-hover, #eef2f7)" }}>
            <div style={{ width: `${Math.min(100, Math.abs(share) * 100)}%`, height: "100%", borderRadius: 2, background: share < 0 ? "rgba(220,38,38,0.6)" : "rgba(30,95,160,0.6)" }} />
            <span style={{ position: "absolute", right: 0, top: -13, fontSize: 9, fontWeight: 700, color: "var(--text-muted)" }}>{(share * 100).toFixed(0)}% of parent</span>
          </div>
        )}
        {n.kind !== "focus" && (
          <button onClick={e => { e.stopPropagation(); onFocus(); }} title="Center the graph on this account"
            style={{ position: "absolute", top: -9, right: -9, width: 20, height: 20, borderRadius: 10, border: "1px solid var(--bg-card-border)", background: "var(--bg-card, #fff)", fontSize: 11, cursor: "pointer", color: "var(--accent)", lineHeight: "16px", padding: 0 }}>⤢</button>
        )}
      </div>
      {/* Drill handle on the left edge: expand one level */}
      {n.kind === "child" && (
        <button onClick={e => { e.stopPropagation(); onToggle(); }} title={open ? "Collapse" : leaf ? "Show source (GL / drivers / input method)" : `Drill into ${n.childCount} component(s)`}
          style={{ position: "absolute", left: x - 13, top: y + H / 2 - 12, minWidth: 24, height: 24, borderRadius: 12, border: `1.5px solid ${leaf ? "rgba(124,58,237,0.55)" : "var(--accent)"}`,
            background: open ? (leaf ? "#7c3aed" : "var(--accent)") : "var(--bg-card, #fff)", color: open ? "#fff" : leaf ? "#7c3aed" : "var(--accent)", fontSize: 11, fontWeight: 800, cursor: "pointer", padding: "0 5px", zIndex: 2 }}>
          {open ? "–" : leaf ? "◂" : `◂${n.childCount}`}
        </button>
      )}
      {ratios.length > 0 && (
        <div style={{ position: "absolute", left: x, top: y + H + 6, width: wOf(n), display: "flex", flexWrap: "wrap", gap: 4 }}>
          {ratios.map(r => (
            <button key={r.code} onClick={e => { e.stopPropagation(); onFocus(r.code); }} title={`${nameOf(model, r.code)} = ${model.defs[r.code]}`}
              style={{ fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 10, border: "1px solid rgba(217,119,6,0.4)", background: "rgba(255,251,235,1)", color: "#92400e", cursor: "pointer" }}>
              {nameOf(model, r.code).replace(/ %$/, "")} {fmt(model, r.code, model.values[version]?.[r.code])}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function SourceCard({ x, y, info, version, onClick }: { x: number; y: number; info?: SourceInfo; version: string; onClick: () => void }) {
  const actuals = version === "1";
  return (
    <div onClick={onClick} title="Open the Source tab below for transaction-level detail"
      style={{ position: "absolute", left: x, top: y - 6, width: W, minHeight: H + 12, boxSizing: "border-box", borderRadius: 10, cursor: "pointer", border: "1.5px dashed rgba(124,58,237,0.55)", background: "rgba(245,243,255,1)", padding: "6px 10px", fontSize: 10, color: "var(--text-secondary)" }}>
      <div style={{ fontSize: 10, fontWeight: 800, color: "#6d28d9", letterSpacing: 0.4 }}>{actuals ? "GL ACTUALS · SOURCE" : "PLAN INPUT · SOURCE"}</div>
      {!info ? <div style={{ marginTop: 4 }}>Loading…</div> : (
        <>
          <div style={{ marginTop: 2 }}>{info.method} · {info.rows.toLocaleString()} plan rows</div>
          {(actuals ? info.gl.slice(0, 3).map(g => `${g.glCode} ${g.glName}`) : info.drivers.slice(0, 2).map(d => `${d.name}: ${d.formatted}`)).map((t, i) => (
            <div key={i} style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontWeight: 600, color: "var(--text-primary)" }}>• {t}</div>
          ))}
          {actuals && info.gl.length > 3 && <div>+{info.gl.length - 3} more GL accounts</div>}
        </>
      )}
    </div>
  );
}
