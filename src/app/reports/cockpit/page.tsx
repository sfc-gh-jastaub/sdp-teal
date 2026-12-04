"use client";
// ═══════════════════════════════════════════════════════════════
// CFO COCKPIT — editorial month-end story built from the shared report cube.
// The headline states the insight (revenue vs plan, how much reaches EBITDA);
// every figure is computed in the browser from /api/reports/cube, so it ties to
// every report page. Checks badge + Proof centre show the reconciliation.
// ═══════════════════════════════════════════════════════════════
import { useMemo, useState } from "react";
import Link from "next/link";
import { useProReport, LINE, MONTHS, REV_LABEL, CUR_SYM, type Scen, type Slice } from "@/components/reports/pro/cube";
import { InsightHeadline, StoryKpi, AnnotatedTrend, NarrativeStrip, ChecksBadge, SourceLine, type Check } from "@/components/editorial/kit";
import { fmtMoney, fmtSignedMoney, fmtSignedPct, centsPerUnit, deltaTone, askAssistant } from "@/lib/editorial";
import { CONFIG } from "@/lib/industry-config-data";

const C: any = CONFIG;
const COMPANY: string = C.company?.short || "Group";
const COCKPIT = C.cockpit || {};
const MARGIN_LABEL: string = COCKPIT.marginLabel || "EBITDA";
const REV: string = COCKPIT.revenueLabel || REV_LABEL;
// "Sales run" / "Revenue runs": plural measure names take the plural verb
const PL = /(sales|revenues|bookings|premiums|volumes)$/i.test(REV);
const RUNS = PL ? "run" : "runs", IS = PL ? "are" : "is";
const SOURCES = ["V_PLAN_COMPOSED (actuals, budget, forecast)", "DIM_ACCOUNT", "FACT_PLAN_VERSION"];
const COST_LINES = ["ded", "mat", "lab", "oh", "sm", "rd", "ga"];

const sym = String(CUR_SYM).trim();
const M = (v: number, d?: number) => fmtMoney(v, sym, d);
const SM = (v: number, d?: number) => fmtSignedMoney(v, sym, d);
const months = (a: number, b: number) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);

export default function CockpitPage() {
  const { cube, error, year } = useProReport();
  const [dark, setDark] = useState(false);
  const [showProof, setShowProof] = useState(false);

  const S = useMemo(() => {
    if (!cube) return null;
    const last = Math.max(1, cube.last || 0);
    const ytd: Slice = { months: months(1, last) };
    const fy: Slice = { months: months(1, 12) };
    const mth: Slice = { months: [last] };
    const v = (line: string, s: Scen, sl: Slice) => cube.val(line, s, sl);

    const revA = v("ns", "AC", ytd), revB = v("ns", "BU", ytd), revD = revA - revB;
    const ebA = v("ebitda", "AC", ytd), ebB = v("ebitda", "BU", ytd), ebD = ebA - ebB;
    const revLE = v("ns", "LE", fy), revBU = v("ns", "BU", fy);
    const ebLE = v("ebitda", "LE", fy), ebBU = v("ebitda", "BU", fy), ebFC = v("ebitda", "FC", fy);
    const pRev = revB ? (revD / Math.abs(revB)) * 100 : 0;
    const pEb = ebB ? (ebD / Math.abs(ebB)) * 100 : 0;

    // ── Headline: the insight in one statement + the twist ──
    const share = revD ? ebD / revD : 0;
    let statement: string, twist: string;
    if (revD >= 0 && ebD >= 0) {
      statement = `${REV} ${RUNS} ${M(revD)} ahead of plan.`;
      twist = share < 0.15 ? `Only ${M(ebD)} of it reaches ${MARGIN_LABEL}.` : `${M(ebD)} of it reaches ${MARGIN_LABEL}.`;
    } else if (revD >= 0) {
      statement = `${REV} ${RUNS} ${M(revD)} ahead of plan.`;
      twist = `Yet ${MARGIN_LABEL} is ${M(-ebD)} behind.`;
    } else if (ebD >= 0) {
      statement = `${REV} ${IS} ${M(-revD)} behind plan.`;
      twist = `${MARGIN_LABEL} still runs ${M(ebD)} ahead.`;
    } else {
      statement = `${REV} ${IS} ${M(-revD)} behind plan.`;
      twist = `${MARGIN_LABEL} is ${M(-ebD)} short — the year needs a recovery plan.`;
    }

    // ── Where it leaks: cost line whose ratio to revenue drifted most vs plan ──
    const ratio = (line: string, s: Scen) => { const r = v("ns", s, ytd); return r ? (-v(line, s, ytd) / r) * 100 : 0; };
    const drifts = COST_LINES.filter(l => LINE[l]).map(l => ({ l, a: ratio(l, "AC"), b: ratio(l, "BU") })).map(x => ({ ...x, d: x.a - x.b })).sort((x, y) => y.d - x.d);
    const leak = drifts[0];
    const leak2 = drifts[1];

    // ── Entities: EBITDA gap vs plan YTD ──
    const ents = cube.meta.entities.map((name, i) => {
      const sl = { ...ytd, ent: i };
      return { name, rev: v("ns", "AC", sl), revD: v("ns", "AC", sl) - v("ns", "BU", sl), eb: v("ebitda", "AC", sl), ebD: v("ebitda", "AC", sl) - v("ebitda", "BU", sl), le: v("ebitda", "LE", { ...fy, ent: i }), leD: v("ebitda", "LE", { ...fy, ent: i }) - v("ebitda", "BU", { ...fy, ent: i }) };
    }).sort((a, b) => a.ebD - b.ebD);
    const worst = ents[0], best = ents[ents.length - 1];

    // ── Cumulative variance chart (actuals to close, latest estimate after) ──
    let cr = 0, ce = 0;
    const trend = MONTHS.map((label, i) => {
      const sl = { months: [i + 1] };
      cr += v("ns", "LE", sl) - v("ns", "BU", sl);
      ce += v("ebitda", "LE", sl) - v("ebitda", "BU", sl);
      return { label, rev: cr / 1e6, eb: ce / 1e6 };
    });

    // ── Monthly EBITDA: actual → estimate vs budget ──
    const ebMonthly = MONTHS.map((label, i) => {
      const sl = { months: [i + 1] };
      return { label, le: v("ebitda", "LE", sl) / 1e6, bu: v("ebitda", "BU", sl) / 1e6, py: v("ebitda", "PY", sl) / 1e6 };
    });

    // ── Profit walk YTD: line deltas vs plan ──
    const walk = ["gross", "ded", "mat", "lab", "oh", "sm", "rd", "ga"].filter(l => LINE[l]).map(l => ({ l, label: LINE[l].label, a: v(l, "AC", ytd), b: v(l, "BU", ytd), d: v(l, "AC", ytd) - v(l, "BU", ytd) })).filter(x => x.a || x.b);

    // ── Checks (reconciliation, all live) ──
    const tol = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 1e-6);
    const sumEnt = (line: string, s: Scen, sl: Slice) => cube.meta.entities.reduce((t, _, i) => t + v(line, s, { ...sl, ent: i }), 0);
    const sumMon = (line: string, s: Scen, sl: Slice) => sl.months.reduce((t, m) => t + v(line, s, { months: [m] }), 0);
    const hasAct = (i: number) => v("ns", "AC", { months: [last], ent: i }) !== 0;
    const checks: Check[] = [
      { id: "ent-rev", label: `${REV} by entity sums to group (actuals YTD)`, ok: tol(sumEnt("ns", "AC", ytd), revA), detail: `${M(sumEnt("ns", "AC", ytd))} vs ${M(revA)}` },
      { id: "ent-eb", label: `${MARGIN_LABEL} by entity sums to group (actuals YTD)`, ok: tol(sumEnt("ebitda", "AC", ytd), ebA), detail: `${M(sumEnt("ebitda", "AC", ytd))} vs ${M(ebA)}` },
      { id: "ent-bu", label: `Budget ${MARGIN_LABEL} by entity sums to group (full year)`, ok: tol(sumEnt("ebitda", "BU", fy), ebBU), detail: M(ebBU) },
      { id: "mon-rev", label: `Monthly ${REV.toLowerCase()} adds up to YTD`, ok: tol(sumMon("ns", "AC", ytd), revA), detail: `${last} closed months` },
      { id: "mon-le", label: `Latest estimate = actuals ${MONTHS[0]}–${MONTHS[last - 1]} + forecast after`, ok: tol(v("ebitda", "AC", ytd) + v("ebitda", "FC", { months: months(last + 1, 12) }), ebLE), detail: `${M(ebA)} + ${M(ebLE - ebA)} = ${M(ebLE)}` },
      { id: "gp", label: `${MARGIN_LABEL} = gross profit + operating expenses`, ok: tol(v("gp", "AC", ytd) + v("opex", "AC", ytd), ebA), detail: M(ebA) },
      { id: "ns", label: `${REV} = gross sales + deductions`, ok: tol(v("gross", "AC", ytd) + v("ded", "AC", ytd), revA), detail: M(revA) },
      { id: "close", label: `Every entity has actuals for ${MONTHS[last - 1]} (close month)`, ok: cube.meta.entities.every((_, i) => hasAct(i)), detail: `${cube.meta.entities.filter((_, i) => hasAct(i)).length}/${cube.meta.entities.length} entities` },
      { id: "future", label: "No actuals posted after the close month", ok: last >= 12 || v("ns", "AC", { months: months(last + 1, 12) }) === 0, detail: `close = ${MONTHS[last - 1]} ${year}` },
      { id: "margin", label: `${MARGIN_LABEL} margin is plausible (0–60%)`, ok: revA > 0 && ebA / revA > 0 && ebA / revA < 0.6, detail: revA ? `${((ebA / revA) * 100).toFixed(1)}%` : "—" },
      { id: "budget", label: "Budget is loaded for all 12 months", ok: months(1, 12).every(m => v("ns", "BU", { months: [m] }) !== 0), detail: M(revBU) },
      { id: "py", label: "Prior-year actuals available for comparison", ok: v("ns", "PY", ytd) !== 0, detail: M(v("ns", "PY", ytd)) },
    ];

    return { last, ytd, fy, mth, revA, revB, revD, ebA, ebB, ebD, revLE, revBU, ebLE, ebBU, ebFC, pRev, pEb, statement, twist, leak, leak2, ents, worst, best, trend, ebMonthly, walk, checks, v };
  }, [cube, year]);

  const closeLabel = S ? `${MONTHS[S.last - 1]} ${year}` : "";
  const nav = [
    { group: "Board", items: [{ n: 0, id: "opening", label: "Opening" }, { n: 1, id: "month", label: "The month in one page" }, { n: 2, id: "profit", label: "Profitability" }, { n: 3, id: "fy", label: `Full year ${year}` }, { n: 4, id: "entities", label: "Entities" }] },
  ];
  const go = (id: string) => document.getElementById(`ed-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className={`ed ed-paper${dark ? " ed-dark" : ""}`}>
      <div className="ed-cockpit">
        <aside className="ed-nav">
          <p className="ed-brand">{COMPANY}</p>
          <p className="ed-brand-sub">CFO cockpit · {closeLabel} close</p>
          {S && <ChecksBadge checks={S.checks} onClick={() => { setShowProof(true); setTimeout(() => go("proof"), 50); }} />}
          {nav.map(g => (
            <div key={g.group}>
              <p className="ed-nav-group">{g.group}</p>
              {g.items.map(it => <button key={it.id} className="ed-nav-item" onClick={() => go(it.id)}><span>{it.n}</span>{it.label}</button>)}
            </div>
          ))}
          <p className="ed-nav-group">Tools</p>
          <Link href="/scenarios"><span>5</span>Scenario what-if</Link>
          <Link href="/reports/forecast-bridge"><span>6</span>Forecast bridge</Link>
          <p className="ed-nav-group">Proof</p>
          <button className="ed-nav-item" onClick={() => { setShowProof(true); setTimeout(() => go("proof"), 50); }}><span>7</span>Proof centre</button>
          <div style={{ marginTop: 18 }}><button className="ed-btn" onClick={() => setDark(d => !d)}>{dark ? "Switch to light" : "Switch to dark"}</button></div>
          <p className="ed-nav-foot">Built from the {COMPANY} planning cube in Snowflake: actuals to {closeLabel}, forecast for the open months, budget FY{year}. Every figure is computed live on this page.</p>
        </aside>

        <main className="ed-main">
          <div className="ed-topbar">
            <div>
              <p className="ed-title">{COMPANY} CFO cockpit</p>
              <p className="ed-sub">Month-end close, {closeLabel} · {CUR_SYM.trim()} · computed from the Snowflake planning cube</p>
            </div>
            <div className="ed-chips">
              <span className="ed-chip c-ac">Actuals to {S ? MONTHS[S.last - 1] : "…"}</span>
              {S && S.last < 12 && <span className="ed-chip c-fc">Forecast {MONTHS[S.last]}–{MONTHS[11]}</span>}
              <span className="ed-chip c-bu">Budget FY{year}</span>
            </div>
          </div>

          {error && <p className="ed-caption">{error}</p>}
          {!S && !error && <p className="ed-caption">Reading the planning cube from Snowflake…</p>}

          {S && (
            <>
              {/* 0 · Opening */}
              <section id="ed-opening">
                <InsightHeadline eyebrow={<>Opening · <b>{closeLabel} close</b></>} statement={S.statement} twist={S.twist} />
                <div className="ed-hero">
                  <div>
                    <StoryKpi label={`${REV} vs budget, ${MONTHS[0]}–${MONTHS[S.last - 1]}`} value={SM(S.revD)} tone={S.revD >= 0 ? "blue" : "red"}
                      meaning={`${fmtSignedPct(S.pRev)} on ${M(S.revB)} budgeted`} />
                    <StoryKpi label={`${MARGIN_LABEL} vs budget, ${MONTHS[0]}–${MONTHS[S.last - 1]}`} value={SM(S.ebD)} tone={S.ebD >= 0 ? "gold" : "red"}
                      meaning={S.revD > 0 && S.ebD > 0 ? `${fmtSignedPct(S.pEb)}: ${centsPerUnit(S.ebD, S.revD)} of each extra ${REV.toLowerCase()} ${sym === "€" ? "euro" : sym === "$" ? "dollar" : sym === "£" ? "pound" : "unit"}` : `${fmtSignedPct(S.pEb)} on ${M(S.ebB)} budgeted`} />
                    {COCKPIT.kpi3
                      ? <StoryKpi label={COCKPIT.kpi3.label} value={COCKPIT.kpi3.value} tone={COCKPIT.kpi3.tone || "ink"} meaning={COCKPIT.kpi3.meaning} />
                      : <StoryKpi label={`Full-year ${MARGIN_LABEL} landing`} value={M(S.ebLE)} tone="ink" meaning={`${SM(S.ebLE - S.ebBU)} vs budget ${M(S.ebBU)}; ${12 - S.last} months still open`} />}
                  </div>
                  <div>
                    <AnnotatedTrend data={S.trend} xKey="label" fmt={x => SM(x * 1e6)} height={310}
                      zoneFrom={S.last < 12 ? MONTHS[S.last - 1] : undefined} zoneLabel={`${MONTHS[S.last - 1]} latest estimate`}
                      series={[
                        { key: "rev", label: `${REV} vs budget, cumulative`, tone: "blue", splitAt: S.last - 1, area: true, endLabels: true },
                        { key: "eb", label: `${MARGIN_LABEL} vs budget, cumulative`, tone: "gold", splitAt: S.last - 1, endLabels: true },
                      ]} />
                    <SourceLine caption={`Cumulative variance to the FY${year} budget. ${MONTHS[0]}–${MONTHS[S.last - 1]} actuals; ${S.last < 12 ? `${MONTHS[S.last]}–${MONTHS[11]} from the latest estimate (dashed).` : ""}`} sources={SOURCES} />
                  </div>
                </div>
                <NarrativeStrip active={1} cards={[
                  { title: "Actuals", body: `${REV} ${fmtSignedPct(S.pRev)} vs budget to ${MONTHS[S.last - 1]}; ${MARGIN_LABEL} ${fmtSignedPct(S.pEb)}.` },
                  { title: "Where it leaks", body: S.leak ? `${LINE[S.leak.l].label} ${S.leak.a.toFixed(1)}% of ${REV.toLowerCase()} vs ${S.leak.b.toFixed(1)}% planned${S.leak2 && S.leak2.d > 0.1 ? `; ${LINE[S.leak2.l].label.toLowerCase()} ${S.leak2.a.toFixed(1)}% vs ${S.leak2.b.toFixed(1)}%` : ""}.` : "No cost ratio above plan." },
                  { title: "Full year", body: `Latest estimate ${M(S.revLE)} ${REV.toLowerCase()}, ${M(S.ebLE)} ${MARGIN_LABEL} (${SM(S.ebLE - S.ebBU)} on budget).` },
                  { title: "The asks", body: COCKPIT.asks || `Close the ${S.worst.name} gap (${SM(S.worst.ebD)} YTD)${S.leak && S.leak.d > 0 ? ` and bring ${LINE[S.leak.l].label.toLowerCase()} back to ${S.leak.b.toFixed(1)}% of ${REV.toLowerCase()}` : ""}.` },
                ]} />
                <div style={{ marginTop: 22 }}><button className="ed-btn primary" onClick={() => askAssistant(`Why does only ${M(S.ebD)} of the ${M(S.revD)} ${REV.toLowerCase()} variance reach ${MARGIN_LABEL}?`)}>Ask the CFO assistant</button></div>
              </section>

              {/* 1 · The month in one page */}
              <section id="ed-month" className="ed-section">
                <InsightHeadline size="sm" eyebrow="1 · The month in one page"
                  statement={`${MONTHS[S.last - 1]} ${MARGIN_LABEL}: ${M(S.v("ebitda", "AC", S.mth))} against ${M(S.v("ebitda", "BU", S.mth))} planned.`}
                  twist={`${S.best.name} carries the year; ${S.worst.name} holds it back.`} />
                <table className="ed-table" style={{ marginTop: 22 }}>
                  <thead><tr><th>{C.dimensions?.primary?.label || "Entity"}</th><th>{REV} {MONTHS[S.last - 1]}</th><th>vs budget</th><th>{MARGIN_LABEL} {MONTHS[S.last - 1]}</th><th>vs budget</th><th>{MARGIN_LABEL} YTD Δ</th><th></th></tr></thead>
                  <tbody>
                    {cube!.meta.entities.map((name, i) => {
                      const sl = { ...S.mth, ent: i };
                      const r = S.v("ns", "AC", sl), rb = S.v("ns", "BU", sl), e = S.v("ebitda", "AC", sl), eb = S.v("ebitda", "BU", sl);
                      const yd = S.v("ebitda", "AC", { ...S.ytd, ent: i }) - S.v("ebitda", "BU", { ...S.ytd, ent: i });
                      const maxAbs = Math.max(...S.ents.map(x => Math.abs(x.ebD)), 1);
                      return <tr key={name}><td>{name}</td><td>{M(r)}</td><td className={`tone-${deltaTone(r - rb)}`}>{SM(r - rb)}</td><td>{M(e)}</td><td className={`tone-${deltaTone(e - eb)}`}>{SM(e - eb)}</td><td className={`tone-${deltaTone(yd)}`}>{SM(yd)}</td>
                        <td style={{ width: 120 }}><span className="ed-bar" style={{ width: `${(Math.abs(yd) / maxAbs) * 100}%`, background: yd >= 0 ? "var(--ed-green)" : "var(--ed-red)" }} /></td></tr>;
                    })}
                    <tr className="total"><td>Group</td><td>{M(S.v("ns", "AC", S.mth))}</td><td>{SM(S.v("ns", "AC", S.mth) - S.v("ns", "BU", S.mth))}</td><td>{M(S.v("ebitda", "AC", S.mth))}</td><td>{SM(S.v("ebitda", "AC", S.mth) - S.v("ebitda", "BU", S.mth))}</td><td>{SM(S.ebD)}</td><td /></tr>
                  </tbody>
                </table>
                <SourceLine caption={`${MONTHS[S.last - 1]} ${year} actuals vs budget; YTD Δ = ${MONTHS[0]}–${MONTHS[S.last - 1]}.`} sources={SOURCES} />
              </section>

              {/* 2 · Profitability */}
              <section id="ed-profit" className="ed-section">
                <InsightHeadline size="sm" eyebrow="2 · Profitability"
                  statement={S.leak && S.leak.d > 0 ? `${LINE[S.leak.l].label} absorbs the upside.` : `Costs stay inside plan.`}
                  twist={S.leak ? `${S.leak.a.toFixed(1)}% of ${REV.toLowerCase()} against ${S.leak.b.toFixed(1)}% budgeted, ${MONTHS[0]}–${MONTHS[S.last - 1]}.` : undefined} />
                <div className="ed-two" style={{ marginTop: 22 }}>
                  <table className="ed-table">
                    <thead><tr><th>Line, YTD</th><th>Actual</th><th>Budget</th><th>Δ</th></tr></thead>
                    <tbody>
                      {S.walk.map(w => <tr key={w.l}><td>{w.label}</td><td>{M(w.a)}</td><td>{M(w.b)}</td><td className={`tone-${deltaTone(w.d)}`}>{SM(w.d)}</td></tr>)}
                      <tr className="total"><td>{MARGIN_LABEL}</td><td>{M(S.ebA)}</td><td>{M(S.ebB)}</td><td className={`tone-${deltaTone(S.ebD)}`}>{SM(S.ebD)}</td></tr>
                    </tbody>
                  </table>
                  <table className="ed-table">
                    <thead><tr><th>Cost as % of {REV.toLowerCase()}</th><th>Actual</th><th>Budget</th><th>Drift</th></tr></thead>
                    <tbody>
                      {COST_LINES.filter(l => LINE[l]).map(l => {
                        const r = S.v("ns", "AC", S.ytd), rb = S.v("ns", "BU", S.ytd);
                        const a = r ? (-S.v(l, "AC", S.ytd) / r) * 100 : 0, b = rb ? (-S.v(l, "BU", S.ytd) / rb) * 100 : 0;
                        if (!a && !b) return null;
                        return <tr key={l}><td>{LINE[l].label}</td><td>{a.toFixed(1)}%</td><td>{b.toFixed(1)}%</td><td className={`tone-${a - b > 0 ? "red" : "green"}`}>{a - b > 0 ? "+" : "−"}{Math.abs(a - b).toFixed(1)}pp</td></tr>;
                      })}
                    </tbody>
                  </table>
                </div>
                <SourceLine caption="Signs follow P&L contribution: costs negative; a positive Δ is favourable." sources={SOURCES} />
              </section>

              {/* 3 · Full year */}
              <section id="ed-fy" className="ed-section">
                <InsightHeadline size="sm" eyebrow={`3 · Full year ${year}`}
                  statement={`${MARGIN_LABEL} lands at ${M(S.ebLE)}.`}
                  twist={`${SM(S.ebLE - S.ebBU)} against the ${M(S.ebBU)} budget, with ${12 - S.last} months to deliver ${M(S.ebLE - S.ebA)}.`} />
                <div style={{ marginTop: 22 }}>
                  <AnnotatedTrend data={S.ebMonthly} xKey="label" fmt={x => M(x * 1e6)} height={280} zeroLine={false}
                    zoneFrom={S.last < 12 ? MONTHS[S.last - 1] : undefined} zoneLabel="latest estimate"
                    series={[
                      { key: "le", label: `${MARGIN_LABEL}, actual → latest estimate`, tone: "gold", splitAt: S.last - 1, endLabels: true },
                      { key: "bu", label: "Budget", tone: "ink", dashed: true },
                      { key: "py", label: `Prior year`, tone: "blue", dashed: true },
                    ]} />
                  <SourceLine caption={`Monthly ${MARGIN_LABEL}, ${CUR_SYM.trim()} M.`} sources={SOURCES} />
                </div>
              </section>

              {/* 4 · Entities */}
              <section id="ed-entities" className="ed-section">
                <InsightHeadline size="sm" eyebrow="4 · Entities" statement={`${S.worst.name} is the largest gap: ${SM(S.worst.ebD)} YTD.`} twist={`${S.best.name} leads at ${SM(S.best.ebD)}.`} />
                <table className="ed-table" style={{ marginTop: 22 }}>
                  <thead><tr><th>{C.dimensions?.primary?.label || "Entity"}</th><th>{REV} YTD</th><th>Δ budget</th><th>{MARGIN_LABEL} YTD</th><th>Δ budget</th><th>FY landing</th><th>Δ budget</th></tr></thead>
                  <tbody>{[...S.ents].reverse().map(e => <tr key={e.name}><td>{e.name}</td><td>{M(e.rev)}</td><td className={`tone-${deltaTone(e.revD)}`}>{SM(e.revD)}</td><td>{M(e.eb)}</td><td className={`tone-${deltaTone(e.ebD)}`}>{SM(e.ebD)}</td><td>{M(e.le)}</td><td className={`tone-${deltaTone(e.leD)}`}>{SM(e.leD)}</td></tr>)}</tbody>
                </table>
                <SourceLine sources={SOURCES} />
              </section>

              {/* 7 · Proof centre */}
              {showProof && (
                <section id="ed-proof" className="ed-section ed-proof">
                  <InsightHeadline size="sm" eyebrow="7 · Proof centre" statement={`${S.checks.filter(c => c.ok).length} of ${S.checks.length} checks pass.`} twist="Each one is recomputed in this browser from the Snowflake cube." />
                  <ul style={{ marginTop: 18 }}>
                    {S.checks.map(c => <li key={c.id}><span className={c.ok ? "ok" : "ko"}>{c.ok ? "✓" : "✗"}</span><span style={{ flex: 1 }}>{c.label}</span><span style={{ color: "var(--ed-muted)" }}>{c.detail}</span></li>)}
                  </ul>
                  <SourceLine caption="Data path: /api/reports/cube → one read of V_PLAN_COMPOSED (actuals, budget, forecast, prior year) signed by DIM_ACCOUNT, cached 60 s." sources={SOURCES} />
                </section>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
