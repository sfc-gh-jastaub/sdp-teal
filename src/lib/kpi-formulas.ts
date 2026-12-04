// KPI formula registry — the "Calculation" tab of the chart/KPI lineage panel.
// Matched against a card's title or KPI label (first match wins: specific measures before
// generic revenue / variance patterns). Industry packs extend
// this via INDUSTRY_FORMULAS (written by the configurator in Phase 4C).
export interface KpiFormula {
  id: string;
  name: string;
  match: RegExp;
  formula: string;
  inputs: string[];
  notes?: string;
}

/** Grain note shown with any measure below gross margin (see SKILL.md "Data Grain Model"). */
export const ALLOCATION_NOTE =
  "Revenue and COGS are planned at full grain (account × region × brand). OpEx and lines below are planned at entity × category and allocated to region/brand by gross-revenue share in reports.";

export const CORE_FORMULAS: KpiFormula[] = [
  { id: "gross-revenue", name: "Gross Revenue", match: /gross (revenue|sales)/i,
    formula: "Σ Volume × Average Unit Price", inputs: ["Revenue drivers (volume, price) by region × brand"] },
  { id: "gross-margin-pct", name: "Gross Margin %", match: /gross margin %|gm %|gross margin pct|gross margin$/i,
    formula: "(Net Revenue − COGS) ÷ Net Revenue", inputs: ["Net Revenue", "COGS"] },
  { id: "gross-profit", name: "Gross Profit", match: /gross profit|\bgp\b/i,
    formula: "Net Revenue − COGS", inputs: ["Net Revenue", "COGS"] },
  { id: "net-income", name: "Net Income", match: /net (income|profit)|profit after tax|\bpat\b/i,
    formula: "EBIT − Net Interest − Tax (+/− non-operating items)", inputs: ["EBIT", "Interest", "Tax"], notes: ALLOCATION_NOTE },
  { id: "ebitda-margin", name: "EBITDA Margin %", match: /ebitda margin|ebitda %/i,
    formula: "EBITDA ÷ Net Revenue", inputs: ["EBITDA", "Net Revenue"], notes: ALLOCATION_NOTE },
  { id: "ebitda", name: "EBITDA", match: /\bebitda\b/i,
    formula: "Gross Profit − OpEx (excl. D&A)", inputs: ["Gross Profit", "OpEx"], notes: ALLOCATION_NOTE },
  { id: "ebit-margin", name: "EBIT Margin %", match: /ebit margin|ebit %|operating margin/i,
    formula: "EBIT ÷ Net Revenue", inputs: ["EBIT", "Net Revenue"], notes: ALLOCATION_NOTE },
  { id: "ebit", name: "EBIT", match: /\bebit\b|operating (profit|income)/i,
    formula: "EBITDA − Depreciation & Amortisation", inputs: ["EBITDA", "D&A accounts"], notes: ALLOCATION_NOTE },
  { id: "cogs", name: "Cost of Goods Sold", match: /\bcogs\b|cost of (goods|sales)|direct cost/i,
    formula: "Σ Volume × Unit Cost (+ freight, duties, scrap)", inputs: ["COGS accounts (account class COGS)"] },
  { id: "opex", name: "Operating Expenses", match: /\bopex\b|operating expense|overhead|sg&a|cost base/i,
    formula: "Personnel + Marketing + IT + Facilities + G&A + Other OpEx", inputs: ["OpEx accounts by entity × category"], notes: ALLOCATION_NOTE },
  { id: "headcount", name: "Headcount / FTE", match: /headcount|\bfte\b|employees/i,
    formula: "Σ FTE at period end (balance — not summed over months)", inputs: ["Workforce plan / HR feed"] },
  { id: "cash", name: "Free Cash Flow", match: /cash flow|\bfcf\b|cash conversion/i,
    formula: "EBITDA − Capex − ΔWorking Capital − Tax paid", inputs: ["EBITDA", "Capex", "Working capital"] },
  { id: "capex", name: "Capex", match: /\bcapex\b|capital expenditure/i,
    formula: "Σ capital spend by project", inputs: ["Capex plan by project"] },
  { id: "net-revenue", name: "Net Revenue", match: /\bnet (revenue|sales)\b|\brevenue\b|\bsales\b|\bturnover\b/i,
    formula: "Gross Revenue − Discounts − Rebates − Returns", inputs: ["FACT_PLAN_ENTRY / FACT_GL_ACTUAL: revenue accounts (account class REV)"],
    notes: "Gross Revenue = Volume × Average Price (P×Q driver model)." },
  { id: "forecast-accuracy", name: "Forecast Accuracy %", match: /forecast accuracy|\bmape\b|accuracy/i,
    formula: "100% − MAPE, where MAPE = mean(|Forecast − Actual| ÷ |Actual|) over closed months", inputs: ["Prior forecast version for closed months", "FACT_GL_ACTUAL"] },
  { id: "forecast", name: "Forecast (n+m)", match: /forecast|outlook|landing|full.?year/i,
    formula: "Actuals for closed months + latest forecast for open months",
    inputs: ["FACT_GL_ACTUAL (closed months)", "FACT_PLAN_ENTRY current forecast version (open months)"] },
  { id: "variance", name: "Variance vs Budget", match: /variance|vs budget|vs plan|gap|bridge/i,
    formula: "Actual (or Forecast) − Budget; % = (Actual − Budget) ÷ |Budget|",
    inputs: ["Version ACTUAL / FORECAST", "Version BUDGET"], notes: "Favourable when revenue/profit is above budget or cost is below budget." },
  { id: "yoy", name: "Year-on-year growth", match: /\byoy\b|vs ly|vs prior year|growth/i,
    formula: "(Current period − Same period last year) ÷ |Same period last year|", inputs: ["Current year", "Prior year"] },
];

/** Industry-specific KPIs (NIM, RevPAR, ARPU, …) — replaced per customer by the configurator. */
// Prudential plc — life & health insurance (IFRS 17 + TEV metrics)
export const INDUSTRY_FORMULAS: KpiFormula[] = [
  { id: "nb-margin", name: "New Business Margin", match: /new business margin|nb margin|nbm/i,
    formula: "New Business Profit ÷ APE Sales", inputs: ["New business profit (TEV basis) by market × channel", "APE sales"],
    notes: "Prudential FY25: 42%." },
  { id: "nbp", name: "New Business Profit", match: /new business profit|\bnbp\b/i,
    formula: "PV of future shareholder profits on new business written in the period (TEV basis)", inputs: ["APE sales", "New business margin by product × market"] },
  { id: "ape", name: "APE Sales", match: /\bape\b|annual premium equivalent/i,
    formula: "Regular premiums + 10% × single premiums on new business", inputs: ["New policies written by market × channel × product"] },
  { id: "csm-release-rate", name: "CSM Release Rate", match: /csm release rate|release rate/i,
    formula: "CSM released to P&L ÷ (Opening CSM + ½ New Business CSM + Accretion)", inputs: ["IFRS 17 CSM roll-forward"],
    notes: "Coverage-units basis; Prudential H1 FY25 annualised: 10.2%." },
  { id: "csm", name: "Contractual Service Margin", match: /\bcsm\b|contractual service margin/i,
    formula: "Opening CSM + New Business CSM + Accretion ± Experience & Assumption Changes − Release", inputs: ["IFRS 17 CSM roll-forward by portfolio group"] },
  { id: "gws-cover", name: "GWS Shareholder Cover Ratio", match: /gws|cover ratio|solvency/i,
    formula: "GWS Eligible Group Capital Resources ÷ Group Prescribed Capital Requirement", inputs: ["Group-wide Supervision capital return (HKIA)"],
    notes: "FY25: 262%." },
  { id: "service-result", name: "Insurance & Asset Management Service Result", match: /service result|insurance service/i,
    formula: "Insurance Revenue (net of reinsurance) + Asset Management Income − Insurance Service Expenses", inputs: ["Insurance revenue", "Claims & benefits", "Acquisition cash flow amortisation", "Attributable expenses"] },
  { id: "adj-op-profit", name: "Adjusted Operating Profit", match: /adjusted operating profit|adj\.? operating|\baop\b/i,
    formula: "Service Result − Non-Attributable Expenses − D&A (+ longer-term investment return)", inputs: ["Service result", "Non-attributable OpEx", "D&A"], notes: ALLOCATION_NOTE },
  { id: "medical-trend", name: "Medical Claims Trend", match: /medical (inflation|trend)|claims inflation/i,
    formula: "(Claims per 1,000 lives × Average Severity) ÷ prior-year same measure − 1", inputs: ["Medical claims by market × product"] },
  { id: "persistency", name: "13-Month Persistency", match: /persistency|lapse/i,
    formula: "Policies in force at month 13 ÷ Policies issued in the cohort", inputs: ["Policy admin cohort data"] },
];

export function findFormula(label?: string): KpiFormula | undefined {
  if (!label) return undefined;
  return [...INDUSTRY_FORMULAS, ...CORE_FORMULAS].find(f => f.match.test(label));
}
