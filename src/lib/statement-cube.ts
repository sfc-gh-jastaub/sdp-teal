// ═══════════════════════════════════════════════════════════════
// STATEMENT CUBE — Multi-dimensional IS/BS/CF data generator
// Generates values at entity × brand × version granularity.
// All industry-specific data now sourced from IndustryConfig.
// ═══════════════════════════════════════════════════════════════

import { LEGAL_ENTITIES, BUSINESS_UNITS, PRODUCT_LINES } from "./planning-constants";
import { computeDerivedAccounts } from "./account-hierarchy";
import { CONFIG } from "./industry-config-data";

// ─── TYPES ───────────────────────────────────────────────────

export interface StatementCell {
  entity: string;
  brand: string;
  version: string;
  accountId: string;
  amount: number;
}

export type StatementCube = StatementCell[];

export interface StatementAccount {
  id: string;
  label: string;
  level: number;
  isGroup: boolean;
  source: "gl" | "calc";
  formula: string;
  isPct?: boolean;
  statement: "IS" | "BS" | "CF";
  children?: string[];
}

// ─── COA ACCOUNTS (from IndustryConfig) ──────────────────────

export const IS_ACCOUNTS: StatementAccount[] = CONFIG.coa.is.map(a => ({
  ...a, statement: "IS" as const,
}));

export const BS_ACCOUNTS: StatementAccount[] = CONFIG.coa.bs.map(a => ({
  ...a, statement: "BS" as const,
}));

export const CF_ACCOUNTS: StatementAccount[] = CONFIG.coa.cf.map(a => ({
  ...a, statement: "CF" as const,
}));

// ─── VERSION GROWTH ASSUMPTIONS (from IndustryConfig) ────────
const VERSION_IDS = Object.keys(CONFIG.financials.versionMultipliers);

const VERSION_REVENUE_MULT: Record<string, number> = CONFIG.financials.versionMultipliers;

const BRAND_GROWTH_DELTA: Record<string, Record<string, number>> = CONFIG.financials.buGrowthDeltas;

// ─── BASE AMOUNTS (from IndustryConfig, in base currency) ────
const BRAND_BASE_REVENUE: Record<string, number> = Object.fromEntries(
  Object.entries(CONFIG.financials.buRevenues).map(([bu, rev]) => [bu, rev / 1_000_000])
);

// Entity market weight per BU
const ENTITY_WEIGHT: Record<string, Record<string, number>> = CONFIG.financials.buEntityShares;

// Cost structure per BU
const BRAND_COGS_PCT: Record<string, number> = CONFIG.financials.buCogsPct;

// OpEx breakdown — derive from config ratios
// S&M, G&A, R&D split estimated from opex cost center structure
const _totalOpexPct = CONFIG.financials.aopOpexPct;
const BRAND_SM_PCT: Record<string, number> = {};
const BRAND_GA_PCT: Record<string, number> = {};
const BRAND_PD_PCT: Record<string, number> = {};
const BRAND_DA_PCT: Record<string, number> = CONFIG.financials.buDaPct;

// Split S&M / G&A / R&D from config cost-center labels + base costs (fallback 0.33/0.44/0.23)
const _opexSplit = (() => {
  const t = { sm: 0, ga: 0, rd: 0 };
  for (const cc of CONFIG.opex.costCenters) {
    const cost = [...cc.hcLines, ...cc.nonHcLines].reduce((s, l) => s + (l.baseCost || 0), 0);
    if (/r&d|research|development|clinical|engineering|\bit\b|technology|digital|software|data/i.test(cc.label)) t.rd += cost;
    else if (/sales|marketing|commercial|selling|field|distribution|front office|branch|fundraising|investor relations|customer acquisition/i.test(cc.label)) t.sm += cost;
    else t.ga += cost;
  }
  const total = t.sm + t.ga + t.rd;
  if (total <= 0 || t.sm === 0) return { sm: 0.33, ga: 0.44, rd: 0.23 };
  return { sm: t.sm / total, ga: t.ga / total, rd: t.rd / total };
})();

for (const bu of CONFIG.dimensions.secondary.values) {
  const opexPct = CONFIG.financials.buOpexPct[bu] || _totalOpexPct;
  BRAND_SM_PCT[bu] = opexPct * _opexSplit.sm;
  BRAND_GA_PCT[bu] = opexPct * _opexSplit.ga;
  BRAND_PD_PCT[bu] = opexPct * _opexSplit.rd;
}

// COGS sub-decomposition from config
const _cogsCatShares = CONFIG.cogs.categories.map(c => c.share);
const _cogsMatShare = _cogsCatShares[0] || 0.555;
const _cogsLabShare = _cogsCatShares[1] || 0.220;

// BS ratios from config
const _bsRatios = CONFIG.bsRatios;
const _taxRate = CONFIG.financials.effectiveTaxRate;
const _tradeDeductionPct = CONFIG.financials.tradeDeductionPct;
// Optional CONFIG.cfRatios (share of net revenue): other working-capital outflow and acquisitions
const _cfR = { dwcPct: 0.025, acqPct: 0.011, ...((CONFIG as any).cfRatios || {}) };
// Optional CONFIG.nonopRatios (share of net revenue) — e.g. net-cash companies with a positive interest result
const _nonop: { interestIncome: number; interestExpense: number; other: number; byVersion?: Record<string, Partial<{ interestIncome: number; interestExpense: number; other: number }>> } =
  { interestIncome: 0.002, interestExpense: 0.0105, other: -0.0021, ...((CONFIG as any).nonopRatios || {}) };

// ─── CUBE GENERATION ────────────────────────────────────────

let _statementCube: StatementCube | null = null;

function generateStatementCube(): StatementCube {
  const cube: StatementCube = [];
  const entities = LEGAL_ENTITIES.filter(e => e !== "ALL");
  const brands = BUSINESS_UNITS.filter(b => b !== "ALL");

  for (const brand of brands) {
    const baseRevM = BRAND_BASE_REVENUE[brand];
    if (baseRevM === undefined || baseRevM === 0) continue;
    const baseRev = baseRevM * 1_000_000;
    const cogsPct = BRAND_COGS_PCT[brand] || CONFIG.financials.aopCogsPct;
    const smPct = BRAND_SM_PCT[brand] || 0.053;
    const gaPct = BRAND_GA_PCT[brand] || 0.074;
    const pdPct = BRAND_PD_PCT[brand] || 0.037;
    const daPct = BRAND_DA_PCT[brand] || 0.063;

    for (const entity of entities) {
      const entityWt = ENTITY_WEIGHT[brand] ? (ENTITY_WEIGHT[brand][entity] ?? 0) : 0.33;   // missing entity in a defined row = 0 (matches seed-generator)
      if (entityWt === 0) continue;

      for (const version of VERSION_IDS) {
        const vMult = VERSION_REVENUE_MULT[version] || 1.0;
        const brandDelta = BRAND_GROWTH_DELTA[brand]?.[version] || 0;
        const growthMult = vMult + brandDelta;

        const rev = Math.round(baseRev * entityWt * growthMult);
        // Optional GTN rate by BU (e.g. 0 for royalty income) or by version (CONFIG.tradeDeductionPctByBu / ByVersion)
        const tdp = ((CONFIG as any).tradeDeductionPctByBu?.[brand] as number | undefined)
          ?? ((CONFIG as any).tradeDeductionPctByVersion?.[version] as number | undefined) ?? _tradeDeductionPct;
        const grossRev = Math.round(rev * (1 + tdp));
        const deductions = rev - grossRev;

        // COGS
        // Optional version-specific impairment/COGS multiplier: CONFIG.cogsVersionMult[bu][versionKey] (e.g. a credit shock in the reforecast)
        const cogsVMult = ((CONFIG as any).cogsVersionMult?.[brand]?.[version] as number | undefined) ?? 1;
        const cogs = -Math.round(rev * cogsPct * cogsVMult);
        const cogsBS = -Math.round(rev * cogsPct); // balance-sheet ratios stay on the unstressed cost base
        const cogsMat = Math.round(cogs * _cogsMatShare);
        const cogsLab = Math.round(cogs * _cogsLabShare);
        const cogsOh = cogs - cogsMat - cogsLab;

        // OpEx
        // Optional function OpEx as share of revenue by version: CONFIG.opexByVersion[versionKey] = { sm, ga, rd }
        const ov = (CONFIG as any).opexByVersion?.[version] as { sm: number; ga: number; rd: number } | undefined;
        const sm = -Math.round(rev * (ov ? ov.sm : smPct));
        const ga = -Math.round(rev * (ov ? ov.ga : gaPct));
        const pd = -Math.round(rev * (ov ? ov.rd : pdPct));
        const da = -Math.round(rev * daPct);

        // Non-operating
        const nr = { ..._nonop, ...(_nonop.byVersion?.[version] || {}) };   // optional per-version override
        const interestIncome = Math.round(rev * nr.interestIncome);
        const interestExpense = -Math.round(rev * nr.interestExpense);
        const otherNonop = Math.round(rev * nr.other);

        // Tax
        const gp = rev + cogs;
        const opexExcl = sm + ga + pd;
        const ebitda = gp + opexExcl;
        const ebit = ebitda + da;
        const nonop = interestIncome + interestExpense + otherNonop;
        const ebt = ebit + nonop;
        const tax = -Math.round(Math.max(0, ebt) * _taxRate);

        const push = (accountId: string, amount: number) => cube.push({ entity, brand, version, accountId, amount });

        push("rev-gross", grossRev);
        push("rev-ded", deductions);
        push("cogs-mat", cogsMat);
        push("cogs-lab", cogsLab);
        push("cogs-oh", cogsOh);
        push("opex-sm", sm);
        push("opex-rd", pd);
        push("opex-ga", ga);

        push("da", da);
        push("da-plants", Math.round(da * 0.60));
        push("da-facilities", Math.round(da * 0.25));
        push("da-tech", Math.round(da * 0.15));
        push("nonop-ii", interestIncome);
        push("nonop-ie", interestExpense);
        push("nonop-oth", otherNonop);
        push("tax", tax);

        // ── Balance Sheet ──
        const ar = Math.round(rev * (_bsRatios.dso / 365));
        const inv = Math.round(Math.abs(cogsBS) * (_bsRatios.dio / 365));
        const cash = Math.round(rev * 0.126);
        const prepaid = Math.round(rev * 0.042);
        const ppeGross = Math.round(rev * _bsRatios.ppeToRevenue);
        const accumDep = -Math.round(ppeGross * 0.40);
        const intangibles = Math.round(rev * 0.442);
        const otherNca = Math.round(rev * 0.147);
        const ap = Math.round(Math.abs(cogsBS) * (_bsRatios.dpo / 365));
        const accrued = Math.round(rev * 0.016);
        const stDebt = Math.round(rev * 0.084);
        const defRev = Math.round(rev * 0.095);
        const ltDebt = Math.round(rev * 0.337);
        const defTax = Math.round(rev * 0.089);
        const otherNcl = Math.round(rev * 0.137);
        const totalAssets = cash + ar + inv + prepaid + (ppeGross + accumDep) + intangibles + otherNca;
        const totalLiab = ap + accrued + stDebt + defRev + ltDebt + defTax + otherNcl;
        const equity = totalAssets - totalLiab;
        const shareCap = Math.round(equity * 0.30);
        const retained = Math.round(equity * 0.68);
        const oci = equity - shareCap - retained;

        push("bs-cash", cash);
        push("bs-ar", ar);
        push("bs-inv", inv);
        push("bs-inv-rm", Math.round(inv * 0.40));
        push("bs-inv-wip", Math.round(inv * 0.25));
        push("bs-inv-fg", Math.round(inv * 0.35));
        push("bs-prepaid", prepaid);
        push("bs-ppe-gross", ppeGross);
        push("bs-accum-dep", accumDep);
        push("bs-intangibles", intangibles);
        push("bs-other-nca", otherNca);
        push("bs-ap", ap);
        push("bs-accrued", accrued);
        push("bs-st-debt", stDebt);
        push("bs-def-rev", defRev);
        push("bs-lt-debt", ltDebt);
        push("bs-def-tax", defTax);
        push("bs-other-ncl", otherNcl);
        push("bs-share-cap", shareCap);
        push("bs-retained", retained);
        push("bs-oci", oci);

        // ── Cash Flow ──
        const ni = ebt + tax;
        const cfDar = -Math.round(ar * 0.02);
        const cfDinv = -Math.round(inv * 0.015);
        const cfDap = Math.round(ap * 0.01);
        const cfDwc = -Math.round(rev * _cfR.dwcPct);
        const cfCapex = -Math.round(rev * _bsRatios.capexToRevenue);
        const cfDisposals = 0;
        const cfAcq = -Math.round(rev * _cfR.acqPct);
        const cfDebt = -Math.round(rev * _bsRatios.debtRepaymentPct);
        const cfEquity = 0;
        const cfDiv = -Math.round(rev * _bsRatios.dividendPct);

        push("cf-ni", ni);
        push("cf-da", -da);
        push("cf-dar", cfDar);
        push("cf-dinv", cfDinv);
        push("cf-dap", cfDap);
        push("cf-dwc", cfDwc);
        push("cf-capex", cfCapex);
        push("cf-disposals", cfDisposals);
        push("cf-acq", cfAcq);
        push("cf-debt", cfDebt);
        push("cf-equity", cfEquity);
        push("cf-div", cfDiv);
        // Opening cash is derived so closing cash (opening + net change) ties to BS cash
        const cfNet = ni - da + cfDar + cfDinv + cfDap + cfDwc
          + cfCapex + cfDisposals + cfAcq + cfDebt + cfEquity + cfDiv;
        push("cf-beg-cash", cash - cfNet);
      }
    }
  }

  return cube;
}

function getCube(): StatementCube {
  if (!_statementCube) {
    _statementCube = generateStatementCube();
    if (_statementCube.length === 0) {
      console.error("[STATEMENT-CUBE] Cube is EMPTY.");
    }
  }
  return _statementCube;
}

// ─── QUERY + AGGREGATION ────────────────────────────────────

export interface StatementFilter {
  entities: string[];
  brands: string[];
  version: string;
  currency?: string;
}

function isAllFilter(arr: string[]): boolean {
  return arr.length === 0 || (arr.length === 1 && arr[0] === "ALL");
}

export function queryStatements(filter: StatementFilter): Record<string, number> {
  const cube = getCube();

  const filtered = cube.filter(cell => {
    if (cell.version !== filter.version) return false;
    if (!isAllFilter(filter.entities) && !filter.entities.includes(cell.entity)) return false;
    if (!isAllFilter(filter.brands) && !filter.brands.includes(cell.brand)) return false;
    return true;
  });

  const leafSums: Record<string, number> = {};
  for (const cell of filtered) {
    leafSums[cell.accountId] = (leafSums[cell.accountId] || 0) + cell.amount;
  }

  // v5.0: currency parameter is accepted for API compatibility.
  // Client-side translation is a pass-through (server does the heavy lifting).
  // When currency is specified and differs from functional, values are expected
  // to have been pre-translated by PROC_TRANSLATE_CURRENCY on the server side.

  return computeDerivedAccounts(leafSums);
}

export function queryAllVersions(entities: string[], brands: string[]): Record<string, Record<string, number>> {
  const result: Record<string, Record<string, number>> = {};
  for (const ver of VERSION_IDS) {
    result[ver] = queryStatements({ entities, brands, version: ver });
  }
  return result;
}
