/**
 * FP&A cross-dimension views for the Chart Suggestions pane and the Sample Analyses grid.
 * Built from the report cube (account × entity × business line × month × version) so the axes
 * carry business lines, entities and P&L lines — not only time. Pure: cube in, chart ideas out.
 */
import type { Cube, Fact } from "@/lib/report-cube";
import type { ChartIdea } from "@/lib/chart-suggest";
import { CONFIG } from "@/lib/industry-config-data";
const FCL = CONFIG.versions.find(v => v.type === "FORECAST")?.label ?? "Forecast";
const CY = CONFIG.fiscalYear.currentYear;

// Fact columns: [account, entity, category(business line), month, AC, BU, FC, PY, CX]
const AC = 4, BU = 5, FC = 6, PY = 7;
const FC_L = FCL, BU_L = "Budget", PY_L = "Prior year";
const BL = CONFIG.dimensions.secondary.label;
const EN = CONFIG.dimensions.primary.label;
const SYM = CONFIG.currency.symbol || CONFIG.currency.code + " ";

const money = (v: number) => { const a = Math.abs(v), s = v < 0 ? "−" : ""; return a >= 1e9 ? `${s}${SYM}${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${s}${SYM}${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${s}${SYM}${(a / 1e3).toFixed(0)}K` : `${s}${SYM}${Math.round(a)}`; };
const pct = (v: number) => `${v.toFixed(1)}%`;
const r1 = (v: number) => Math.round(v * 10) / 10;
const short = (s: string, n = 18) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

type Line = "rev" | "cogs" | "opex" | "da" | "gm" | "ebitda" | "ebit";
const LINE_OF = (code: string): "rev" | "cogs" | "opex" | "da" | "other" =>
  code.startsWith("rev-") ? "rev" : code.startsWith("cogs-") ? "cogs" : code.startsWith("opex-") ? "opex" : code.startsWith("da-") ? "da" : "other";

export interface FpaView extends ChartIdea {
  /** Page slugs this view is most relevant to ("*" = every page) */
  pages: string[];
}

export function buildFpaViews(cube: Cube | null): FpaView[] {
  if (!cube?.facts?.length) return [];
  const { meta, facts } = cube;
  const codes = meta.accounts.map(a => a.code);
  const names = meta.accounts.map(a => a.name);
  const kind = codes.map(LINE_OF);
  const ents = meta.entities, cats = meta.categories;
  const inLine = (f: Fact, l: Line) => {
    const k = kind[f[0]];
    if (l === "gm") return k === "rev" || k === "cogs";
    if (l === "ebitda") return k === "rev" || k === "cogs" || k === "opex";
    if (l === "ebit") return k === "rev" || k === "cogs" || k === "opex" || k === "da";
    return k === l;
  };
  // Sum of a P&L line (P&L contribution: income +, cost −) grouped by a key
  const by = (l: Line, s: number, key: (f: Fact) => string | null, where: (f: Fact) => boolean = () => true) => {
    const m = new Map<string, number>();
    for (const f of facts) { if (!inLine(f, l) || !where(f)) continue; const k = key(f); if (k === null) continue; m.set(k, (m.get(k) || 0) + f[s]); }
    return m;
  };
  const tot = (l: Line, s: number, where?: (f: Fact) => boolean) => by(l, s, () => "t", where).get("t") || 0;
  const cat = (f: Fact) => cats[f[2]], ent = (f: Fact) => ents[f[1]];
  const g = (m: Map<string, number>, k: string) => m.get(k) || 0;
  const views: FpaView[] = [];
  const add = (v: Omit<FpaView, "fmt" | "fmtSrc" | "fmtScale"> & { pctFmt?: boolean }) => {
    if (v.rows.length < 2) return;
    const { pctFmt, ...rest } = v;
    views.push({ ...rest, fmt: pctFmt ? pct : money });
  };

  // Business lines ordered by forecast revenue, entities likewise
  const revFcCat = by("rev", FC, cat), revBuCat = by("rev", BU, cat), revPyCat = by("rev", PY, cat);
  const catsBy = [...cats].sort((a, b) => g(revFcCat, b) - g(revFcCat, a));
  const revFcEnt = by("rev", FC, ent), revBuEnt = by("rev", BU, ent), revPyEnt = by("rev", PY, ent);
  const entsBy = [...ents].sort((a, b) => g(revFcEnt, b) - g(revFcEnt, a));

  // 1. Versions per business line — dot plot
  add({ key: "bl-versions", title: `Revenue by ${BL}: FC vs BU vs PY`, type: "dot-plot", xKey: "name",
    seriesNames: [FC_L, BU_L, PY_L], rows: catsBy.map(c => ({ name: short(c), [FC_L]: g(revFcCat, c), [BU_L]: g(revBuCat, c), [PY_L]: g(revPyCat, c) })),
    why: `Three versions on one ${BL.toLowerCase()} axis: who is ahead of budget and who grew on last year`, pages: ["/", "/revenue", "/targets", "/consolidation"] });

  // 2. Variance to budget by business line — sorted IBCS-style bar
  add({ key: "bl-variance", title: `Revenue vs ${BU_L} by ${BL}`, type: "horizontal-bar", xKey: "name", seriesNames: [`${FC_L} − ${BU_L}`],
    rows: [...cats].map(c => ({ name: short(c), [`${FC_L} − ${BU_L}`]: g(revFcCat, c) - g(revBuCat, c) })).sort((a, b) => (a[`${FC_L} − ${BU_L}`] as number) - (b[`${FC_L} − ${BU_L}`] as number)),
    why: "Ranks the gap to budget so the lines dragging the landing are at the top", pages: ["/", "/revenue", "/targets", "/workflow"] });

  // 3. Budget → forecast per entity — dumbbell
  add({ key: "ent-dumbbell", title: `Revenue ${BU_L} → FC by ${EN}`, type: "dumbbell", xKey: "name", seriesNames: [BU_L, FC_L],
    rows: entsBy.map(e => ({ name: short(e), [BU_L]: g(revBuEnt, e), [FC_L]: g(revFcEnt, e) })),
    why: `Each ${EN.toLowerCase()}'s movement from budget to forecast as one line — length is the gap`, pages: ["/", "/revenue", "/consolidation"] });

  // 4. Business line × entity — stacked column
  const revFcCE = by("rev", FC, f => `${cat(f)}|${ent(f)}`);
  add({ key: "bl-x-ent", title: `Revenue: ${BL} × ${EN}`, type: "stacked-column", xKey: "name", seriesNames: entsBy.map(e => short(e)),
    rows: catsBy.map(c => ({ name: short(c), ...Object.fromEntries(entsBy.map(e => [short(e), g(revFcCE, `${c}|${e}`)])) })),
    why: `Which ${EN.toLowerCase()}s carry each ${BL.toLowerCase()} — size and mix in one view`, pages: ["/", "/revenue", "/consolidation"] });

  // 5. Same data as a hierarchy — sunburst
  add({ key: "bl-sunburst", title: `Revenue hierarchy`, type: "sunburst", xKey: "name", seriesNames: entsBy.map(e => short(e)),
    rows: catsBy.map(c => ({ name: short(c), ...Object.fromEntries(entsBy.map(e => [short(e), Math.max(0, g(revFcCE, `${c}|${e}`))])) })),
    why: "Radial drill path from entity to business line — click a ring to zoom", pages: ["/", "/revenue", "/consolidation"] });

  // 6. Variance % heatmap entity × business line
  const revBuCE = by("rev", BU, f => `${cat(f)}|${ent(f)}`);
  add({ key: "var-heat", title: `Variance % to ${BU_L}`, type: "heatmap", xKey: "name", seriesNames: entsBy.map(e => short(e)), pctFmt: true,
    rows: catsBy.map(c => ({ name: short(c), ...Object.fromEntries(entsBy.map(e => { const b = g(revBuCE, `${c}|${e}`); return [short(e), b ? r1((g(revFcCE, `${c}|${e}`) / b - 1) * 100) : 0]; })) })),
    why: "Spots the exact entity × business line cells behind the gap", pages: ["/", "/revenue", "/workflow", "/consolidation"] });

  // 7. Pareto of the entity × business line cells
  add({ key: "cell-pareto", title: `Revenue concentration (Pareto)`, type: "pareto", xKey: "name", seriesNames: [FC_L],
    rows: [...revFcCE.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, v]) => { const [c, e] = k.split("|"); return { name: short(`${short(c, 12)} · ${short(e, 10)}`, 26), [FC_L]: v }; }),
    why: "How few cells make up most of the revenue — where planning effort pays off", pages: ["/", "/revenue", "/targets"] });

  // Margins per business line
  const gmFcCat = by("gm", FC, cat), gmPyCat = by("gm", PY, cat), gmBuCat = by("gm", BU, cat);
  const ebFcCat = by("ebitda", FC, cat), ebBuCat = by("ebitda", BU, cat);
  const m = (a: number, b: number) => (b ? r1((a / b) * 100) : 0);

  // 8. Growth vs margin portfolio — bubble (x growth, y margin, size revenue)
  add({ key: "portfolio", title: `Portfolio: growth vs margin`, type: "bubble", xKey: "name", seriesNames: ["Growth YoY %", "Contribution margin %", "Revenue"],
    rows: [...revFcCE.entries()].filter(([, v]) => v > 0).map(([k, v]) => {
      const [c, e] = k.split("|"); const py = facts.reduce((s, f) => s + (inLine(f, "rev") && cat(f) === c && ent(f) === e ? f[PY] : 0), 0);
      const gm = facts.reduce((s, f) => s + (inLine(f, "gm") && cat(f) === c && ent(f) === e ? f[FC] : 0), 0);
      return { name: short(`${short(c, 12)} · ${short(e, 10)}`, 26), "Growth YoY %": py ? r1((v / py - 1) * 100) : 0, "Contribution margin %": m(gm, v), Revenue: v };
    }), pctFmt: true,
    why: "Invest / fix / harvest: growth on one axis, margin on the other, bubble = size", pages: ["/", "/revenue", "/cogs", "/scenarios", "/targets"] });

  // 9. Margin by business line — PY → forecast slope
  add({ key: "gm-slope", title: `Margin % by ${BL}: PY → FC`, type: "slope", xKey: "name", seriesNames: [PY_L, FC_L], pctFmt: true,
    rows: catsBy.map(c => ({ name: short(c), [PY_L]: m(g(gmPyCat, c), g(revPyCat, c)), [FC_L]: m(g(gmFcCat, c), g(revFcCat, c)) })),
    why: "Which lines gained or lost margin year on year — the slope tells the story", pages: ["/", "/cogs", "/revenue"] });

  // 10. Margin profile — radar budget vs forecast
  add({ key: "gm-radar", title: `Margin profile: BU vs FC`, type: "radar", xKey: "name", seriesNames: [BU_L, FC_L], pctFmt: true,
    rows: catsBy.map(c => ({ name: short(c, 16), [BU_L]: m(g(gmBuCat, c), g(revBuCat, c)), [FC_L]: m(g(gmFcCat, c), g(revFcCat, c)) })),
    why: "The shape of margin across the portfolio — dents show where the forecast slipped", pages: ["/cogs", "/", "/agency-margin"] });

  // 11. Cost structure per business line — 100% stacked
  const costCodes = codes.map((c, i) => i).filter(i => kind[i] === "cogs" || kind[i] === "opex");
  const costCI = new Map<string, number>();
  for (const f of facts) if (kind[f[0]] === "cogs" || kind[f[0]] === "opex") { const k = `${cat(f)}|${f[0]}`; costCI.set(k, (costCI.get(k) || 0) - f[FC]); }
  add({ key: "cost-structure", title: `Cost structure by ${BL}`, type: "stacked-column-100", xKey: "name", seriesNames: costCodes.map(i => short(names[i], 18)),
    rows: catsBy.map(c => ({ name: short(c), ...Object.fromEntries(costCodes.map(i => [short(names[i], 18), Math.max(0, costCI.get(`${c}|${i}`) || 0)])) })),
    why: "Compares how each line's cost base is built — direct cost vs overhead mix", pages: ["/cogs", "/opex", "/", "/agency-margin"] });

  // 12. Cost lines × entity — clustered bar
  const costEI = new Map<string, number>();
  for (const f of facts) if (kind[f[0]] === "opex") { const k = `${ent(f)}|${f[0]}`; costEI.set(k, (costEI.get(k) || 0) - f[FC]); }
  const opexCodes = costCodes.filter(i => kind[i] === "opex");
  add({ key: "opex-ent", title: `OpEx by ${EN}`, type: "clustered-bar", xKey: "name", seriesNames: opexCodes.map(i => short(names[i], 18)),
    rows: entsBy.map(e => ({ name: short(e), ...Object.fromEntries(opexCodes.map(i => [short(names[i], 18), costEI.get(`${e}|${i}`) || 0])) })),
    why: `Overhead footprint of each ${EN.toLowerCase()} side by side`, pages: ["/opex", "/consolidation", "/"] });

  // 13. OpEx variance to budget per cost line — tornado-style bar
  const opBu = new Map<number, number>(), opFc = new Map<number, number>();
  for (const f of facts) if (kind[f[0]] === "opex" || kind[f[0]] === "cogs") { opBu.set(f[0], (opBu.get(f[0]) || 0) - f[BU]); opFc.set(f[0], (opFc.get(f[0]) || 0) - f[FC]); }
  add({ key: "cost-var", title: `Cost variance to ${BU_L}`, type: "horizontal-bar", xKey: "name", seriesNames: ["Over / under budget"],
    rows: costCodes.map(i => ({ name: short(names[i], 20), "Over / under budget": (opFc.get(i) || 0) - (opBu.get(i) || 0) })).sort((a, b) => (b["Over / under budget"] as number) - (a["Over / under budget"] as number)),
    why: "Which cost lines are overspending against budget, largest first", pages: ["/opex", "/cogs", "/", "/workflow"] });

  // 14. P&L walk — waterfall (P&L lines on the axis)
  const pl: [string, number][] = [
    ["Revenue", tot("rev", FC)], ["Direct costs", tot("cogs", FC)], ["OpEx", tot("opex", FC)], ["D&A", tot("da", FC)],
  ];
  add({ key: "pl-walk", title: `P&L walk: revenue → EBIT`, type: "waterfall", xKey: "name", seriesNames: ["Amount"],
    rows: [...pl.map(([n, v]) => ({ name: n, Amount: v })), { name: "EBIT", Amount: pl.reduce((s, [, v]) => s + v, 0) }],
    why: "Revenue stepping down through each cost block to operating profit", pages: ["/", "/pnl", "/financial-statements", "/consolidation"] });

  // 15. EBITDA bridge budget → forecast by business line
  add({ key: "ebitda-bridge", title: `EBITDA bridge: BU → FC`, type: "waterfall", xKey: "name", seriesNames: ["EBITDA"],
    rows: [{ name: BU_L, EBITDA: tot("ebitda", BU) }, ...catsBy.map(c => ({ name: short(c, 14), EBITDA: g(ebFcCat, c) - g(ebBuCat, c) })), { name: FC_L, EBITDA: tot("ebitda", FC) }],
    why: `Walks budget EBITDA to the forecast one ${BL.toLowerCase()} at a time`, pages: ["/", "/consolidation", "/scenarios", "/pnl"] });

  // 16. Growth bridge prior year → forecast by business line
  add({ key: "growth-bridge", title: `Revenue bridge: PY → FC`, type: "waterfall", xKey: "name", seriesNames: ["Revenue"],
    rows: [{ name: PY_L, Revenue: tot("rev", PY) }, ...catsBy.map(c => ({ name: short(c, 14), Revenue: g(revFcCat, c) - g(revPyCat, c) })), { name: FC_L, Revenue: tot("rev", FC) }],
    why: "Which lines delivered the year-on-year growth", pages: ["/revenue", "/", "/targets"] });

  // 17. Closed vs open months per business line — how much of the year is still to deliver
  const last = meta.lastActualMonth;
  const closed = by("rev", FC, cat, f => f[3] <= last), open = by("rev", FC, cat, f => f[3] > last);
  if (last > 0 && last < 12) add({ key: "ytd-open", title: `Delivered vs still to deliver`, type: "stacked-bar", xKey: "name", seriesNames: ["Closed months", "Open months"],
    rows: catsBy.map(c => ({ name: short(c), "Closed months": g(closed, c), "Open months": g(open, c) })),
    why: "Shows how much of each line's landing still depends on the open months", pages: ["/revenue", "/", "/workflow"] });

  // 18. Revenue share by business line — rose
  add({ key: "bl-rose", title: `Revenue share by ${BL}`, type: "rose", xKey: "name", seriesNames: [FC_L],
    rows: catsBy.map(c => ({ name: short(c), [FC_L]: Math.max(0, g(revFcCat, c)) })),
    why: "Share encoded by radius — a compact portfolio header", pages: ["/", "/revenue"] });

  // 19. EBITDA margin vs budget per entity — clustered column
  const ebFcEnt = by("ebitda", FC, ent), ebBuEnt = by("ebitda", BU, ent);
  add({ key: "ent-ebitda", title: `EBITDA margin % by ${EN}`, type: "clustered-column", xKey: "name", seriesNames: [BU_L, FC_L], pctFmt: true,
    rows: entsBy.map(e => ({ name: short(e), [BU_L]: m(g(ebBuEnt, e), g(revBuEnt, e)), [FC_L]: m(g(ebFcEnt, e), g(revFcEnt, e)) })),
    why: `Profitability of each ${EN.toLowerCase()} against its own budget`, pages: ["/consolidation", "/", "/financial-statements", "/opex"] });

  // 20. Business line ranking through the year — bump
  const monthly = by("rev", FC, f => `${f[3]}|${cat(f)}`);
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  if (cats.length >= 3) add({ key: "bl-bump", title: `${BL} ranking by month`, type: "bump", xKey: "name", seriesNames: catsBy.map(c => short(c)),
    rows: MON.map((mo, i) => ({ name: mo, ...Object.fromEntries(catsBy.map(c => [short(c), g(monthly, `${i + 1}|${c}`)])) })),
    why: "Whether the order of the business lines changes through the season", pages: ["/revenue", "/"] });

  // 21. Seasonality heatmap — business line × month, index to average month
  add({ key: "season-heat", title: `Seasonality index by month`, type: "heatmap", xKey: "name", seriesNames: catsBy.map(c => short(c)), pctFmt: true,
    rows: MON.map((mo, i) => ({ name: mo, ...Object.fromEntries(catsBy.map(c => { const avg = g(revFcCat, c) / 12; return [short(c), avg ? r1((g(monthly, `${i + 1}|${c}`) / avg) * 100) : 0]; })) })),
    why: "100 = an average month; shows peaks and troughs per line for phasing", pages: ["/revenue", "/headcount", "/cogs"] });

  // 22. Entity share of group — treemap
  add({ key: "ent-tree", title: `Revenue map: ${EN} × ${BL}`, type: "treemap", xKey: "name", seriesNames: catsBy.map(c => short(c)),
    rows: entsBy.map(e => ({ name: short(e), ...Object.fromEntries(catsBy.map(c => [short(c), Math.max(0, g(revFcCE, `${c}|${e}`))])) })),
    why: "Area by size: the biggest entity × business-line blocks are obvious at a glance", pages: ["/consolidation", "/", "/revenue"] });

  return views;
}

// Lead views per board (FP&A reading order); remaining tagged views follow, then the rest.
const PRIORITY: Record<string, string[]> = {
  "/": ["pl-walk", "portfolio", "bl-versions", "ebitda-bridge", "var-heat", "bl-sunburst"],
  "/revenue": ["bl-versions", "growth-bridge", "bl-x-ent", "season-heat", "bl-variance", "ytd-open"],
  "/targets": ["bl-variance", "cell-pareto", "portfolio", "growth-bridge", "bl-versions", "bl-rose"],
  "/cogs": ["gm-slope", "cost-structure", "portfolio", "gm-radar", "cost-var", "season-heat"],
  "/opex": ["cost-var", "opex-ent", "cost-structure", "ent-ebitda", "pl-walk", "ebitda-bridge"],
  "/consolidation": ["ent-tree", "ent-dumbbell", "ent-ebitda", "bl-x-ent", "ebitda-bridge", "opex-ent"],
  "/pnl": ["pl-walk", "ebitda-bridge", "ent-ebitda", "gm-slope", "cost-var", "bl-versions"],
  "/financial-statements": ["pl-walk", "ent-ebitda", "ebitda-bridge", "cost-structure", "gm-slope", "ent-tree"],
  "/scenarios": ["ebitda-bridge", "portfolio", "pl-walk", "gm-radar", "cost-var", "bl-variance"],
  "/workflow": ["var-heat", "bl-variance", "cost-var", "ytd-open", "ent-dumbbell", "cell-pareto"],
  "/headcount": ["season-heat", "opex-ent", "cost-structure", "ent-ebitda", "bl-bump", "cost-var"],
  "/agency-margin": ["gm-radar", "portfolio", "gm-slope", "cost-structure", "var-heat", "cell-pareto"],
};

/** Views for a page: its lead views first, then other relevant ones, then the rest (so every page has variety). */
export function viewsForPage(views: FpaView[], path: string): FpaView[] {
  const p = path.replace(/\/+$/, "") || "/";
  const lead = (PRIORITY[p] || []).map(k => views.find(v => v.key === k)).filter((v): v is FpaView => !!v);
  const hit = (v: FpaView) => !lead.includes(v) && (v.pages.includes(p) || v.pages.includes("*"));
  return [...lead, ...views.filter(hit), ...views.filter(v => !lead.includes(v) && !hit(v))];
}
