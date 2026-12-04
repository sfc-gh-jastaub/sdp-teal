"use client";
import { ReportFrame, SlideSpec } from "@/components/reports/pro/frame";
import { Columns, HBars, Heatmap } from "@/components/reports/pro/charts";
import { useReport, verb, topBy, csvM, fmtBig, fmtSignedBig, fmtPct, pct } from "@/components/reports/pro/kit";
import { aiTable, DIM_LABEL, MONTHS, CUR, REV_LABEL, REV_LC } from "@/components/reports/pro/cube";

export default function SalesAnalysisPage() {
  const r = useReport();
  const { cube, cur, cmp, slice, periodLabel, scope, v, panel, legend, actions, scenLabel, dimRows, monthly, f, setF } = r;
  const L = "ns";
  const a = v(L, cur), b = v(L, cmp), d = a - b;
  const ents = dimRows(L, "entity"), cats = dimRows(L, "category");
  const months = monthly(L);
  const cmpOf = (m: typeof months[number]) => m.cmp;
  const worstEnt = topBy(ents, x => -x.d)[0], bestCat = topBy(cats, x => x.d)[0], worstCat = topBy(cats, x => -x.d)[0];
  const fyLe = months.reduce((s, m) => s + m.le, 0), fyCmp = months.reduce((s, m) => s + cmpOf(m), 0);
  const growth = pct(v(L, cur), v(L, "PY"));

  const slides: SlideSpec[] = !cube ? [] : [
    {
      id: "monthly", wide: true,
      title: `${REV_LABEL} ${fmtBig(a)} ${periodLabel} — ${fmtBig(Math.abs(d))} (${fmtPct(pct(a, b))}) ${verb(d)} ${r.name(cmp)}; full year lands at ${fmtBig(fyLe)} (${fmtSignedBig(fyLe - fyCmp)})`,
      subtitle: `${REV_LABEL} by month · actuals ${MONTHS[0]}–${MONTHS[Math.max(cube.last, 1) - 1]}, ${cube.meta.versions.FC} thereafter, vs ${cmp} · ${CUR}`,
      legend: legend([{ kind: "FC", label: "Forecast months" }]),
      body: <Columns height={330} cmpKind={cmp} fmt={fmtBig} fmtDelta={fmtSignedBig}
        selected={f.view === "MTD" ? `m${f.month}` : null}
        items={months.map(m => ({ key: `m${m.m}`, label: m.label, cur: m.le, cmp: cmpOf(m), kind: m.closed ? "AC" : "FC" }))}
        onPick={it => { const m = Number(it.key.slice(1)); panel.drill({ label: `${REV_LABEL} · ${it.label}`, line: L, slice: { months: [m] } }); }} />,
      csv: [["Month", "AC/FC", cmp, "Δ"], ...months.map(m => [m.label, csvM(m.le), csvM(cmpOf(m)), csvM(m.le - cmpOf(m))])],
    },
    {
      id: "entity", title: worstEnt ? `${worstEnt.label} explains ${Math.round(Math.abs(worstEnt.d) / Math.max(Math.abs(d), 1) * 100)}% of the ${REV_LC} gap (${fmtSignedBig(worstEnt.d)})` : `${REV_LABEL} by entity`,
      subtitle: `Δ ${REV_LC} vs ${cmp} by ${DIM_LABEL.entity.toLowerCase()} · ${periodLabel} · ${CUR} (right: Δ%)`,
      body: <HBars rows={topBy(ents, x => Math.abs(x.d), 99).map(x => ({ key: x.key, label: x.label, value: x.d, right: fmtPct(x.p) }))} fmt={fmtSignedBig} labelW={210}
        onPick={row => { const x = ents.find(e => e.key === row.key)!; panel.drill({ label: `${REV_LABEL} · ${x.label}`, line: L, slice: { ent: x.idx } }); }} />,
      csv: [[DIM_LABEL.entity, scenLabel(cur), cmp, "Δ", "Δ%"], ...ents.map(x => [x.label, csvM(x.cur), csvM(x.cmp), csvM(x.d), x.p.toFixed(2)])],
    },
    {
      id: "category", title: bestCat && worstCat ? `${bestCat.label} ${bestCat.d >= 0 ? "outperforms" : "holds best"} (${fmtPct(bestCat.p)}); ${worstCat.label} lags most (${fmtSignedBig(worstCat.d)})` : `${REV_LABEL} by category`,
      subtitle: `Δ ${REV_LC} vs ${cmp} by ${DIM_LABEL.category.toLowerCase()} · ${periodLabel} · ${CUR} (right: share of sales)`,
      body: <HBars rows={topBy(cats, x => Math.abs(x.d), 99).map(x => ({ key: x.key, label: x.label, value: x.d, right: `${(x.cur / (a || 1) * 100).toFixed(0)}%` }))} fmt={fmtSignedBig} labelW={150}
        onPick={row => { const x = cats.find(e => e.key === row.key)!; panel.drill({ label: `${REV_LABEL} · ${x.label}`, line: L, slice: { cat: x.idx } }); }} />,
      csv: [[DIM_LABEL.category, scenLabel(cur), cmp, "Δ", "Δ%"], ...cats.map(x => [x.label, csvM(x.cur), csvM(x.cmp), csvM(x.d), x.p.toFixed(2)])],
    },
    {
      id: "matrix", wide: true, title: `Where the variance sits: ${DIM_LABEL.entity.toLowerCase()} × ${DIM_LABEL.category.toLowerCase()} hot-spots vs ${cmp}`,
      subtitle: `Δ% ${REV_LC} vs ${cmp} (cell) and Δ ${CUR} (below) · ${periodLabel} · click a cell to drill to that intersection`,
      body: <Heatmap rows={cube.meta.entities} cols={cube.meta.categories} scale={4}
        cell={(i, j) => { const sl = { ...slice, ent: i, cat: j }; const x = v(L, cur, sl), y = v(L, cmp, sl); return { v: pct(x, y), text: fmtPct(pct(x, y)), sub: fmtSignedBig(x - y) }; }}
        onPick={(i, j) => { setF({ ent: i, cat: j }); panel.drill({ label: `${REV_LABEL} · ${cube.meta.entities[i]} · ${cube.meta.categories[j]}`, line: L, slice: { ent: i, cat: j } }); }} />,
      note: "Clicking a cell filters every report to that intersection — clear it from the chips in the filter bar.",
    },
  ];

  const auto = !cube ? [] : [
    `${REV_LABEL} ${fmtBig(a)} vs ${cmp} ${fmtBig(b)} → ${fmtSignedBig(d)} (${fmtPct(pct(a, b))}).`,
    `Growth vs prior year: ${fmtPct(growth)}.`,
    worstEnt && `Largest entity gap: ${worstEnt.label} ${fmtSignedBig(worstEnt.d)} (${fmtPct(worstEnt.p)}).`,
    worstCat && `Weakest category: ${worstCat.label} ${fmtSignedBig(worstCat.d)}; strongest: ${bestCat.label} ${fmtSignedBig(bestCat.d)}.`,
    `Full-year LE ${fmtBig(fyLe)} vs ${cmp} ${fmtBig(fyCmp)} (${fmtSignedBig(fyLe - fyCmp)}).`,
  ].filter(Boolean) as string[];
  const context = !cube ? "" : [
    `Scope: ${scope}. Period: ${periodLabel}. Line: ${REV_LC}. Current=${scenLabel(cur)}, comparison=${cmp}. Growth vs PY ${growth.toFixed(1)}%.`,
    "BY MONTH:\n" + aiTable(["Month", "AC/FC", cmp, "PY"], months.map(m => [`${m.label}${m.closed ? "" : " (FC)"}`, m.le, cmpOf(m), m.py])),
    "BY ENTITY:\n" + aiTable(["Entity", scenLabel(cur), cmp, "Δ", "Δ%"], ents.map(x => [x.label, x.cur, x.cmp, x.d, x.p])),
    "BY CATEGORY:\n" + aiTable(["Category", scenLabel(cur), cmp, "Δ", "Δ%"], cats.map(x => [x.label, x.cur, x.cmp, x.d, x.p])),
  ].join("\n\n");

  return (
    <ReportFrame report="Sales Analysis" panel={panel} slides={slides} context={context} autoInsights={auto} actions={actions}
      suggested={["Which entity and category combination drives most of the gap?", "Which months drove the shortfall, and is it accelerating?", "What do we need in Q4 to hit the full-year budget?", "Summarise sales performance for the board"]} />
  );
}
