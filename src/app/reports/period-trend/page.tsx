"use client";
import { useState } from "react";
import { ReportFrame, SlideSpec } from "@/components/reports/pro/frame";
import { Trend, Columns, StatementTable, TRow, Legend } from "@/components/reports/pro/charts";
import { useReport, LineSelect, csvM, fmtPct, pct } from "@/components/reports/pro/kit";
import { lc } from "@/components/reports/pro/kit";
import { aiTable, LINE, MONTHS, REV_LC } from "@/components/reports/pro/cube";

export default function PeriodTrendPage() {
  const r = useReport();
  const { cube, scope, panel, actions, monthly, fmtV, fmtD, isRatio, cmp } = r;
  const [line, setLine] = useState("ns");
  const lbl = LINE[line].label, ratio = isRatio(line);
  const cost = !!LINE[line].cost;
  const sgn = cost ? -1 : 1; // show costs as positive amounts
  const ms = monthly(line).map(m => ({ ...m, le: sgn * m.le, ac: m.ac == null ? null : sgn * m.ac, fc: sgn * m.fc, bu: sgn * m.bu, py: sgn * m.py }));
  const last = cube?.last ?? 0;
  const sum = (k: "le" | "bu" | "py", upto = 12) => ms.slice(0, upto).reduce((s, m) => s + m[k], 0);
  const avg = (arr: number[]) => arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : 0;
  const recent = avg(ms.slice(Math.max(0, last - 3), last).map(m => m.le)), prior = avg(ms.slice(Math.max(0, last - 6), Math.max(0, last - 3)).map(m => m.le));
  const momentum = pct(recent, prior);
  const ytdYoY = ratio ? 0 : pct(sum("le", last), sum("py", last));
  const outlookYoY = ratio ? 0 : pct(sum("le") - sum("le", last), sum("py") - sum("py", last));
  const fav = (a: number, b: number) => cost ? b - a : a - b;
  const show = (x: number) => fmtV(line, x), showD = (x: number) => fmtD(line, x);

  let cumA = 0, cumB = 0;
  const rows: TRow[] = ms.map(m => {
    cumA += m.le; cumB += m.bu;
    const dBu = fav(m.le, m.bu), dPy = fav(m.le, m.py);
    return { key: `m${m.m}`, label: `${m.label} ${m.closed ? "AC" : "FC"}`, level: "leaf", cells: [
      { t: "num", text: show(m.le), tone: m.closed ? undefined : "muted" }, { t: "num", text: show(m.bu), tone: "muted" }, { t: "num", text: show(m.py), tone: "muted" },
      { t: "num", text: showD(dBu), tone: dBu >= 0 ? "pos" : "neg" }, { t: "num", text: ratio ? showD(dPy) : fmtPct(cost ? -pct(m.le, m.py) : pct(m.le, m.py)), tone: dPy >= 0 ? "pos" : "neg" },
      { t: "num", text: ratio ? "" : showD(fav(cumA, cumB)), tone: fav(cumA, cumB) >= 0 ? "pos" : "neg" },
    ] } as TRow;
  });

  const slides: SlideSpec[] = !cube ? [] : [
    {
      id: "trend", wide: true,
      title: ratio ? `${lbl} trend: ${show(ms[Math.max(last, 1) - 1].le)} in ${MONTHS[Math.max(last, 1) - 1]}, forecast ${show(ms[11].le)} by December`
        : `${lbl} ${ytdYoY >= 0 ? "up" : "down"} ${Math.abs(ytdYoY).toFixed(1)}% YoY to date; last-3-month run-rate ${momentum >= 0 ? "+" : "−"}${Math.abs(momentum).toFixed(1)}% vs prior 3 months`,
      subtitle: `${lbl} by month · AC, forecast, budget and prior year · ${scope}${cost ? " · shown as positive cost" : ""}`,
      legend: <Legend items={[{ kind: "AC", label: "Actuals" }, { kind: "FC", label: "Forecast" }, { kind: "BU", label: "Budget" }, { kind: "PY", label: "Prior year" }]} />,
      body: <Trend height={300} labels={MONTHS} splitAt={last} fmt={show}
        series={[{ name: "PY", kind: "PY", values: ms.map(m => m.py) }, { name: "BU", kind: "BU", values: ms.map(m => m.bu) },
          { name: "FC", kind: "FC", values: ms.map((m, i) => i + 1 >= last ? m.fc : null) }, { name: "AC", kind: "AC", values: ms.map(m => m.ac) }]}
        onPick={i => panel.drill({ label: `${lbl} · ${MONTHS[i]}`, line, slice: { months: [i + 1] }, abs: cost })} />,
      csv: [["Month", "AC/FC", "BU", "PY"], ...ms.map(m => [m.label, ratio ? m.le.toFixed(2) : csvM(m.le), ratio ? m.bu.toFixed(2) : csvM(m.bu), ratio ? m.py.toFixed(2) : csvM(m.py)])],
    },
    {
      id: "yoy", title: ratio ? `${lbl} vs prior year by month` : `Outlook ${MONTHS[Math.min(last, 11)]}–Dec implies ${outlookYoY >= 0 ? "+" : "−"}${Math.abs(outlookYoY).toFixed(1)}% YoY vs ${ytdYoY >= 0 ? "+" : "−"}${Math.abs(ytdYoY).toFixed(1)}% year to date${Math.abs(outlookYoY - ytdYoY) > 1 ? " — check forecast realism" : ""}`,
      subtitle: `${lbl} AC/FC vs prior year by month · Δ above (favourable +)`,
      legend: <Legend items={[{ kind: "AC", label: "AC" }, { kind: "FC", label: "FC" }, { kind: "PY", label: "PY" }]} />,
      body: <Columns height={290} cmpKind="PY" fmt={show} fmtDelta={showD}
        items={ms.map(m => ({ key: `m${m.m}`, label: m.label, cur: m.le, cmp: m.py, kind: m.closed ? "AC" : "FC", fav: fav(m.le, m.py) }))}
        onPick={it => panel.drill({ label: `${lbl} · ${it.label}`, line, slice: { months: [Number(it.key.slice(1))] }, abs: cost })} />,
    },
    {
      id: "table", title: `Month-by-month: cumulative ${showD(fav(sum("le"), sum("bu")))} vs budget by year-end`,
      subtitle: `${lbl} monthly detail · Δ favourable (+) · cumulative Δ vs budget`,
      body: <StatementTable labelW={90} rows={rows} onPick={row => panel.drill({ label: `${lbl} · ${row.label}`, line, slice: { months: [Number(row.key.slice(1))] }, abs: cost })}
        cols={[{ label: "AC/FC", w: 80 }, { label: "BU", w: 80 }, { label: "PY", w: 80 }, { label: "ΔBU", w: 72 }, { label: "vs PY", w: 64 }, { label: "Cum ΔBU", w: 78 }]} />,
    },
  ];

  const auto = !cube ? [] : [
    !ratio && `YTD ${lc(lbl)} ${ytdYoY >= 0 ? "+" : "−"}${Math.abs(ytdYoY).toFixed(1)}% vs prior year; remaining-months outlook ${outlookYoY >= 0 ? "+" : "−"}${Math.abs(outlookYoY).toFixed(1)}%.`,
    !ratio && `Momentum: last 3 closed months ${momentum >= 0 ? "+" : "−"}${Math.abs(momentum).toFixed(1)}% vs the 3 months before.`,
    `Full year: LE ${show(ratio ? ms[11].le : sum("le"))} vs BU ${show(ratio ? ms[11].bu : sum("bu"))}.`,
    `Best month vs budget: ${[...ms].sort((a, b) => fav(b.le, b.bu) - fav(a.le, a.bu))[0].label}; worst: ${[...ms].sort((a, b) => fav(a.le, a.bu) - fav(b.le, b.bu))[0].label}.`,
  ].filter(Boolean) as string[];
  const context = !cube ? "" : [
    `Scope: ${scope}. Line: ${lbl}${cost ? " (shown as positive cost; lower is favourable)" : ""}. Actuals through ${MONTHS[Math.max(last, 1) - 1]}. Comparison filter: ${cmp}.`,
    aiTable(["Month", "AC/FC", "BU", "PY"], ms.map(m => [`${m.label}${m.closed ? "" : " FC"}`, m.le, m.bu, m.py])),
  ].join("\n\n");

  return (
    <ReportFrame report="Period Trend" subtitle={`${lbl} · ${MONTHS[0]}–${MONTHS[11]} FY${cube?.meta.year ?? ""} · ${scope}`} panel={panel} slides={slides} context={context} autoInsights={auto}
      controls={<LineSelect value={line} onChange={setLine} />}
      actions={[...actions, { id: "line:ns", label: `Trend ${REV_LC}`, run: () => setLine("ns") }, { id: "line:gm", label: "Trend gross margin %", run: () => setLine("gm") }, { id: "line:opex", label: "Trend OpEx", run: () => setLine("opex") }]}
      suggested={[`Is the Q4 forecast for ${lc(lbl)} realistic given the run-rate?`, "Is there seasonality we should plan for?", "When did the variance to budget start to open up?", "Project the year-end landing based on the last 3 months"]} />
  );
}
