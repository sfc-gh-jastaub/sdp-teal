"use client";
import { MONTHS } from "@/components/reports/pro/cube";
import { ReportFrame, SlideSpec } from "@/components/reports/pro/frame";
import { StatementTable, Waterfall, TRow, Legend } from "@/components/reports/pro/charts";
import { useReport, useDrivers, verb, topBy, csvM, fmtBig, fmtSignedBig, fmtPct, pct } from "@/components/reports/pro/kit";
import { LINES, fmtM, fmtSignedM, aiTable, UNIT, Scen, CUR, REV_LABEL, REV_LC } from "@/components/reports/pro/cube";

export default function PnlSummaryPage() {
  const r = useReport();
  const { cube, cur, cmp, slice, periodLabel, scope, v, isRatio, panel, legend, actions, scenLabel } = r;
  const drivers = useDrivers("ebit");
  const fy = { ...slice, months: Array.from({ length: 12 }, (_, i) => i + 1) };

  const cell = (line: string, x: number) => isRatio(line) ? `${x.toFixed(1)}%` : fmtM(x);
  const rows: TRow[] = LINES.map(l => {
    const a = v(l.id, cur), b = v(l.id, cmp), d = a - b;
    const le = v(l.id, "LE", fy), bu = v(l.id, "BU", fy);
    const ratio = isRatio(l.id), maxD = Math.max(...LINES.filter(x => !x.ratio).map(x => Math.abs(v(x.id, cur) - v(x.id, cmp))), 1);
    const spark = cube ? Array.from({ length: 12 }, (_, i) => v(l.id, "LE", { ...slice, months: [i + 1] })) : [];
    return {
      key: l.id, label: l.label, level: l.level,
      cells: [
        { t: "num", text: cell(l.id, a) }, { t: "num", text: cell(l.id, b), tone: "muted" },
        { t: "num", text: ratio ? `${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(1)}pp` : fmtSignedM(d), tone: Math.abs(d) < 1e-9 ? "muted" : d >= 0 ? "pos" : "neg" },
        { t: "num", text: ratio ? "" : fmtPct(pct(a, b)), tone: d >= 0 ? "pos" : "neg" },
        ratio ? { t: "text", text: "" } : { t: "bar", v: d, max: maxD },
        { t: "num", text: cell(l.id, bu), tone: "muted" }, { t: "num", text: cell(l.id, le) },
        { t: "num", text: ratio ? `${(le - bu) >= 0 ? "+" : "−"}${Math.abs(le - bu).toFixed(1)}pp` : fmtSignedM(le - bu), tone: le - bu >= 0 ? "pos" : "neg" },
        ratio ? { t: "text", text: "" } : { t: "spark", values: spark, split: cube?.last },
      ],
    } as TRow;
  });

  const ebitA = v("ebit", cur), ebitB = v("ebit", cmp), ebitD = ebitA - ebitB;
  const top = topBy(drivers, d => Math.abs(d.d), 3);
  const help = drivers.filter(d => d.d > 0).sort((a, b) => b.d - a.d)[0];
  const hurt = drivers.filter(d => d.d < 0).sort((a, b) => a.d - b.d)[0];
  const title1 = `${scope} EBIT ${fmtBig(ebitA)} is ${fmtBig(Math.abs(ebitD))} ${verb(ebitD)} ${r.name(cmp)}${hurt ? ` — ${hurt.label.toLowerCase()} the largest drag (${fmtSignedBig(hurt.d)})` : ""}`;
  const leE = v("ebit", "LE", fy), buE = v("ebit", "BU", fy);

  const bridge = [
    { key: "cmp", label: `EBIT ${cmp}`, value: ebitB, total: true, kind: cmp as any },
    ...drivers.filter(d => Math.abs(d.d) > Math.abs(ebitB) * 0.0005).map(d => ({ key: d.id, label: d.label, value: d.d })),
    { key: "cur", label: `EBIT ${scenLabel(cur)}`, value: ebitA, total: true, kind: r.curKind },
  ];
  const structure = [
    { key: "ns", label: `${REV_LABEL}`, value: v("ns", cur), total: true, kind: r.curKind },
    { key: "cogs", label: "Cost of sales", value: v("cogs", cur) },
    { key: "gp", label: "Gross profit", value: v("gp", cur), total: true, kind: r.curKind },
    { key: "opex", label: "OpEx", value: v("opex", cur) },
    { key: "ebitda", label: "EBITDA", value: v("ebitda", cur), total: true, kind: r.curKind },
    { key: "da", label: "D&A", value: v("da", cur) },
    { key: "ebit", label: "EBIT", value: v("ebit", cur), total: true, kind: r.curKind },
    { key: "fin", label: "Financial", value: v("fin", cur) },
    { key: "tax", label: "Tax", value: v("tax", cur) },
    { key: "ni", label: "Net income", value: v("ni", cur), total: true, kind: r.curKind },
  ];

  const slides: SlideSpec[] = !cube ? [] : [
    {
      id: "statement", wide: true, title: title1,
      subtitle: `Income statement · ${periodLabel} ${scenLabel(cur)} vs ${cmp} and full-year outlook · ${UNIT}`,
      legend: <Legend items={[{ kind: "POS", label: "Favourable to profit" }, { kind: "NEG", label: "Adverse" }]} />,
      body: <StatementTable labelW={220} onPick={(row) => panel.drill({ label: row.label, line: row.key })}
        cols={[{ label: scenLabel(cur), w: 80, group: periodLabel.toUpperCase() }, { label: cmp, w: 80, group: periodLabel.toUpperCase() }, { label: `Δ${cmp}`, w: 76, group: periodLabel.toUpperCase() }, { label: "Δ%", w: 58, group: periodLabel.toUpperCase() }, { label: "", w: 110, group: periodLabel.toUpperCase(), align: "center" },
          { label: "BU", w: 80, group: `FY${cube.meta.year}` }, { label: "LE", w: 80, group: `FY${cube.meta.year}` }, { label: "ΔBU", w: 76, group: `FY${cube.meta.year}` }, { label: "Jan–Dec", w: 90, group: `FY${cube.meta.year}`, align: "center" }]}
        rows={rows} />,
      note: `LE = actuals ${MONTHS[0]}–${MONTHS[Math.max(cube.last, 1) - 1]} + ${cube.meta.versions.FC} for the remaining months. Click any line to decompose it.`,
      csv: [["Line", scenLabel(cur), cmp, `Δ${cmp}`, "Δ%", "FY BU", "FY LE"], ...LINES.map(l => [l.label, isRatio(l.id) ? v(l.id, cur).toFixed(2) : csvM(v(l.id, cur)), isRatio(l.id) ? v(l.id, cmp).toFixed(2) : csvM(v(l.id, cmp)), isRatio(l.id) ? (v(l.id, cur) - v(l.id, cmp)).toFixed(2) : csvM(v(l.id, cur) - v(l.id, cmp)), isRatio(l.id) ? "" : pct(v(l.id, cur), v(l.id, cmp)).toFixed(2), isRatio(l.id) ? v(l.id, "BU", fy).toFixed(2) : csvM(v(l.id, "BU", fy)), isRatio(l.id) ? v(l.id, "LE", fy).toFixed(2) : csvM(v(l.id, "LE", fy))])],
    },
    {
      id: "ebit-bridge", title: `EBIT bridge: ${help ? `${help.label.toLowerCase()} adds ${fmtSignedBig(help.d)}` : "no favourable driver"}${hurt ? `, ${hurt.label.toLowerCase()} costs ${fmtSignedBig(hurt.d)}` : ""}`,
      subtitle: `EBIT ${cmp} → ${scenLabel(cur)} · ${periodLabel} · ${CUR}`,
      legend: legend(),
      body: <Waterfall steps={bridge} height={330} fmt={fmtBig} fmtDelta={fmtSignedBig} onPick={s => s.key !== "cmp" && s.key !== "cur" ? panel.drill({ label: s.label, line: s.key }) : panel.drill({ label: "EBIT", line: "ebit" })} />,
      csv: [["Step", `Value ${UNIT}`], ...bridge.map(b => [b.label, csvM(b.value)])],
    },
    {
      id: "structure", title: `${v("ebitm", cur).toFixed(1)}% EBIT margin: ${fmtBig(v("ns", cur))} ${REV_LC} convert to ${fmtBig(v("ni", cur))} net income`,
      subtitle: `Profit structure · ${periodLabel} ${scenLabel(cur)} · ${CUR}`,
      body: <Waterfall steps={structure} height={330} fmt={fmtBig} fmtDelta={fmtSignedBig} onPick={s => panel.drill({ label: s.label, line: s.key })} />,
      csv: [["Step", `Value ${UNIT}`], ...structure.map(b => [b.label, csvM(b.value)])],
    },
  ];

  const auto = !cube ? [] : [
    `EBIT ${fmtBig(ebitA)} vs ${cmp} ${fmtBig(ebitB)}: ${fmtSignedBig(ebitD)} (${fmtPct(pct(ebitA, ebitB))}).`,
    `${REV_LABEL} ${fmtSignedBig(v("ns", cur) - v("ns", cmp))} vs ${cmp}; gross margin ${v("gm", cur).toFixed(1)}% (${(v("gm", cur) - v("gm", cmp)) >= 0 ? "+" : "−"}${Math.abs(v("gm", cur) - v("gm", cmp)).toFixed(1)}pp).`,
    ...top.map(d => `${d.label}: ${fmtSignedBig(d.d)} ${d.d >= 0 ? "favourable" : "adverse"} to EBIT.`),
    `Full-year LE EBIT ${fmtBig(leE)} vs budget ${fmtBig(buE)} (${fmtSignedBig(leE - buE)}).`,
  ];
  const context = !cube ? "" : [
    `Scope: ${scope}. Period: ${periodLabel}. Current=${scenLabel(cur as Scen)}, comparison=${cmp}.`,
    aiTable(["Line", scenLabel(cur), cmp, "Δ", "Δ%", "FY BU", "FY LE"], LINES.map(l => [l.label, v(l.id, cur), v(l.id, cmp), v(l.id, cur) - v(l.id, cmp), isRatio(l.id) ? "" : pct(v(l.id, cur), v(l.id, cmp)).toFixed(1), v(l.id, "BU", fy), v(l.id, "LE", fy)])),
  ].join("\n");

  return (
    <ReportFrame report="P&L Summary" panel={panel} slides={slides} context={context} autoInsights={auto} actions={actions}
      suggested={["What are the three biggest drivers of the EBIT variance?", "Is the full-year EBIT outlook at risk?", `Which cost lines are growing faster than ${REV_LC}?`, "Write a CFO commentary for this P&L"]} />
  );
}
