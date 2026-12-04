"use client";
import { ReportFrame, SlideSpec } from "@/components/reports/pro/frame";
import { Waterfall, StatementTable, TRow, Legend } from "@/components/reports/pro/charts";
import { useReport, verb, topBy, csvM, fmtBig, fmtSignedBig, fmtPp } from "@/components/reports/pro/kit";
import { aiTable, DIM_LABEL, fmtM, fmtSignedM, UNIT, CUR, REV_LABEL } from "@/components/reports/pro/cube";

const pp2 = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : "±"}${Math.abs(x).toFixed(2)}pp`;

export default function GmBridgePage() {
  const r = useReport();
  const { cube, cur, cmp, slice, periodLabel, scope, v, panel, legend, actions, scenLabel, curKind } = r;
  const gpA = v("gp", cur), gpB = v("gp", cmp), gpD = gpA - gpB;
  const gmA = v("gm", cur), gmB = v("gm", cmp);
  const drivers = ["gross", "ded", "mat", "lab", "oh"].map(id => ({ id, label: { gross: "Gross sales", ded: "Sales deductions", mat: "Material", lab: "Direct labour", oh: "Mfg overhead" }[id]!, d: v(id, cur) - v(id, cmp) }));

  // Category view and GM% mix / rate decomposition: ΔGM = Σ(w₁−w₀)·m₀ + Σw₁·(m₁−m₀)
  const cats = cube ? cube.members("category").map(m => {
    const sl = { ...slice, cat: m.idx };
    const ns1 = v("ns", cur, sl), ns0 = v("ns", cmp, sl), gp1 = v("gp", cur, sl), gp0 = v("gp", cmp, sl);
    return { idx: m.idx, label: m.label, ns1, ns0, gp1, gp0, m1: ns1 ? gp1 / ns1 * 100 : 0, m0: ns0 ? gp0 / ns0 * 100 : 0 };
  }) : [];
  const N1 = cats.reduce((s, c) => s + c.ns1, 0) || 1, N0 = cats.reduce((s, c) => s + c.ns0, 0) || 1;
  const mix = cats.reduce((s, c) => s + (c.ns1 / N1 - c.ns0 / N0) * c.m0, 0);
  const rates = cats.map(c => ({ ...c, rate: c.ns1 / N1 * (c.m1 - c.m0) }));
  const worstRate = topBy(rates, x => -x.rate)[0];
  const lowGm = topBy(cats, c => -c.m1)[0];

  const bridge = [
    { key: "cmp", label: `Gross profit ${cmp}`, value: gpB, total: true, kind: cmp as any },
    ...drivers.map(d => ({ key: d.id, label: d.label, value: d.d })),
    { key: "cur", label: `Gross profit ${scenLabel(cur)}`, value: gpA, total: true, kind: curKind },
  ];
  const catBridge = [
    { key: "cmp", label: `GP ${cmp}`, value: gpB, total: true, kind: cmp as any },
    ...cats.map(c => ({ key: `c${c.idx}`, label: c.label, value: c.gp1 - c.gp0 })),
    { key: "cur", label: `GP ${scenLabel(cur)}`, value: gpA, total: true, kind: curKind },
  ];
  const ppBridge = [
    { key: "cmp", label: `GM% ${cmp}`, value: gmB * 1e6, total: true, kind: cmp as any },
    { key: "mix", label: "Category mix", value: mix * 1e6 },
    ...rates.map(c => ({ key: `r${c.idx}`, label: `${c.label} rate`, value: c.rate * 1e6 })),
    { key: "cur", label: `GM% ${scenLabel(cur)}`, value: gmA * 1e6, total: true, kind: curKind },
  ];
  const pp = (x: number) => `${(x / 1e6).toFixed(2)}%`, ppD = (x: number) => pp2(x / 1e6);

  const maxD = Math.max(...cats.map(c => Math.abs(c.m1 - c.m0)), 0.1);
  const rows: TRow[] = cats.map(c => ({
    key: `c${c.idx}`, label: c.label, level: "leaf",
    cells: [
      { t: "num", text: fmtM(c.ns1) }, { t: "num", text: fmtM(c.gp1) }, { t: "num", text: fmtSignedM(c.gp1 - c.gp0), tone: c.gp1 - c.gp0 >= 0 ? "pos" : "neg" },
      { t: "num", text: `${c.m1.toFixed(1)}%` }, { t: "num", text: `${c.m0.toFixed(1)}%`, tone: "muted" },
      { t: "num", text: fmtPp(c.m1 - c.m0), tone: c.m1 - c.m0 >= 0 ? "pos" : "neg" }, { t: "bar", v: c.m1 - c.m0, max: maxD },
    ],
  }));
  rows.push({ key: "tot", label: "Total", level: "total", cells: [
    { t: "num", text: fmtM(N1) }, { t: "num", text: fmtM(gpA) }, { t: "num", text: fmtSignedM(gpD), tone: gpD >= 0 ? "pos" : "neg" },
    { t: "num", text: `${gmA.toFixed(1)}%` }, { t: "num", text: `${gmB.toFixed(1)}%`, tone: "muted" },
    { t: "num", text: fmtPp(gmA - gmB), tone: gmA - gmB >= 0 ? "pos" : "neg" }, { t: "bar", v: gmA - gmB, max: maxD },
  ] });

  const big = topBy(drivers, d => Math.abs(d.d))[0];
  const slides: SlideSpec[] = !cube ? [] : [
    {
      id: "driver-bridge", wide: true,
      title: `Gross profit ${fmtBig(gpA)} is ${fmtBig(Math.abs(gpD))} ${verb(gpD)} ${r.name(cmp)} — ${big ? `${big.label.toLowerCase()} ${fmtSignedBig(big.d)} is the swing factor` : ""}`,
      subtitle: `Gross profit bridge ${cmp} → ${scenLabel(cur)} by driver · ${periodLabel} · ${CUR}`,
      legend: legend(),
      body: <Waterfall steps={bridge} height={320} fmt={fmtBig} fmtDelta={fmtSignedBig} onPick={s => panel.drill({ label: s.label, line: s.key === "cmp" || s.key === "cur" ? "gp" : s.key })} />,
      csv: [["Step", UNIT], ...bridge.map(b => [b.label, csvM(b.value)])],
    },
    {
      id: "margin-bridge",
      title: `Gross margin ${gmA.toFixed(2)}% vs ${gmB.toFixed(2)}%: mix ${pp2(mix)}${worstRate ? `, ${worstRate.label.toLowerCase()} rate ${pp2(worstRate.rate)}` : ""}`,
      subtitle: `GM% bridge ${cmp} → ${scenLabel(cur)}: category mix vs margin-rate effects · ${periodLabel} · percentage points`,
      body: <Waterfall steps={ppBridge} height={320} fmt={pp} fmtDelta={ppD}
        onPick={s => { const c = cats.find(x => `r${x.idx}` === s.key); panel.drill(c ? { label: `Gross margin · ${c.label}`, line: "gm", slice: { cat: c.idx } } : { label: "Gross margin %", line: "gm" }); }} />,
      note: "Mix = shift in sales weights valued at comparison margins; rate = margin change per category at current weights. Effects sum exactly to the GM% change.",
      csv: [["Step", "pp"], ...ppBridge.map(b => [b.label, (b.value / 1e6).toFixed(3)])],
    },
    {
      id: "category-bridge",
      title: `By ${DIM_LABEL.category.toLowerCase()}: ${topBy(cats, c => -(c.gp1 - c.gp0))[0]?.label} costs the most gross profit vs ${cmp}`,
      subtitle: `Gross profit bridge ${cmp} → ${scenLabel(cur)} by ${DIM_LABEL.category.toLowerCase()} · ${periodLabel} · ${CUR}`,
      legend: legend(),
      body: <Waterfall steps={catBridge} height={300} fmt={fmtBig} fmtDelta={fmtSignedBig}
        onPick={s => { const c = cats.find(x => `c${x.idx}` === s.key); panel.drill(c ? { label: `Gross profit · ${c.label}`, line: "gp", slice: { cat: c.idx } } : { label: "Gross profit", line: "gp" }); }} />,
    },
    {
      id: "margin-table", wide: true,
      title: lowGm ? `${lowGm.label} runs the thinnest margin at ${lowGm.m1.toFixed(1)}% — the most exposed to input-cost moves` : "Margin by category",
      subtitle: `Gross margin by ${DIM_LABEL.category.toLowerCase()} · ${periodLabel} · ${UNIT}`,
      legend: <Legend items={[{ kind: "POS", label: "Margin up" }, { kind: "NEG", label: "Margin down" }]} />,
      body: <StatementTable labelW={180} rows={rows} onPick={row => { const c = cats.find(x => `c${x.idx}` === row.key); panel.drill(c ? { label: `Gross margin · ${c.label}`, line: "gm", slice: { cat: c.idx } } : { label: "Gross margin %", line: "gm" }); }}
        cols={[{ label: `${REV_LABEL}`, w: 90 }, { label: "Gross profit", w: 90 }, { label: `ΔGP ${cmp}`, w: 84 }, { label: `GM% ${scenLabel(cur)}`, w: 76 }, { label: `GM% ${cmp}`, w: 70 }, { label: "Δpp", w: 64 }, { label: "", w: 110, align: "center" }]} />,
      csv: [["Category", `${REV_LABEL}`, "GP", "GP cmp", "GM%", "GM% cmp"], ...cats.map(c => [c.label, csvM(c.ns1), csvM(c.gp1), csvM(c.gp0), c.m1.toFixed(2), c.m0.toFixed(2)])],
    },
  ];

  const auto = !cube ? [] : [
    `Gross profit ${fmtBig(gpA)} vs ${cmp} ${fmtBig(gpB)} (${fmtSignedBig(gpD)}).`,
    `Gross margin ${gmA.toFixed(1)}% vs ${gmB.toFixed(1)}% (${fmtPp(gmA - gmB)}): mix ${fmtPp(mix)}, rate ${fmtPp(gmA - gmB - mix)}.`,
    ...drivers.filter(d => Math.abs(d.d) > 0).sort((x, y) => Math.abs(y.d) - Math.abs(x.d)).slice(0, 3).map(d => `${d.label}: ${fmtSignedBig(d.d)} to gross profit.`),
    lowGm && `Lowest margin: ${lowGm.label} at ${lowGm.m1.toFixed(1)}%.`,
  ].filter(Boolean) as string[];
  const context = !cube ? "" : [
    `Scope: ${scope}. Period: ${periodLabel}. Current=${scenLabel(cur)}, comparison=${cmp}. GP ${fmtBig(gpA)} vs ${fmtBig(gpB)}; GM ${gmA.toFixed(2)}% vs ${gmB.toFixed(2)}%; mix effect ${mix.toFixed(2)}pp.`,
    "DRIVERS (fav +):\n" + aiTable(["Driver", "Δ"], drivers.map(d => [d.label, d.d])),
    "BY CATEGORY:\n" + aiTable(["Category", "NS", "GP", "GP cmp", "GM%", "GM% cmp", "rate effect pp"], rates.map(c => [c.label, c.ns1, c.gp1, c.gp0, c.m1, c.m0, c.rate])),
  ].join("\n\n");

  return (
    <ReportFrame report="Gross Margin Bridge" panel={panel} slides={slides} context={context} autoInsights={auto} actions={actions}
      suggested={["Is the margin change mix or rate driven?", "Which category should we reprice first?", "How much gross profit does a 1pp material saving add?", "Explain the gross margin bridge in two sentences"]} />
  );
}
