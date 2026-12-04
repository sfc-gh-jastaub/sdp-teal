"use client";
// Board Pack Studio — monthly board book on the shared ReportFrame (present mode, PPTX/PNG export,
// AI copilot). Narrative-first storyline; Cortex drafts the commentary in EN/FR and every claim
// cites a live fact from the report cube (click a citation to drill). Board-paper quality check
// and an approval trail (Draft → FP&A review → CFO sign-off → Board locked) stored in Snowflake.
import { useCallback, useEffect, useMemo, useState } from "react";
import { ReportFrame, SlideSpec } from "@/components/reports/pro/frame";
import { StatementTable, Waterfall, Heatmap, Trend, Legend, TRow, WStep } from "@/components/reports/pro/charts";
import { useReport, csvM } from "@/components/reports/pro/kit";
import { aiTable, LINE, LINES, MONTHS, DIM_LABEL, Slice, Scen, CUR, UNIT, REV_LABEL, CO_PREFIX, fmtBig, fmtSignedBig, fmtPct, fmtPp, pct } from "@/components/reports/pro/cube";
import { apiFetch } from "@/lib/api-fetch";
import { CONFIG } from "@/lib/industry-config-data";

type Lang = "EN" | "FR";
type Ref = { refs?: string[] };
interface Draft { headline: string; messages: ({ text: string } & Ref)[]; outlook: { text: string } & Ref; decisions: ({ title: string; ask: string; why: string } & Ref)[]; risks: ({ text: string; rag: string; mitigation: string } & Ref)[]; ai?: boolean; lang?: Lang }
interface Fact { id: string; text: string; line: string; slice: Partial<Slice>; label: string }
interface LogRow { stage: string; actor: string; comment: string; at: string; snapshot?: any }

const COMPANY: string = (CONFIG as any).company?.full || (CONFIG as any).company?.short || "Group";
const STAGES = ["DRAFT", "FPA_REVIEW", "CFO_SIGNOFF", "BOARD_LOCKED"] as const;
const T = {
  EN: { pack: "Monthly Board Pack", contents: "Contents", s1: "Executive summary", s2: "Performance vs plan", s3: "EBITDA bridge", s4: "Entity performance", s5: "Full-year outlook", s6: "Decisions & risks for the board", s7: "Appendix · detail by entity",
    stages: ["Draft", "FP&A review", "CFO sign-off", "Board locked"], next: ["Submit for FP&A review", "Approve → CFO sign-off", "CFO sign-off → lock for board", ""], draftAi: "Draft with Cortex", redraft: "Redraft", drafting: "Drafting…",
    quality: "Board-paper quality", outlook: "Outlook", decisions: "Decisions requested", risks: "Risks & watch items", mitig: "Mitigation", month: "Month", ytd: "YTD", fy: "FY landing", vs: "vs", ask: { APPROVE: "Approve", NOTE: "Note", DISCUSS: "Discuss" } as Record<string, string>,
    q: ["Every message is quantified", "Every claim cites live data", "Clear asks for the board", "Forward-looking (outlook + mitigations)", "Concise (≤ 60 words per message)", "Bad news surfaced with a plan"], locked: "Locked for the board", by: "by", auto: "Auto-draft from the cube — click “Draft with Cortex” for the board narrative", cite: "Click a citation to drill into the live number", trail: "Approval trail" },
  FR: { pack: "Dossier mensuel du Conseil", contents: "Sommaire", s1: "Synthèse", s2: "Performance vs plan", s3: "Pont d'EBITDA", s4: "Performance par entité", s5: "Atterrissage annuel", s6: "Décisions & risques pour le Conseil", s7: "Annexe · détail par entité",
    stages: ["Brouillon", "Revue FP&A", "Validation DAF", "Verrouillé Conseil"], next: ["Soumettre à la revue FP&A", "Valider → DAF", "Validation DAF → verrouiller", ""], draftAi: "Rédiger avec Cortex", redraft: "Réécrire", drafting: "Rédaction…",
    quality: "Qualité du dossier", outlook: "Perspectives", decisions: "Décisions demandées", risks: "Risques & points de vigilance", mitig: "Plan d'action", month: "Mois", ytd: "Cumul", fy: "Atterrissage", vs: "vs", ask: { APPROVE: "Approuver", NOTE: "Prendre acte", DISCUSS: "Débattre" } as Record<string, string>,
    q: ["Chaque message est chiffré", "Chaque affirmation cite une donnée", "Demandes claires au Conseil", "Tourné vers l'avenir (perspectives + actions)", "Concis (≤ 60 mots par message)", "Mauvaises nouvelles avec un plan"], locked: "Verrouillé pour le Conseil", by: "par", auto: "Brouillon automatique — cliquez « Rédiger avec Cortex » pour la note du Conseil", cite: "Cliquez une citation pour explorer le chiffre", trail: "Piste d'approbation" },
};
const CMPN: Record<string, { EN: string; FR: string }> = { BU: { EN: "budget", FR: "budget" }, FC: { EN: "forecast", FR: "prévision" }, PY: { EN: "prior year", FR: "N-1" }, CX: { EN: "comparison", FR: "comparaison" } };
const RAG: Record<string, string> = { R: "#dc2626", A: "#f59e0b", G: "#16a34a" };
const INK = "#0f172a", MUT = "#64748b", RULE = "#e2e8f0", BRAND = "#11567F";

export default function BoardPackPage() {
  const r = useReport();
  const { cube, slice, cur, cmp, scope, v, panel, actions } = r;
  const [lang, setLang] = useState<Lang>("EN");
  const [ai, setAi] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<LogRow[]>([]);
  const L = T[lang];
  const year = cube?.meta.year ?? 0;
  const m = slice.months[slice.months.length - 1] || cube?.last || 1;
  const mth: Slice = { ...slice, months: [m] };
  const ytd: Slice = { ...slice, months: Array.from({ length: m }, (_, i) => i + 1) };
  const fy: Slice = { ...slice, months: Array.from({ length: 12 }, (_, i) => i + 1) };
  const period = `${year}-${String(m).padStart(2, "0")}`;
  const pLabel = `${MONTHS[m - 1]} ${year}`;
  const cmpN = CMPN[cmp]?.[lang] || cmp;
  const lbl = (id: string) => LINE[id]?.label || id;
  const leaves = LINES.filter(l => l.accts).map(l => l.id);

  // ── Live facts (the only things the narrative may cite) ──
  const facts: Fact[] = useMemo(() => {
    if (!cube) return [];
    const out: Fact[] = []; let n = 0;
    const add = (text: string, line: string, sl: Partial<Slice>, label: string) => out.push({ id: `F${++n}`, text, line, slice: sl, label });
    for (const id of ["ns", "gp", "ebitda", "ebit", "ni"]) {
      const a = v(id, cur, mth), b = v(id, cmp, mth), ya = v(id, cur, ytd), yb = v(id, cmp, ytd);
      add(`${lbl(id)} ${pLabel}: ${fmtBig(a)} vs ${cmp} ${fmtBig(b)} (${fmtSignedBig(a - b)}, ${fmtPct(pct(a, b))}); YTD ${fmtBig(ya)} vs ${fmtBig(yb)} (${fmtSignedBig(ya - yb)})`, id, { months: ytd.months }, `${lbl(id)} YTD`);
    }
    const em = v("ebitdam", cur, ytd), emb = v("ebitdam", cmp, ytd);
    add(`EBITDA margin YTD ${em.toFixed(1)}% vs ${emb.toFixed(1)}% (${fmtPp(em - emb)})`, "ebitdam", { months: ytd.months }, "EBITDA margin");
    for (const id of ["ns", "ebitda", "ebit"]) { const le = v(id, "LE", fy), bu = v(id, "BU", fy); add(`${lbl(id)} full-year latest estimate (${cube.last}+${12 - cube.last}) ${fmtBig(le)} vs budget ${fmtBig(bu)} (${fmtSignedBig(le - bu)})`, id, { months: fy.months }, `${lbl(id)} FY`); }
    const drv = leaves.map(id => ({ id, d: v(id, cur, ytd) - v(id, cmp, ytd) })).sort((x, y) => Math.abs(y.d) - Math.abs(x.d)).slice(0, 4);
    drv.forEach(d => add(`Driver YTD: ${lbl(d.id)} ${fmtSignedBig(d.d)} vs ${cmp} (${d.d >= 0 ? "favourable" : "adverse"})`, d.id, { months: ytd.months }, lbl(d.id)));
    cube.meta.entities.forEach((e, i) => { const sl = { ...ytd, ent: i }; const a = v("ebitda", cur, sl), b = v("ebitda", cmp, sl), na = v("ns", cur, sl), nb = v("ns", cmp, sl);
      add(`${e}: ${REV_LABEL} YTD ${fmtBig(na)} (${fmtPct(pct(na, nb))}), EBITDA YTD ${fmtBig(a)} (${fmtSignedBig(a - b)} vs ${cmp})`, "ebitda", { months: ytd.months, ent: i }, e); });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cube, cur, cmp, m, slice.ent, slice.cat]);
  const fact = (id: string) => facts.find(f => f.id === id);

  // ── Deterministic draft (always available; Cortex replaces it) ──
  const auto: Draft = useMemo(() => {
    if (!cube || !facts.length) return { headline: "", messages: [], outlook: { text: "" }, decisions: [], risks: [] };
    const fr = lang === "FR";
    const eb = v("ebitda", cur, ytd) - v("ebitda", cmp, ytd), ns = v("ns", cur, ytd), nsb = v("ns", cmp, ytd);
    const le = v("ebitda", "LE", fy), bu = v("ebitda", "BU", fy);
    const ents = cube.meta.entities.map((e, i) => ({ e, i, d: v("ebitda", cur, { ...ytd, ent: i }) - v("ebitda", cmp, { ...ytd, ent: i }) })).sort((a, b) => a.d - b.d);
    const worst = ents[0], best = ents[ents.length - 1];
    const eF = facts.find(f => f.label === worst?.e)?.id, bF = facts.find(f => f.label === best?.e)?.id;
    return {
      headline: fr ? `EBITDA cumulé ${fmtSignedBig(eb)} vs ${cmpN} ; atterrissage annuel à ${fmtBig(le)} (${fmtSignedBig(le - bu)} vs budget)` : `YTD EBITDA ${fmtSignedBig(eb)} vs ${cmpN}; full year lands at ${fmtBig(le)} (${fmtSignedBig(le - bu)} vs budget)`,
      messages: [
        { text: fr ? `${REV_LABEL} cumulé de ${fmtBig(ns)}, ${fmtPct(pct(ns, nsb))} vs ${cmpN}.` : `${REV_LABEL} YTD of ${fmtBig(ns)}, ${fmtPct(pct(ns, nsb))} vs ${cmpN}.`, refs: ["F1"] },
        { text: fr ? `EBITDA du mois ${fmtBig(v("ebitda", cur, mth))} ; marge cumulée ${v("ebitdam", cur, ytd).toFixed(1)} %.` : `EBITDA of ${fmtBig(v("ebitda", cur, mth))} for the month; YTD margin ${v("ebitdam", cur, ytd).toFixed(1)}%.`, refs: ["F3", "F6"] },
        { text: fr ? `Principal frein : ${worst?.e} (${fmtSignedBig(worst?.d || 0)}) ; principal contributeur : ${best?.e} (${fmtSignedBig(best?.d || 0)}).` : `Largest drag: ${worst?.e} (${fmtSignedBig(worst?.d || 0)}); largest contributor: ${best?.e} (${fmtSignedBig(best?.d || 0)}).`, refs: [eF, bF].filter(Boolean) as string[] },
      ],
      outlook: { text: fr ? `Atterrissage EBITDA ${fmtBig(le)} vs budget ${fmtBig(bu)}.` : `Full-year EBITDA landing ${fmtBig(le)} vs budget ${fmtBig(bu)}.`, refs: ["F8"] },
      decisions: [{ title: fr ? "Prendre acte de l'atterrissage annuel" : "Note the full-year landing", ask: "NOTE", why: fr ? "Écart vs budget à suivre." : "Gap to budget to be monitored.", refs: ["F8"] }],
      risks: [{ text: fr ? `Écart d'EBITDA sur ${worst?.e}` : `EBITDA gap at ${worst?.e}`, rag: (worst?.d || 0) < 0 ? "A" : "G", mitigation: fr ? "Plan d'action à présenter par l'entité." : "Entity to present recovery plan.", refs: [eF].filter(Boolean) as string[] }],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cube, facts, lang]);

  // ── Approval trail ──
  const loadLog = useCallback(async () => {
    if (!year) return;
    const rows = await apiFetch<LogRow[]>(`/api/reports/board-pack?period=${period}&scope=${encodeURIComponent(scope)}`);
    setLog(Array.isArray(rows) ? rows : []);
  }, [period, scope, year]);
  useEffect(() => { setAi(null); loadLog(); }, [loadLog]);
  const stageIdx = log.length ? Math.max(0, STAGES.indexOf(log[0].stage as any)) : 0;
  const locked = STAGES[stageIdx] === "BOARD_LOCKED";
  const lockedDraft: Draft | null = locked && log[0]?.snapshot?.draft ? log[0].snapshot.draft : null;
  const draft: Draft = lockedDraft || (ai && ai.lang === lang ? ai : null) || auto;

  const runDraft = async () => {
    setBusy(true);
    const d = await apiFetch<Draft>("/api/reports/board-pack", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "draft", lang, period: pLabel, scope, cmp: cmpN, facts: facts.map(f => ({ id: f.id, text: f.text })) }) });
    if (d?.headline) setAi({ ...d, ai: true, lang });
    setBusy(false);
  };
  const advance = async () => {
    const nxt = STAGES[Math.min(stageIdx + 1, 3)];
    const comment = window.prompt(lang === "FR" ? "Commentaire (optionnel)" : "Comment (optional)") ?? "";
    await apiFetch("/api/reports/board-pack", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "stage", stage: nxt, period, scope, comment, snapshot: { draft, generatedAt: cube?.meta.generatedAt, lang } }) });
    loadLog();
  };

  // ── Board-paper quality check (deterministic) ──
  const quality = useMemo(() => {
    const items = [...draft.messages, draft.outlook, ...draft.decisions, ...draft.risks];
    const num = /\d/;
    const checks = [
      draft.messages.length > 0 && draft.messages.every(x => num.test(x.text)),
      items.length > 0 && items.every(x => (x.refs || []).some(id => !!fact(id))),
      draft.decisions.length > 0 && draft.decisions.some(d => d.ask === "APPROVE" || d.ask === "DISCUSS"),
      !!draft.outlook.text && draft.risks.every(x => !!x.mitigation),
      draft.messages.every(x => x.text.split(/\s+/).length <= 60),
      draft.risks.length > 0 || !draft.messages.some(x => /−|-\d|adverse|drag|frein|défavorable/i.test(x.text)),
    ];
    return { checks, score: Math.round(checks.filter(Boolean).length / checks.length * 100) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, facts]);

  if (!cube) return <ReportFrame report="Board Pack" slides={[]} context="" autoInsights={[]} suggested={[]} panel={panel} />;

  // ── Rendering helpers ──
  const Cite = ({ refs }: Ref) => <>{(refs || []).map(id => { const f = fact(id); return f ? (
    <button key={id} data-export-skip title={f.text} onClick={() => panel.drill({ label: f.label, line: f.line === "ebitdam" ? "ebitda" : f.line, slice: f.slice })}
      style={{ marginLeft: 4, fontSize: 9.5, fontWeight: 800, color: BRAND, background: "#e0f2fe", border: "none", borderRadius: 4, padding: "1px 5px", cursor: "pointer", verticalAlign: "1px" }}>{id}</button>) : null; })}</>;
  const kpi = (id: string, ratio = false) => {
    const a = v(id, cur, ratio ? ytd : mth), b = v(id, cmp, ratio ? ytd : mth), ya = v(id, cur, ytd), yb = v(id, cmp, ytd), le = v(id, "LE", fy), bu = v(id, "BU", fy);
    const p = ratio ? a - b : pct(ya, yb), rag = ratio ? (p >= -0.2 ? "G" : p >= -1 ? "A" : "R") : (p >= -0.5 ? "G" : p >= -3 ? "A" : "R");
    return (
      <div key={id} style={{ flex: "1 1 160px", border: `1px solid ${RULE}`, borderTop: `4px solid ${RAG[rag]}`, borderRadius: 10, padding: "14px 16px", background: "#fff" }}>
        <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", color: MUT, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{ratio ? "EBITDA margin" : lbl(id)}</div>
        <div style={{ fontSize: 26, fontWeight: 800, color: INK, marginTop: 6, letterSpacing: -0.5 }}>{ratio ? `${a.toFixed(1)}%` : fmtBig(ya)}</div>
        <div style={{ fontSize: 12, fontWeight: 700, color: (ratio ? a - b : ya - yb) >= 0 ? "#16a34a" : "#dc2626", marginTop: 2 }}>{ratio ? fmtPp(a - b) : `${fmtSignedBig(ya - yb)} · ${fmtPct(p)}`} {L.vs} {cmp}</div>
        <div style={{ fontSize: 11, color: MUT, marginTop: 6 }}>{ratio ? `${L.ytd}` : `${L.month} ${fmtBig(a)} · ${L.fy} ${fmtBig(le)} (${fmtSignedBig(le - bu)})`}</div>
      </div>);
  };
  const H = ({ children }: { children: React.ReactNode }) => <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.8, textTransform: "uppercase", color: BRAND, margin: "0 0 10px" }}>{children}</div>;
  const P = ({ children }: { children: React.ReactNode }) => <div data-export-text style={{ fontSize: 14, lineHeight: 1.55, color: "#1e293b", marginBottom: 10 }}>{children}</div>;

  // P&L statement (month + YTD + FY)
  const PL = ["ns", "cogs", "gp", "opex", "ebitda", "da", "ebit", "fin", "tax", "ni", "gm", "ebitdam"];
  const tone = (d: number) => d >= 0 ? "pos" as const : "neg" as const;
  const plRows: TRow[] = PL.map(id => {
    const isR = !!LINE[id].ratio, f = (x: number) => isR ? `${x.toFixed(1)}%` : fmtBig(x), fd = (x: number) => isR ? fmtPp(x) : fmtSignedBig(x);
    const a = v(id, cur, mth), b = v(id, cmp, mth), ya = v(id, cur, ytd), yb = v(id, cmp, ytd), le = v(id, "LE", fy), bu = v(id, "BU", fy);
    return { key: id, label: lbl(id), level: LINE[id].level, cells: [
      { t: "num", text: f(a) }, { t: "num", text: f(b), tone: "muted" }, { t: "num", text: fd(a - b), tone: tone(a - b) },
      { t: "num", text: f(ya) }, { t: "num", text: f(yb), tone: "muted" }, { t: "num", text: fd(ya - yb), tone: tone(ya - yb) },
      { t: "num", text: f(le) }, { t: "num", text: fd(le - bu), tone: tone(le - bu) }] };
  });
  // EBITDA bridge cmp → current (YTD)
  const ebLeaves = LINES.filter(l => l.accts && LINES.indexOf(l) < LINES.indexOf(LINE.ebitda)).map(l => l.id);
  const bridge: WStep[] = [
    { key: "cmp", label: `EBITDA ${cmp}`, value: v("ebitda", cmp, ytd), total: true, kind: cmp as any },
    ...ebLeaves.map(id => ({ key: id, label: lbl(id), value: v(id, cur, ytd) - v(id, cmp, ytd) })).filter(s => Math.abs(s.value) > 1),
    { key: "cur", label: `EBITDA ${L.ytd}`, value: v("ebitda", cur, ytd), total: true, kind: "AC" },
  ];
  // Entity heatmap
  const ents = cube.meta.entities, HM = ["ns", "gp", "opex", "ebitda", "ebit"];
  // Outlook trend
  const trend = (s: Scen) => Array.from({ length: 12 }, (_, i) => v("ebitda", s, { ...slice, months: [i + 1] }));
  // Appendix by entity
  const apxRows: TRow[] = ents.map((e, i) => { const sl = { ...ytd, ent: i };
    const ns = v("ns", cur, sl), nsb = v("ns", cmp, sl), eb = v("ebitda", cur, sl), ebb = v("ebitda", cmp, sl), le = v("ebitda", "LE", { ...fy, ent: i }), bu = v("ebitda", "BU", { ...fy, ent: i });
    return { key: `entity-${i}`, label: e.replace(CO_PREFIX, ""), level: "leaf" as const, cells: [
      { t: "num", text: fmtBig(ns) }, { t: "num", text: fmtPct(pct(ns, nsb)), tone: tone(ns - nsb) }, { t: "num", text: fmtBig(eb) }, { t: "num", text: fmtSignedBig(eb - ebb), tone: tone(eb - ebb) },
      { t: "num", text: ns ? `${(eb / ns * 100).toFixed(1)}%` : "—" }, { t: "spark", values: Array.from({ length: 12 }, (_, k) => v("ebitda", "LE", { ...slice, ent: i, months: [k + 1] })), split: cube.last },
      { t: "num", text: fmtBig(le) }, { t: "num", text: fmtSignedBig(le - bu), tone: tone(le - bu) }] }; });

  const contents = [L.s1, L.s2, L.s3, L.s4, L.s5, L.s6, L.s7];
  const slides: SlideSpec[] = [
    { id: "cover", wide: true, title: `${COMPANY} — ${L.pack}`, subtitle: `${pLabel} · ${scope} · ${L.vs} ${cmpN} · ${CUR}`,
      body: (
        <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 40, alignItems: "stretch", minHeight: 260 }}>
          <div style={{ background: `linear-gradient(135deg, ${BRAND} 0%, #29B5E8 100%)`, borderRadius: 14, padding: "36px 40px", color: "#fff", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 2, textTransform: "uppercase", opacity: 0.85 }}>{L.pack}</div>
            <div><div data-export-text style={{ fontSize: 40, fontWeight: 800, letterSpacing: -1, lineHeight: 1.05 }}>{pLabel}</div>
              <div data-export-text style={{ fontSize: 16, marginTop: 10, opacity: 0.92, lineHeight: 1.4 }}>{draft.headline}</div></div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{T[lang].stages.map((s, i) => (
              <span key={s} style={{ fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 999, background: i <= stageIdx ? "#fff" : "rgba(255,255,255,0.18)", color: i <= stageIdx ? BRAND : "#fff" }}>{i < stageIdx ? "✓ " : ""}{s}</span>))}</div>
          </div>
          <div>
            <H>{L.contents}</H>
            {contents.map((c, i) => <div key={c} style={{ display: "flex", gap: 14, padding: "9px 0", borderBottom: `1px solid ${RULE}`, fontSize: 14, color: INK }}><span style={{ color: BRAND, fontWeight: 800, width: 18 }}>{i + 1}</span>{c}</div>)}
            <div style={{ fontSize: 11, color: MUT, marginTop: 14 }}>{L.quality}: <b style={{ color: quality.score >= 80 ? "#16a34a" : quality.score >= 50 ? "#f59e0b" : "#dc2626" }}>{quality.score}/100</b>{log[0] ? ` · ${T[lang].stages[stageIdx]} ${L.by} ${log[0].actor} · ${log[0].at}` : ""}</div>
          </div>
        </div>) },
    { id: "summary", wide: true, title: draft.headline || L.s1, subtitle: `1 · ${L.s1} · ${pLabel} · ${scope}`,
      body: (
        <div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 22 }}>{["ns", "gp", "ebitda", "ebit", "ni"].map(id => kpi(id))}{kpi("ebitdam", true)}</div>
          <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 32 }}>
            <div>{draft.messages.map((x, i) => <P key={i}><b style={{ color: BRAND, marginRight: 8 }}>{i + 1}</b>{x.text}<Cite refs={x.refs} /></P>)}</div>
            <div style={{ background: "#f8fafc", borderLeft: `4px solid ${BRAND}`, borderRadius: 8, padding: "14px 18px" }}><H>{L.outlook}</H><P>{draft.outlook.text}<Cite refs={draft.outlook.refs} /></P></div>
          </div>
        </div>),
      note: draft.ai ? L.cite : L.auto, csv: [["Fact", "Text"], ...facts.map(f => [f.id, f.text])] },
    { id: "pnl", wide: true, title: `${L.s2}: EBITDA ${fmtSignedBig(v("ebitda", cur, ytd) - v("ebitda", cmp, ytd))} ${L.ytd} ${L.vs} ${cmpN}`, subtitle: `2 · ${pLabel} · ${L.month}, ${L.ytd}, ${L.fy} · ${UNIT}`,
      legend: r.legend(),
      body: <StatementTable labelW={230} rows={plRows} onPick={row => panel.drill({ label: row.label, line: LINE[row.key]?.ratio ? "ebitda" : row.key, slice: { months: ytd.months } })}
        cols={[{ label: "Act/LE", w: 84, group: L.month }, { label: cmp, w: 84, group: L.month }, { label: "Δ", w: 80, group: L.month }, { label: "Act/LE", w: 84, group: L.ytd }, { label: cmp, w: 84, group: L.ytd }, { label: "Δ", w: 80, group: L.ytd }, { label: "LE", w: 84, group: L.fy }, { label: "Δ BU", w: 80, group: L.fy }]} />,
      csv: [["Line", "Month", cmp, "YTD", `YTD ${cmp}`, "LE FY", "BU FY"], ...PL.map(id => [lbl(id), csvM(v(id, cur, mth)), csvM(v(id, cmp, mth)), csvM(v(id, cur, ytd)), csvM(v(id, cmp, ytd)), csvM(v(id, "LE", fy)), csvM(v(id, "BU", fy))])] },
    { id: "bridge", title: `${L.s3}: ${cmp} → ${L.ytd}`, subtitle: `3 · EBITDA ${L.ytd} ${pLabel} · ${UNIT}`,
      body: <Waterfall steps={bridge} height={320} fmt={fmtBig} fmtDelta={fmtSignedBig} onPick={s => panel.drill({ label: s.label, line: LINE[s.key] ? s.key : "ebitda", slice: { months: ytd.months } })} /> },
    { id: "entities", title: `${L.s4} (${L.ytd} % ${L.vs} ${cmp})`, subtitle: `4 · ${DIM_LABEL.entity} × P&L · ${pLabel}`,
      body: <Heatmap rows={ents.map(e => e.replace(CO_PREFIX, ""))} cols={HM.map(lbl)} scale={5}
        cell={(ri, ci) => { const sl = { ...ytd, ent: ri }; const a = v(HM[ci], cur, sl), b = v(HM[ci], cmp, sl), p = pct(a, b); return { v: p, text: fmtPct(p), sub: fmtBig(a) }; }}
        onPick={(ri, ci) => panel.drill({ label: `${ents[ri]} · ${lbl(HM[ci])}`, line: HM[ci], slice: { months: ytd.months, ent: ri } })} /> },
    { id: "outlook", wide: true, title: `${L.s5}: EBITDA ${fmtBig(v("ebitda", "LE", fy))} (${fmtSignedBig(v("ebitda", "LE", fy) - v("ebitda", "BU", fy))} ${L.vs} budget)`, subtitle: `5 · EBITDA ${L.month} · ${cube.last}+${12 - cube.last} · ${UNIT}`,
      legend: <Legend items={[{ kind: "AC", label: "Actual / LE" }, { kind: "BU", label: "Budget" }, { kind: "PY", label: "PY" }]} />,
      body: <Trend labels={MONTHS} splitAt={cube.last} height={280} fmt={fmtBig} series={[{ name: "LE", kind: "AC", values: trend("LE") }, { name: "Budget", kind: "BU", values: trend("BU") }, { name: "PY", kind: "PY", values: trend("PY") }]}
        onPick={i => panel.drill({ label: `EBITDA ${MONTHS[i]}`, line: "ebitda", slice: { months: [i + 1] } })} />,
      note: draft.outlook.text },
    { id: "decisions", wide: true, title: L.s6, subtitle: `6 · ${pLabel} · ${scope}`,
      body: (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 32 }}>
          <div><H>{L.decisions}</H>{draft.decisions.map((d, i) => (
            <div key={i} style={{ border: `1px solid ${RULE}`, borderRadius: 10, padding: "12px 14px", marginBottom: 10 }}>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}><span style={{ fontSize: 10, fontWeight: 800, color: "#fff", background: d.ask === "APPROVE" ? BRAND : d.ask === "DISCUSS" ? "#7c3aed" : MUT, borderRadius: 4, padding: "2px 7px" }}>{L.ask[d.ask] || d.ask}</span>
                <span data-export-text style={{ fontSize: 14, fontWeight: 700, color: INK }}>{d.title}</span></div>
              <div data-export-text style={{ fontSize: 13, color: "#334155", marginTop: 6 }}>{d.why}<Cite refs={d.refs} /></div></div>))}</div>
          <div><H>{L.risks}</H>{draft.risks.map((x, i) => (
            <div key={i} style={{ display: "flex", gap: 12, padding: "10px 0", borderBottom: `1px solid ${RULE}` }}>
              <span style={{ width: 12, height: 12, borderRadius: 999, background: RAG[x.rag] || MUT, marginTop: 4, flex: "none" }} />
              <div><div data-export-text style={{ fontSize: 14, color: INK, fontWeight: 600 }}>{x.text}<Cite refs={x.refs} /></div>
                <div data-export-text style={{ fontSize: 12.5, color: MUT, marginTop: 3 }}>{L.mitig}: {x.mitigation}</div></div></div>))}</div>
        </div>) },
    { id: "appendix", wide: true, title: L.s7, subtitle: `7 · ${L.ytd} ${pLabel} · ${UNIT}`,
      body: <StatementTable labelW={230} rows={apxRows} onPick={row => panel.drill({ label: row.label, line: "ebitda", slice: { months: ytd.months, ent: Number(row.key.split("-")[1]) } })}
        cols={[{ label: REV_LABEL, w: 90, group: L.ytd }, { label: `Δ% ${cmp}`, w: 74, group: L.ytd }, { label: "EBITDA", w: 86, group: L.ytd }, { label: `Δ ${cmp}`, w: 84, group: L.ytd }, { label: "Margin", w: 70, group: L.ytd }, { label: "Trend", w: 110 }, { label: "LE", w: 86, group: L.fy }, { label: "Δ BU", w: 84, group: L.fy }]} /> },
  ];

  const btn: React.CSSProperties = { border: "1px solid var(--border, #e2e8f0)", background: "var(--bg-card, #fff)", color: "var(--text-primary, #0f172a)", borderRadius: 8, padding: "6px 12px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 };
  const controls = (
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <div style={{ display: "inline-flex", border: "1px solid var(--border, #e2e8f0)", borderRadius: 8, overflow: "hidden" }}>
        {(["EN", "FR"] as Lang[]).map(l => <button key={l} onClick={() => setLang(l)} style={{ ...btn, border: "none", borderRadius: 0, background: lang === l ? BRAND : "var(--bg-card, #fff)", color: lang === l ? "#fff" : "var(--text-primary, #0f172a)" }}>{l}</button>)}
      </div>
      <button disabled={busy || locked} onClick={runDraft} style={{ ...btn, background: "linear-gradient(135deg,#7c3aed,#2563eb)", color: "#fff", border: "none", opacity: busy || locked ? 0.6 : 1 }}>✦ {busy ? L.drafting : ai ? L.redraft : L.draftAi}</button>
      <span title={L.q.map((q, i) => `${quality.checks[i] ? "✓" : "✗"} ${q}`).join("\n")} style={{ ...btn, cursor: "help", color: quality.score >= 80 ? "#16a34a" : quality.score >= 50 ? "#b45309" : "#dc2626" }}>{L.quality} {quality.score}/100</span>
      <span style={{ ...btn, cursor: "default" }}>{T[lang].stages.map((s, i) => <span key={s} style={{ color: i <= stageIdx ? BRAND : "#94a3b8", fontWeight: i === stageIdx ? 800 : 600 }}>{i ? " › " : ""}{s}</span>)}</span>
      {!locked ? <button onClick={advance} style={{ ...btn, background: BRAND, color: "#fff", border: "none" }}>{L.next[stageIdx]}</button>
        : <span style={{ ...btn, background: "#dcfce7", color: "#166534", border: "none" }}>🔒 {L.locked}</span>}
    </div>);

  const context = [
    `Board pack ${pLabel} · ${scope} · current ${r.scenLabel(cur)} vs ${cmp}`,
    aiTable(["Fact", "Value"], facts.map(f => [f.id, f.text])),
    `Narrative headline: ${draft.headline}`,
    `Approval stage: ${STAGES[stageIdx]}${log.length ? `; trail: ${log.slice(0, 5).map(l => `${l.stage} by ${l.actor} at ${l.at}${l.comment ? ` (“${l.comment}”)` : ""}`).join("; ")}` : ""}`,
  ].join("\n\n");

  return <ReportFrame report="Board Pack" subtitle={`${COMPANY} · ${pLabel} · ${L.trail}: ${T[lang].stages[stageIdx]}`} slides={slides} context={context}
    autoInsights={draft.messages.map(x => x.text)} panel={panel} actions={actions} controls={controls}
    suggested={lang === "FR" ? ["Pourquoi l'EBITDA est-il en retard sur le budget ?", "Quelle entité pèse le plus sur l'écart ?", "Quelles questions le Conseil va-t-il poser ?"] : ["Why is EBITDA behind budget?", "Which entity drives the gap?", "What questions will the board ask?"]} />;
}
