"use client";
import { ReportFrame, SlideSpec } from "@/components/reports/pro/frame";
import { Columns, Trend, StatementTable, HBars, TRow, Legend } from "@/components/reports/pro/charts";
import { useReport, topBy, csvM, fmtBig, fmtSignedBig, fmtPct, pct } from "@/components/reports/pro/kit";
import { aiTable, DIM_LABEL, MONTHS, Scen, Slice, WORKFORCE, LINE, CUR, CUR_SYM, CO_PREFIX, REV_LABEL, REV_LC } from "@/components/reports/pro/cube";
import { CONFIG } from "@/lib/industry-config-data";

const fte = (n: number) => Math.round(n).toLocaleString("en-US");
const sFte = (n: number) => `${n >= 0 ? "+" : "−"}${fte(Math.abs(n))}`;

export default function HeadcountReportPage() {
  const r = useReport();
  const { cube, cur, cmp, slice, periodLabel, scope, v, panel, actions, scenLabel } = r;
  const cost = (s: Scen, sl: Slice = slice) => cube ? cube.people(s, sl) : 0;
  const F = (s: Scen, sl: Slice = slice) => cube ? cube.fte(s, sl) : 0;
  const peopleSlice = slice;
  const cA = cost(cur, peopleSlice), cB = cost(cmp, peopleSlice), fA = F(cur, peopleSlice), fB = F(cmp, peopleSlice);
  const nsA = v("ns", cur, peopleSlice), nsB = v("ns", cmp, peopleSlice);
  const prodA = fA ? nsA / fA * (12 / slice.months.length) : 0, prodB = fB ? nsB / fB * (12 / slice.months.length) : 0;
  const ents = cube ? cube.members("entity").filter(m => slice.ent == null || m.idx === slice.ent).map(m => {
    const sl = { ...peopleSlice, ent: m.idx };
    const a = cost(cur, sl), b = cost(cmp, sl), fa = F(cur, sl), fb = F(cmp, sl), ns = v("ns", cur, sl);
    return { idx: m.idx, label: m.label, a, b, fa, fb, ns, ratio: ns ? a / ns * 100 : 0, prod: fa ? ns / fa * (12 / slice.months.length) : 0, cpf: fa ? a / fa * (12 / slice.months.length) : 0 };
  }) : [];
  const trend = cube ? (["AC", "FC", "BU", "PY"] as Scen[]).map(s => ({
    name: s, kind: s as any, values: Array.from({ length: 12 }, (_, i) => (s === "AC" && i + 1 > cube.last) || (s === "FC" && i + 2 <= cube.last) ? null : cost(s, { ...peopleSlice, months: [i + 1] })),
  })) : [];
  const worst = topBy(ents, e => e.a - e.b)[0];
  const roleRows = cube ? WORKFORCE.map((w, i) => {
    const all = { ent: null, cat: null, months: Array.from({ length: 12 }, (_, k) => k + 1) };
    const base = cube.val(w.line, "BU", all) || 1, n = slice.months.length || 1;
    return { key: `r${i}`, label: w.label, line: w.line, fa: w.count * cube.val(w.line, cur, slice) / base * 12 / n, fb: w.count * cube.val(w.line, cmp, slice) / base * 12 / n };
  }) : [];

  const rows: TRow[] = ents.map(e => ({
    key: `e${e.idx}`, label: e.label, level: "leaf",
    cells: [
      { t: "num", text: fte(e.fa) }, { t: "num", text: fte(e.fb), tone: "muted" }, { t: "num", text: sFte(e.fa - e.fb), tone: e.fa <= e.fb ? "pos" : "neg" },
      { t: "num", text: fmtBig(e.a) }, { t: "num", text: fmtSignedBig(e.b - e.a), tone: e.b - e.a >= 0 ? "pos" : "neg" },
      { t: "num", text: `${CUR_SYM}${(e.cpf / 1e3).toFixed(1)}k` }, { t: "num", text: `${CUR_SYM}${(e.prod / 1e3).toFixed(0)}k` }, { t: "num", text: `${e.ratio.toFixed(1)}%` },
    ],
  }));
  rows.push({ key: "tot", label: "Total", level: "total", cells: [
    { t: "num", text: fte(fA) }, { t: "num", text: fte(fB), tone: "muted" }, { t: "num", text: sFte(fA - fB), tone: fA <= fB ? "pos" : "neg" },
    { t: "num", text: fmtBig(cA) }, { t: "num", text: fmtSignedBig(cB - cA), tone: cB - cA >= 0 ? "pos" : "neg" },
    { t: "num", text: `${CUR_SYM}${(fA ? cA / fA * 12 / slice.months.length / 1e3 : 0).toFixed(1)}k` }, { t: "num", text: `${CUR_SYM}${(prodA / 1e3).toFixed(0)}k` }, { t: "num", text: `${(nsA ? cA / nsA * 100 : 0).toFixed(1)}%` },
  ] });

  const note = `Workforce driver model: the ${CONFIG.headcount.baseHc.toLocaleString("en-US")}-FTE role plan is charged to direct labour, overhead, R&D, S&M and G&A; each role flexes with its line's live Snowflake value (AC/FC/BU/PY), so FTE and people cost follow every filter.`;
  const slides: SlideSpec[] = !cube ? [] : [
    {
      id: "fte", title: `${fte(fA)} FTE ${periodLabel}, ${fte(Math.abs(fA - fB))} ${fA <= fB ? "below" : "above"} ${r.name(cmp)}${worst ? ` — ${worst.label} is ${worst.a > worst.b ? "furthest over" : "closest to"} plan on people cost (${fmtSignedBig(worst.b - worst.a)})` : ""}`,
      subtitle: `Average FTE by ${DIM_LABEL.entity.toLowerCase()} · ${scenLabel(cur)} vs ${cmp} · Δ favourable (+) = fewer FTE than ${cmp}`,
      legend: <Legend items={[{ kind: r.curKind, label: scenLabel(cur) }, { kind: cmp as any, label: cmp }, { kind: "POS", label: "Below plan" }, { kind: "NEG", label: "Above plan" }]} />,
      body: <Columns height={300} cmpKind={cmp} fmt={x => fte(x)} fmtDelta={sFte}
        items={ents.map(e => ({ key: `e${e.idx}`, label: e.label.replace(CO_PREFIX, ""), cur: e.fa, cmp: e.fb, kind: r.curKind, fav: e.fb - e.fa }))}
        onPick={it => panel.drill({ label: `People cost · ${it.label}`, line: "people", slice: { ent: Number(it.key.slice(1)) }, abs: true })} />,
      note, csv: [["Entity", "FTE", `FTE ${cmp}`, "People cost", `People cost ${cmp}`], ...ents.map(e => [e.label, Math.round(e.fa), Math.round(e.fb), csvM(e.a), csvM(e.b)])],
    },
    {
      id: "cost-trend", title: `People cost runs at ${fmtBig(cost("LE", { ...peopleSlice, months: Array.from({ length: 12 }, (_, i) => i + 1) }))} for the full year vs ${fmtBig(cost("BU", { ...peopleSlice, months: Array.from({ length: 12 }, (_, i) => i + 1) }))} budget`,
      subtitle: `Monthly people cost · AC, FC, BU, PY · ${CUR}`,
      legend: <Legend items={[{ kind: "AC", label: "AC" }, { kind: "FC", label: "FC" }, { kind: "BU", label: "BU" }, { kind: "PY", label: "PY" }]} />,
      body: <Trend height={290} labels={MONTHS} series={trend} fmt={fmtBig} splitAt={cube.last}
        onPick={i => panel.drill({ label: `People cost · ${MONTHS[i]}`, line: "people", slice: { months: [i + 1] }, abs: true })} />,
    },
    {
      id: "roles", title: (() => { const t = topBy(roleRows, x => Math.abs(x.fa - x.fb))[0]; return t ? `By role: ${t.label} moves most vs plan (${fte(Math.abs(t.fa - t.fb))} FTE ${t.fa <= t.fb ? "below" : "above"})` : "By role"; })(),
      subtitle: `Average FTE by role family · ${scenLabel(cur)} vs ${cmp} · right: P&L line charged`,
      body: <HBars labelW={260} fmt={sFte} rows={roleRows.map(x => ({ key: x.key, label: `${x.label} (${fte(x.fa)})`, value: x.fb - x.fa, right: LINE[x.line].label.split(" ")[0] }))}
        onPick={row => { const x = roleRows.find(y => y.key === row.key)!; panel.drill({ label: `${x.label} · ${LINE[x.line].label}`, line: x.line, abs: true }); }} />,
      note: "Bars show FTE below comparison as + (favourable cost), above as −. Drill opens the P&L line the role is charged to.",
    },
    {
      id: "productivity", wide: true, title: `Productivity: ${fmtBig(prodA)} ${REV_LC} per FTE (annualised), ${fmtPct(pct(prodA, prodB))} vs ${cmp}`,
      subtitle: `Workforce KPIs by ${DIM_LABEL.entity.toLowerCase()} · ${periodLabel}`,
      body: <StatementTable labelW={250} rows={rows} onPick={row => { const e = ents.find(x => `e${x.idx}` === row.key); panel.drill({ label: `People cost${e ? ` · ${e.label}` : ""}`, line: "people", slice: e ? { ent: e.idx } : {}, abs: true }); }}
        cols={[{ label: "FTE", w: 74, group: "HEADCOUNT" }, { label: cmp, w: 74, group: "HEADCOUNT" }, { label: "Δ", w: 64, group: "HEADCOUNT" }, { label: "People cost", w: 86, group: "COST" }, { label: `Δ${cmp} fav`, w: 84, group: "COST" }, { label: "Cost/FTE p.a.", w: 92, group: "PRODUCTIVITY" }, { label: "NS/FTE p.a.", w: 86, group: "PRODUCTIVITY" }, { label: "Cost % NS", w: 76, group: "PRODUCTIVITY" }]} />,
      note,
    },
  ];

  const auto = !cube ? [] : [
    `Average FTE ${fte(fA)} vs ${cmp} ${fte(fB)} (${sFte(fA - fB)}).`,
    `People cost ${fmtBig(cA)} vs ${fmtBig(cB)} (${fmtPct(pct(cA, cB))}); ${(nsA ? cA / nsA * 100 : 0).toFixed(1)}% of ${REV_LC}.`,
    `${REV_LABEL} per FTE ${fmtBig(prodA)} p.a. vs ${fmtBig(prodB)} (${fmtPct(pct(prodA, prodB))}).`,
    worst && `${worst.label}: people cost ${fmtSignedBig(worst.a - worst.b)} vs ${cmp}.`,
  ].filter(Boolean) as string[];
  const context = !cube ? "" : [
    `Scope: ${scope}. Period: ${periodLabel}. FTE and people cost come from a driver model: configured roles flex with the P&L line they are charged to. Current=${scenLabel(cur)}, comparison=${cmp}.`,
    aiTable(["Entity", "FTE", `FTE ${cmp}`, "People cost", `Cost ${cmp}`, `${REV_LABEL}`, "Cost % NS", "NS/FTE"], ents.map(e => [e.label, Math.round(e.fa), Math.round(e.fb), e.a, e.b, e.ns, e.ratio, e.prod])),
  ].join("\n\n");

  return (
    <ReportFrame report="Headcount Summary" panel={panel} slides={slides} context={context} autoInsights={auto} actions={actions}
      suggested={[`Is headcount growing faster than ${REV_LC}?`, "Which entity has the weakest productivity?", "Where is headcount growing faster than the P&L line it supports?", "Summarise the workforce position for the CHRO"]} />
  );
}
