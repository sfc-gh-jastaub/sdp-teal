"use client";
import { useState } from "react";
import { ReportFrame, SlideSpec } from "@/components/reports/pro/frame";
import { Columns, Waterfall, StatementTable, TRow, Legend, WStep } from "@/components/reports/pro/charts";
import { useReport, LineSelect, csvM, fmtBig, fmtSignedBig, fmtPct, pct, topBy } from "@/components/reports/pro/kit";
import { lc } from "@/components/reports/pro/kit";
import { aiTable, LINE, LINES, DIM_LABEL, Dim, Scen, Slice, fmtM, fmtSignedM, UNIT, CO_PREFIX, REV_LC } from "@/components/reports/pro/cube";

const SC: { s: Scen; l: string }[] = [{ s: "PY", l: "Prior year" }, { s: "BU", l: "Budget" }, { s: "FC", l: "Forecast" }, { s: "LE", l: "Latest estimate" }];

export default function ScenarioComparisonPage() {
  const r = useReport();
  const { cube, slice, scope, v, panel, actions, isRatio, fmtV, fmtD } = r;
  const [line, setLine] = useState("ebit");
  const [by, setBy] = useState<Dim>("category");
  const fy: Slice = { ...slice, months: Array.from({ length: 12 }, (_, i) => i + 1) };
  const val = (s: Scen, l = line, sl: Slice = fy) => v(l, s, sl);
  const lbl = LINE[line].label;
  const le = val("LE"), bu = val("BU"), fc = val("FC"), py = val("PY");
  const members = cube ? cube.members(by).filter(m => by !== "month") : [];
  const bridge: WStep[] = cube ? [
    { key: "bu", label: `${lbl} BU`, value: bu, total: true, kind: "BU" as const },
    ...members.map(m => { const sl = cube.sliceFor(by, m.idx, fy); return { key: `m${m.idx}`, label: m.label.replace(CO_PREFIX, ""), value: val("LE", line, sl) - val("BU", line, sl) }; }),
    { key: "le", label: `${lbl} LE`, value: le, total: true, kind: "AC" as const },
  ] : [];
  const yoy = pct(le, py);
  const drag = topBy(bridge.filter(b => !b.total), b => -b.value)[0];

  const rows: TRow[] = LINES.map(l => {
    const a = val("PY", l.id), b = val("BU", l.id), c = val("FC", l.id), d = val("LE", l.id), ratio = isRatio(l.id);
    const f = (x: number) => ratio ? `${x.toFixed(1)}%` : fmtM(x);
    const dd = (x: number) => ratio ? `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(1)}pp` : fmtSignedM(x);
    return { key: l.id, label: l.label, level: l.level, cells: [
      { t: "num", text: f(a), tone: "muted" }, { t: "num", text: f(b) }, { t: "num", text: f(c) }, { t: "num", text: f(d) },
      { t: "num", text: dd(c - b), tone: c - b >= 0 ? "pos" : "neg" }, { t: "num", text: dd(d - b), tone: d - b >= 0 ? "pos" : "neg" },
      { t: "num", text: ratio ? dd(d - a) : fmtPct(pct(d, a)), tone: d - a >= 0 ? "pos" : "neg" },
    ] } as TRow;
  });

  const slides: SlideSpec[] = !cube ? [] : [
    {
      id: "scenarios", title: `FY${cube.meta.year} ${lc(lbl)}: latest estimate ${fmtV(line, le)} — ${fmtD(line, le - bu)} vs budget, ${isRatio(line) ? fmtD(line, le - py) : fmtPct(yoy)} vs prior year`,
      subtitle: `${lbl} by scenario · full year · ${scope} · Δ vs budget shown above`,
      legend: <Legend items={[{ kind: "PY", label: "Prior year" }, { kind: "BU", label: "Budget" }, { kind: "FC", label: "Forecast" }, { kind: "AC", label: "Latest estimate (AC + FC)" }]} />,
      body: <Columns height={300} cmpKind="BU" fmt={x => fmtV(line, x)} fmtDelta={x => fmtD(line, x)}
        items={SC.map(x => ({ key: x.s, label: x.l, cur: val(x.s), cmp: bu, kind: (x.s === "LE" ? "AC" : x.s) as any }))}
        onPick={it => panel.drill({ label: `${lbl} · ${it.label} (FY)`, line, slice: { months: fy.months } })} />,
    },
    {
      id: "bridge", title: drag ? `Budget → latest estimate: ${drag.label} accounts for ${fmtD(line, drag.value)} of the ${fmtD(line, le - bu)} change` : `Budget → latest estimate`,
      subtitle: `${lbl} FY bridge BU → LE by ${DIM_LABEL[by].toLowerCase()}`,
      legend: <Legend items={[{ kind: "BU", label: "Budget" }, { kind: "AC", label: "LE" }, { kind: "POS", label: "Up" }, { kind: "NEG", label: "Down" }]} />,
      body: isRatio(line) ? <div data-export-text style={{ color: "#64748b", fontSize: 12, padding: 20 }}>Bridges are additive — pick an amount line (e.g. EBIT) to see the budget → LE bridge.</div>
        : <Waterfall steps={bridge} height={300} fmt={fmtBig} fmtDelta={fmtSignedBig}
          onPick={s => { const m = members.find(x => `m${x.idx}` === s.key); panel.drill({ label: `${lbl}${m ? ` · ${m.label}` : ""} (FY)`, line, slice: { months: fy.months, ...(m ? (by === "entity" ? { ent: m.idx } : { cat: m.idx }) : {}) } }); }} />,
    },
    {
      id: "all-lines", wide: true, title: `Full-year P&L across scenarios: LE EBIT ${fmtBig(val("LE", "ebit"))} vs budget ${fmtBig(val("BU", "ebit"))} and forecast ${fmtBig(val("FC", "ebit"))}`,
      subtitle: `FY${cube.meta.year} income statement by scenario · ${scope} · ${UNIT}`,
      body: <StatementTable labelW={220} rows={rows} onPick={row => { setLine(row.key); panel.drill({ label: `${LINE[row.key].label} (FY)`, line: row.key, slice: { months: fy.months } }); }}
        cols={[{ label: "PY", w: 80, group: "SCENARIOS" }, { label: "BU", w: 80, group: "SCENARIOS" }, { label: "FC", w: 80, group: "SCENARIOS" }, { label: "LE", w: 80, group: "SCENARIOS" }, { label: "FC−BU", w: 76, group: "CHANGE" }, { label: "LE−BU", w: 76, group: "CHANGE" }, { label: "LE vs PY", w: 76, group: "CHANGE" }]} />,
      note: "LE = actuals for closed months + forecast for open months. Click a line to make it the focus of the charts above.",
      csv: [["Line", "PY", "BU", "FC", "LE"], ...LINES.map(l => [l.label, ...(["PY", "BU", "FC", "LE"] as Scen[]).map(s => isRatio(l.id) ? val(s, l.id).toFixed(2) : csvM(val(s, l.id)))])],
    },
  ];

  const auto = !cube ? [] : [
    `${lbl} FY: PY ${fmtV(line, py)} · BU ${fmtV(line, bu)} · FC ${fmtV(line, fc)} · LE ${fmtV(line, le)}.`,
    `LE vs BU ${fmtD(line, le - bu)}; official forecast vs BU ${fmtD(line, fc - bu)}; LE vs FC ${fmtD(line, le - fc)} (actuals vs forecast in closed months).`,
    drag && `Largest ${DIM_LABEL[by].toLowerCase()} change BU→LE: ${drag.label} ${fmtD(line, drag.value)}.`,
  ].filter(Boolean) as string[];
  const context = !cube ? "" : [
    `Scope: ${scope}. Full year FY${cube.meta.year}. Focus line: ${lbl}. LE = AC Jan–M${cube.last} + FC.`,
    aiTable(["Line", "PY", "BU", "FC", "LE"], LINES.map(l => [l.label, val("PY", l.id), val("BU", l.id), val("FC", l.id), val("LE", l.id)])),
    `BRIDGE BU→LE by ${DIM_LABEL[by]}:\n` + aiTable([DIM_LABEL[by], "Δ"], bridge.filter(b => !b.total).map(b => [b.label, b.value])),
  ].join("\n\n");

  const controls = (<>
    <LineSelect value={line} onChange={setLine} />
    <select value={by} onChange={e => setBy(e.target.value as Dim)} style={{ fontSize: 12, padding: "5px 8px", borderRadius: 7, border: "1px solid var(--bg-card-border)", background: "var(--bg-card)", color: "var(--text-primary)" }}>
      <option value="category">Bridge by {DIM_LABEL.category.toLowerCase()}</option><option value="entity">Bridge by {DIM_LABEL.entity.toLowerCase()}</option>
    </select>
  </>);
  return (
    <ReportFrame report="Scenario Comparison" subtitle={`FY${cube?.meta.year ?? ""} · PY / BU / FC / LE · ${scope}`} panel={panel} slides={slides} context={context} autoInsights={auto} controls={controls}
      actions={[...actions, { id: "line:ebit", label: "Focus on EBIT", run: () => setLine("ebit") }, { id: "line:ns", label: `Focus on ${REV_LC}`, run: () => setLine("ns") }, { id: "by:entity", label: "Bridge by entity", run: () => setBy("entity") }]}
      suggested={["Why does the latest estimate differ from the official forecast?", "Which scenario should we commit to the board?", "How much of the budget gap is already locked in by actuals?", "Compare budget vs forecast assumptions"]} />
  );
}
