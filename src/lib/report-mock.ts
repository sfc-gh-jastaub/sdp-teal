// Report Mock Data — generates report-compatible data from statement-cube
// Used as fallback when Snowflake tables are empty or don't exist yet.
// This ensures reports show data immediately after configuration, without requiring DB seeding.

import { queryStatements, IS_ACCOUNTS, BS_ACCOUNTS, CF_ACCOUNTS } from "./statement-cube";
import { LEGAL_ENTITIES, BUSINESS_UNITS, PRODUCT_LINES } from "./planning-constants";
import { REPORT_PRODUCT_LINES } from "./page-content";
import { CONFIG } from "./industry-config-data";
const FCL = CONFIG.versions.find(v => v.type === "FORECAST")?.label ?? "Forecast";
const CY = CONFIG.fiscalYear.currentYear;

const _fy = CONFIG.fiscalYear.currentYear;
const _fyPrior = _fy - 1;
const _fyPP = _fy - 2;

// Map statement-cube account IDs to DIM_ACCOUNT codes used by reports
export const CUBE_TO_REPORT: Record<string, string> = {
  "rev-gross": "1100", "rev-ded": "1200",
  "cogs-mat": "2100", "cogs-lab": "2200", "cogs-oh": "2300",
  "opex-sm": "3100", "opex-rd": "3200", "opex-ga": "3300",
  "da": "3400",
  "nonop-ii": "3810", "nonop-ie": "3820", "nonop-oth": "3850",
  "tax": "3910",
};

export const REPORT_ACCOUNTS = [
  { code: "1000", name: (CONFIG.coa.is.find(a => a.id === "rev")?.label ?? "Revenue").replace(/^Total /, ""), section: "IS", parent: null as string | null, isLeaf: false, sign: "NATURAL", sort: 10 },
  { code: "1100", name: "Gross Sales", section: "IS", parent: "1000", isLeaf: false, sign: "NATURAL", sort: 11 },
  ...REPORT_PRODUCT_LINES.map((pl, i) => ({ code: pl.code, name: pl.name, section: "IS" as const, parent: "1100", isLeaf: true, sign: "NATURAL" as const, sort: 12 + i })),
  { code: "1200", name: "Revenue Deductions", section: "IS", parent: "1000", isLeaf: true, sign: "REVERSED", sort: 18 },
  { code: "2000", name: "Cost of Revenue", section: "IS", parent: null, isLeaf: false, sign: "REVERSED", sort: 20 },
  { code: "2100", name: "Direct Materials & Commodities", section: "IS", parent: "2000", isLeaf: true, sign: "REVERSED", sort: 21 },
  { code: "2200", name: "Manufacturing & Conversion", section: "IS", parent: "2000", isLeaf: true, sign: "REVERSED", sort: 22 },
  { code: "2300", name: "Logistics & Distribution", section: "IS", parent: "2000", isLeaf: true, sign: "REVERSED", sort: 23 },
  { code: "2500", name: "Gross Profit", section: "IS", parent: null, isLeaf: false, sign: "NATURAL", sort: 30 },
  { code: "3000", name: "Operating Expenses", section: "IS", parent: null, isLeaf: false, sign: "REVERSED", sort: 40 },
  { code: "3100", name: "Sales & Marketing", section: "IS", parent: "3000", isLeaf: true, sign: "REVERSED", sort: 41 },
  { code: "3200", name: "R&D / Product Development", section: "IS", parent: "3000", isLeaf: true, sign: "REVERSED", sort: 42 },
  { code: "3300", name: "General & Administrative", section: "IS", parent: "3000", isLeaf: true, sign: "REVERSED", sort: 43 },
  { code: "3400", name: "Depreciation & Amortization", section: "IS", parent: null, isLeaf: true, sign: "REVERSED", sort: 50 },
  { code: "3500", name: "EBITDA", section: "IS", parent: null, isLeaf: false, sign: "NATURAL", sort: 55 },
  { code: "3700", name: "Management Operating Profit", section: "IS", parent: null, isLeaf: false, sign: "NATURAL", sort: 60 },
  { code: "3800", name: "Non-Operating Items", section: "IS", parent: null, isLeaf: false, sign: "NATURAL", sort: 70 },
  { code: "3810", name: "Interest Income", section: "IS", parent: "3800", isLeaf: true, sign: "NATURAL", sort: 71 },
  { code: "3820", name: "Interest Expense", section: "IS", parent: "3800", isLeaf: true, sign: "REVERSED", sort: 72 },
  { code: "3850", name: "Other Non-Operating", section: "IS", parent: "3800", isLeaf: true, sign: "REVERSED", sort: 73 },
  { code: "3900", name: "EBT", section: "IS", parent: null, isLeaf: false, sign: "NATURAL", sort: 80 },
  { code: "3910", name: "Income Tax", section: "IS", parent: null, isLeaf: true, sign: "REVERSED", sort: 81 },
  { code: "3920", name: "Net Income", section: "IS", parent: null, isLeaf: false, sign: "NATURAL", sort: 90 },
];

function getActualsAndPlan() {
  const actuals = queryStatements({ entities: ["ALL"], brands: ["ALL"], version: "actuals" });
  const plan = queryStatements({ entities: ["ALL"], brands: ["ALL"], version: "aop-fy26" });
  const aMap: Record<string, number> = {};
  const pMap: Record<string, number> = {};
  for (const [cubeId, reportCode] of Object.entries(CUBE_TO_REPORT)) {
    aMap[reportCode] = (aMap[reportCode] || 0) + (actuals[cubeId] || 0);
    pMap[reportCode] = (pMap[reportCode] || 0) + (plan[cubeId] || 0);
  }
  computeSubtotals(aMap);
  computeSubtotals(pMap);
  return { aMap, pMap };
}

// P&L subtotal formulas — used by reports AND by Formula Explorer.
// Each entry: target account code → array of [code, sign] pairs.
// Phase 4C customizes this alongside REPORT_ACCOUNTS for each industry.
export const REPORT_FORMULAS: Record<string, Array<[string, "+" | "-"]>> = {
  "1100": [],  // AGG — grid total row; sums product-line children dynamically
  "1000": [["1100", "+"], ["1200", "+"]],
  "2000": [["2100", "+"], ["2200", "+"], ["2300", "+"]],
  "2500": [["1000", "+"], ["2000", "-"]],
  "3000": [["3100", "+"], ["3200", "+"], ["3300", "+"]],
  "3500": [["2500", "+"], ["3000", "-"]],
  "3700": [["3500", "+"], ["3400", "-"]],
  "3800": [["3810", "+"], ["3820", "-"], ["3850", "+"]],
  "3900": [["3700", "+"], ["3800", "+"]],
  "3920": [["3900", "+"], ["3910", "-"]],
};

export function computeSubtotals(m: Record<string, number>) {
  for (const [target, components] of Object.entries(REPORT_FORMULAS)) {
    m[target] = components.reduce((sum, [code, sign]) => {
      return sum + (sign === "+" ? (m[code] || 0) : -(m[code] || 0));
    }, 0);
  }
}

function pct(a: number, b: number) { return b !== 0 ? ((a - b) / Math.abs(b)) * 100 : 0; }
function spark(annual: number) { const b = annual / 12; return [0.92, 0.95, 0.98, 1.0, 1.02, 1.04].map(m => Math.round(b * m)); }

// ─── 1. PNL SUMMARY ──────────────────────────────────────────
export function generateMockPnlSummary() {
  const { aMap, pMap } = getActualsAndPlan();
  const ytdF = 7 / 12;
  return REPORT_ACCOUNTS.map(acct => {
    const actual = aMap[acct.code] || 0;
    const plan = pMap[acct.code] || 0;
    const delta = actual - plan;
    return {
      accountCode: acct.code, accountName: acct.name, statementSection: acct.section,
      parentAccountCode: acct.parent, isLeaf: acct.isLeaf, signConvention: acct.sign, sortOrder: acct.sort,
      actual, plan, delta, deltaPct: pct(actual, plan),
      ytdActual: Math.round(actual * ytdF), ytdPlan: Math.round(plan * ytdF),
      ytdDeltaPct: pct(Math.round(actual * ytdF), Math.round(plan * ytdF)),
      sparkline: spark(actual),
    };
  });
}

// ─── 2. REVENUE ANALYSIS ─────────────────────────────────────
export function generateMockRevenueAnalysis() {
  const entities = LEGAL_ENTITIES.filter(e => e !== "ALL");
  const brands = BUSINESS_UNITS.filter(b => b !== "ALL");
  const totalActuals = queryStatements({ entities: ["ALL"], brands: ["ALL"], version: "actuals" });
  const totalPlan = queryStatements({ entities: ["ALL"], brands: ["ALL"], version: "aop-fy26" });
  const totalActRev = (totalActuals["rev-gross"] || 0) + (totalActuals["rev-ded"] || 0);
  const totalPlanRev = (totalPlan["rev-gross"] || 0) + (totalPlan["rev-ded"] || 0);

  const byEntity = entities.map(entity => {
    const ea = queryStatements({ entities: [entity], brands: ["ALL"], version: "actuals" });
    const ep = queryStatements({ entities: [entity], brands: ["ALL"], version: "aop-fy26" });
    const actual = (ea["rev-gross"] || 0) + (ea["rev-ded"] || 0);
    const plan = (ep["rev-gross"] || 0) + (ep["rev-ded"] || 0);
    return { member: entity, actual, plan, delta: actual - plan, deltaPct: pct(actual, plan), sharePct: totalActRev ? (actual / totalActRev) * 100 : 0, sparkline: spark(actual) };
  });

  const byBrand = brands.map(brand => {
    const ba = queryStatements({ entities: ["ALL"], brands: [brand], version: "actuals" });
    const bp = queryStatements({ entities: ["ALL"], brands: [brand], version: "aop-fy26" });
    const actual = (ba["rev-gross"] || 0) + (ba["rev-ded"] || 0);
    const plan = (bp["rev-gross"] || 0) + (bp["rev-ded"] || 0);
    return { member: brand, actual, plan, delta: actual - plan, deltaPct: pct(actual, plan), sharePct: totalActRev ? (actual / totalActRev) * 100 : 0, sparkline: spark(actual) };
  });

  return { byEntity, byBrand };
}

// ─── 3. GM BRIDGE ─────────────────────────────────────────────
export function generateMockGmBridge() {
  const { aMap, pMap } = getActualsAndPlan();
  const items = REPORT_ACCOUNTS.filter(a => a.sort <= 30).map(acct => ({
    accountCode: acct.code, accountName: acct.name, statementSection: acct.section,
    sortOrder: acct.sort, signConvention: acct.sign,
    currentActual: aMap[acct.code] || 0, compareActual: (aMap[acct.code] || 0) * 0.95,
    planAmount: pMap[acct.code] || 0,
  }));
  const rev = aMap["1000"] || 0;
  const cogs = aMap["2000"] || 0;
  const gp = aMap["2500"] || 0;
  return {
    items,
    summary: {
      totalRevenue: rev, totalCogs: cogs, grossProfit: gp,
      grossMarginPct: rev ? (gp / rev) * 100 : 0,
      compareRevenue: rev * 0.95, compareCogs: cogs * 0.95,
      compareGrossProfit: gp * 0.95, compareGrossMarginPct: rev ? (gp / rev) * 100 : 0,
    },
    currentPeriod: `${_fy}-07`, comparePeriod: `${_fyPrior}-07`,
  };
}

// ─── 4. FORECAST BRIDGE ──────────────────────────────────────
export function generateMockForecastBridge() {
  const versions = ["actuals", "aop-fy26", "reforecast-q3", "prior-year", "actuals-fy26"];
  const names = CONFIG.versions.slice(0, 4).map(v => v.label);
  const baseAmt = queryStatements({ entities: ["ALL"], brands: ["ALL"], version: "actuals" });
  const baseRev = (baseAmt["rev-gross"] || 0) + (baseAmt["rev-ded"] || 0);
  return versions.map((v, i) => {
    const vs = queryStatements({ entities: ["ALL"], brands: ["ALL"], version: v });
    const rev = (vs["rev-gross"] || 0) + (vs["rev-ded"] || 0);
    return { versionId: i + 1, versionName: names[i], versionType: i === 0 ? "ACTUAL" : "FORECAST", amount: rev, delta: rev - baseRev, deltaPct: pct(rev, baseRev) };
  });
}

// ─── 5. EXPENSE REPORT ───────────────────────────────────────
export function generateMockExpenseReport() {
  const { aMap, pMap } = getActualsAndPlan();
  const ytdF = 7 / 12;
  const summary = REPORT_ACCOUNTS.filter(a => a.sort >= 40 && a.sort <= 50).map(acct => ({
    accountCode: acct.code, accountName: acct.name, sortOrder: acct.sort,
    periodActual: aMap[acct.code] || 0, periodPlan: pMap[acct.code] || 0,
    ytdActual: Math.round((aMap[acct.code] || 0) * ytdF), ytdPlan: Math.round((pMap[acct.code] || 0) * ytdF),
  }));
  const brands = BUSINESS_UNITS.filter(b => b !== "ALL");
  const totalOpex = Math.abs(aMap["3000"] || 0);
  const byDimSecondary = brands.map((b, i) => {
    const share = [0.28, 0.22, 0.18, 0.14, 0.10, 0.08][i] || 0.1;
    return { name: b, actual: Math.round(totalOpex * share), plan: Math.round(Math.abs(pMap["3000"] || 0) * share) };
  });
  return { summary, byDimSecondary };
}

// ─── 6. HEADCOUNT ────────────────────────────────────────────
export function generateMockHeadcount() {
  const totalFte = 2400;
  const costPerFte = 95000;
  const months = ["2026-01","2026-02","2026-03","2026-04","2026-05","2026-06","2026-07"];
  const trend = months.map((p, i) => ({ period: p, planFte: totalFte + i * 15, actualFte: totalFte + i * 12 + [4, -6, 8, -3, 5, -2, 6, -4, 3, -5, 7, -1][i % 12] }));
  const entities = LEGAL_ENTITIES.filter(e => e !== "ALL");
  const shares = [0.40, 0.25, 0.15, 0.10, 0.10];
  const byDimension = entities.map((e, i) => ({ name: e, planFte: Math.round(totalFte * (shares[i] || 0.1)), actualFte: Math.round(totalFte * (shares[i] || 0.1) * 0.97) }));
  return {
    kpis: { totalFte, fteVsPlanPct: -2.1, costPerFte, openPositions: 45 },
    trend,
    byDimension,
  };
}

// ─── 7. KPI SCORECARD ────────────────────────────────────────
export function generateMockKpiScorecard() {
  const { aMap, pMap } = getActualsAndPlan();
  const ytdF = 7 / 12;
  const kpis = [
    { label: "Net Revenue", code: "1000", isExpense: false },
    { label: "Gross Profit", code: "2500", isExpense: false },
    { label: "EBITDA", code: "3500", isExpense: false },
    { label: "Net Income", code: "3920", isExpense: false },
    { label: "OpEx", code: "3000", isExpense: true },
    { label: "COGS", code: "2000", isExpense: true },
    { label: "D&A", code: "3400", isExpense: true },
    { label: "Tax", code: "3910", isExpense: true },
  ];
  return {
    kpis: kpis.map(k => {
      const actual = aMap[k.code] || 0;
      const plan = pMap[k.code] || 0;
      return {
        label: k.label, periodActual: actual, periodPlan: plan,
        delta: actual - plan, deltaPct: pct(actual, plan),
        ytdActual: Math.round(actual * ytdF), ytdPlan: Math.round(plan * ytdF),
        ytdDeltaPct: pct(Math.round(actual * ytdF), Math.round(plan * ytdF)),
        sparkline: spark(actual), isExpense: k.isExpense,
      };
    }),
  };
}

// ─── 8. PERIOD TREND ─────────────────────────────────────────
export function generateMockPeriodTrend() {
  const months = ["2026-01","2026-02","2026-03","2026-04","2026-05","2026-06","2026-07","2026-08","2026-09","2026-10","2026-11","2026-12"];
  const actuals = queryStatements({ entities: ["ALL"], brands: ["ALL"], version: "actuals" });
  const plan = queryStatements({ entities: ["ALL"], brands: ["ALL"], version: "aop-fy26" });
  const annualActual = (actuals["rev-gross"] || 0) + (actuals["rev-ded"] || 0);
  const annualPlan = (plan["rev-gross"] || 0) + (plan["rev-ded"] || 0);
  return months.map((p, i) => {
    const seasonality = [0.08, 0.07, 0.08, 0.08, 0.09, 0.08, 0.09, 0.09, 0.08, 0.09, 0.08, 0.09][i];
    const actual = Math.round(annualActual * seasonality);
    const planAmt = Math.round(annualPlan * seasonality);
    return { period: p, actual, plan: planAmt, delta: actual - planAmt, deltaPct: pct(actual, planAmt) };
  });
}

// ─── 9. SCENARIO COMPARISON ──────────────────────────────────
export function generateMockScenarioComparison() {
  const versionIds = ["actuals", "aop-fy26", "reforecast-q3", "prior-year", "actuals-fy26"];
  const versionNames = [`Actuals FY${CY - 1}`, `Budget FY${CY}`, `${FCL} FY${CY}`, `Actuals FY${CY - 2}`, `Actuals FY${CY} YTD`];
  const versions = versionIds.map((v, i) => ({ id: i + 1, name: versionNames[i] }));
  const accounts = REPORT_ACCOUNTS.filter(a => !a.isLeaf || a.parent !== null).slice(0, 12).map(acct => {
    const amounts: Record<string, number> = {};
    for (const v of versionIds) {
      const vs = queryStatements({ entities: ["ALL"], brands: ["ALL"], version: v });
      const cubeKey = Object.entries(CUBE_TO_REPORT).find(([, rc]) => rc === acct.code)?.[0];
      if (cubeKey) {
        amounts[String(versionIds.indexOf(v) + 1)] = vs[cubeKey] || 0;
      } else {
        // Compute from children for parent accounts
        const children = REPORT_ACCOUNTS.filter(c => c.parent === acct.code);
        let total = 0;
        for (const child of children) {
          const ck = Object.entries(CUBE_TO_REPORT).find(([, rc]) => rc === child.code)?.[0];
          if (ck) total += vs[ck] || 0;
        }
        amounts[String(versionIds.indexOf(v) + 1)] = total;
      }
    }
    return { accountCode: acct.code, accountName: acct.name, sortOrder: acct.sort, signConvention: acct.sign, amounts };
  });
  return { versions, accounts };
}

// ─── 10. TOP-N ───────────────────────────────────────────────
export function generateMockTopN() {
  const entities = LEGAL_ENTITIES.filter(e => e !== "ALL");
  const actuals = entities.map(entity => {
    const ea = queryStatements({ entities: [entity], brands: ["ALL"], version: "actuals" });
    const ep = queryStatements({ entities: [entity], brands: ["ALL"], version: "aop-fy26" });
    const actual = (ea["rev-gross"] || 0) + (ea["rev-ded"] || 0);
    const plan = (ep["rev-gross"] || 0) + (ep["rev-ded"] || 0);
    return { member: entity, actual, plan };
  });
  const totalActual = actuals.reduce((s, e) => s + e.actual, 0);
  return actuals
    .sort((a, b) => b.actual - a.actual)
    .map((e, i) => ({
      rank: i + 1, member: e.member, actual: e.actual, plan: e.plan,
      delta: e.actual - e.plan, deltaPct: pct(e.actual, e.plan),
      sharePct: totalActual ? (e.actual / totalActual) * 100 : 0,
    }));
}

// ─── FILTER OPTIONS ──────────────────────────────────────────
export function generateMockFilterOptions() {
  const entities = LEGAL_ENTITIES.filter(e => e !== "ALL");
  const brands = BUSINESS_UNITS.filter(b => b !== "ALL");
  const products = PRODUCT_LINES.filter(p => p !== "ALL");
  const grades = ["Tied Advisers", "Independent Brokers", "Direct/Digital"];
  const periods = ["2026-01","2026-02","2026-03","2026-04","2026-05","2026-06","2026-07","2026-08","2026-09","2026-10","2026-11","2026-12"];
  const periodLabels = ["Jan 2026","Feb 2026","Mar 2026","Apr 2026","May 2026","Jun 2026","Jul 2026","Aug 2026","Sep 2026","Oct 2026","Nov 2026","Dec 2026"];
  const versions = [
    { id: "1", name: "Actuals", type: "ACTUAL" },
    { id: "2", name: "Budget", type: "TARGET" },
    { id: "3", name: FCL, type: "FORECAST" },
  ];
  const data: { dimType: string; code: string; label: string; meta: string | null }[] = [];
  for (const v of versions) data.push({ dimType: "version", code: v.id, label: v.name, meta: v.type });
  for (const e of entities) data.push({ dimType: "dim_primary", code: e, label: e, meta: null });
  for (const b of brands) data.push({ dimType: "dim_secondary", code: b, label: b, meta: null });
  for (const p of products) data.push({ dimType: "dim_tertiary", code: p, label: p, meta: null });
  for (const g of grades) data.push({ dimType: "dim_quaternary", code: g, label: g, meta: null });
  for (let i = 0; i < periods.length; i++) data.push({ dimType: "period", code: periods[i], label: periodLabels[i], meta: null });
  return data;
}

// Generic empty-data check
export function isEmptyResult(rows: any[]): boolean {
  if (!rows || rows.length === 0) return true;
  return rows.every((r: any) => Object.keys(r).filter(k => typeof r[k] === "number").every(k => r[k] === 0));
}
