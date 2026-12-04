// ═══════════════════════════════════════════════════════════════════════
// SDP v5.0 — Phase 5C step 1: export the active IndustryConfig for the seed generator
// Usage: npx tsx db/export-seed-config.ts > db/seed-config.json
// Single source of truth: src/lib/industry-config-data.ts (the active config).
// ═══════════════════════════════════════════════════════════════════════
import { CONFIG } from "../src/lib/industry-config-data";

const C = CONFIG;
const bus = C.dimensions.secondary.values;
const seasonalityByBu: Record<string, number[]> = {};
for (const bu of bus) {
  const s = C.pxqData?.[bu]?.seasonality;
  seasonalityByBu[bu] = Array.isArray(s) && s.length === 12 ? s : Array(12).fill(1);
}

// S&M / G&A / R&D split — same derivation as statement-cube.ts
const t = { sm: 0, ga: 0, rd: 0 };
for (const cc of C.opex.costCenters) {
  const cost = [...cc.hcLines, ...cc.nonHcLines].reduce((s, l) => s + (l.baseCost || 0), 0);
  if (/r&d|research|development|clinical|engineering|\bit\b|technology|digital|software|data/i.test(cc.label)) t.rd += cost;
  else if (/sales|marketing|commercial|selling|field|distribution|front office|branch|fundraising|investor relations|customer acquisition/i.test(cc.label)) t.sm += cost;
  else t.ga += cost;
}
const tot = t.sm + t.ga + t.rd;
const opexSplit = tot <= 0 || t.sm === 0 ? { sm: 0.33, ga: 0.44, rd: 0.23 } : { sm: t.sm / tot, ga: t.ga / tot, rd: t.rd / tot };

const dims = (["primary", "secondary", "tertiary", "quaternary", "quinary", "senary"] as const)
  .map(k => ({ key: k, def: C.dimensions[k] }))
  .filter(d => d.def && d.def.values.length > 0)
  .map(d => ({ key: d.key, label: d.def!.label, values: d.def!.values }));

const out = {
  cogsVersionMult: (C as any).cogsVersionMult || {},
  nonopRatios: (C as any).nonopRatios || null,
  cfRatios: (C as any).cfRatios || null,
  forecastOpenMonthCogsMult: (C as any).forecastOpenMonthCogsMult || {},
  tradeDeductionPctByVersion: (C as any).tradeDeductionPctByVersion || {},
  tradeDeductionPctByBu: (C as any).tradeDeductionPctByBu || {},
  opexByVersion: (C as any).opexByVersion || {},
  seasonalityByVersion: (C as any).seasonalityByVersion || {},
  grossSeasonalityByVersion: (C as any).grossSeasonalityByVersion || {},   // seed only: written vs earned phasing
  entitySharesByVersion: (C as any).entitySharesByVersion || {},
  company: C.company,
  fiscalYearStartMonth: (C as any).fiscalYearStartMonth || 1,   // see src/lib/fiscal.ts
  fiscalYearNaming: (C as any).fiscalYearNaming || "end",     // "start" = named after the start year (FY_NAME_OFFSET)
  currentYear: C.fiscalYear.currentYear,
  industryId: C.industry.id,
  currency: C.currency.code,
  dimensions: dims,
  coa: C.coa,
  cogsShares: C.cogs.categories.map(c => c.share),
  opexSplit,
  financials: C.financials,
  bsRatios: C.bsRatios,
  seasonalityByBu,
  versions: C.versions,
  // Row ids used by the planning pages (for db/12b-generator.js)
  buProducts: C.buProducts || {},
  // Entity -> region (seed-generator MAP_GRAIN_REGION; 61_full_grain_split fills DIM_QUATERNARY 1:1 from it)
  entityMetadata: (C as any).entityMetadata || {},
  budgetYear: (C as any).budgetYear,   // optional: planning-calendar year (defaults to 2026)                              // GL actuals at service-line grain
  sourceSystem: (C as any).sourceSystem || "ERP",              // source ERP / GL label (set per customer)
  pxqBus: bus.slice(0, 6).filter(b => !!C.pxqData?.[b]),     // planning-constants PXQ_PRODUCTS (all BUs, max 6)
  //                                   // planning-constants PXQ_PRODUCTS
  cogsCategories: C.cogs.categories.map(c => c.label),       // cogs page COST_CATEGORIES
  opexCostCenters: C.opex.costCenters.map(cc => ({ code: cc.code, label: cc.label, hc: cc.hcLines.length, nhc: cc.nonHcLines.length })),
};
console.log(JSON.stringify(out, null, 1));
