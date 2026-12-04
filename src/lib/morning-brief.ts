// Morning Brief (Executive Dashboard → Cortex CFO Advisor): structured content for the
// card layout in cfo-advisor-panel.tsx. Every figure derives from CONFIG so the brief
// matches the seeded plan (Q3 Forecast vs Budget by line of business).
import { CONFIG } from "@/lib/industry-config-data";

export type Tone = "favorable" | "unfavorable" | "neutral";
export interface BriefKpi { label: string; value: string; sub: string; tone: Tone }
export interface BriefMovement { label: string; forecast: string; delta: string; pct: string; share: number; tone: Tone }
export interface BriefDecision { title: string; detail: string; href: string }
export interface MorningBrief {
  greeting: string;
  headline: string;
  version: string;
  target: string;
  fiscalYear: number;
  kpis: BriefKpi[];
  movementsTitle: string;
  movements: BriefMovement[];
  decisions: BriefDecision[];
}

const F = CONFIG.financials;
const SYM = CONFIG.currency.symbol || `${CONFIG.currency.code} `;
const FY = CONFIG.fiscalYear.currentYear;
const FCL = CONFIG.versions.find(v => v.type === "FORECAST")?.label ?? "Forecast";
const TGL = CONFIG.versions.find(v => v.type === "TARGET")?.label ?? "Budget";
const BUS = CONFIG.dimensions.secondary.values;
const BU_L = CONFIG.dimensions.secondary.label;
const QF = F.versionMultipliers["reforecast-q3"] ?? 1;
const QB = F.versionMultipliers["aop-fy26"] ?? 1;
const isLabel = (id: string, fb: string) => (CONFIG.coa.is.find(a => a.id === id)?.label ?? fb).replace(/ %$/, "");
const REV_L = isLabel("rev", "Revenue").replace(/^Total /, "");
const GM_L = isLabel("gp-pct", "Gross Margin");
const EBIT_L = isLabel("ebit-pct", "EBIT Margin");

/** $11.67B / $412.3M — compact money */
export const money = (v: number) => {
  const a = Math.abs(v);
  return a >= 1e9 ? `${SYM}${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${SYM}${(a / 1e6).toFixed(1)}M` : `${SYM}${Math.round(a).toLocaleString()}`;
};
/** Signed money / percent with a true minus sign */
export const signedMoney = (v: number) => `${v >= 0 ? "+" : "−"}${money(v)}`;
export const signedPct = (v: number, d = 1) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(d)}%`;
const tone = (v: number): Tone => (Math.abs(v) < 1e-9 ? "neutral" : v > 0 ? "favorable" : "unfavorable");

export function buildMorningBrief(): MorningBrief {
  const rows = BUS.map(bu => {
    const base = F.buRevenues[bu] || 0;
    const bud = base * (QB + (F.buGrowthDeltas[bu]?.["aop-fy26"] || 0));
    const fc = base * (QF + (F.buGrowthDeltas[bu]?.["reforecast-q3"] || 0));
    return { bu, bud, fc, d: fc - bud };
  });
  const totB = rows.reduce((s, r) => s + r.bud, 0);
  const totF = rows.reduce((s, r) => s + r.fc, 0);
  const vsPct = totB ? (totF / totB - 1) * 100 : 0;
  const sorted = [...rows].sort((a, b) => a.d - b.d);          // most adverse first
  const worst = sorted[0];
  const maxAbs = Math.max(...rows.map(r => Math.abs(r.d)), 1);
  const allBehind = rows.every(r => r.d < 0);

  const daPct = (() => { const v = Object.values(F.buDaPct || {}) as number[]; return v.length ? v.reduce((x, y) => x + y, 0) / v.length : 0; })();
  const gm = F.aopGrossMarginPct * 100;
  const ebit = Math.max(0, 1 - F.aopCogsPct - F.aopOpexPct - daPct) * 100;

  const gap = totF - totB;
  const headline = `${REV_L} is landing at ${money(totF)} in the ${FCL}, ${money(gap)} (${Math.abs(vsPct).toFixed(1)}%) ${gap < 0 ? "below" : "above"} ${TGL}`
    + (allBehind ? ` — every ${BU_L.toLowerCase()} is behind plan, led by ${worst.bu}.` : `, with ${worst.bu} the largest drag.`);

  return {
    greeting: `Good morning, ${CONFIG.company.cfo.split(" ")[0]}`,
    headline,
    version: FCL,
    target: TGL,
    fiscalYear: FY,
    kpis: [
      { label: REV_L, value: money(totF), sub: `${signedPct(vsPct)} vs ${TGL} ${money(totB)}`, tone: tone(vsPct) },
      { label: `Gap to ${TGL}`, value: signedMoney(gap), sub: `${worst.bu} ${signedMoney(worst.d)}`, tone: tone(gap) },
      { label: GM_L, value: `${gm.toFixed(1)}%`, sub: `${TGL} FY${FY}`, tone: "neutral" },
      { label: EBIT_L, value: `${ebit.toFixed(1)}%`, sub: `${TGL} FY${FY}`, tone: "neutral" },
    ],
    movementsTitle: `${FCL} vs ${TGL} by ${BU_L.toLowerCase()}`,
    movements: sorted.map(r => ({
      label: r.bu,
      forecast: money(r.fc),
      delta: signedMoney(r.d),
      pct: r.bud ? signedPct((r.fc / r.bud - 1) * 100) : "—",
      share: Math.abs(r.d) / maxAbs,
      tone: tone(r.d),
    })),
    decisions: [
      { title: `Approve the ${FCL} overlay`, detail: `Locks the ${money(totF)} landing for the board pack`, href: "/workflow" },
      { title: `${worst.bu} recovery plan`, detail: `Closes up to ${money(worst.d)} of the gap`, href: "/revenue" },
      { title: "Downside scenario review", detail: "Medical inflation and Mainland China bancassurance stress", href: "/scenarios" },
    ],
  };
}

/** Plain-text version (summary bar, static Pages build, narrative consumers) */
export function morningBriefText(b: MorningBrief = buildMorningBrief()): string {
  return [
    `${b.greeting}. Here is your FY${b.fiscalYear} snapshot.`,
    `**${b.kpis[0].label}** ${b.kpis[0].value} in the ${b.version} (${b.kpis[0].sub}).`,
    `**${b.kpis[2].label}** ${b.kpis[2].value}; **${b.kpis[3].label}** ${b.kpis[3].value} (${b.target}).`,
    `**Key movements:**\n${b.movements.map(m => `• ${m.label}: ${m.delta} (${m.pct}) vs ${b.target}`).join("\n")}`,
    `**Pending your decision:** ${b.decisions.map(d => d.title).join(", ")}.`,
  ].join("\n\n");
}
