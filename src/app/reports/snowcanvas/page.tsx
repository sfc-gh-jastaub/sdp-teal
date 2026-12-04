"use client";
// SnowCanvas — describe a board deck in natural language; Cortex writes the storyline and a
// dual-voice narration, every chart and number is rendered live from the Snowflake report cube.
// Plays as a PechaKucha deck in the JK QBR light theme with a "talk to your data" board Q&A pane.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useProReport, LINE, MONTHS, Slice, Scen, aiTable, fmtBig, fmtSignedBig, pct, fmtPct, CUR, REV_LABEL, REV_LC } from "@/components/reports/pro/cube";
import { Waterfall, Trend, HBars, Columns, StatementTable, TRow, WStep } from "@/components/reports/pro/charts";
import { Markdown } from "@/components/calc-studio/shared";
import { CONFIG } from "@/lib/industry-config-data";
import { useRouter, useSearchParams } from "next/navigation";
import { openCanvasTab, closeCanvasTab, canvasHref } from "@/lib/canvas-tabs";
import { SC_VOICES, SC_DEFAULT_VOICES } from "@/lib/snowcanvas-voices";
import { CanvasLibrary } from "@/components/snowcanvas/canvas-library";
import { EChart } from "@/components/charts/echart";
import { apiFetch, IS_PAGES } from "@/lib/api-fetch";

type Chunk = { v: 0 | 1; t: string };
type Visual = { type: string; line?: string; lines?: string[]; dim?: "entity" | "category"; text?: string; asks?: string[] };
type DSlide = { section: string; title: string; takeaways?: string[]; commentary?: string; visual: Visual; ticker?: string[]; script?: Chunk[] };
type Spec = { title: string; subtitle?: string; audience?: string; view?: "YTD" | "FY" | "MTD"; cmp?: "BU" | "PY" | "FC"; slides: DSlide[] };
type Deck = { id: string; title: string; prompt?: string; spec: Spec; audio?: string[][]; createdAt?: string };
type LibItem = { id: string; title: string; prompt: string; slides: number; subtitle?: string; createdAt: string; premiumVoice: boolean };

const CO = CONFIG.company?.full ?? "the company";
const SUGGESTED = [
  { t: "Q3 board pack", p: `Q3 board pack for the ${CO} supervisory board: YTD performance vs budget, EBIT bridge, entity hot spots, full-year landing and three decisions we need.` },
  { t: "Full-year landing", p: "Full-year latest estimate vs budget: will we land the EBIT target, which drivers close the gap, and what the board must approve." },
  { t: "Growth vs prior year", p: `Story of ${REV_LC} growth vs prior year by category and entity, margin quality and where to double down.` },
  { t: "Cost & people", p: "Cost discipline deck: opex and people cost vs budget, productivity, where we overspend and the savings levers." },
  { t: "Margin deep dive", p: "Gross margin deep dive: cost of sales drivers, category mix, entity margin ranking and pricing actions." },
  { t: "PechaKucha CEO brief", p: "Twenty-slide PechaKucha for the CEO town hall: the year so far in numbers, wins, risks and the road to year end." },
];
const BG = ["bg-aurora", "bg-dark", "bg-horizon", "bg-flow", "bg-sovereign", "bg-network", "bg-warm"];
const KPI_DEF = ["ns", "gm", "ebit", "ni"];
const cost = (l: string) => !!LINE[l]?.cost || l === "people";

// ── Live numbers for a deck's view/comparison ─────────────────────────────────
function useDeckData(spec: Spec | null) {
  const R = useProReport();
  const cube = R.cube;
  return useMemo(() => {
    if (!cube) return null;
    const last = cube.last;
    const view = spec?.view || "YTD", cmp: Scen = spec?.cmp || "BU";
    const months = view === "FY" ? Array.from({ length: 12 }, (_, i) => i + 1) : view === "MTD" ? [last] : Array.from({ length: last }, (_, i) => i + 1);
    const sl: Slice = { ent: null, cat: null, months };
    const cur: Scen = months.every(m => m <= last) ? "AC" : "LE";
    const v = (l: string, s: Scen, x: Slice = sl) => l === "people" ? -cube.people(s, x) : cube.val(l, s, x);
    const show = (l: string, x: number) => LINE[l]?.ratio ? `${x.toFixed(1)}%` : fmtBig(cost(l) ? -x : x);
    const delta = (l: string, a: number, b: number) => LINE[l]?.ratio ? `${a - b >= 0 ? "+" : "−"}${Math.abs(a - b).toFixed(1)}pp` : fmtPct((cost(l) ? -1 : 1) * pct(a, b) * (cost(l) ? -1 : 1));
    const fav = (l: string, a: number, b: number) => a - b; // signed values: higher = better
    const year = cube.meta.year;
    const period = view === "FY" ? `FY${year} LE` : view === "MTD" ? `${MONTHS[last - 1]} ${year}` : `YTD ${MONTHS[last - 1]} ${year}`;
    const label = (l: string) => LINE[l]?.label ?? (l === "people" ? "People cost" : l);
    // Context pack for the AI (only these figures may be used)
    const keyL = ["ns", "gp", "gm", "opex", "ebitda", "ebit", "ebitm", "ni", "people"];
    const fy: Slice = { ...sl, months: Array.from({ length: 12 }, (_, i) => i + 1) };
    const ytd: Slice = { ...sl, months: Array.from({ length: last }, (_, i) => i + 1) };
    const num = (l: string, x: number) => LINE[l]?.ratio ? `${x.toFixed(1)}%` : fmtBig(x);
    const ctx = [
      `Company ${CO}, FY${year}, actuals closed through ${MONTHS[last - 1]}. Amounts ${CUR}, costs negative.`,
      `GROUP P&L:\n` + aiTable(["Line", "AC YTD", "BU YTD", "PY YTD", "LE FY", "BU FY"], keyL.map(l => [label(l), num(l, v(l, "AC", ytd)), num(l, v(l, "BU", ytd)), num(l, v(l, "PY", ytd)), num(l, v(l, "LE", fy)), num(l, v(l, "BU", fy))])),
      ...(["entity", "category"] as const).map(d => `BY ${d.toUpperCase()} (YTD AC vs BU, PY):\n` + aiTable([d, `${REV_LABEL} AC`, "NS BU", "NS PY", "EBIT AC", "EBIT BU", "GM% AC"],
        cube.members(d).map(m => { const x = cube.sliceFor(d, m.idx, ytd); return [m.label, num("ns", v("ns", "AC", x)), num("ns", v("ns", "BU", x)), num("ns", v("ns", "PY", x)), num("ebit", v("ebit", "AC", x)), num("ebit", v("ebit", "BU", x)), num("gm", v("gm", "AC", x))]; }))),
      `MONTHLY ${REV_LC} / EBIT (LE = AC to ${MONTHS[last - 1]}, then FC):\n` + aiTable(["Month", "NS LE", "NS BU", "EBIT LE", "EBIT BU"], MONTHS.map((mm, i) => { const x = { ...sl, months: [i + 1] }; return [mm, num("ns", v("ns", "LE", x)), num("ns", v("ns", "BU", x)), num("ebit", v("ebit", "LE", x)), num("ebit", v("ebit", "BU", x))]; })),
    ].join("\n\n");
    return { cube, last, view, cmp, cur, sl, v, show, delta, fav, period, label, ctx, year };
  }, [cube, spec?.view, spec?.cmp]);
}
type DD = NonNullable<ReturnType<typeof useDeckData>>;

// ── Live visual renderer ───────────────────────────────────────────────────────
function LiveVisual({ vis, d }: { vis: Visual; d: DD }) {
  const { v, cur, cmp, sl, cube, label } = d;
  const line = vis.line && (LINE[vis.line] || vis.line === "people") ? vis.line : "ns";
  const sgn = (l: string) => (cost(l) ? -1 : 1);
  if (vis.type === "kpis") {
    const ls = (vis.lines?.filter(l => LINE[l] || l === "people") || KPI_DEF).slice(0, 4);
    return <div className="sc-kpis">{ls.map(l => {
      const a = v(l, cur), b = v(l, cmp), good = a - b >= 0;
      return <div key={l} className="sc-kpi"><div className="sc-kpi-l">{label(l)}</div><div className="sc-kpi-v">{d.show(l, a)}</div>
        <div className={good ? "sc-pos" : "sc-neg"}>{LINE[l]?.ratio ? `${a - b >= 0 ? "+" : "−"}${Math.abs(a - b).toFixed(1)}pp` : fmtSignedBig(sgn(l) * (a - b))} vs {cmp}</div></div>;
    })}</div>;
  }
  let body: React.ReactNode = null;
  if (vis.type === "bridge") {
    const drv = ["ns", "mat", "lab", "oh", "sm", "rd", "ga", "da"];
    const steps: WStep[] = [{ key: "b", label: `EBIT ${cmp}`, value: v("ebit", cmp), total: true, kind: cmp as any },
      ...drv.map(l => ({ key: l, label: label(l), value: v(l, cur) - v(l, cmp) })).filter(s => Math.abs(s.value) > 1),
      { key: "a", label: `EBIT ${cur}`, value: v("ebit", cur), total: true, kind: cur === "AC" ? "AC" : "FC" }];
    body = <Waterfall steps={steps} height={300} fmt={fmtBig} fmtDelta={fmtSignedBig} />;
  } else if (vis.type === "trend") {
    const ms = Array.from({ length: 12 }, (_, i) => ({ ...sl, months: [i + 1] }));
    const s = (sc: Scen, f?: (i: number) => boolean) => ms.map((x, i) => (f && !f(i) ? null : sgn(line) * v(line, sc, x)));
    body = <Trend height={290} labels={MONTHS} splitAt={d.last} fmt={x => d.show(line, sgn(line) * x)}
      series={[{ name: "PY", kind: "PY", values: s("PY") }, { name: "BU", kind: "BU", values: s("BU") },
        { name: "FC", kind: "FC", values: s("FC", i => i + 1 >= d.last) }, { name: "AC", kind: "AC", values: s("AC", i => i + 1 <= d.last) }]} />;
  } else if (vis.type === "dim" || vis.type === "columns") {
    const dim = vis.dim === "category" ? "category" : "entity";
    const rows = cube.members(dim).map(m => { const x = cube.sliceFor(dim, m.idx, sl); return { key: String(m.idx), label: m.label, a: v(line, cur, x), b: v(line, cmp, x) }; });
    body = vis.type === "dim"
      ? <HBars rows={rows.map(r => ({ key: r.key, label: r.label, value: r.a - r.b, right: fmtSignedBig(r.a - r.b) })).sort((x, y) => y.value - x.value)} fmt={fmtSignedBig} labelW={150} />
      : <Columns height={290} cmpKind={cmp as any} fmt={x => d.show(line, sgn(line) * x)} fmtDelta={fmtSignedBig}
          items={rows.map(r => ({ key: r.key, label: r.label, cur: sgn(line) * r.a, cmp: sgn(line) * r.b, kind: cur === "AC" ? "AC" : "FC", fav: r.a - r.b }))} />;
  } else if (vis.type === "sankey") {
    const rev = Math.abs(v("ns", cur)), cogs = Math.abs(v("cogs", cur)), opex = Math.abs(v("opex", cur)), da = Math.abs(v("da", cur)), ebit = v("ebit", cur);
    body = <EChart height={300} option={{
      tooltip: { trigger: "item" },
      series: [{ type: "sankey", left: 8, right: 210, top: 8, bottom: 8, nodeGap: 16, nodeWidth: 14, draggable: false, emphasis: { focus: "adjacency" },
        label: { fontSize: 12, color: "#24323D", width: 200, overflow: "break", formatter: (q: any) => `${q.name}  ${fmtBig(q.value)}` }, lineStyle: { color: "gradient", opacity: 0.35, curveness: 0.5 },
        data: [{ name: REV_LABEL, itemStyle: { color: "#11567F" } }, { name: label("cogs"), itemStyle: { color: "#B42318" } }, { name: label("gp"), itemStyle: { color: "#29B5E8" }, label: { position: "top" } },
          { name: label("opex"), itemStyle: { color: "#F59E0B" } }, { name: label("da"), itemStyle: { color: "#8A999E" } }, { name: "EBIT", itemStyle: { color: "#0F7B5F" } }],
        links: [{ source: REV_LABEL, target: label("cogs"), value: cogs }, { source: REV_LABEL, target: label("gp"), value: rev - cogs },
          { source: label("gp"), target: label("opex"), value: opex }, { source: label("gp"), target: label("da"), value: da }, { source: label("gp"), target: "EBIT", value: Math.max(0, ebit) }] }],
    } as any} />;
  } else if (vis.type === "statement") {
    const ls = ["ns", "cogs", "gp", "gm", "opex", "ebitda", "ebit", "ebitm", "ni"];
    const rows: TRow[] = ls.map(l => {
      const a = v(l, cur), b = v(l, cmp), r = !!LINE[l]?.ratio;
      return { key: l, label: label(l), level: LINE[l].level, cells: [{ t: "num", text: d.show(l, a) }, { t: "num", text: d.show(l, b), tone: "muted" },
        { t: "num", text: r ? `${a - b >= 0 ? "+" : "−"}${Math.abs(a - b).toFixed(1)}pp` : fmtSignedBig(a - b), tone: a - b >= 0 ? "pos" : "neg" }] };
    });
    body = <StatementTable cols={[{ label: cur, w: 110, align: "right" }, { label: cmp, w: 110, align: "right" }, { label: "Δ", w: 100, align: "right" }]} rows={rows} labelW={200} />;
  }
  return body ? <div className="sc-chart">{body}</div> : null;
}

// Variance commentary box: drafted by Cortex with the deck, editable, saved to SNOWCANVAS_DECKS.SPEC
function Commentary({ deckId, slide, initial }: { deckId: string; slide: number; initial: string }) {
  const [t, setT] = useState(initial), [st, setSt] = useState("");
  useEffect(() => { setT(initial); setSt(""); }, [deckId, slide, initial]);
  const save = async () => {
    if (t === initial || IS_PAGES) return;
    setSt("Saving…");
    await apiFetch("/api/snowcanvas", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: deckId, slide, commentary: t }) });
    setSt("Saved to Snowflake");
  };
  return (
    <div className="sc-comm" onKeyDown={e => e.stopPropagation()}>
      <div className="sc-comm-h"><b>Variance commentary</b><span>{st}</span></div>
      <textarea value={t} readOnly={IS_PAGES} placeholder="Add your commentary on the variance…" onChange={e => setT(e.target.value)} onBlur={save} rows={3} />
    </div>
  );
}

// ── Player ──────────────────────────────────────────────────────────────────
function Player({ deck, onClose }: { deck: Deck; onClose: () => void }) {
  const d = useDeckData(deck.spec);
  const S = deck.spec.slides, N = S.length;
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(false);
  const [narr, setNarr] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [board, setBoard] = useState(false);
  const [chunk, setChunk] = useState(-1);
  const gen = useRef(0); const audio = useRef<HTMLAudioElement | null>(null); const timer = useRef<any>(null);
  // ElevenLabs narration (host / co-host voices chosen in the control bar, remembered per browser)
  const [vo, setVo] = useState<[string, string]>(SC_DEFAULT_VOICES);
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem("sc-voices") || "null"); if (Array.isArray(v) && v.every(x => SC_VOICES.some(y => y.id === x))) setVo([v[0], v[1]]); } catch {} }, []);
  const setVoice = (k: 0 | 1, id: string) => { const n: [string, string] = k === 0 ? [id, vo[1]] : [vo[0], id]; setVo(n); localStorage.setItem("sc-voices", JSON.stringify(n)); };
  const voiceName = (k: 0 | 1) => (SC_VOICES.find(v => v.id === vo[k])?.label || "").replace(/ —.*| \(.*/, "");
  const ttsCache = useRef(new Map<string, Promise<string | null>>());
  const tts = useCallback((text: string, voiceId: string) => {
    const key = `${voiceId}|${text}`;
    let p = ttsCache.current.get(key);
    if (!p) {
      p = fetch("/api/snowcanvas/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, voiceId }) })
        .then(r => r.json()).then(j => j?.data?.audio ?? null).catch(() => null);
      ttsCache.current.set(key, p);
      p.then(a => { if (!a) ttsCache.current.delete(key); });
    }
    return p;
  }, []);
  const [loadingVoice, setLoadingVoice] = useState(false);
  const stop = useCallback(() => { gen.current++; clearTimeout(timer.current); audio.current?.pause(); audio.current = null; setChunk(-1); setLoadingVoice(false); }, []);
  const go = useCallback((n: number) => { stop(); setI(Math.max(0, Math.min(N - 1, n))); }, [N, stop]);

  // Narration: ElevenLabs voices via Snowflake (cached per voice × line); next line is prefetched
  useEffect(() => {
    if (!narr && !auto) return;
    const g = ++gen.current;
    const next = () => { if (g !== gen.current) return; if (i < N - 1) timer.current = setTimeout(() => g === gen.current && setI(x => x + 1), 800); else { setNarr(false); setAuto(false); } };
    if (!narr) { timer.current = setTimeout(next, 20000 / speed); return () => clearTimeout(timer.current); }
    const script = S[i].script || [];
    const lines = script.map(c => ({ t: c.t, v: vo[c.v === 1 ? 1 : 0] }));
    const nextFirst = S[i + 1]?.script?.[0];
    let k = 0;
    const play = async () => {
      if (g !== gen.current) return;
      if (k >= lines.length) { setChunk(-1); return next(); }
      setChunk(k);
      if (lines[k + 1]) tts(lines[k + 1].t, lines[k + 1].v);
      else if (nextFirst) tts(nextFirst.t, vo[nextFirst.v === 1 ? 1 : 0]);
      setLoadingVoice(true);
      const src = await tts(lines[k].t, lines[k].v);
      if (g !== gen.current) return;
      setLoadingVoice(false);
      if (!src) { k++; timer.current = setTimeout(play, 300); return; }
      const a = new Audio(src); a.playbackRate = speed; audio.current = a;
      a.onended = a.onerror = () => { k++; timer.current = setTimeout(play, 200); };
      a.play().catch(() => setNarr(false));
    };
    play();
    return () => { gen.current++; clearTimeout(timer.current); audio.current?.pause(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, narr, auto, speed, vo[0], vo[1]]);

  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") { e.preventDefault(); go(i + 1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") go(i - 1);
      else if (/^[aA]$/.test(e.key)) setAuto(x => !x);
      else if (/^[nN]$/.test(e.key)) setNarr(x => !x);
      else if (/^[hH]$/.test(e.key)) go(0);
      else if (/^[bB]$/.test(e.key)) setBoard(x => !x);
      else if (/^[sS]$/.test(e.key)) cycle();
      else if (/^[fF]$/.test(e.key)) full();
      else if (e.key === "Escape" && !document.fullscreenElement) { stop(); onClose(); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  });
  const cycle = () => setSpeed(s => [1, 1.25, 1.5, 0.75][([1, 1.25, 1.5, 0.75].indexOf(s) + 1) % 4]);
  const full = () => document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen();

  const s = S[i];
  const vis = s.visual || { type: "kpis" };
  const ticker = (s.ticker?.length ? s.ticker : [deck.spec.subtitle || ""]).filter(Boolean);
  const subtitle = d ? `${d.period} · vs ${d.cmp} · live from Snowflake` : "Loading live data…";
  return (
    <div ref={root} className="sc-player">
      <div className="sc-progress" style={{ width: `${((i + 1) / N) * 100}%` }} />
      <div className={`sc-stage ${board ? "with-board" : ""}`}>
        <div key={i} className="sc-slide">
          <div className={`sc-bg ${vis.type === "title" ? "bg-title" : vis.type === "cta" ? "bg-final" : BG[i % BG.length]}`} />
          <div className="sc-overlay" />
          {(vis.type === "title" || vis.type === "cta") && <div className="sc-particles">{Array.from({ length: 24 }, (_, k) => <i key={k} style={{ left: `${(k * 37) % 100}%`, animationDelay: `${(k % 8) * 0.7}s`, animationDuration: `${7 + (k % 5)}s` }} />)}</div>}
          {vis.type === "title" ? (
            <div className="sc-center">
              <div className="sc-eyebrow"><img src="/customer-logo.svg" alt={CO} /><span /><img src="/snowflake-logo.svg" alt="Snowflake" /></div>
              <h1 className="sc-h1">{s.title || deck.spec.title}</h1>
              <p className="sc-sub">{deck.spec.subtitle}</p>
              <div className="sc-pill">{deck.spec.audience ? `${deck.spec.audience} · ` : ""}{subtitle}</div>
            </div>
          ) : vis.type === "cta" ? (
            <div className="sc-center">
              <h3 className="sc-label">{s.section || "Call to action"}</h3>
              <h2 className="sc-h2">{s.title}</h2><div className="sc-divider" style={{ margin: "1rem auto" }} />
              <div className="sc-asks">{(vis.asks?.length ? vis.asks : s.takeaways || []).slice(0, 3).map((a, k) => <div key={k} className="sc-ask"><b>{k + 1}</b><span>{a}</span></div>)}</div>
            </div>
          ) : vis.type === "quote" ? (
            <div className="sc-center">
              <h3 className="sc-label">{s.section}</h3>
              <blockquote className="sc-quote">{vis.text || s.title}</blockquote>
              <div className="sc-tk-row">{(s.takeaways || []).slice(0, 3).map((t, k) => <div key={k} className="sc-tk"><i />{t}</div>)}</div>
            </div>
          ) : (
            <div className="sc-split">
              <div className="sc-left">
                <h3 className="sc-label">{s.section}</h3>
                <h2 className="sc-h2">{s.title}</h2><div className="sc-divider" />
                {(s.takeaways || []).slice(0, 3).map((t, k) => <div key={k} className="sc-tk"><i />{t}</div>)}
                <Commentary deckId={deck.id} slide={i} initial={s.commentary || ""} />
              </div>
              <div className="sc-right">
                <div className="sc-card-h">{vis.line ? (d?.label(vis.line) ?? "") : vis.type === "bridge" ? "EBIT bridge" : vis.type === "sankey" ? "Revenue to EBIT flow" : vis.type === "statement" ? "P&L summary" : "Key figures"}{vis.dim ? ` by ${vis.dim}` : ""} · {subtitle}</div>
                {d ? <LiveVisual vis={vis} d={d} /> : <div className="sc-chart">Loading…</div>}
              </div>
            </div>
          )}
          {chunk >= 0 && s.script?.[chunk] && <div className={`sc-caption v${s.script[chunk].v}`}><b>{voiceName(s.script[chunk].v === 1 ? 1 : 0)}</b> {s.script[chunk].t}</div>}
          {vis.type !== "title" && ticker.length > 0 && <div className="sc-ticker"><div className="sc-track" style={{ animationDuration: `${18 + ticker.length * 4}s` }}>
            {[...ticker, ...ticker].map((t, k) => <span key={k}><em>◆</em>{t}</span>)}</div></div>}
          <div className="sc-num">{String(i + 1).padStart(2, "0")} / {N}</div>
          <div className="sc-logo"><img src="/snowflake-logo.svg" alt="Snowflake" /><span>{deck.spec.title}</span></div>
        </div>
        {board && d && <BoardPane deck={deck} slide={s} d={d} onClose={() => setBoard(false)} />}
      </div>
      {(auto || narr) && <div className="sc-timer" key={`${i}-${narr}`} style={{ animationDuration: narr ? "0s" : `${20 / speed}s` }} />}
      <div className="sc-controls">
                <button onClick={() => { stop(); onClose(); }} title="Close canvas and return to SnowCanvas (Esc)">✕ Close canvas</button>
        <button onClick={() => go(0)} title="Home (H)">⌂ Home</button>
        <button onClick={() => go(i - 1)} title="Previous (←)">← Prev</button>
        <span className="sc-count">{i + 1} / {N}</span>
        <button onClick={cycle} title="Speed (S)">{speed}x</button>
        <button className={auto ? "on" : ""} onClick={() => setAuto(x => !x)} title="Auto-advance 20s (A)">Auto ▶</button>
        <button onClick={() => go(i + 1)} title="Next (→ / Space)">Next →</button>
        <button onClick={full} title="Fullscreen (F)">⛶ Full</button>
        <details className="sc-vmenu"><summary title="Narration voices">⚙ Voices</summary><div>
        <label className="sc-voice" title="Host voice (ElevenLabs)">Host
          <select value={vo[0]} onChange={e => { stop(); setVoice(0, e.target.value); }}>{SC_VOICES.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}</select></label>
        <label className="sc-voice" title="Co-host voice (ElevenLabs)">Co-host
          <select value={vo[1]} onChange={e => { stop(); setVoice(1, e.target.value); }}>{SC_VOICES.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}</select></label>
                </div></details>
        <button className={`sc-narr ${narr ? "on" : ""}`} onClick={() => { stop(); setNarr(x => !x); }} title="Narrate with ElevenLabs (N)">{narr ? (loadingVoice ? "◌ Preparing voice…" : `⏸ Narrating ${chunk >= 0 ? `${chunk + 1}/${s.script?.length || 0}` : ""}`) : "▶ Narrate (N)"}</button>
        <button className={`sc-board ${board ? "on" : ""}`} onClick={() => setBoard(x => !x)} title="Board Q&A (B)">◉ Ask the data (B)</button>
      </div>
    </div>
  );
}

// ── Talk-to-your-data board pane ──────────────────────────────────────────────
function BoardPane({ deck, slide, d, onClose }: { deck: Deck; slide: DSlide; d: DD; onClose: () => void }) {
  const [msgs, setMsgs] = useState<{ role: "user" | "assistant"; content: string; f?: string[] }[]>([]);
  const [q, setQ] = useState(""); const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy]);
  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    const next = [...msgs, { role: "user" as const, content: question }]; setMsgs(next); setQ(""); setBusy(true);
    try {
      const r = await fetch("/api/reports/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        mode: "ask", report: `SnowCanvas board deck: ${deck.spec.title}`, context: d.ctx,
        focus: `Slide on screen: "${slide.title}" — ${(slide.takeaways || []).join("; ")}`, question,
        history: msgs.map(m => ({ role: m.role, content: m.content })) }) });
      const j = await r.json();
      setMsgs([...next, { role: "assistant", content: j?.data?.answer || j?.message || "No answer", f: j?.data?.followUps }]);
    } catch { setMsgs([...next, { role: "assistant", content: "The data service did not respond — try again." }]); }
    setBusy(false);
  };
  const starters = [`Why is this the case: ${slide.title}?`, "Which entity contributes most to the variance?", "What happens to full-year EBIT if Q4 matches Q3?"];
  return (
    <aside className="sc-pane">
      <div className="sc-pane-h"><div><b>Ask the data</b><span>Live Snowflake · Cortex · board Q&A</span></div><button onClick={onClose}>✕</button></div>
      <div className="sc-pane-b">
        {!msgs.length && <div className="sc-pane-empty">Board members can ask anything about the numbers on screen. Answers use only live Snowflake data.
          {starters.map(s => <button key={s} onClick={() => ask(s)}>{s}</button>)}</div>}
        {msgs.map((m, k) => <div key={k} className={`sc-msg ${m.role}`}>{m.role === "assistant" ? <Markdown text={m.content} /> : m.content}
          {m.f?.length ? <div className="sc-fu">{m.f.map(f => <button key={f} onClick={() => ask(f)}>{f}</button>)}</div> : null}</div>)}
        {busy && <div className="sc-msg assistant sc-typing">Querying Snowflake<i>.</i><i>.</i><i>.</i></div>}
        <div ref={end} />
      </div>
      <form className="sc-pane-f" onSubmit={e => { e.preventDefault(); ask(q); }}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Ask a question from the board…" /><button disabled={busy || !q.trim()}>Ask</button>
      </form>
    </aside>
  );
}

// ── Studio (chat grid + suggestions + library) ───────────────────────────────
export default function SnowCanvasPage() {
  return <Suspense fallback={null}><SnowCanvasStudio /></Suspense>;
}

function SnowCanvasStudio() {
  const d = useDeckData(null);
  const [lib, setLib] = useState<LibItem[] | null>(null);
  const [prompt, setPrompt] = useState("");
  const [n, setN] = useState(5);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [deck, setDeck] = useState<Deck | null>(null);
  const router = useRouter();
  const deckId = useSearchParams().get("deck");
  const load = useCallback(() => fetch("/api/snowcanvas").then(r => r.json()).then(j => setLib(j.data || [])).catch(() => setLib([])), []);
  useEffect(() => { load(); const p = new URLSearchParams(window.location.search).get("prompt"); if (p) setPrompt(p); }, [load]);
  // Each open canvas lives in its own sidebar tab (?deck=<id>); closing the tab returns to the studio
  useEffect(() => {
    if (!deckId) { setDeck(null); return; }
    if (deck?.id === deckId) return;
    let live = true;
    setBusy("Opening deck…");
    fetch(`/api/snowcanvas?id=${encodeURIComponent(deckId)}`).then(r => r.json()).then(j => {
      if (!live) return;
      if (j.data) { setDeck(j.data); openCanvasTab({ id: deckId, title: j.data.title || j.data.spec?.title || "Canvas" }); }
      else { setErr(j.message || "Deck not found"); closeCanvasTab(deckId); router.replace("/reports/snowcanvas"); }
    }).finally(() => live && setBusy(null));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckId]);
  const open = (id: string, title?: string) => { if (title) openCanvasTab({ id, title }); router.push(canvasHref(id)); };
  const closeDeck = () => { if (deckId) closeCanvasTab(deckId); setDeck(null); router.push("/reports/snowcanvas"); };
  const generate = async (p = prompt, slides = n) => {
    if (!p.trim() || !d) return;
    setErr(null);
    const stages = ["Reading the live report cube…", "Cortex is drafting the storyline…", "Writing action titles and takeaways…", "Scripting the dual-voice narration…", "Composing live visuals…"];
    let k = 0; setBusy(stages[0]); const t = setInterval(() => setBusy(stages[Math.min(++k, stages.length - 1)]), 5000);
    try {
      const j = await fetch("/api/snowcanvas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: p, slides, context: d.ctx }) }).then(r => r.json());
      if (j.status !== "ok") throw new Error(j.message);
      const nd = { id: j.data.id, title: j.data.spec.title, spec: j.data.spec };
      setDeck(nd); openCanvasTab({ id: nd.id, title: nd.title }); router.push(canvasHref(nd.id)); load();
    } catch (e: any) { setErr(e?.message || "Generation failed"); } finally { clearInterval(t); setBusy(null); }
  };
  const del = async (id: string) => { if (!confirm("Delete this deck from the library?")) return; await fetch(`/api/snowcanvas?id=${id}`, { method: "DELETE" }); closeCanvasTab(id); load(); };

  return (
    <div className="sc-studio">
      <style>{CSS}</style>
      {deck && deckId ? <Player deck={deck} onClose={closeDeck} /> : <>
      <section className="sc-hero">
        <div className="sc-hero-bg" />
        <div className="sc-hero-in">
          <div className="sc-badge">SNOWCANVAS · AI board decks · live from Snowflake</div>
          <h1>Describe the deck. <span>Present it in minutes.</span></h1>
          <p>Cortex writes the storyline, action titles and a two-host narration. Every chart and number is rendered live from the {CO} plan and actuals, so nothing is copied into PowerPoint. The board can ask the data questions in real time.</p>
          <form className="sc-prompt" onSubmit={e => { e.preventDefault(); generate(); }}>
            <textarea value={prompt} onChange={e => setPrompt(e.target.value)} rows={3} placeholder={`e.g. "Q3 board pack: YTD vs budget, EBIT bridge, entity hot spots, full-year landing and three asks"`}
              onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) generate(); }} />
            <div className="sc-prompt-f">
              <div className="sc-seg">{[[3, "Briefing · 3"], [5, "Board pack · 5"], [20, "PechaKucha 20×20"]].map(([v, l]) => <button type="button" key={v} className={n === v ? "on" : ""} onClick={() => setN(v as number)}>{l}</button>)}</div>
              <button className="sc-go" disabled={!!busy || !prompt.trim() || !d}>{busy ? "Generating…" : "Generate narrated deck ↵"}</button>
            </div>
          </form>
          {busy && <div className="sc-busy"><i />{busy}</div>}
          {err && <div className="sc-err">{err}</div>}
          <div className="sc-sugg">{SUGGESTED.map(s => <button key={s.t} disabled={!!busy} onClick={() => { setPrompt(s.p); const sl = /twenty|pechakucha/i.test(s.p) ? 20 : 5; setN(sl); generate(s.p, sl); }}><b>{s.t}</b><span>{s.p}</span></button>)}</div>
        </div>
      </section>
      <CanvasLibrary />
      <section className="sc-lib">
        <div className="sc-lib-h"><h2>Library</h2><span>{lib ? `${lib.length} deck${lib.length === 1 ? "" : "s"} · stored in Snowflake` : "Loading…"}</span></div>
        <div className="sc-grid">
          {(lib || []).map((x, k) => (
            <div key={x.id} className="sc-tile" onClick={() => open(x.id, x.title)}>
              <div className={`sc-thumb ${BG[k % BG.length]}`}><div className="sc-thumb-t">{x.title}</div><div className="sc-thumb-m">{x.slides} slides{" · ElevenLabs narration"}</div><div className="sc-play">▶</div></div>
              <div className="sc-tile-b"><div className="sc-tile-s">{x.subtitle || x.prompt}</div>
                <div className="sc-tile-f"><span>{new Date(x.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                  <button onClick={e => { e.stopPropagation(); del(x.id); }}>Delete</button></div></div>
            </div>))}
          {lib && !lib.length && <div className="sc-empty">No decks yet — pick a suggestion above to create the first one.</div>}
        </div>
      </section>
      </>}
    </div>
  );
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Lato:wght@300;400;700;900&display=swap');
/* JK QBR light theme — white paper, deep-ink type, Snowflake accents, simple opacity fades */
.sc-studio,.sc-player{--paper:#FFFFFF;--paper-2:#F4F8FA;--ink-deep:#003545;--ink:#24323D;--ink-soft:#4A5C69;--ink-mute:#8A999E;--c:#29B5E8;--db:#11567F;--star:#71D3DC;--rule:#DCE6EA;
  font-family:Lato,"Helvetica Neue",Arial,sans-serif;color:var(--ink)}
.sc-studio h1,.sc-studio h2,.sc-player h1,.sc-player h2,.sc-kpi-v,.sc-quote,.sc-thumb-t{font-family:Texta,Lato,"Helvetica Neue",Arial,sans-serif}
.sc-studio{margin:-24px;min-height:calc(100vh - 56px);background:var(--paper)}
.sc-hero{position:relative;overflow:hidden;padding:9vh 7vw 40px;background:var(--paper-2);border-bottom:1px solid var(--rule)}
.sc-hero-bg{position:absolute;inset:0;background:radial-gradient(900px 420px at 92% -10%,rgba(41,181,232,.14),transparent 60%),radial-gradient(700px 380px at -5% 110%,rgba(113,211,220,.16),transparent 60%)}
.sc-hero-in{position:relative;max-width:74rem}
.sc-badge{display:inline-flex;align-items:center;gap:10px;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--db);font-weight:700}
.sc-badge::before{content:"";width:28px;height:2px;background:var(--c)}
.sc-hero h1{font-size:clamp(2rem,4vw,3.4rem);font-weight:900;letter-spacing:-.02em;margin:16px 0 10px;line-height:1.06;color:var(--ink-deep)}.sc-hero h1 span{color:var(--c)}
.sc-hero p{max-width:820px;color:var(--ink-soft);font-weight:400;line-height:1.6;font-size:1.05rem}
.sc-prompt{margin-top:22px;background:var(--paper);border:1px solid var(--rule);border-top:3px solid var(--c);border-radius:10px;padding:14px;box-shadow:0 10px 30px rgba(0,53,69,.06)}
.sc-prompt textarea{width:100%;background:transparent;border:0;outline:0;color:var(--ink);font:inherit;font-size:1.05rem;resize:none}
.sc-prompt textarea::placeholder{color:var(--ink-mute)}
.sc-prompt-f{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-top:8px}
.sc-seg{display:flex;gap:4px;background:var(--paper-2);padding:3px;border-radius:8px;border:1px solid var(--rule)}.sc-seg button{background:none;border:0;color:var(--ink-soft);padding:6px 12px;border-radius:6px;font-size:12px;cursor:pointer}.sc-seg .on{background:var(--db);color:#fff;font-weight:700}
.sc-go{background:var(--db);color:#fff;border:0;font-weight:700;padding:10px 20px;border-radius:8px;cursor:pointer;transition:background .18s linear}.sc-go:hover{background:var(--ink-deep)}.sc-go:disabled{opacity:.45;cursor:default}
.sc-busy{margin-top:14px;color:var(--db);font-size:14px;display:flex;align-items:center;gap:10px}.sc-busy i{width:14px;height:14px;border:2px solid var(--c);border-top-color:transparent;border-radius:50%;animation:scspin 1s linear infinite}
.sc-err{margin-top:12px;color:#b42318;font-size:13px}
.sc-sugg{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:22px}.sc-sugg button{text-align:left;background:var(--paper);border:1px solid var(--rule);border-top:3px solid var(--c);color:var(--ink);border-radius:8px;padding:12px 14px;cursor:pointer;transition:box-shadow .18s linear}
.sc-sugg button:hover{box-shadow:0 8px 24px rgba(0,53,69,.08)}.sc-sugg b{display:block;font-size:13px;color:var(--ink-deep);margin-bottom:4px}.sc-sugg span{font-size:12px;color:var(--ink-soft);line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sc-lib{max-width:80rem;padding:28px 7vw 60px}.sc-lib-h{display:flex;align-items:baseline;gap:14px}.sc-lib-h h2{font-size:1.4rem;font-weight:900;color:var(--ink-deep)}.sc-lib-h span{color:var(--ink-mute);font-size:13px}
.sc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:16px;margin-top:14px}
.sc-tile{border-radius:10px;overflow:hidden;background:var(--paper);border:1px solid var(--rule);cursor:pointer;transition:box-shadow .18s linear,border-color .18s linear}.sc-tile:hover{border-color:var(--c);box-shadow:0 12px 30px rgba(0,53,69,.1)}
.sc-thumb{position:relative;aspect-ratio:16/9;padding:16px;display:flex;flex-direction:column;justify-content:flex-end;border-bottom:1px solid var(--rule)}.sc-thumb-t{font-weight:900;font-size:15px;line-height:1.25;color:var(--ink-deep)}.sc-thumb-m{font-size:11px;color:var(--db);margin-top:4px;letter-spacing:.06em}
.sc-play{position:absolute;top:14px;right:14px;width:32px;height:32px;border-radius:50%;background:var(--db);color:#fff;display:grid;place-items:center;font-size:12px}
.sc-tile-b{padding:12px 14px}.sc-tile-s{font-size:12px;color:var(--ink-soft);line-height:1.45;height:35px;overflow:hidden}.sc-tile-f{display:flex;justify-content:space-between;margin-top:10px;font-size:11px;color:var(--ink-mute)}.sc-tile-f button{background:none;border:0;color:var(--ink-mute);cursor:pointer;font-size:11px}.sc-tile-f button:hover{color:#b42318}
.sc-empty{color:var(--ink-mute);padding:30px}
.sc-chip{background:var(--paper);border:1px solid var(--rule);border-radius:99px;padding:4px 10px;font-size:11px;color:var(--db);cursor:pointer}.sc-chip:hover{border-color:var(--c)}
.sc-cv-mini{position:absolute;top:14px;left:16px;right:56px;display:grid;grid-template-columns:repeat(4,1fr);gap:4px}.sc-cv-mini i{height:16px;border-radius:3px;background:rgba(17,86,127,.12)}.sc-cv-mini i.k{background:rgba(41,181,232,.35);height:10px}
/* Slide backgrounds: white paper with subtle tints (no cinematic gradients) */
.bg-aurora{background:radial-gradient(800px 420px at 100% 0%,rgba(41,181,232,.10),transparent 60%),var(--paper)}
.bg-dark{background:var(--paper-2)}
.bg-horizon{background:linear-gradient(180deg,var(--paper) 0%,var(--paper-2) 100%)}
.bg-flow{background:radial-gradient(600px 340px at 0% 100%,rgba(113,211,220,.16),transparent 60%),var(--paper)}
.bg-sovereign{background:radial-gradient(600px 400px at 0% 0%,rgba(17,86,127,.07),transparent 60%),var(--paper)}
.bg-network{background:repeating-linear-gradient(90deg,rgba(0,53,69,.035) 0 1px,transparent 1px 64px),repeating-linear-gradient(0deg,rgba(0,53,69,.035) 0 1px,transparent 1px 64px),var(--paper)}
.bg-warm{background:radial-gradient(700px 400px at 90% 90%,rgba(41,181,232,.09),transparent 60%),var(--paper-2)}
.bg-title{background:radial-gradient(900px 500px at 100% 0%,rgba(41,181,232,.16),transparent 60%),radial-gradient(700px 400px at 0% 100%,rgba(113,211,220,.18),transparent 60%),var(--paper)}
.bg-final{background:radial-gradient(800px 460px at 100% 100%,rgba(41,181,232,.14),transparent 60%),var(--paper-2)}
/* Player: embedded in the main content area (opened from its own sidebar tab) */
.sc-player{position:relative;height:calc(100vh - 56px);background:var(--paper);display:flex;flex-direction:column}
.sc-player:fullscreen{height:100vh}
.sc-progress{position:absolute;top:0;left:0;height:3px;background:var(--c);z-index:30;transition:width .3s linear}
.sc-stage{flex:1;display:flex;min-height:0}.sc-slide{position:relative;flex:1;overflow:hidden;animation:scin .18s linear}
.sc-bg,.sc-overlay{position:absolute;inset:0}.sc-overlay{display:none}
.sc-particles{display:none}
.sc-center{position:relative;z-index:5;height:100%;display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;text-align:left;padding:11vh 7vw 120px;max-width:74rem}
.sc-eyebrow{display:flex;align-items:center;gap:18px;margin-bottom:28px}.sc-eyebrow img{height:32px}.sc-eyebrow span{width:1px;height:28px;background:var(--rule)}
.sc-h1{font-size:clamp(2.5rem,5vw,4.4rem);font-weight:900;letter-spacing:-.03em;line-height:1.04;max-width:1100px;color:var(--ink-deep)}
.sc-h2{font-size:clamp(1.4rem,2.2vw,2.3rem);font-weight:900;letter-spacing:-.015em;line-height:1.12;color:var(--ink-deep)}
.sc-sub{font-size:clamp(1rem,1.5vw,1.35rem);font-weight:400;color:var(--ink-soft);margin-top:14px;max-width:900px}
.sc-pill{margin-top:24px;font-size:12px;padding:6px 14px;border-radius:99px;border:1px solid var(--rule);background:var(--paper-2);color:var(--db)}
.sc-label{display:flex;align-items:center;gap:10px;text-transform:uppercase;letter-spacing:.16em;color:var(--db);font-size:12px;font-weight:700;margin-bottom:12px}
.sc-label::before{content:"";width:28px;height:2px;background:var(--c)}
.sc-divider{width:56px;height:3px;background:var(--c);margin:18px 0 22px}
.sc-split{position:relative;z-index:5;height:100%;display:flex;gap:2.4rem;align-items:flex-start;padding:9vh 5vw 130px}
.sc-left{flex:0 0 32%}.sc-right{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}
.sc-tk{display:flex;gap:.75rem;padding:.8rem 1rem;margin-bottom:.7rem;background:var(--paper);border:1px solid var(--rule);border-left:3px solid var(--c);border-radius:6px;font-size:clamp(.9rem,1.15vw,1.05rem);line-height:1.5;color:var(--ink)}
.sc-tk i{display:none}
.sc-comm{margin-top:.4rem;background:#FFFDF5;border:1px solid var(--rule);border-left:3px solid #F59E0B;border-radius:6px;padding:.55rem .8rem}.sc-comm-h{display:flex;justify-content:space-between;font-size:.68rem;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-mute)}.sc-comm-h b{color:#B45309}.sc-comm textarea{width:100%;border:0;background:transparent;resize:vertical;font:inherit;font-size:clamp(.82rem,1vw,.95rem);line-height:1.5;color:var(--ink);outline:0;margin-top:4px}
.sc-tk-row{display:flex;gap:14px;margin-top:30px;max-width:1100px;text-align:left}.sc-tk-row .sc-tk{flex:1}
.sc-card-h{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-mute);font-weight:700}
.sc-chart{background:var(--paper);color:var(--ink);border:1px solid var(--rule);border-radius:10px;padding:16px;box-shadow:0 10px 30px rgba(0,53,69,.06);overflow:auto;max-height:62vh}
.sc-kpis{display:grid;grid-template-columns:repeat(2,1fr);gap:14px}.sc-kpi{background:var(--paper);border:1px solid var(--rule);border-top:3px solid var(--c);border-radius:8px;padding:22px}
.sc-kpi-l{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-mute);font-weight:700}.sc-kpi-v{font-size:clamp(2.4rem,3.8vw,3.8rem);font-weight:900;letter-spacing:-.02em;margin:6px 0;color:var(--ink-deep)}
.sc-pos{color:#0F7B5F;font-weight:700}.sc-neg{color:#B42318;font-weight:700}
.sc-quote{font-size:clamp(1.8rem,3.2vw,3rem);font-weight:900;line-height:1.18;max-width:1100px;border-left:4px solid var(--db);padding-left:28px;text-align:left;color:var(--ink-deep)}
.sc-asks{display:flex;flex-direction:column;gap:14px;max-width:900px;width:100%;text-align:left}.sc-ask{display:flex;gap:18px;align-items:center;background:var(--paper);border:1px solid var(--rule);border-radius:8px;padding:18px 22px;font-size:clamp(1rem,1.5vw,1.3rem);color:var(--ink)}
.sc-ask b{width:42px;height:42px;min-width:42px;border-radius:50%;background:var(--db);color:#fff;display:grid;place-items:center;font-size:1.2rem}
.sc-caption{position:absolute;z-index:25;left:50%;transform:translateX(-50%);bottom:5.6rem;max-width:min(980px,86%);background:var(--paper);border:1px solid var(--rule);border-left:3px solid var(--c);border-radius:8px;padding:10px 16px;font-size:14px;line-height:1.5;color:var(--ink);box-shadow:0 10px 30px rgba(0,53,69,.1)}
.sc-caption b{color:var(--db);margin-right:6px;font-size:11px;text-transform:uppercase;letter-spacing:.1em}.sc-caption.v1 b{color:#7c3aed}
.sc-ticker{position:absolute;z-index:20;bottom:3.2rem;left:0;width:100%;overflow:hidden;background:var(--paper-2);border-top:1px solid var(--rule);padding:.4rem 0}
.sc-track{display:flex;gap:2rem;white-space:nowrap;width:max-content;animation:sctick linear infinite}.sc-track span{font-size:.74rem;color:var(--ink-soft)}.sc-track em{color:var(--c);font-style:normal;margin-right:2rem}
.sc-num{position:absolute;z-index:20;top:18px;right:24px;font-size:12px;color:var(--ink-mute);letter-spacing:.1em}
.sc-logo{position:absolute;z-index:20;top:14px;left:24px;display:flex;align-items:center;gap:10px;max-width:60%}.sc-logo img{height:20px;opacity:.9}.sc-logo span{font-size:11px;color:var(--ink-mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sc-timer{position:absolute;bottom:2.95rem;left:0;height:2px;background:var(--c);z-index:40;animation:sctimer linear forwards}
.sc-controls{position:relative;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:.4rem;padding:.5rem .75rem;background:var(--paper);border-top:1px solid var(--rule);z-index:50}
.sc-controls button{background:var(--paper);border:1px solid var(--rule);color:var(--ink);padding:.35rem .7rem;border-radius:6px;font-size:.72rem;white-space:nowrap;cursor:pointer;transition:background .18s linear}.sc-controls button:hover,.sc-controls .on{background:var(--paper-2);border-color:var(--c);color:var(--ink-deep)}
.sc-controls .sc-narr,.sc-controls .sc-board{border-radius:2rem;color:var(--db);border-color:var(--c)}.sc-voice{display:flex;align-items:center;gap:4px;font-size:.66rem;color:var(--ink-mute);text-transform:uppercase;letter-spacing:.08em}.sc-voice select{border:1px solid var(--rule);border-radius:6px;padding:.3rem .4rem;font-size:.72rem;color:var(--ink);background:var(--paper);text-transform:none;letter-spacing:0}
.sc-vmenu{position:relative}.sc-vmenu summary{list-style:none;cursor:pointer;border:1px solid var(--rule);border-radius:6px;padding:.35rem .7rem;font-size:.72rem;white-space:nowrap}.sc-vmenu summary::-webkit-details-marker{display:none}.sc-vmenu>div{position:absolute;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);background:var(--paper);border:1px solid var(--rule);border-radius:8px;padding:10px;display:flex;flex-direction:column;gap:8px;box-shadow:0 10px 30px rgba(0,53,69,.12);z-index:60}.sc-voice{justify-content:space-between;gap:10px!important}
.sc-count{color:var(--ink-mute);font-size:.72rem;min-width:3.5rem;text-align:center}
.sc-credit{position:absolute;left:1rem;display:flex;flex-direction:column;font-size:.62rem;color:var(--ink-mute);max-width:240px}.sc-credit b{color:var(--db);letter-spacing:.12em}.sc-credit span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sc-pane{width:420px;flex:0 0 420px;background:var(--paper-2);color:var(--ink);display:flex;flex-direction:column;border-left:1px solid var(--rule)}
.sc-pane-h{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;background:var(--paper);border-bottom:3px solid var(--c);color:var(--ink-deep)}.sc-pane-h b{display:block}.sc-pane-h span{font-size:11px;color:var(--ink-mute)}.sc-pane-h button{background:none;border:0;color:var(--ink-soft);cursor:pointer;font-size:16px}
.sc-pane-b{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:10px;font-size:13px}
.sc-pane-empty{color:var(--ink-soft);line-height:1.5;display:flex;flex-direction:column;gap:8px}.sc-pane-empty button,.sc-fu button{text-align:left;background:var(--paper);border:1px solid var(--rule);color:var(--db);border-radius:6px;padding:8px 10px;cursor:pointer;font-size:12px}
.sc-msg{padding:10px 12px;border-radius:8px;line-height:1.5}.sc-msg.user{align-self:flex-end;background:var(--db);color:#fff;max-width:85%}.sc-msg.assistant{background:var(--paper);border:1px solid var(--rule);--text-primary:#24323D}
.sc-fu{display:flex;flex-direction:column;gap:6px;margin-top:8px}.sc-typing i{animation:scblink 1.2s infinite}.sc-typing i:nth-child(2){animation-delay:.2s}.sc-typing i:nth-child(3){animation-delay:.4s}
.sc-pane-f{display:flex;gap:8px;padding:12px;border-top:1px solid var(--rule);background:var(--paper)}.sc-pane-f input{flex:1;border:1px solid var(--rule);border-radius:6px;padding:9px 10px;font-size:13px;color:var(--ink)}.sc-pane-f button{background:var(--db);color:#fff;border:0;border-radius:6px;padding:0 14px;font-weight:700;cursor:pointer}
@keyframes scin{from{opacity:0}to{opacity:1}}
@keyframes sctick{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@keyframes sctimer{from{width:0}to{width:100%}}@keyframes scspin{to{transform:rotate(360deg)}}@keyframes scblink{0%,100%{opacity:.2}50%{opacity:1}}
@media(max-width:1100px){.sc-sugg{grid-template-columns:1fr 1fr}.sc-split{flex-direction:column;padding:60px 24px 130px;overflow:auto}.sc-left{flex:none}.sc-pane{position:absolute;right:0;top:0;bottom:52px;width:min(420px,100%)}}
`;
