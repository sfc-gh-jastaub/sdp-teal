"use client";
// Shared helpers for the report pages (keeps each page a short, declarative report spec).
import { useMemo } from "react";
import { useProReport, LINE, LINES, Dim, Scen, Slice, fmtBig, fmtSignedBig, fmtPct, fmtPp, pct, MONTHS } from "./cube";
import { Legend, Kind } from "./charts";
import { useReportPanel, ReportAction } from "./frame";

export function useReport() {
  const R = useProReport();
  const panel = useReportPanel();
  const { cube, slice, cur, cmp } = R;
  const v = (line: string, s: Scen, sl: Slice = slice) => cube ? (line === "people" ? -cube.people(s, sl) : cube.val(line, s, sl)) : 0;
  const isRatio = (line: string) => !!LINE[line]?.ratio;
  const fmtV = (line: string, x: number) => isRatio(line) ? `${x.toFixed(1)}%` : fmtBig(x);
  const fmtD = (line: string, d: number) => isRatio(line) ? fmtPp(d) : fmtSignedBig(d);
  const curKind: Kind = cur === "BU" ? "BU" : "AC";
  const name = (s: Scen) => s === "LE" ? "latest estimate" : s === "AC" ? "actuals" : s === "BU" ? "budget" : s === "FC" ? "forecast" : s === "CX" ? (cube?.meta.versions.CX || "comparison") : "prior year";
  /** Per-member current vs comparison for one line (fav = profit-favourable delta) */
  const dimRows = (line: string, dim: Dim, base: Slice = slice) => {
    if (!cube) return [];
    return cube.members(dim).filter(m => dim !== "month" || base.months.includes(m.idx)).map(m => {
      const sl = cube.sliceFor(dim, m.idx, base);
      const a = v(line, cur, sl), b = v(line, cmp, sl);
      return { key: `${dim}-${m.idx}`, idx: m.idx, label: m.label, cur: a, cmp: b, d: a - b, p: isRatio(line) ? a - b : pct(a, b), slice: sl };
    });
  };
  /** Monthly series for a line across the full year, current side switches AC→FC after the last closed month */
  const monthly = (line: string, base: Slice = slice) => Array.from({ length: 12 }, (_, i) => {
    const sl = { ...base, months: [i + 1] };
    const closed = i + 1 <= (cube?.last ?? 0);
    return { m: i + 1, label: MONTHS[i], le: v(line, "LE", sl), ac: closed ? v(line, "AC", sl) : null, fc: v(line, "FC", sl), bu: v(line, "BU", sl), py: v(line, "PY", sl), cx: v(line, "CX", sl), cmp: v(line, cmp, sl), closed };
  });
  const legend = (extra: { kind: Kind | "POS" | "NEG"; label: string }[] = []) => (
    <Legend items={[{ kind: curKind, label: R.scenLabel(cur) }, { kind: cmp as Kind, label: cmp === "CX" ? R.scenLabel("CX") : cmp }, { kind: "POS", label: "Favourable" }, { kind: "NEG", label: "Adverse" }, ...extra]} />
  );
  const actions: ReportAction[] = [
    { id: "view:FY", label: "Full-year view (LE)", run: () => R.setF({ view: "FY" }) },
    { id: "view:YTD", label: "Year-to-date view", run: () => R.setF({ view: "YTD" }) },
    { id: "view:MTD", label: "Single-month view", run: () => R.setF({ view: "MTD" }) },
    { id: "cmp:BU", label: "Compare to budget", run: () => R.setF({ cmp: "BU" }) },
    { id: "cmp:FC", label: "Compare to forecast", run: () => R.setF({ cmp: "FC" }) },
    { id: "cmp:PY", label: "Compare to prior year", run: () => R.setF({ cmp: "PY" }) },
    { id: "scope:group", label: "Reset to group total", run: () => R.setF({ ent: null, cat: null }) },
  ];
  return { ...R, panel, v, isRatio, fmtV, fmtD, curKind, name, dimRows, monthly, legend, actions };
}

/** Largest leaf-line drivers of a variance (profit-favourable sign) between two scenarios */
export function useDrivers(through: string) {
  const { v, cur, cmp, cube, slice } = useReport();
  return useMemo(() => {
    if (!cube) return [];
    const order = LINES.map(l => l.id), stop = order.indexOf(through);
    return LINES.filter(l => l.accts && order.indexOf(l.id) < stop).map(l => ({ id: l.id, label: l.label, d: v(l.id, cur, slice) - v(l.id, cmp, slice) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cube, slice, cur, cmp, through]);
}

export const verb = (d: number) => d >= 0 ? "ahead of" : "behind";
/** Lower-case a label for use mid-sentence, keeping acronyms such as EBIT / EBITDA intact */
export const lc = (s: string) => /^[A-Z&]{2,}\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);

/** Line picker used by single-measure reports (replaces free-text account codes) */
export function LineSelect({ value, onChange, ratios = true }: { value: string; onChange: (id: string) => void; ratios?: boolean }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} style={{ fontSize: 12, fontWeight: 700, padding: "5px 8px", borderRadius: 7, border: "1px solid #7c3aed", background: "var(--bg-card)", color: "var(--text-primary)" }}>
      {LINES.filter(l => ratios || !l.ratio).map(l => <option key={l.id} value={l.id}>{l.level === "leaf" ? "  " : ""}{l.label}</option>)}
    </select>
  );
}
export const topBy = <T,>(rows: T[], f: (r: T) => number, n = 1) => [...rows].sort((a, b) => f(b) - f(a)).slice(0, n);
export const csvM = (x: number) => Math.round(x / 1e3) / 1e3; // currency M with 3 decimals for CSV
export { fmtBig, fmtSignedBig, fmtPct, fmtPp, pct };
