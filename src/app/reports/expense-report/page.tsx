"use client";
import { ReportFrame, SlideSpec } from "@/components/reports/pro/frame";
import { Columns, StatementTable, Heatmap, HBars, TRow, Legend } from "@/components/reports/pro/charts";
import { useReport, topBy, csvM, fmtBig, fmtSignedBig, fmtPct, fmtPp, pct } from "@/components/reports/pro/kit";
import { aiTable, DIM_LABEL, MONTHS, fmtM, fmtSignedM, LINE, Scen, UNIT, CUR, REV_LABEL, REV_LC } from "@/components/reports/pro/cube";

const COST_LINES = ["sm", "rd", "ga", "opex", "da"];

export default function ExpenseReportPage() {
  const r = useReport();
  const { cube, cur, cmp, slice, periodLabel, scope, v, panel, legend, actions, scenLabel, dimRows, monthly } = r;
  // Costs are stored as negative P&L contribution; show them as positive spend. Favourable = spend below comparison.
  const spend = (line: string, s: Scen, sl = slice) => -v(line, s, sl);
  const A = spend("opex", cur), B = spend("opex", cmp), fav = B - A;
  const nsA = v("ns", cur), nsB = v("ns", cmp);
  const ratioA = A / (nsA || 1) * 100, ratioB = B / (nsB || 1) * 100;
  const months = monthly("opex");
  const cmpOf = (m: typeof months[number]) => -(m.cmp);
  const ents = dimRows("opex", "entity").map(x => ({ ...x, spendA: -x.cur, spendB: -x.cmp, fav: x.d }));
  const over = topBy(ents, x => -x.fav)[0];

  const maxD = Math.max(...COST_LINES.map(l => Math.abs(v(l, cur) - v(l, cmp))), 1);
  const rows: TRow[] = COST_LINES.map(l => {
    const a = spend(l, cur), b = spend(l, cmp), f2 = b - a;
    return {
      key: l, label: LINE[l].label, level: l === "opex" ? "total" : "leaf",
      cells: [
        { t: "num", text: fmtM(a) }, { t: "num", text: fmtM(b), tone: "muted" },
        { t: "num", text: fmtSignedM(f2), tone: f2 >= 0 ? "pos" : "neg" }, { t: "num", text: fmtPct(pct(a, b)), tone: f2 >= 0 ? "pos" : "neg" },
        { t: "bar", v: f2, max: maxD },
        { t: "num", text: `${(a / (nsA || 1) * 100).toFixed(1)}%` }, { t: "num", text: `${(b / (nsB || 1) * 100).toFixed(1)}%`, tone: "muted" },
        { t: "spark", values: Array.from({ length: 12 }, (_, i) => spend(l, "LE", { ...slice, months: [i + 1] })), split: cube?.last },
      ],
    } as TRow;
  });

  const slides: SlideSpec[] = !cube ? [] : [
    {
      id: "trend", wide: true,
      title: `Operating expenses ${fmtBig(A)} ${periodLabel}, ${fmtBig(Math.abs(fav))} ${fav >= 0 ? "below" : "above"} ${r.name(cmp)} — ${ratioA.toFixed(1)}% of ${REV_LC} (${fmtPp(ratioA - ratioB)})`,
      subtitle: `Operating expenses by month (S&M, R&D, G&A) vs ${cmp} · actuals ${MONTHS[0]}–${MONTHS[Math.max(cube.last, 1) - 1]}, forecast thereafter · ${CUR} · Δ shown as favourable (+) = spend below ${cmp}`,
      legend: legend([{ kind: "FC", label: "Forecast months" }]),
      body: <Columns height={320} cmpKind={cmp} fmt={fmtBig} fmtDelta={fmtSignedBig}
        items={months.map(m => ({ key: `m${m.m}`, label: m.label, cur: -m.le, cmp: cmpOf(m), kind: m.closed ? "AC" : "FC", fav: cmpOf(m) - -m.le }))}
        onPick={it => panel.drill({ label: `OpEx · ${it.label}`, line: "opex", slice: { months: [Number(it.key.slice(1))] }, abs: true })} />,
      csv: [["Month", "Spend AC/FC", `Spend ${cmp}`], ...months.map(m => [m.label, csvM(-m.le), csvM(cmpOf(m))])],
    },
    {
      id: "lines", wide: true,
      title: `${topBy(COST_LINES.filter(l => l !== "opex"), l => Math.abs(spend(l, cmp) - spend(l, cur)))[0] ? LINE[topBy(COST_LINES.filter(l => l !== "opex"), l => Math.abs(spend(l, cmp) - spend(l, cur)))[0]].label : "Cost"} moves most vs ${cmp}; cost ratio ${ratioA.toFixed(1)}% of ${REV_LC}`,
      subtitle: `Expense lines · ${periodLabel} · ${UNIT} · ratios as % of ${REV_LC}`,
      legend: <Legend items={[{ kind: "POS", label: "Below comparison (favourable)" }, { kind: "NEG", label: "Overspend" }]} />,
      body: <StatementTable labelW={200} rows={rows} onPick={row => panel.drill({ label: row.label, line: row.key, abs: true })}
        cols={[{ label: scenLabel(cur), w: 84 }, { label: cmp, w: 84 }, { label: `Δ${cmp} fav`, w: 84 }, { label: "Δ%", w: 62 }, { label: "", w: 110, align: "center" }, { label: "% NS", w: 64 }, { label: `% NS ${cmp}`, w: 70 }, { label: "Jan–Dec", w: 92, align: "center" }]} />,
      csv: [["Line", scenLabel(cur), cmp], ...COST_LINES.map(l => [LINE[l].label, csvM(spend(l, cur)), csvM(spend(l, cmp))])],
    },
    {
      id: "entity", title: over ? `${over.label} ${over.fav < 0 ? "overspends" : "is closest to plan"} (${fmtSignedBig(over.fav)} vs ${cmp})` : "OpEx by entity",
      subtitle: `Δ operating expenses vs ${cmp} by ${DIM_LABEL.entity.toLowerCase()} · favourable (+) = spend below ${cmp} · right: OpEx % of entity ${REV_LC}`,
      body: <HBars labelW={210} fmt={fmtSignedBig} rows={topBy(ents, x => Math.abs(x.fav), 99).map(x => ({ key: x.key, label: x.label, value: x.fav, right: `${(x.spendA / (v("ns", cur, x.slice) || 1) * 100).toFixed(1)}%` }))}
        onPick={row => { const x = ents.find(e => e.key === row.key)!; panel.drill({ label: `OpEx · ${x.label}`, line: "opex", slice: { ent: x.idx }, abs: true }); }} />,
    },
    {
      id: "matrix", title: `Cost pressure map: Δ% spend vs ${cmp} by ${DIM_LABEL.entity.toLowerCase()} and cost type`,
      subtitle: `green = below ${cmp}, red = overspend · ${periodLabel}`,
      body: <Heatmap rows={cube.meta.entities} cols={["Selling & marketing", "R&D", "G&A"]} scale={3}
        cell={(i, j) => { const l = ["sm", "rd", "ga"][j], sl = { ...slice, ent: i }; const a = spend(l, cur, sl), b = spend(l, cmp, sl); return { v: -pct(a, b), text: fmtPct(pct(a, b)), sub: fmtSignedBig(b - a) }; }}
        onPick={(i, j) => panel.drill({ label: `${LINE[["sm", "rd", "ga"][j]].label} · ${cube.meta.entities[i]}`, line: ["sm", "rd", "ga"][j], slice: { ent: i }, abs: true })} />,
    },
  ];

  const auto = !cube ? [] : [
    `OpEx ${fmtBig(A)} vs ${cmp} ${fmtBig(B)}: ${fav >= 0 ? "under" : "over"}spend ${fmtBig(Math.abs(fav))} (${fmtPct(pct(A, B))}).`,
    `Cost ratio ${ratioA.toFixed(1)}% of ${REV_LC} vs ${ratioB.toFixed(1)}% (${fmtPp(ratioA - ratioB)}) — ${Math.abs(ratioA - ratioB) < 0.05 ? "costs are flexing in line with sales" : ratioA > ratioB ? "costs are not flexing with the sales shortfall" : "cost discipline is ahead of sales"}.`,
    ...["sm", "rd", "ga"].map(l => `${LINE[l].label}: ${fmtBig(spend(l, cur))} (${fmtPct(pct(spend(l, cur), spend(l, cmp)))} vs ${cmp}).`),
  ];
  const context = !cube ? "" : [
    `Scope: ${scope}. Period: ${periodLabel}. Costs shown as positive spend; favourable = spend below comparison. Current=${scenLabel(cur)}, comparison=${cmp}. ${REV_LABEL} ${fmtBig(nsA)} vs ${fmtBig(nsB)}.`,
    "COST LINES:\n" + aiTable(["Line", scenLabel(cur), cmp, "% NS", `% NS ${cmp}`], COST_LINES.map(l => [LINE[l].label, spend(l, cur), spend(l, cmp), spend(l, cur) / (nsA || 1) * 100, spend(l, cmp) / (nsB || 1) * 100])),
    "OPEX BY ENTITY:\n" + aiTable(["Entity", scenLabel(cur), cmp], ents.map(x => [x.label, x.spendA, x.spendB])),
    "OPEX BY MONTH:\n" + aiTable(["Month", "AC/FC", cmp], months.map(m => [m.label, -m.le, cmpOf(m)])),
  ].join("\n\n");

  return (
    <ReportFrame report="Expense Report" panel={panel} slides={slides} context={context} autoInsights={auto} actions={actions}
      suggested={[`Are costs flexing with the ${REV_LC} shortfall?`, "Where can we save 1% of OpEx without hurting growth?", "Which entity has the worst cost ratio?", "Draft a cost-control note to the entity CFOs"]} />
  );
}
