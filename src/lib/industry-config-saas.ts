// ═══════════════════════════════════════════════════════════════
// SAAS INDUSTRY CONFIG — Structural validation test
// Proves IndustryConfig handles: ARR model (not Volume×Price),
// DIO=0 (no inventory), deferred revenue, subscription recognition
// ═══════════════════════════════════════════════════════════════

import type { IndustryConfig } from "./industry-config";

export const CONFIG: IndustryConfig = {
  company: {
    full: "CloudMetrics Inc.",
    short: "CMI",
    hq: "San Francisco, CA",
    cfo: "Sarah Chen",
    cfoTitle: "Chief Financial Officer",
  },
  industry: {
    id: "saas",
    tier: "A",
    description: "Enterprise B2B SaaS platform",
    revenueModel: "ARR Waterfall: New Logo + Expansion - Contraction - Churn",
    cogsModel: "Cloud Infrastructure + Support + Professional Services",
  },
  currency: { code: "USD", symbol: "$", fxPair: "USD/EUR", fxRate: 0.93 },
  fiscalYear: { currentYear: 2026, actualsLabel: "FY2025 Actuals", aopLabel: "FY2026 AOP", reforecastLabel: "Q3 2026 Reforecast", priorYearLabel: "FY2024 Prior Year" },

  dimensions: {
    primary: { label: "Region", allLabel: "All Regions", values: ["NA Inc.", "EMEA Ltd.", "APAC Pte Ltd", "LATAM S.A."] },
    secondary: { label: "Segment", allLabel: "All Segments", values: ["Enterprise", "Mid-Market", "SMB", "Self-Serve"] },
    tertiary: { label: "Product Line", allLabel: "All Products", values: ["Platform", "Analytics", "Security", "Premium Support"] },
    quaternary: { label: "Channel", allLabel: "All Channels", values: ["Direct Sales", "Partner/Reseller", "PLG/Self-Serve", "Marketplace"] },
    quinary: { label: "Customer Cohort", allLabel: "All Cohorts", values: ["FY2022", "FY2023", "FY2024", "FY2025", "FY2026"] },
  },

  pxq: {
    volumeLabel: "Active Customers",
    priceLabel: "ARPA ($/customer/yr)",
    priceUnit: "$/customer/yr",
    formula: "Active Customers x ARPA x NRR",
    streams: [
      { code: "subscription", label: "Subscription (ARR)", share: 0.85 },
      { code: "usage", label: "Usage / Consumption", share: 0.08 },
      { code: "ps", label: "Professional Services", share: 0.07 },
    ],
  },

  coa: {
    is: [
      { id: "rev", label: "Total Revenue", level: 0, isGroup: true, source: "calc", formula: "Gross Revenue − Credits & Discounts", children: ["rev-gross", "rev-ded"] },
      { id: "rev-gross", label: "Subscription, Usage & Services Revenue (gross)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "rev-ded", label: "Credits, Discounts & Refunds", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs", label: "Cost of Revenue", level: 0, isGroup: true, source: "calc", formula: "Hosting & 3P Software + Support & Services + SRE", children: ["cogs-mat", "cogs-lab", "cogs-oh"] },
      { id: "cogs-mat", label: "Cloud Hosting & Third-Party Software", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs-lab", label: "Customer Support & Professional Services", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs-oh", label: "SRE, DevOps & Infrastructure Overhead", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "gp", label: "Gross Profit", level: 0, isGroup: true, source: "calc", formula: "Net Revenue − Cost of Revenue", children: ["rev", "cogs"] },
      { id: "gp-pct", label: "Gross Margin %", level: 0, isGroup: false, source: "calc", formula: "GP / Net Revenue x 100", isPct: true },
      { id: "opex-excl", label: "Operating Expenses", level: 0, isGroup: true, source: "calc", formula: "Selling & Marketing + R&D + G&A", children: ["opex-sm", "opex-rd", "opex-ga"] },
      { id: "opex-sm", label: "Selling & Marketing", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "opex-rd", label: "Research & Development", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "opex-ga", label: "G&A & Facilities", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "ebitda", label: "EBITDA", level: 0, isGroup: true, source: "calc", formula: "GP − OpEx", children: ["gp", "opex-excl"] },
      { id: "ebitda-pct", label: "EBITDA Margin %", level: 0, isGroup: false, source: "calc", formula: "EBITDA / Net Revenue x 100", isPct: true },
      { id: "da", label: "Depreciation & Amortization", level: 0, isGroup: true, source: "calc", formula: "Capitalised Software + Equipment & ROU + Acquired Intangibles", children: ["da-plants", "da-facilities", "da-tech"] },
      { id: "da-plants", label: "Capitalised Software Amortisation", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "da-facilities", label: "Equipment & ROU Depreciation", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "da-tech", label: "Acquired Intangibles Amortisation", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "ebit", label: "Operating Income", level: 0, isGroup: true, source: "calc", formula: "EBITDA − D&A", children: ["ebitda", "da"] },
      { id: "ebit-pct", label: "Operating Margin %", level: 0, isGroup: false, source: "calc", formula: "Operating Income / Net Revenue x 100", isPct: true },
      { id: "nonop", label: "Net Financial Items", level: 0, isGroup: true, source: "calc", formula: "Interest Income − Interest Expense + Other Financial", children: ["nonop-ii", "nonop-ie", "nonop-oth"] },
      { id: "nonop-ii", label: "Interest Income", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "nonop-ie", label: "Interest Expense", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "nonop-oth", label: "FX & Other Financial Items", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "ebt", label: "Income Before Taxes", level: 0, isGroup: true, source: "calc", formula: "Operating Income + Net Financial Items", children: ["ebit", "nonop"] },
      { id: "tax", label: "Income Taxes", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "ni", label: "Net Income", level: 0, isGroup: true, source: "calc", formula: "Income Before Taxes − Taxes", children: ["ebt", "tax"] },
      { id: "ni-pct", label: "Net Income Margin %", level: 0, isGroup: false, source: "calc", formula: "NI / Net Revenue x 100", isPct: true },
    ],
    bs: [
      { id: "bs-assets", label: "Total Assets", level: 0, isGroup: true, source: "calc", formula: "Current Assets + Non-Current Assets", children: ["bs-ca", "bs-nca"] },
      { id: "bs-ca", label: "Current Assets", level: 1, isGroup: true, source: "calc", formula: "Cash + Receivables + Inventories + Prepaids", children: ["bs-cash", "bs-ar", "bs-inv", "bs-prepaid"] },
      { id: "bs-cash", label: "Cash & Equivalents", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-ar", label: "Trade Receivables", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv", label: "Inventory (hardware & devices)", level: 2, isGroup: true, source: "calc", formula: "Components + WIP + Finished Devices", children: ["bs-inv-rm", "bs-inv-wip", "bs-inv-fg"] },
      { id: "bs-inv-rm", label: "Hardware Components", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv-wip", label: "Work in Progress", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv-fg", label: "Finished Devices", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-prepaid", label: "Prepaids & Deferred Commissions", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-nca", label: "Non-Current Assets", level: 1, isGroup: true, source: "calc", formula: "PP&E + Accum. Depreciation + Intangibles & Goodwill + Other", children: ["bs-ppe-gross", "bs-accum-dep", "bs-intangibles", "bs-other-nca"] },
      { id: "bs-ppe-gross", label: "Equipment & ROU Assets (gross)", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-accum-dep", label: "Accumulated Depreciation", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-intangibles", label: "Goodwill, Intangibles & Capitalised Software", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-other-nca", label: "Other Non-Current Assets", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-liab-eq", label: "Total Liabilities & Equity", level: 0, isGroup: true, source: "calc", formula: "Current Liabilities + Non-Current Liabilities + Equity", children: ["bs-cl", "bs-ncl", "bs-equity"] },
      { id: "bs-cl", label: "Current Liabilities", level: 1, isGroup: true, source: "calc", formula: "Payables + Accruals + ST Debt + Deferred Revenue", children: ["bs-ap", "bs-accrued", "bs-st-debt", "bs-def-rev"] },
      { id: "bs-ap", label: "Trade Payables", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-accrued", label: "Accrued Expenses", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-st-debt", label: "Short-Term Debt", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-def-rev", label: "Deferred Revenue (current)", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-ncl", label: "Non-Current Liabilities", level: 1, isGroup: true, source: "calc", formula: "LT Debt + Deferred Tax + Other", children: ["bs-lt-debt", "bs-def-tax", "bs-other-ncl"] },
      { id: "bs-lt-debt", label: "Long-Term Debt", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-def-tax", label: "Deferred Tax Liabilities", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-other-ncl", label: "Deferred Revenue (non-current) & Lease Liabilities", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-equity", label: "Equity", level: 1, isGroup: true, source: "calc", formula: "Share Capital + Retained Earnings + OCI", children: ["bs-share-cap", "bs-retained", "bs-oci"] },
      { id: "bs-share-cap", label: "Share Capital", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-retained", label: "Retained Earnings", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-oci", label: "Other Comprehensive Income (incl. CTA)", level: 2, isGroup: false, source: "gl", formula: "" },
    ],
    cf: [
      { id: "cfo", label: "Cash Flow from Operating Activities", level: 0, isGroup: true, source: "calc", formula: "NI + D&A + Working Capital", children: ["cf-ni", "cf-da", "cf-dar", "cf-dinv", "cf-dap", "cf-dwc"] },
      { id: "cf-ni", label: "Net Income", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-da", label: "Depreciation & Amortization (add-back)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dar", label: "Change in Trade Receivables", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dinv", label: "Change in Inventories", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dap", label: "Change in Trade Payables", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dwc", label: "Change in Deferred Revenue & Other", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cfi", label: "Cash Flow from Investing Activities", level: 0, isGroup: true, source: "calc", formula: "CapEx + Disposals + Acquisitions / Licensing", children: ["cf-capex", "cf-disposals", "cf-acq"] },
      { id: "cf-capex", label: "Capitalised Software & Equipment", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-disposals", label: "Proceeds from Disposals", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-acq", label: "Acquisitions", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cff", label: "Cash Flow from Financing Activities", level: 0, isGroup: true, source: "calc", formula: "Debt + Share Buyback + Dividends", children: ["cf-debt", "cf-equity", "cf-div"] },
      { id: "cf-debt", label: "Debt Issuance / Repayment", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-equity", label: "Share Buyback", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-div", label: "Dividends Paid", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-net", label: "Net Change in Cash", level: 0, isGroup: true, source: "calc", formula: "CFO + CFI + CFF", children: ["cfo", "cfi", "cff"] },
      { id: "cf-beg-cash", label: "Beginning Cash", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "cf-end-cash", label: "Ending Cash", level: 0, isGroup: true, source: "calc", formula: "Net Change + Beginning Cash", children: ["cf-net", "cf-beg-cash"] },
      { id: "fcf", label: "Free Cash Flow", level: 0, isGroup: true, source: "calc", formula: "CFO + CapEx", children: ["cfo", "cf-capex"] },
    ],
    statistical: [
      { id: "stat-customers", label: "Active Customers", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "stat-arpa", label: "ARPA ($/customer/yr)", level: 0, isGroup: false, source: "calc", formula: "ARR / Active Customers" },
      { id: "stat-nrr", label: "Net Revenue Retention %", level: 0, isGroup: false, source: "calc", formula: "(Begin ARR + Expansion - Contraction - Churn) / Begin ARR", isPct: true },
      { id: "stat-gross-churn", label: "Gross Churn %", level: 0, isGroup: false, source: "calc", formula: "(Contraction + Churn) / Begin ARR", isPct: true },
      { id: "stat-new-logos", label: "New Logo Count", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "stat-acv", label: "Average Contract Value", level: 0, isGroup: false, source: "calc", formula: "New Bookings / New Logos" },
      { id: "stat-quota-reps", label: "Quota-Carrying Reps", level: 0, isGroup: false, source: "gl", formula: "" },
    ],
  },

  cogs: {
    categories: [
      { code: "cogs-cloud", label: "Cloud Hosting & Infrastructure", share: 0.40, driver: "Active customers x cost/customer" },
      { code: "cogs-support", label: "Customer Support", share: 0.20, driver: "Support FTEs x loaded cost" },
      { code: "cogs-ps", label: "Professional Services", share: 0.18, driver: "PS FTEs x utilization x rate" },
      { code: "cogs-3p", label: "Third-Party Licenses", share: 0.12, driver: "Revenue x third-party %" },
      { code: "cogs-sre", label: "Site Reliability Engineering", share: 0.10, driver: "SRE team cost" },
    ],
    totalPct: 0.24,
  },

  opex: {
    costCenters: [
      { code: "4100", label: "Sales - Quota Carriers", glRange: "4100-4199", hcLines: [{ label: "Account Executives", baseCost: 45_000_000, headcount: 120 }], nonHcLines: [{ label: "Commission Expense", baseCost: 28_000_000 }] },
      { code: "4200", label: "Sales - SDRs & Demand Gen", glRange: "4200-4299", hcLines: [{ label: "SDR Team", baseCost: 12_000_000, headcount: 80 }], nonHcLines: [{ label: "Demand Gen Programs", baseCost: 8_000_000 }] },
      { code: "4300", label: "Marketing", glRange: "4300-4399", hcLines: [{ label: "Marketing Team", baseCost: 8_000_000, headcount: 35 }], nonHcLines: [{ label: "Events & Brand", baseCost: 12_000_000 }, { label: "Digital Marketing", baseCost: 6_000_000 }] },
      { code: "4400", label: "R&D - Engineering", glRange: "4400-4499", hcLines: [{ label: "Software Engineers", baseCost: 52_000_000, headcount: 280 }], nonHcLines: [{ label: "Dev Tools & Infra", baseCost: 5_000_000 }, { label: "Contractors", baseCost: 8_000_000 }] },
      { code: "4500", label: "R&D - Product & Design", glRange: "4500-4599", hcLines: [{ label: "Product Managers & Designers", baseCost: 14_000_000, headcount: 45 }], nonHcLines: [] },
      { code: "4600", label: "G&A - Finance, Legal, HR", glRange: "4600-4699", hcLines: [{ label: "Finance, Legal, HR Staff", baseCost: 18_000_000, headcount: 85 }], nonHcLines: [{ label: "Professional Fees", baseCost: 4_000_000 }, { label: "Insurance", baseCost: 2_500_000 }] },
      { code: "4700", label: "G&A - Facilities & IT", glRange: "4700-4799", hcLines: [], nonHcLines: [{ label: "Office Rent", baseCost: 6_000_000 }, { label: "IT Systems & Security", baseCost: 3_500_000 }] },
    ],
    totalPct: 0.55,
  },

  capex: {
    categories: [
      { label: "Capitalized Software Development (ASC 350-40)", annualAmount: 8_000_000, depreciationYears: 3 },
      { label: "Equipment & Leasehold", annualAmount: 2_000_000, depreciationYears: 5 },
    ],
    openingGross: 25_000_000,
    openingAccumDepr: 12_000_000,
  },

  financials: {
    baseRevenue: 400_000_000,
    targetRevenue: 500_000_000,
    aopCogsPct: 0.24,
    aopOpexPct: 0.55,
    aopGrossMarginPct: 0.76,
    effectiveTaxRate: 0.21,
    tradeDeductionPct: 0.0,
    buRevenues: { "Enterprise": 180_000_000, "Mid-Market": 120_000_000, "SMB": 60_000_000, "Self-Serve": 40_000_000 },
    buCogsPct: { "Enterprise": 0.22, "Mid-Market": 0.24, "SMB": 0.26, "Self-Serve": 0.28 },
    buOpexPct: { "Enterprise": 0.52, "Mid-Market": 0.55, "SMB": 0.58, "Self-Serve": 0.60 },
    buDaPct: { "Enterprise": 0.02, "Mid-Market": 0.02, "SMB": 0.02, "Self-Serve": 0.02 },
    buEntityShares: {
      "Enterprise": { "NA Inc.": 0.50, "EMEA Ltd.": 0.30, "APAC Pte Ltd": 0.15, "LATAM S.A.": 0.05 },
      "Mid-Market": { "NA Inc.": 0.55, "EMEA Ltd.": 0.25, "APAC Pte Ltd": 0.12, "LATAM S.A.": 0.08 },
      "SMB": { "NA Inc.": 0.45, "EMEA Ltd.": 0.25, "APAC Pte Ltd": 0.18, "LATAM S.A.": 0.12 },
      "Self-Serve": { "NA Inc.": 0.40, "EMEA Ltd.": 0.28, "APAC Pte Ltd": 0.20, "LATAM S.A.": 0.12 },
    },
    productShares: { "Platform": 0.45, "Analytics": 0.28, "Security": 0.18, "Premium Support": 0.09 },
    channelSplits: { "Direct Sales": 0.55, "Partner/Reseller": 0.20, "PLG/Self-Serve": 0.18, "Marketplace": 0.07 },
    regionShares: { "NA Inc.": 0.50, "EMEA Ltd.": 0.28, "APAC Pte Ltd": 0.15, "LATAM S.A.": 0.07 },
    versionMultipliers: { "actuals": 1.000, "aop-fy26": 1.250, "reforecast-q3": 1.200, "prior-year": 0.800, "actuals-fy26": 1.280 },
    buGrowthDeltas: {
      "Enterprise": { "actuals": 0, "aop-fy26": 0.02, "reforecast-q3": 0.01, "prior-year": 0, "actuals-fy26": 0.03 },
      "Mid-Market": { "actuals": 0, "aop-fy26": 0.04, "reforecast-q3": 0.03, "prior-year": 0, "actuals-fy26": 0.05 },
      "SMB": { "actuals": 0, "aop-fy26": 0.06, "reforecast-q3": 0.04, "prior-year": 0, "actuals-fy26": 0.07 },
      "Self-Serve": { "actuals": 0, "aop-fy26": 0.08, "reforecast-q3": 0.06, "prior-year": 0, "actuals-fy26": 0.10 },
    },
  },

  bsRatios: { dso: 45, dio: 0, dpo: 30, ppeToRevenue: 0.06, capexToRevenue: 0.025, dividendPct: 0, debtRepaymentPct: 0.01 },

  kpis: {
    primary: [
      { label: "ARR", field: "arr", format: "currency", target: 500_000_000, ragThresholds: { green: 450_000_000, amber: 400_000_000 } },
      { label: "NRR", field: "nrr", format: "pct", target: 120, ragThresholds: { green: 115, amber: 100 } },
      { label: "CAC Payback", field: "cacPayback", format: "number", target: 18, ragThresholds: { green: 18, amber: 24 } },
      { label: "Gross Margin", field: "grossMargin", format: "pct", target: 76, ragThresholds: { green: 75, amber: 65 } },
    ],
    secondary: [
      { label: "Rule of 40", field: "ruleOf40", format: "number" },
      { label: "LTV/CAC", field: "ltvCac", format: "ratio" },
      { label: "Magic Number", field: "magicNumber", format: "ratio" },
      { label: "Logo Churn %", field: "logoChurn", format: "pct" },
    ],
  },

  seasonality: {
    revenue: [0.84, 0.84, 1.08, 0.96, 0.96, 0.96, 0.84, 0.84, 1.08, 1.08, 1.08, 1.44],
    byBu: {
      "Enterprise": [0.75, 0.75, 1.15, 0.90, 0.90, 0.95, 0.80, 0.80, 1.10, 1.10, 1.15, 1.65],
      "Mid-Market": [0.85, 0.85, 1.05, 0.95, 0.95, 0.95, 0.85, 0.85, 1.05, 1.10, 1.10, 1.45],
      "SMB": [0.90, 0.90, 1.00, 0.98, 0.98, 0.98, 0.88, 0.88, 1.05, 1.05, 1.05, 1.35],
      "Self-Serve": [0.95, 0.95, 1.00, 1.00, 1.00, 1.00, 0.92, 0.92, 1.02, 1.02, 1.08, 1.14],
    },
  },

  scenarios: {
    baseRevenue: 400_000_000,
    sliders: [
      { id: "nrr", label: "Net Revenue Retention", unit: "%", min: 85, max: 145, default: 120, step: 1 },
      { id: "new_logo_growth", label: "New Logo Growth", unit: "%", min: -20, max: 60, default: 25, step: 5 },
      { id: "gross_churn", label: "Gross Churn Rate", unit: "%", min: 0, max: 25, default: 8, step: 1 },
      { id: "sm_pct", label: "S&M as % of Revenue", unit: "%", min: 15, max: 50, default: 32, step: 1 },
    ],
    presets: [
      { name: "Conservative", description: "Low growth, high efficiency", values: { nrr: 105, new_logo_growth: 10, gross_churn: 12, sm_pct: 25 } },
      { name: "Base Case", description: "Current consensus", values: { nrr: 120, new_logo_growth: 25, gross_churn: 8, sm_pct: 32 } },
      { name: "Aggressive", description: "Invest for growth", values: { nrr: 135, new_logo_growth: 45, gross_churn: 5, sm_pct: 40 } },
    ],
  },

  agents: {
    commandCenter: { name: "SaaS Command Center", greeting: "I'm the CloudMetrics command center agent. Ask me about ARR, NRR, Rule of 40, or growth efficiency across all segments.", capabilities: ["ARR vs plan analysis", "Rule of 40 trend", "NRR by region", "Growth vs efficiency trade-off"] },
    revenue: { name: "ARR Planning Advisor", greeting: "I'm the ARR Planning advisor. I can analyse ARR waterfall movements, cohort retention, ACV trends, and pipeline coverage.", capabilities: ["ARR waterfall breakdown", "Cohort retention analysis", "ACV trends by segment", "Pipeline coverage for new logo"] },
    cost: { name: "Cost of Revenue Advisor", greeting: "I'm the Cost of Revenue advisor. I can analyse cloud hosting costs, gross margin by product, PS margin, and support efficiency.", capabilities: ["Cloud cost per customer trend", "Gross margin by product line", "PS margin analysis", "Support ticket efficiency"] },
    workforce: { name: "Workforce Advisor", greeting: "I'm the Workforce advisor. I can analyse R&D vs S&M ratio, AE productivity, hiring plan progress, and headcount efficiency.", capabilities: ["R&D to S&M headcount ratio", "ARR per quota-carrying rep", "Hiring plan vs actual by function", "Engineering velocity metrics"] },
    scenario: { name: "Growth vs Efficiency Planner", greeting: "I'm the Growth vs Efficiency planner. I can model NRR sensitivity, hiring freezes, churn scenarios, and Rule of 40 trade-offs.", capabilities: ["NRR impact on 12-month ARR", "S&M freeze impact on new logo", "Rule of 40 under each scenario", "Burn rate sensitivity"] },
  },

  versions: [
    { id: 1, label: "Actuals", type: "ACTUALS", locked: true, switchoverPeriod: null, status: "system", editable: false },
    { id: 2, label: "Budget", type: "TARGET", locked: true, switchoverPeriod: null, status: "locked", editable: false },
    { id: 3, label: "Q3 Forecast", type: "FORECAST", locked: false, switchoverPeriod: "2026-10", status: "active", editable: true }
  ],

  headcount: {
    baseHc: 850,
    avgCostPerFte: 145000,
    roles: [
      { label: "Software Engineers", count: 280, costPerFte: 185000 },
      { label: "Account Executives", count: 120, costPerFte: 175000 },
      { label: "SDRs & Demand Gen", count: 80, costPerFte: 85000 },
      { label: "Customer Support", count: 60, costPerFte: 72000 },
      { label: "Product & Design", count: 45, costPerFte: 165000 },
      { label: "Marketing", count: 35, costPerFte: 130000 },
      { label: "Finance, Legal, HR", count: 85, costPerFte: 140000 },
      { label: "SRE & DevOps", count: 40, costPerFte: 190000 },
      { label: "Professional Services", count: 55, costPerFte: 125000 },
      { label: "Management & Other", count: 50, costPerFte: 200000 },
    ],
  },

  intercompany: {
    flows: [
      { fromEntity: "NA Inc.", toEntity: "EMEA Ltd.", amount: 35_000_000, description: "Intercompany license and support fees" },
      { fromEntity: "NA Inc.", toEntity: "APAC Pte Ltd", amount: 18_000_000, description: "R&D cost allocation" },
    ],
  },

  pxqData: {
    "Enterprise": { monthlyVolume: 450, unitPrice: 33333, seasonality: [0.75, 0.75, 1.15, 0.90, 0.90, 0.95, 0.80, 0.80, 1.10, 1.10, 1.15, 1.65] },
    "Mid-Market": { monthlyVolume: 1200, unitPrice: 8333, seasonality: [0.85, 0.85, 1.05, 0.95, 0.95, 0.95, 0.85, 0.85, 1.05, 1.10, 1.10, 1.45] },
    "SMB": { monthlyVolume: 3500, unitPrice: 1429, seasonality: [0.90, 0.90, 1.00, 0.98, 0.98, 0.98, 0.88, 0.88, 1.05, 1.05, 1.05, 1.35] },
    "Self-Serve": { monthlyVolume: 8000, unitPrice: 417, seasonality: [0.95, 0.95, 1.00, 1.00, 1.00, 1.00, 0.92, 0.92, 1.02, 1.02, 1.08, 1.14] },
  },

  entityMetadata: {
    "NA Inc.": { currency: "USD", region: "North America", legalSuffix: "Inc." },
    "EMEA Ltd.": { currency: "EUR", region: "EMEA", legalSuffix: "Ltd." },
    "APAC Pte Ltd": { currency: "SGD", region: "Asia-Pacific", legalSuffix: "Pte Ltd" },
    "LATAM S.A.": { currency: "BRL", region: "Latin America", legalSuffix: "S.A." },
  },

  buEntity: { "Enterprise": "NA Inc.", "Mid-Market": "NA Inc.", "SMB": "NA Inc.", "Self-Serve": "NA Inc." },
  buProducts: { "Enterprise": ["Platform", "Analytics", "Security"], "Mid-Market": ["Platform", "Analytics"], "SMB": ["Platform"], "Self-Serve": ["Platform", "Premium Support"] },
  productCategory: { "Platform": "Direct Sales", "Analytics": "Direct Sales", "Security": "Partner/Reseller", "Premium Support": "PLG/Self-Serve" },

  drillDown: {
    entityClients: {
      "NA Inc.": ["Salesforce", "HubSpot", "Zoom", "Shopify", "Datadog"],
      "EMEA Ltd.": ["SAP", "Spotify", "Adyen", "Wise", "UiPath"],
      "APAC Pte Ltd": ["Atlassian", "Canva", "Afterpay", "Grab"],
      "LATAM S.A.": ["MercadoLibre", "Nubank", "VTEX"],
    },
    invoicePrefix: "SUB",
    documentTypes: ["Annual Subscription", "Usage Overage", "Premium Support SLA", "Professional Services SOW"],
  },

  narrative: {
    demoScript: {
      commandCenter: "This is the SaaS command center. ARR, NRR, Gross Margin, and Rule of 40 at a glance. Everything is live from the planning model, updated in real-time as bookings close.",
      revenue: "Revenue planning for SaaS is an ARR waterfall: Beginning ARR + New Logo + Expansion - Contraction - Churn = Ending ARR. Each segment has its own retention curve and ACV profile.",
      cogs: "Cost of Revenue for SaaS is dominated by cloud hosting (40%), customer support, and professional services delivery. Gross margin target is 76% — cloud cost efficiency is the key lever.",
      opex: "OpEx is structured as S&M (sales + marketing), R&D (engineering + product), and G&A. The S&M to R&D ratio is the most important planning decision for a growth-stage SaaS company.",
      headcount: "Headcount is 850 FTE. Engineering is 33% of headcount, Sales is 24%. The R&D-to-S&M ratio determines whether we're investing for growth or efficiency.",
      capex: "CapEx is minimal for SaaS — mostly capitalized software development under ASC 350-40 and office buildout. Total CapEx intensity is about 2.5% of revenue.",
      financialStatements: "Three-statement model with SaaS-specific items: Deferred Revenue is the dominant current liability (subscription prepayments), Deferred Commissions are capitalized under ASC 606, and there's zero inventory.",
      scenarios: "Four scenario drivers: NRR, New Logo Growth, Gross Churn Rate, and S&M as % of Revenue. The Rule of 40 (Revenue Growth + FCF Margin) is the key constraint — these sliders show the trade-off.",
      consolidation: "Group consolidation across 4 regions. Intercompany flows are license fees and R&D cost allocation from NA to international entities.",
    },
    cfoAdvisorSignals: [
      "ARR tracking at $420M, +25% YoY — Enterprise segment leading with 32% growth",
      "NRR at 122% — expansion outpacing churn for the 8th consecutive quarter",
      "Gross Margin at 76.5% — cloud cost optimization programme delivering 2pp improvement",
      "Rule of 40 score at 45 — comfortably above the 40 threshold",
      "Key Risk: Enterprise pipeline coverage at 2.8x vs 3.5x target for Q4 quota",
    ],
    competitivePositioning: [
      "vs Excel: real-time ARR waterfall with cohort-level drill-through",
      "vs Anaplan: native ARR waterfall, not a custom model build",
      "vs Adaptive: pre-built SaaS unit economics (CAC, LTV, payback) per segment",
      "vs planning-cube tools: Cortex ML on product usage data for churn/expansion predictions",
    ],
  },

  sites: ["SF HQ", "NYC Office", "London Hub", "Singapore Office", "Sao Paulo Office"],
  commodities: [{ label: "AWS Compute (On-Demand)", unit: "$/hour" }, { label: "Snowflake Credits", unit: "$/credit" }],
  regulations: { primary: "SOC 2 Type II", safety: "GDPR / CCPA" },
  specialistRole: "VP Revenue Operations",

  // ─── v5.0 Multi-Currency Configuration ──────────────────────
  currencyConfig: {
    functionalCurrency: "USD",
    reportingCurrencies: ["USD", "EUR", "GBP"],
    defaultReportingCurrency: "USD",
    pivotCurrency: "USD",
    entityCurrencyMap: {
      "CloudCo NA Inc.": "USD",
      "CloudCo EMEA Ltd": "GBP",
      "CloudCo APAC Pte": "SGD",
      "CloudCo LATAM SA": "BRL",
    },
    translationRules: {
      incomeStatement: "AVERAGE",
      balanceSheetMonetary: "CLOSING",
      balanceSheetNonMonetary: "HISTORICAL",
      equity: "HISTORICAL",
      cashFlow: "AVERAGE",
    },
    enableCTA: true,
    ctaEquityAccountId: "bs-oci",
    enableRevaluation: false,
    revalPnLAccountId: "nonop-oth",
    fxRateSource: "MANUAL",
    budgetRatePolicy: "FIXED_AT_CREATION",
  },

  // ─── v5.0 Security Configuration ───────────────────────────
  securityConfig: {
    enableRLS: true,
    enableDimensionSecurity: false,
    enableDualApproval: true,
    defaultRole: "PLANNER",
    soxComplianceMode: false,
    segregationRules: [
      { role1: "PLANNER", role2: "APPROVER", rule: "CANNOT_COEXIST" },
    ],
    autoLockOnApproval: true,
    autoLockOnPeriodClose: false,
  },
};
