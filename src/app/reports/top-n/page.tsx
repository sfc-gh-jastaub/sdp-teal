"use client";
import { useState } from "react";
import { ReportFrame, SlideSpec } from "@/components/reports/pro/frame";
import { HBars, Legend } from "@/components/reports/pro/charts";
import { useReport, LineSelect, csvM, fmtBig, fmtSignedBig, fmtPct, pct } from "@/components/reports/pro/kit";
import { lc } from "@/components/reports/pro/kit";
import { aiTable, LINE, DIM_LABEL, CO_PREFIX, REV_LC } from "@/components/reports/pro/cube";

export default function TopNPage() {
  const r = useReport();
  const { cube, cur, cmp, slice, periodLabel, scope, v, panel, actions, scenLabel } = r;
  const [line, setLine] = useState("gp");
  const [n, setN] = useState(8);
  const lbl = LINE[line].label, cost = !!LINE[line].cost;
  // Every entity × category intersection, ignoring the entity/category filters (Top N ranks across them)
  const cells = cube ? cube.meta.entities.flatMap((e, i) => cube.meta.categories.map((c, j) => {
    const sl = { months: slice.months, ent: i, cat: j };
    const a = v(line, cur, sl), b = v(line, cmp, sl);
    return { key: `${i}-${j}`, i, j, label: `${e.replace(CO_PREFIX, "")} · ${c}`, a, b, d: a - b, size: Math.abs(a) };
  })) : [];
  const total = cells.reduce((s, c) => s + c.size, 0) || 1, totalD = cells.reduce((s, c) => s + c.d, 0);
  const adverse = [...cells].sort((x, y) => x.d - y.d).filter(c => c.d < 0).slice(0, n);
  const favourable = [...cells].sort((x, y) => y.d - x.d).filter(c => c.d > 0).slice(0, n);
  const pareto = [...cells].sort((x, y) => y.size - x.size);
  let cum = 0;
  const paretoRows = pareto.slice(0, Math.max(n, 10)).map(c => { cum += c.size; return { key: c.key, label: c.label, value: c.size, right: `${(cum / total * 100).toFixed(0)}% cum.` }; });
  const top3Share = pareto.slice(0, 3).reduce((s, c) => s + c.size, 0) / total * 100;
  const advSum = adverse.reduce((s, c) => s + c.d, 0);
  const pick = (key: string) => { const c = cells.find(x => x.key === key)!; panel.drill({ label: `${lbl} · ${c.label}`, line, slice: { ent: c.i, cat: c.j }, abs: cost }); };

  const slides: SlideSpec[] = !cube ? [] : [
    {
      id: "adverse", title: adverse.length ? `${adverse.length} intersections cost ${fmtBig(Math.abs(advSum))} of ${lc(lbl)} vs ${cmp} — ${adverse[0].label} is #1 (${fmtSignedBig(adverse[0].d)})` : `No adverse ${lc(lbl)} variances vs ${cmp}`,
      subtitle: `Top ${n} adverse Δ${cmp} · ${DIM_LABEL.entity} × ${DIM_LABEL.category} · ${periodLabel} · profit-oriented sign`,
      legend: <Legend items={[{ kind: "NEG", label: "Adverse to profit" }]} />,
      body: <HBars labelW={260} fmt={fmtSignedBig} rows={adverse.map(c => ({ key: c.key, label: c.label, value: c.d, right: fmtPct(cost ? -pct(c.a, c.b) : pct(c.a, c.b)) }))} onPick={rw => pick(rw.key)} />,
      csv: [["Intersection", scenLabel(cur), cmp, "Δ fav"], ...adverse.map(c => [c.label, csvM(c.a), csvM(c.b), csvM(c.d)])],
    },
    {
      id: "favourable", title: favourable.length ? `Bright spots: ${favourable[0].label} leads with ${fmtSignedBig(favourable[0].d)} vs ${cmp}` : `No favourable ${lc(lbl)} variances vs ${cmp}`,
      subtitle: `Top ${n} favourable Δ${cmp} · ${periodLabel}`,
      legend: <Legend items={[{ kind: "POS", label: "Favourable to profit" }]} />,
      body: <HBars labelW={260} fmt={fmtSignedBig} rows={favourable.map(c => ({ key: c.key, label: c.label, value: c.d, right: fmtPct(cost ? -pct(c.a, c.b) : pct(c.a, c.b)) }))} onPick={rw => pick(rw.key)} />,
    },
    {
      id: "pareto", wide: true, title: `Concentration: the top 3 of ${cells.length} intersections deliver ${top3Share.toFixed(0)}% of ${lc(lbl)}`,
      subtitle: `Pareto of ${lc(lbl)} by size · ${scenLabel(cur)} ${periodLabel} · right: cumulative share`,
      body: <HBars labelW={260} signed={false} fmt={fmtBig} rows={paretoRows} onPick={rw => pick(rw.key)} />,
      csv: [["Intersection", "Value", "Share %"], ...pareto.map(c => [c.label, csvM(c.a), (c.size / total * 100).toFixed(2)])],
    },
  ];

  const auto = !cube ? [] : [
    `Net variance across all ${cells.length} intersections: ${fmtSignedBig(totalD)} vs ${cmp}.`,
    adverse[0] && `Worst: ${adverse[0].label} ${fmtSignedBig(adverse[0].d)}; top ${adverse.length} adverse sum ${fmtSignedBig(advSum)}.`,
    favourable[0] && `Best: ${favourable[0].label} ${fmtSignedBig(favourable[0].d)}.`,
    `Top 3 intersections = ${top3Share.toFixed(0)}% of ${lc(lbl)}.`,
  ].filter(Boolean) as string[];
  const context = !cube ? "" : [
    `Line: ${lbl} (profit-oriented Δ: + is favourable). Period: ${periodLabel}. Current=${scenLabel(cur)}, comparison=${cmp}. Ranking ignores entity/category filters.`,
    aiTable(["Intersection", scenLabel(cur), cmp, "Δ fav"], [...cells].sort((x, y) => x.d - y.d).map(c => [c.label, c.a, c.b, c.d])),
  ].join("\n\n");

  return (
    <ReportFrame report="Top N Analysis" subtitle={`${lbl} · ${periodLabel} · ${scenLabel(cur)} vs ${cmp} · all ${DIM_LABEL.entity.toLowerCase()} × ${DIM_LABEL.category.toLowerCase()}`} panel={panel} slides={slides} context={context} autoInsights={auto}
      controls={<><LineSelect value={line} onChange={setLine} ratios={false} />
        <select value={n} onChange={e => setN(Number(e.target.value))} style={{ fontSize: 12, padding: "5px 8px", borderRadius: 7, border: "1px solid var(--bg-card-border)", background: "var(--bg-card)", color: "var(--text-primary)" }}>
          {[5, 8, 10, 15].map(x => <option key={x} value={x}>Top {x}</option>)}
        </select></>}
      actions={[...actions, { id: "line:ns", label: `Rank by ${REV_LC}`, run: () => setLine("ns") }, { id: "line:ebit", label: "Rank by EBIT", run: () => setLine("ebit") }, { id: "n:5", label: "Top 5 only", run: () => setN(5) }]}
      suggested={["What do the top adverse intersections have in common?", "Where should we focus a recovery plan first?", "Is the business too concentrated on a few intersections?", "Turn the top 5 adverse items into an action list"]} />
  );
}
