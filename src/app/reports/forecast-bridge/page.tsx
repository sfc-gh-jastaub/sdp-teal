"use client";
import { useState } from "react";
import { ReportFrame, SlideSpec } from "@/components/reports/pro/frame";
import { Waterfall, StatementTable, TRow, Legend, WStep } from "@/components/reports/pro/charts";
import { useReport, LineSelect, csvM, fmtBig, fmtSignedBig, fmtPct, pct, topBy } from "@/components/reports/pro/kit";
import { lc } from "@/components/reports/pro/kit";
import { aiTable, LINE, MONTHS, DIM_LABEL, Dim, Slice, fmtM, fmtSignedM, UNIT, CUR, CO_PREFIX, REV_LC } from "@/components/reports/pro/cube";

export default function ForecastBridgePage() {
  const r = useReport();
  const { cube, slice, scope, v, panel, actions } = r;
  const [line, setLine] = useState("ebit");
  const lbl = LINE[line].label;
  const last = cube?.last ?? 0;
  const all = Array.from({ length: 12 }, (_, i) => i + 1), closed = all.filter(m => m <= last), open = all.filter(m => m > last);
  const at = (months: number[], extra: Partial<Slice> = {}): Slice => ({ ...slice, ...extra, months });
  const bu = v(line, "BU", at(all)), le = v(line, "LE", at(all)), fc = v(line, "FC", at(all));
  const ytdPerf = v(line, "AC", at(closed)) - v(line, "BU", at(closed));
  const outlook = v(line, "FC", at(open)) - v(line, "BU", at(open));
  const ytdVsFc = v(line, "AC", at(closed)) - v(line, "FC", at(closed));
  const rangeC = closed.length ? `${MONTHS[0]}–${MONTHS[last - 1]}` : "—", rangeO = open.length ? `${MONTHS[last]}–Dec` : "—";
  const mkBridge = (dim: Dim): WStep[] => cube ? [
    { key: "bu", label: `${lbl} budget`, value: bu, total: true, kind: "BU" as const },
    ...cube.members(dim).map(m => { const ex = dim === "entity" ? { ent: m.idx } : { cat: m.idx }; return { key: `${dim}-${m.idx}`, label: m.label.replace(CO_PREFIX, ""), value: v(line, "LE", at(all, ex)) - v(line, "BU", at(all, ex)) }; }),
    { key: "le", label: `${lbl} LE`, value: le, total: true, kind: "AC" as const },
  ] : [];
  const byCat = mkBridge("category"), byEnt = mkBridge("entity");
  const phase = [
    { key: "bu", label: `Budget FY`, value: bu, total: true, kind: "BU" as const },
    { key: "ytd", label: `YTD actuals vs BU (${rangeC})`, value: ytdPerf },
    { key: "out", label: `Outlook vs BU (${rangeO})`, value: outlook },
    { key: "le", label: `Latest estimate FY`, value: le, total: true, kind: "AC" as const },
  ];
  const locked = Math.abs(ytdPerf) / (Math.abs(ytdPerf) + Math.abs(outlook) || 1) * 100;
  const pickDim = (dim: Dim) => (s: { key: string; label: string }) => {
    if (!s.key.startsWith(dim)) return panel.drill({ label: `${lbl} (FY)`, line, slice: { months: all } });
    const idx = Number(s.key.split("-")[1]);
    panel.drill({ label: `${lbl} · ${s.label} (FY)`, line, slice: { months: all, ...(dim === "entity" ? { ent: idx } : { cat: idx }) } });
  };
  const drag = topBy(byCat.filter(b => !b.total), b => -b.value)[0];

  const rows: TRow[] = cube ? cube.members("category").map(m => {
    const ex = { cat: m.idx };
    const a = v(line, "BU", at(all, ex)), y = v(line, "AC", at(closed, ex)) - v(line, "BU", at(closed, ex)), o = v(line, "FC", at(open, ex)) - v(line, "BU", at(open, ex)), l = v(line, "LE", at(all, ex));
    return { key: `category-${m.idx}`, label: m.label, level: "leaf" as const, cells: [
      { t: "num" as const, text: fmtM(a), tone: "muted" as const }, { t: "num" as const, text: fmtSignedM(y), tone: y >= 0 ? "pos" as const : "neg" as const },
      { t: "num" as const, text: fmtSignedM(o), tone: o >= 0 ? "pos" as const : "neg" as const }, { t: "num" as const, text: fmtM(l) },
      { t: "num" as const, text: fmtPct(pct(l, a)), tone: l - a >= 0 ? "pos" as const : "neg" as const },
      { t: "num" as const, text: fmtM(v(line, "FC", at(all, ex))), tone: "muted" as const },
    ] };
  }) : [];

  const slides: SlideSpec[] = !cube ? [] : [
    {
      id: "phasing", wide: true,
      title: `${lbl} lands at ${fmtBig(le)} (${fmtSignedBig(le - bu)} vs budget): ${locked.toFixed(0)}% of the gap is already locked in by ${rangeC} actuals`,
      subtitle: `FY${cube.meta.year} ${lc(lbl)} bridge · budget → YTD performance → remaining-months outlook → latest estimate · ${scope} · ${CUR}`,
      legend: <Legend items={[{ kind: "BU", label: "Budget" }, { kind: "AC", label: "Latest estimate" }, { kind: "POS", label: "Favourable" }, { kind: "NEG", label: "Adverse" }]} />,
      body: <Waterfall steps={phase} height={300} fmt={fmtBig} fmtDelta={fmtSignedBig}
        onPick={s => panel.drill({ label: `${lbl} · ${s.label}`, line, slice: { months: s.key === "ytd" ? closed : s.key === "out" ? open : all } })} />,
      note: `Official ${cube.meta.versions.FC}: ${fmtBig(fc)}. Actuals ${rangeC} came in ${fmtSignedBig(ytdVsFc)} vs that forecast, so the LE is ${fmtSignedBig(le - fc)} vs the official forecast.`,
      csv: [["Step", UNIT], ...phase.map(p => [p.label, csvM(p.value)])],
    },
    {
      id: "by-category", title: drag ? `${drag.label} is the largest swing from budget to LE (${fmtSignedBig(drag.value)})` : "Budget → LE by category",
      subtitle: `${lbl} budget → LE by ${DIM_LABEL.category.toLowerCase()} · FY · ${CUR}`,
      body: <Waterfall steps={byCat} height={300} fmt={fmtBig} fmtDelta={fmtSignedBig} onPick={pickDim("category")} />,
    },
    {
      id: "by-entity", title: `By ${DIM_LABEL.entity.toLowerCase()}: ${topBy(byEnt.filter(b => !b.total), b => -b.value)[0]?.label ?? ""} drives the outlook change`,
      subtitle: `${lbl} budget → LE by ${DIM_LABEL.entity.toLowerCase()} · FY · ${CUR}`,
      body: <Waterfall steps={byEnt} height={300} fmt={fmtBig} fmtDelta={fmtSignedBig} onPick={pickDim("entity")} />,
    },
    {
      id: "table", wide: true, title: `Where the year is won or lost: YTD performance vs remaining-months outlook by ${DIM_LABEL.category.toLowerCase()}`,
      subtitle: `${lbl} · ${UNIT}`,
      body: <StatementTable labelW={180} rows={rows} onPick={row => pickDim("category")({ key: row.key, label: row.label })}
        cols={[{ label: "Budget FY", w: 86 }, { label: `YTD Δ (${rangeC})`, w: 100 }, { label: `Outlook Δ (${rangeO})`, w: 108 }, { label: "LE FY", w: 86 }, { label: "LE vs BU", w: 74 }, { label: "Official FC", w: 86 }]} />,
    },
  ];

  const auto = !cube ? [] : [
    `${lbl} FY: budget ${fmtBig(bu)} → LE ${fmtBig(le)} (${fmtSignedBig(le - bu)}, ${fmtPct(pct(le, bu))}).`,
    `YTD actuals vs budget ${fmtSignedBig(ytdPerf)}; remaining-months outlook vs budget ${fmtSignedBig(outlook)}.`,
    `Actuals vs official forecast in closed months: ${fmtSignedBig(ytdVsFc)} — LE vs FC ${fmtSignedBig(le - fc)}.`,
    drag && `Largest category swing: ${drag.label} ${fmtSignedBig(drag.value)}.`,
  ].filter(Boolean) as string[];
  const context = !cube ? "" : [
    `Scope: ${scope}. Line: ${lbl}. Actuals ${rangeC}, forecast ${rangeO}. Budget ${fmtBig(bu)}, official FC ${fmtBig(fc)}, LE ${fmtBig(le)}.`,
    `PHASING: YTD perf ${fmtBig(ytdPerf)}, outlook ${fmtBig(outlook)}, actuals vs FC in closed months ${fmtBig(ytdVsFc)}.`,
    "BY CATEGORY (LE−BU):\n" + aiTable(["Category", "Δ"], byCat.filter(b => !b.total).map(b => [b.label, b.value])),
    "BY ENTITY (LE−BU):\n" + aiTable(["Entity", "Δ"], byEnt.filter(b => !b.total).map(b => [b.label, b.value])),
  ].join("\n\n");

  return (
    <ReportFrame report="Forecast Bridge" subtitle={`${lbl} · FY${cube?.meta.year ?? ""} budget → latest estimate · ${scope}`} panel={panel} slides={slides} context={context} autoInsights={auto}
      controls={<LineSelect value={line} onChange={setLine} ratios={false} />}
      actions={[...actions, { id: "line:ns", label: `Bridge ${REV_LC}`, run: () => setLine("ns") }, { id: "line:gp", label: "Bridge gross profit", run: () => setLine("gp") }, { id: "line:ni", label: "Bridge net income", run: () => setLine("ni") }]}
      suggested={["How much of the gap can still be recovered this year?", "Is the remaining-months outlook too optimistic?", "Why does the LE differ from the official forecast?", "Draft the forecast commentary for the CFO"]} />
  );
}
