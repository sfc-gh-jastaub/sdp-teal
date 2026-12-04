"use client";
import React from "react";
import type { AccountMeta, DefMap } from "@/lib/calc-studio-engine";
import { formatValue, isRatioExpr, operands, parseExpression } from "@/lib/calc-studio-engine";
import { CURRENCY_CODE } from "@/lib/planning-constants";
import { CONFIG } from "@/lib/industry-config-data";

export type CalcModel = {
  defs: DefMap;
  defMeta: Record<string, { code: string; expression: string; version: number; rationale: string; updatedBy: string; updatedAt: string; calcId: string }>;
  accounts: Record<string, AccountMeta>;
  values: Record<string, Record<string, number>>;
  methods: Record<string, Record<string, string>>;
  counts: Record<string, number>;
};

export type Filters = Record<string, string>;
export const VERSION_LABEL: Record<string, string> = Object.fromEntries(CONFIG.versions.filter(v => v.id <= 3).map(v => [String(v.id), v.label]));
export const VERSION_SHORT: Record<string, string> = { "1": "Actuals", "2": "Budget", "3": "Forecast" };

export const nameOf = (m: CalcModel, c: string) => m.accounts[c]?.name || c;
export const isRatio = (m: CalcModel, c: string) => isRatioExpr(m.defs[c]) || /-pct$/.test(c);
export const fmt = (m: CalcModel, c: string, v: number | null | undefined) => formatValue(v ?? undefined, isRatio(m, c), CURRENCY_CODE || "EUR");
export const fmtDelta = (m: CalcModel, c: string, d: number) =>
  isRatio(m, c) ? `${d >= 0 ? "+" : ""}${d.toFixed(1)}pp` : `${d >= 0 ? "+" : "−"}${formatValue(Math.abs(d), false, "").trim()}`;
export const order = (m: CalcModel) => Object.fromEntries(Object.values(m.accounts).map(a => [a.code, a.sort ?? 9999]));

export const hasFormula = (m: CalcModel, c: string) => { const k = parseExpression(m.defs[c]).kind; return k === "sum" || k === "ratio"; };
export const childrenOf = (m: CalcModel, c: string) => {
  const p = parseExpression(m.defs[c]);
  if (p.kind === "sum") return p.terms;
  if (p.kind === "ratio") return [{ code: p.num, coef: 1 }, { code: p.den, coef: 1 }];
  return [];
};

export type Certainty = "actual" | "input" | "ml" | "hybrid" | "det";
export const CERTAINTY: Record<Certainty, { label: string; short: string; color: string; bg: string; tip: string }> = {
  actual: { label: "Actual · GL", short: "ACT", color: "#15803d", bg: "rgba(21,128,61,0.10)", tip: "Booked actuals reconciled to the general ledger — fully deterministic" },
  input: { label: "Plan input", short: "IN", color: "#475569", bg: "rgba(71,85,105,0.10)", tip: "Planner-entered or driver-seeded input — deterministic" },
  ml: { label: "ML forecast", short: "ML", color: "#7c3aed", bg: "rgba(124,58,237,0.10)", tip: "Input produced by an ML forecast (probabilistic input, deterministic arithmetic)" },
  hybrid: { label: "Hybrid", short: "HYB", color: "#b45309", bg: "rgba(180,83,9,0.10)", tip: "Deterministic formula over at least one ML-forecast input" },
  det: { label: "Deterministic", short: "DET", color: "#15803d", bg: "rgba(21,128,61,0.10)", tip: "Deterministic formula — every value is reproducible SQL over governed data" },
};

export function certaintyOf(m: CalcModel, version: string, code: string, seen = new Set<string>()): Certainty {
  if (!hasFormula(m, code)) {
    if (version === "1") return "actual";
    const meth = (m.methods[version]?.[code] || "").toUpperCase();
    return meth.includes("ML") || meth.includes("FORECAST") ? "ml" : "input";
  }
  if (seen.has(code)) return "det";
  seen.add(code);
  const ups = operands(parseExpression(m.defs[code])).map(c => certaintyOf(m, version, c, seen));
  return ups.some(u => u === "ml" || u === "hybrid") ? "hybrid" : "det";
}

export function CertaintyBadge({ c, full = false }: { c: Certainty; full?: boolean }) {
  const s = CERTAINTY[c];
  return <span title={s.tip} style={{ fontSize: 9, fontWeight: 800, letterSpacing: 0.3, color: s.color, background: s.bg, borderRadius: 6, padding: "1px 5px", whiteSpace: "nowrap" }}>{full ? s.label : s.short}</span>;
}

export const btn = (active = false, tone: "accent" | "plain" | "success" | "danger" = "plain"): React.CSSProperties => ({
  fontSize: 11, fontWeight: 700, padding: "5px 12px", borderRadius: 14, cursor: "pointer",
  border: `1.5px solid ${tone === "success" ? "var(--success)" : tone === "danger" ? "var(--error, #dc2626)" : tone === "accent" || active ? "var(--accent)" : "var(--bg-card-border)"}`,
  background: active ? (tone === "success" ? "var(--success)" : "var(--accent)") : "transparent",
  color: active ? "#fff" : tone === "success" ? "var(--success)" : tone === "danger" ? "var(--error, #dc2626)" : tone === "accent" ? "var(--accent)" : "var(--text-secondary)",
});

/** Minimal, safe markdown renderer (headings, nested bullets, numbered lists, tables, bold, italic, inline code, rules). */
export function Markdown({ text, highlight = [] }: { text: string; highlight?: string[] }) {
  const inline = (s: string, key: string) => {
    const parts = s.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g);
    return parts.map((p, i) => {
      const k = `${key}-${i}`;
      if (p.startsWith("**") && p.endsWith("**") && p.length > 4) return <strong key={k} style={{ color: "var(--text-primary)", fontWeight: 700 }}>{mark(p.slice(2, -2))}</strong>;
      if (p.startsWith("`") && p.endsWith("`")) return <code key={k} style={{ fontSize: "0.9em", background: "var(--bg-hover)", padding: "1px 5px", borderRadius: 4, fontFamily: "ui-monospace, SFMono-Regular, monospace" }}>{p.slice(1, -1)}</code>;
      if (p.startsWith("*") && p.endsWith("*") && p.length > 2) return <em key={k}>{mark(p.slice(1, -1))}</em>;
      return <React.Fragment key={k}>{mark(p)}</React.Fragment>;
    });
  };
  const plain = (c: string) => c.replace(/\*\*/g, "").trim();
  const isNum = (c: string) => /^[+\-−–]?\s*(EUR|USD|GBP|CHF|\$|€|£)?\s*[+\-−–]?\d[\d.,]*\s*(%|pp|[BMK])?(\s|$|\()/.test(plain(c));
  const tone = (c: string) => {
    const t = plain(c);
    if (/^\+\s*\S/.test(t)) return "#15803d";
    if (/^[\-−–]\s*\S/.test(t)) return "#b91c1c";
    return undefined;
  };
  const cells = (l: string) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim());
  let table: string[][] = [];
  const flushTable = () => {
    if (!table.length) return;
    const rows = table.filter(r => !r.every(c => /^:?-{2,}:?$/.test(c) || c === ""));
    table = [];
    if (!rows.length) return;
    const [head, ...body] = rows;
    const numCol = head.map((_, ci) => ci > 0 && body.length > 0 && body.filter(r => isNum(r[ci] || "")).length >= Math.ceil(body.length / 2));
    out.push(
      <div key={`t${out.length}`} style={{ margin: "6px 0 10px", border: "1px solid var(--bg-card-border)", borderRadius: 8, overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5, fontVariantNumeric: "tabular-nums" }}>
          <thead>
            <tr style={{ background: "var(--bg-hover)" }}>
              {head.map((h, ci) => <th key={ci} style={{ textAlign: numCol[ci] ? "right" : "left", padding: "6px 10px", fontSize: 10, fontWeight: 800, letterSpacing: 0.4, textTransform: "uppercase", color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)", whiteSpace: "nowrap" }}>{plain(h)}</th>)}
            </tr>
          </thead>
          <tbody>
            {body.map((r, ri) => (
              <tr key={ri} style={{ background: ri % 2 ? "rgba(148,163,184,0.07)" : "transparent" }}>
                {head.map((_, ci) => {
                  const segs = (r[ci] ?? "").split(/<br\s*\/?>/i).map(s => s.trim()).filter(Boolean);
                  return <td key={ci} style={{ textAlign: numCol[ci] ? "right" : "left", padding: "6px 10px", borderTop: ri ? "1px solid var(--bg-card-border)" : undefined, color: ci === 0 ? "var(--text-primary)" : "var(--text-secondary)", fontWeight: ci === 0 ? 600 : 400, verticalAlign: "top", minWidth: ci === 0 ? 90 : undefined }}>
                    {segs.map((sg, si) => {
                      const t = ci > 0 ? tone(sg) : undefined;
                      return <div key={si} style={{ color: t, fontWeight: t ? 600 : undefined, fontSize: si ? 10.5 : undefined, opacity: si ? 0.9 : 1, whiteSpace: numCol[ci] && sg.length <= 16 ? "nowrap" : undefined }}>{inline(ci === 0 ? plain(sg) : sg, `td${ri}-${ci}-${si}`)}</div>;
                    })}
                  </td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };
  const mark = (s: string): React.ReactNode => {
    if (!highlight.length) return s;
    const esc = highlight.map(h => h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    return s.split(new RegExp(`(${esc.join("|")})`, "g")).map((p, i) =>
      highlight.includes(p) ? <span key={i} title="Not found in the Snowflake fact table" style={{ background: "rgba(220,38,38,0.12)", color: "#b91c1c", borderRadius: 3, padding: "0 2px" }}>{p}</span> : p);
  };
  const out: React.ReactNode[] = [];
  type Item = { text: string; depth: number; ordered: boolean; n?: number };
  let list: Item[] = [];
  const renderList = (items: Item[], key: string): React.ReactNode => {
    const nodes: React.ReactNode[] = [];
    let i = 0;
    while (i < items.length) {
      const it = items[i]; const kids: Item[] = [];
      let j = i + 1;
      while (j < items.length && items[j].depth > it.depth) { kids.push(items[j]); j++; }
      nodes.push(<li key={i} style={{ margin: "3px 0", paddingLeft: 2 }}>{inline(it.text, `${key}-${i}`)}{kids.length > 0 && renderList(kids, `${key}-${i}k`)}</li>);
      i = j;
    }
    const L = items[0]?.ordered ? "ol" : "ul";
    return <L key={key} start={items[0]?.ordered ? items[0].n : undefined} style={{ margin: "3px 0 6px", paddingLeft: 18, listStyleType: items[0]?.ordered ? "decimal" : items[0]?.depth ? "circle" : "disc" }}>{nodes}</L>;
  };
  const flush = () => {
    if (!list.length) return;
    const base = Math.min(...list.map(x => x.depth));
    out.push(renderList(list.map(x => ({ ...x, depth: x.depth - base })), `l${out.length}`));
    list = [];
  };
  text.split("\n").forEach((raw, idx) => {
    const line = raw.replace(/\t/g, "    ").trimEnd();
    if (/^\s*\|/.test(line) && (line.match(/\|/g) || []).length >= 2) { flush(); table.push(cells(line)); return; }
    flushTable();
    const bullet = line.match(/^(\s*)[-*•]\s+(.*)$/), num = line.match(/^(\s*)\d+[.)]\s+(.*)$/);
    if (bullet || num) {
      const m = (bullet || num)!;
      list.push({ text: m[2], depth: Math.floor(m[1].length / 2), ordered: !bullet, n: bullet ? undefined : parseInt(line.trim(), 10) });
      return;
    }
    if (!line.trim()) return;
    flush();
    if (/^---+$/.test(line.trim())) { out.push(<hr key={idx} style={{ border: 0, borderTop: "1px solid var(--bg-card-border)", margin: "10px 0" }} />); return; }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    const boldOnly = !h ? line.trim().match(/^\*\*([^*]+)\*\*:?$/) : null;
    if (h || boldOnly) {
      const big = !!h && h[1].length <= 2;
      out.push(
        <div key={idx} style={{ display: "flex", alignItems: "center", gap: 7, margin: out.length ? "14px 0 5px" : "2px 0 5px" }}>
          <span style={{ width: 3, height: big ? 15 : 13, borderRadius: 2, background: "var(--accent)", flexShrink: 0 }} />
          <span style={{ fontWeight: 800, fontSize: big ? 13.5 : 12.5, color: "var(--text-primary)" }}>{inline(plain(h ? h[2] : boldOnly![1]), `h${idx}`)}</span>
        </div>
      );
      return;
    }
    out.push(<p key={idx} style={{ margin: "4px 0" }}>{inline(line, `p${idx}`)}</p>);
  });
  flush(); flushTable();
  return <div style={{ fontSize: 12, lineHeight: 1.55, color: "var(--text-secondary)" }}>{out}</div>;
}
