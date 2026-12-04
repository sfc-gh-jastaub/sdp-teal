// ═══════════════════════════════════════════════════════════════
// PHARMA CONFIG — Tier A reference deployment (fictional: Helix Therapeutics)
// Generated from: industry-templates/tier-a-full/pharma/
//
// Interface-compliant reference (validator + G1–G14). All figures are fictional.
//   FY2025 net revenue CHF 18.0B · FY2026 AOP CHF 19.8B (+10%)
//   GTN 44% blended (tradeDeductionPct 0.786 → T / (1 + T))
//   COGS 20.6% (product amortization carried in D&A) · OpEx 39% · R&D ≈ 17.1%
//   COA uses the fixed statement-cube leaf ids (rev-gross, rev-ded, cogs-mat …).
// ═══════════════════════════════════════════════════════════════

import type { IndustryConfig } from "./industry-config";

const ENTITIES = ["Helix US Inc.", "Helix EU GmbH", "Helix Japan KK", "Helix China Ltd"];

export const CONFIG: IndustryConfig = {
  company: {
    full: "Helix Therapeutics plc",
    short: "Helix",
    hq: "Basel, Switzerland",
    cfo: "Thomas Keller",
    cfoTitle: "Chief Financial Officer",
  },
  industry: {
    id: "pharma",
    tier: "A",
    description: "Global pharma — branded Rx, biologics, gene therapy and vaccines",
    revenueModel: "Gross-to-Net (TRx × WAC − GTN Deductions)",
    cogsModel: "API + Manufacturing + Packaging + QC + Royalties (product amortization in D&A)",
  },
  currency: { code: "CHF", symbol: "CHF", fxPair: "CHF/USD", fxRate: 1.14 },
  fiscalYear: {
    currentYear: 2026,
    actualsLabel: "FY2025 Actuals",
    aopLabel: "FY2026 AOP",
    reforecastLabel: "Q3 2026 Reforecast",
    priorYearLabel: "FY2024 Prior Year",
  },

  dimensions: {
    primary: { label: "Legal Entity", allLabel: "All Entities", values: ENTITIES },
    secondary: {
      label: "Therapeutic Area",
      allLabel: "All Therapeutic Areas",
      values: ["Oncology", "Immunology", "Cardiovascular", "Neuroscience", "Rare Disease", "Vaccines"],
    },
    tertiary: {
      label: "Brand",
      allLabel: "All Brands",
      values: ["HelixOne (PD-L1)", "HelixDual (bispecific)", "ImmunoShield (IL-6)", "CardioSafe (PCSK9)", "NeuroCalm (CGRP)", "RareVita (gene therapy)", "VaxGuard (RSV vaccine)", "Legacy Portfolio"],
    },
    quaternary: {
      label: "Payer Channel",
      allLabel: "All Payer Channels",
      values: ["Commercial", "Medicare Part D", "Medicaid", "VA / DoD", "Ex-US Public Payer", "Cash Pay"],
    },
    quinary: {
      label: "Geography",
      allLabel: "All Geographies",
      values: ["US", "EU Big 5", "Japan", "China", "Rest of World"],
    },
    senary: {
      label: "Lifecycle Stage",
      allLabel: "All Stages",
      values: ["Launch (0-3 yr)", "Growth (3-8 yr)", "Mature (8-LOE)", "LOE / Generic Entry", "Pipeline (pre-launch)"],
    },
  },

  pxq: {
    volumeLabel: "Monthly TRx",
    priceLabel: "Net Price per Script (CHF)",
    priceUnit: "CHF/TRx",
    formula: "Gross Sales = TRx × WAC; Net Sales = Gross Sales − GTN Deductions",
    streams: [
      { code: "specialty", label: "Specialty & Biologic Brands", share: 0.70 },
      { code: "primary-care", label: "Primary Care & Vaccines", share: 0.24 },
      { code: "royalty", label: "Royalty & Out-Licensing Income", share: 0.06 },
    ],
  },

  coa: {
    is: [
      { id: "rev", label: "Net Sales", level: 0, isGroup: true, source: "calc", formula: "Gross Sales − GTN Deductions", children: ["rev-gross", "rev-ded"] },
      { id: "rev-gross", label: "Gross Sales (WAC)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "rev-ded", label: "Gross-to-Net Deductions (rebates, chargebacks, returns, co-pay)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs", label: "Cost of Goods Sold", level: 0, isGroup: true, source: "calc", formula: "API + Manufacturing + Packaging, QC & Royalties", children: ["cogs-mat", "cogs-lab", "cogs-oh"] },
      { id: "cogs-mat", label: "API (Active Pharmaceutical Ingredient)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs-lab", label: "Manufacturing (fill/finish, biologics)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs-oh", label: "Packaging, QC & Royalties Payable", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "gp", label: "Gross Profit", level: 0, isGroup: true, source: "calc", formula: "Net Sales − COGS", children: ["rev", "cogs"] },
      { id: "gp-pct", label: "Gross Margin %", level: 0, isGroup: false, source: "calc", formula: "GP / Net Sales x 100", isPct: true },
      { id: "opex-excl", label: "Operating Expenses", level: 0, isGroup: true, source: "calc", formula: "Selling & Marketing + R&D + G&A", children: ["opex-sm", "opex-rd", "opex-ga"] },
      { id: "opex-sm", label: "Selling & Marketing", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "opex-rd", label: "Research & Development", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "opex-ga", label: "General & Administration (incl. Medical Affairs)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "ebitda", label: "EBITDA", level: 0, isGroup: true, source: "calc", formula: "GP − OpEx", children: ["gp", "opex-excl"] },
      { id: "ebitda-pct", label: "EBITDA Margin %", level: 0, isGroup: false, source: "calc", formula: "EBITDA / Net Sales x 100", isPct: true },
      { id: "da", label: "Depreciation & Amortization", level: 0, isGroup: true, source: "calc", formula: "Product Intangibles + Sites + IT & Software", children: ["da-plants", "da-facilities", "da-tech"] },
      { id: "da-plants", label: "Amortization of Marketed-Product Intangibles", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "da-facilities", label: "Depreciation — Manufacturing & R&D Sites", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "da-tech", label: "IT & Software D&A", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "ebit", label: "Operating Income", level: 0, isGroup: true, source: "calc", formula: "EBITDA − D&A", children: ["ebitda", "da"] },
      { id: "ebit-pct", label: "Operating Margin %", level: 0, isGroup: false, source: "calc", formula: "Operating Income / Net Sales x 100", isPct: true },
      { id: "nonop", label: "Net Financial Items", level: 0, isGroup: true, source: "calc", formula: "Interest Income − Interest Expense + Other Financial", children: ["nonop-ii", "nonop-ie", "nonop-oth"] },
      { id: "nonop-ii", label: "Interest Income", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "nonop-ie", label: "Interest Expense", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "nonop-oth", label: "Other Financial Income & Expense (incl. FX)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "ebt", label: "Income Before Taxes", level: 0, isGroup: true, source: "calc", formula: "Operating Income + Net Financial Items", children: ["ebit", "nonop"] },
      { id: "tax", label: "Income Taxes", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "ni", label: "Net Income", level: 0, isGroup: true, source: "calc", formula: "Income Before Taxes − Taxes", children: ["ebt", "tax"] },
      { id: "ni-pct", label: "Net Income Margin %", level: 0, isGroup: false, source: "calc", formula: "NI / Net Sales x 100", isPct: true },
    ],
    bs: [
      { id: "bs-assets", label: "Total Assets", level: 0, isGroup: true, source: "calc", formula: "Current Assets + Non-Current Assets", children: ["bs-ca", "bs-nca"] },
      { id: "bs-ca", label: "Current Assets", level: 1, isGroup: true, source: "calc", formula: "Cash + Receivables + Inventories + Prepaids", children: ["bs-cash", "bs-ar", "bs-inv", "bs-prepaid"] },
      { id: "bs-cash", label: "Cash & Short-Term Investments", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-ar", label: "Trade Receivables", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv", label: "Inventories", level: 2, isGroup: true, source: "calc", formula: "API + Bulk Drug Substance + Finished Goods", children: ["bs-inv-rm", "bs-inv-wip", "bs-inv-fg"] },
      { id: "bs-inv-rm", label: "API & Raw Materials", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv-wip", label: "Bulk Drug Substance (WIP)", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv-fg", label: "Finished Goods", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-prepaid", label: "Prepaid Expenses & Other Current Assets", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-nca", label: "Non-Current Assets", level: 1, isGroup: true, source: "calc", formula: "PP&E + Accum. Depreciation + Intangibles & Goodwill + Other", children: ["bs-ppe-gross", "bs-accum-dep", "bs-intangibles", "bs-other-nca"] },
      { id: "bs-ppe-gross", label: "PP&E — Manufacturing (gross)", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-accum-dep", label: "Accumulated Depreciation", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-intangibles", label: "Intangibles, Goodwill & IPR&D", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-other-nca", label: "Other Non-Current Assets", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-liab-eq", label: "Total Liabilities & Equity", level: 0, isGroup: true, source: "calc", formula: "Current Liabilities + Non-Current Liabilities + Equity", children: ["bs-cl", "bs-ncl", "bs-equity"] },
      { id: "bs-cl", label: "Current Liabilities", level: 1, isGroup: true, source: "calc", formula: "Payables + Accruals + ST Debt + GTN Accruals", children: ["bs-ap", "bs-accrued", "bs-st-debt", "bs-def-rev"] },
      { id: "bs-ap", label: "Trade Payables", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-accrued", label: "Accrued Expenses", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-st-debt", label: "Short-Term Debt", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-def-rev", label: "GTN Accrual (rebates payable)", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-ncl", label: "Non-Current Liabilities", level: 1, isGroup: true, source: "calc", formula: "LT Debt + Deferred Tax + Other", children: ["bs-lt-debt", "bs-def-tax", "bs-other-ncl"] },
      { id: "bs-lt-debt", label: "Debt (bonds & credit facility)", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-def-tax", label: "Deferred Tax Liabilities", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-other-ncl", label: "Other Non-Current Liabilities", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-equity", label: "Equity", level: 1, isGroup: true, source: "calc", formula: "Share Capital + Retained Earnings + OCI", children: ["bs-share-cap", "bs-retained", "bs-oci"] },
      { id: "bs-share-cap", label: "Share Capital", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-retained", label: "Retained Earnings", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-oci", label: "Other Comprehensive Income (incl. CTA)", level: 2, isGroup: false, source: "gl", formula: "" },
    ],
    cf: [
      { id: "cfo", label: "Cash Flow from Operating Activities", level: 0, isGroup: true, source: "calc", formula: "NI + D&A + Working Capital", children: ["cf-ni", "cf-da", "cf-dar", "cf-dinv", "cf-dap", "cf-dwc"] },
      { id: "cf-ni", label: "Net Income", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-da", label: "D&A and Amortisation (add-back)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dar", label: "Change in Trade Receivables", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dinv", label: "Change in Inventories", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dap", label: "Change in Trade Payables", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dwc", label: "Change in GTN Accruals & Other", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cfi", label: "Cash Flow from Investing Activities", level: 0, isGroup: true, source: "calc", formula: "CapEx + Disposals + Acquisitions / Licensing", children: ["cf-capex", "cf-disposals", "cf-acq"] },
      { id: "cf-capex", label: "CapEx — Manufacturing & R&D", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-disposals", label: "Proceeds from Disposals", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-acq", label: "Acquisitions / Licensing Deals", level: 1, isGroup: false, source: "gl", formula: "" },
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
      { id: "stat-trx", label: "Total TRx (monthly)", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "stat-nbrx", label: "New-to-Brand Prescriptions (NBRx)", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "stat-gtn", label: "GTN Rate (blended, % of gross)", level: 0, isGroup: false, source: "calc", formula: "GTN Deductions / Gross Sales" },
      { id: "stat-rd", label: "R&D as % of Net Sales", level: 0, isGroup: false, source: "calc", formula: "R&D / Net Sales" },
    ],
  },

  cogs: {
    categories: [
      { code: "cogs-api", label: "API (Active Pharmaceutical Ingredient)", share: 0.30, driver: "Batch volume × API cost per kg" },
      { code: "cogs-mfg", label: "Manufacturing (fill/finish, biologics)", share: 0.25, driver: "Batches × conversion cost" },
      { code: "cogs-pack", label: "Packaging & Cold-Chain Distribution", share: 0.15, driver: "Shipments × cold-chain cost" },
      { code: "cogs-qc", label: "QC & Regulatory Compliance", share: 0.10, driver: "Batch release tests" },
      { code: "cogs-royalty", label: "Royalties Payable (in-licensed products)", share: 0.20, driver: "Licensed-brand net sales × royalty rate" },
    ],
    totalPct: 0.206,
  },

  opex: {
    costCenters: [
      { code: "4100", label: "R&D", glRange: "4100-4199",
        hcLines: [{ label: "R&D Scientists & Clinical", baseCost: 1_800_000_000, headcount: 12000 }],
        nonHcLines: [{ label: "Clinical Trials & CROs", baseCost: 800_000_000 }, { label: "Lab Consumables & Platforms", baseCost: 478_000_000 }] },
      { code: "4200", label: "Sales Force & Field Medical", glRange: "4200-4299",
        hcLines: [{ label: "Sales Representatives", baseCost: 880_000_000, headcount: 8000 }],
        nonHcLines: [{ label: "Field Force Travel & Fleet", baseCost: 400_000_000 }, { label: "CRM & Sales Operations", baseCost: 225_000_000 }] },
      { code: "4300", label: "Marketing & Commercial", glRange: "4300-4399",
        hcLines: [{ label: "Commercial & Marketing", baseCost: 650_000_000, headcount: 5000 }],
        nonHcLines: [{ label: "Brand Campaigns & DTC", baseCost: 250_000_000 }, { label: "Congresses & HCP Education", baseCost: 126_000_000 }] },
      { code: "4400", label: "Medical Affairs", glRange: "4400-4499",
        hcLines: [{ label: "Medical Affairs & MSLs", baseCost: 420_000_000, headcount: 3000 }],
        nonHcLines: [{ label: "Phase IV & Real-World Evidence", baseCost: 80_000_000 }, { label: "Medical Education Grants", baseCost: 47_000_000 }] },
      { code: "4500", label: "G&A", glRange: "4500-4599",
        hcLines: [{ label: "Corporate Functions", baseCost: 700_000_000, headcount: 7000 }],
        nonHcLines: [{ label: "IT & Digital", baseCost: 120_000_000 }, { label: "Legal, Audit & Advisory", baseCost: 80_000_000 }] },
    ],
    totalPct: 0.39,
  },

  capex: {
    categories: [
      { label: "Manufacturing Facilities (biologics, fill/finish)", annualAmount: 432_000_000, depreciationYears: 20 },
      { label: "Lab & R&D Infrastructure", annualAmount: 270_000_000, depreciationYears: 15 },
      { label: "IT & Digital Health Platforms", annualAmount: 162_000_000, depreciationYears: 5 },
      { label: "Cold-Chain & Distribution", annualAmount: 108_000_000, depreciationYears: 10 },
      { label: "Office & Corporate", annualAmount: 108_000_000, depreciationYears: 25 },
    ],
    openingGross: 4_500_000_000,
    openingAccumDepr: 2_800_000_000,
  },

  financials: {
    baseRevenue: 18_000_000_000,
    targetRevenue: 19_800_000_000,
    aopCogsPct: 0.206,
    aopOpexPct: 0.39,
    aopGrossMarginPct: 0.794,
    effectiveTaxRate: 0.16,
    tradeDeductionPct: 0.786,
    buRevenues: { "Oncology": 6_300_000_000, "Immunology": 3_600_000_000, "Cardiovascular": 2_700_000_000, "Neuroscience": 2_160_000_000, "Rare Disease": 1_800_000_000, "Vaccines": 1_440_000_000 },
    buCogsPct: { "Oncology": 0.18, "Immunology": 0.20, "Cardiovascular": 0.25, "Neuroscience": 0.22, "Rare Disease": 0.15, "Vaccines": 0.30 },
    buOpexPct: { "Oncology": 0.40, "Immunology": 0.38, "Cardiovascular": 0.35, "Neuroscience": 0.42, "Rare Disease": 0.45, "Vaccines": 0.32 },
    buDaPct: { "Oncology": 0.04, "Immunology": 0.03, "Cardiovascular": 0.03, "Neuroscience": 0.04, "Rare Disease": 0.05, "Vaccines": 0.03 },
    buEntityShares: {
      "Oncology": { "Helix US Inc.": 0.55, "Helix EU GmbH": 0.25, "Helix Japan KK": 0.12, "Helix China Ltd": 0.08 },
      "Immunology": { "Helix US Inc.": 0.50, "Helix EU GmbH": 0.28, "Helix Japan KK": 0.12, "Helix China Ltd": 0.10 },
      "Cardiovascular": { "Helix US Inc.": 0.45, "Helix EU GmbH": 0.30, "Helix Japan KK": 0.15, "Helix China Ltd": 0.10 },
      "Neuroscience": { "Helix US Inc.": 0.52, "Helix EU GmbH": 0.25, "Helix Japan KK": 0.13, "Helix China Ltd": 0.10 },
      "Rare Disease": { "Helix US Inc.": 0.60, "Helix EU GmbH": 0.25, "Helix Japan KK": 0.10, "Helix China Ltd": 0.05 },
      "Vaccines": { "Helix US Inc.": 0.40, "Helix EU GmbH": 0.30, "Helix Japan KK": 0.15, "Helix China Ltd": 0.15 },
    },
    productShares: { "HelixOne (PD-L1)": 0.20, "HelixDual (bispecific)": 0.12, "ImmunoShield (IL-6)": 0.15, "CardioSafe (PCSK9)": 0.12, "NeuroCalm (CGRP)": 0.10, "RareVita (gene therapy)": 0.08, "VaxGuard (RSV vaccine)": 0.08, "Legacy Portfolio": 0.15 },
    channelSplits: { "US": 0.50, "EU Big 5": 0.24, "Japan": 0.12, "China": 0.09, "Rest of World": 0.05 },
    regionShares: { "Commercial": 0.30, "Medicare Part D": 0.15, "Medicaid": 0.05, "VA / DoD": 0.02, "Ex-US Public Payer": 0.42, "Cash Pay": 0.06 },
    versionMultipliers: { "actuals": 1.000, "aop-fy26": 1.100, "reforecast-q3": 1.085, "prior-year": 0.936, "actuals-fy26": 1.090 },
    buGrowthDeltas: {
      "Oncology": { "actuals": 0, "aop-fy26": 0, "reforecast-q3": 0.02, "prior-year": 0, "actuals-fy26": 0.02 },
      "Immunology": { "actuals": 0, "aop-fy26": 0, "reforecast-q3": 0, "prior-year": 0, "actuals-fy26": 0 },
      "Cardiovascular": { "actuals": 0, "aop-fy26": 0, "reforecast-q3": -0.02, "prior-year": 0, "actuals-fy26": -0.02 },
      "Neuroscience": { "actuals": 0, "aop-fy26": 0, "reforecast-q3": -0.01, "prior-year": 0, "actuals-fy26": -0.01 },
      "Rare Disease": { "actuals": 0, "aop-fy26": 0, "reforecast-q3": 0.01, "prior-year": 0, "actuals-fy26": 0.01 },
      "Vaccines": { "actuals": 0, "aop-fy26": 0, "reforecast-q3": -0.02, "prior-year": 0, "actuals-fy26": -0.02 },
    },
  },

  bsRatios: { dso: 55, dio: 120, dpo: 60, ppeToRevenue: 0.25, capexToRevenue: 0.06, dividendPct: 0.40, debtRepaymentPct: 0.05 },

  kpis: {
    primary: [
      { label: "Net Sales", field: "netSales", format: "currency", target: 19_800_000_000, ragThresholds: { green: 19_800_000_000, amber: 18_000_000_000 } },
      { label: "GTN Rate (blended)", field: "gtnRate", format: "pct", target: 44, ragThresholds: { green: 44, amber: 47 } },
      { label: "R&D % of Net Sales", field: "rdIntensity", format: "pct", target: 18, ragThresholds: { green: 18, amber: 22 } },
      { label: "Operating Margin", field: "operatingMargin", format: "pct", target: 35, ragThresholds: { green: 35, amber: 28 } },
    ],
    secondary: [
      { label: "TRx Growth", field: "trxGrowth", format: "pct" },
      { label: "NBRx Share", field: "nbrxShare", format: "pct" },
      { label: "Free Cash Flow", field: "freeCashFlow", format: "currency" },
      { label: "Pipeline rNPV", field: "pipelineNpv", format: "currency" },
    ],
  },

  seasonality: {
    revenue: [0.96, 0.96, 0.96, 0.96, 0.96, 1.08, 0.96, 0.96, 0.96, 1.08, 1.08, 1.08],
    byBu: {
      "Oncology": [0.96, 0.96, 0.96, 0.96, 0.96, 1.08, 0.96, 0.96, 0.96, 1.08, 1.08, 1.08],
      "Immunology": [0.96, 0.96, 0.96, 1.08, 0.96, 0.96, 0.96, 0.96, 0.96, 1.08, 1.08, 1.08],
      "Cardiovascular": [0.96, 0.96, 0.96, 0.96, 0.96, 1.08, 0.96, 0.96, 0.96, 1.08, 1.08, 1.08],
      "Neuroscience": [0.96, 0.96, 0.96, 0.96, 1.08, 0.96, 0.96, 0.96, 0.96, 1.08, 1.08, 1.08],
      "Rare Disease": [1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00],
      "Vaccines": [0.70, 0.60, 0.60, 0.60, 0.60, 0.70, 0.90, 1.20, 1.60, 1.70, 1.50, 1.30],
    },
    byEntity: {
      "Helix US Inc.": [0.94, 0.96, 0.98, 0.98, 1.00, 1.00, 1.00, 0.98, 1.00, 1.04, 1.04, 1.08],
      "Helix EU GmbH": [1.02, 0.98, 1.00, 0.98, 0.98, 0.98, 0.94, 0.88, 1.00, 1.06, 1.06, 1.12],
      "Helix Japan KK": [1.00, 0.96, 1.04, 1.00, 0.98, 1.00, 0.98, 0.98, 1.00, 1.02, 1.00, 1.04],
      "Helix China Ltd": [1.10, 0.84, 1.02, 1.00, 0.98, 0.98, 0.98, 0.98, 1.00, 1.00, 1.02, 1.10],
    },
  },

  scenarios: {
    baseRevenue: 18_000_000_000,
    sliders: [
      { id: "trx_growth", label: "TRx Growth", unit: "%", min: -5, max: 20, default: 8, step: 1 },
      { id: "gtn_pct", label: "GTN % (blended)", unit: "%", min: 35, max: 60, default: 44, step: 1 },
      { id: "loe_impact", label: "LOE Revenue at Risk", unit: "CHF M", min: 0, max: 5000, default: 800, step: 100 },
      { id: "rd_intensity", label: "R&D % of Revenue", unit: "%", min: 12, max: 25, default: 18, step: 1 },
    ],
    presets: [
      { name: "Conservative (Patent Cliff)", description: "NeuroCalm LOE pulled forward, rising rebate pressure", values: { trx_growth: 2, gtn_pct: 52, loe_impact: 3000, rd_intensity: 22 } },
      { name: "Base Case", description: "FY2026 AOP assumptions", values: { trx_growth: 8, gtn_pct: 44, loe_impact: 800, rd_intensity: 18 } },
      { name: "Aggressive (Launch Cycle)", description: "HelixDual launch and VaxGuard uptake outperform", values: { trx_growth: 15, gtn_pct: 40, loe_impact: 200, rd_intensity: 16 } },
    ],
  },

  agents: {
    commandCenter: { name: "Pharma Command Center", greeting: "I'm the Helix Command Center agent. Ask me about net sales vs AOP by therapeutic area, the gross-to-net trend, or margin drivers.", capabilities: ["Net sales vs AOP by TA", "GTN trend and rebate pressure", "Operating margin tracking"] },
    revenue: { name: "Commercial & GTN Agent", greeting: "I'm the Commercial & GTN agent. I can decompose net sales into TRx, WAC and gross-to-net deductions by brand and payer channel.", capabilities: ["TRx and NBRx trend by brand", "340B and Medicaid exposure", "Payer-channel GTN decomposition"] },
    cost: { name: "COGS & Manufacturing Agent", greeting: "I'm the COGS & Manufacturing agent. I can analyse COGS by API, manufacturing, cold chain and royalties.", capabilities: ["Gross margin by product — biologics vs oral solids", "Royalty burden on in-licensed brands", "Cold-chain cost trends"] },
    workforce: { name: "R&D & Field Force Agent", greeting: "I'm the R&D & Field Force agent. I can analyse R&D spend per asset and sales force productivity.", capabilities: ["R&D spend per pipeline asset", "Sales rep productivity by territory", "MSL coverage for launches"] },
    scenario: { name: "Pipeline & LOE Agent", greeting: "I'm the Pipeline & LOE agent. I can model patent-cliff erosion and launch upside on the full P&L.", capabilities: ["Patent cliff: LOE impact on 3-year P&L", "Launch peak-sales scenarios", "Full P&L and cash impact"] },
  },

  versions: [
    { id: 1, label: "Actuals", type: "ACTUALS", locked: true, switchoverPeriod: null, status: "system", editable: false },
    { id: 2, label: "Budget", type: "TARGET", locked: true, switchoverPeriod: null, status: "locked", editable: false },
    { id: 3, label: "Q3 Forecast", type: "FORECAST", locked: false, switchoverPeriod: "2026-10", status: "active", editable: true }
  ],

  headcount: {
    baseHc: 45000,
    avgCostPerFte: 120000,
    roles: [
      { label: "R&D Scientists & Clinical", count: 12000, costPerFte: 150000 },
      { label: "Sales Representatives", count: 8000, costPerFte: 110000 },
      { label: "Manufacturing & QC", count: 10000, costPerFte: 85000 },
      { label: "Medical Affairs", count: 3000, costPerFte: 140000 },
      { label: "Commercial & Marketing", count: 5000, costPerFte: 130000 },
      { label: "Corporate Functions", count: 7000, costPerFte: 100000 },
    ],
  },

  intercompany: {
    flows: [
      { fromEntity: "Helix EU GmbH", toEntity: "Helix US Inc.", amount: 2_200_000_000, description: "Royalty / license fee — IP holding entity licensing US commercialisation rights" },
      { fromEntity: "Helix US Inc.", toEntity: "Helix EU GmbH", amount: 800_000_000, description: "Cost-plus manufacturing — EU manufacturing for US-sold biologics" },
    ],
  },

  pxqData: {
    "Oncology": { monthlyVolume: 164_060, unitPrice: 3200, seasonality: [0.96, 0.96, 0.96, 0.96, 0.96, 1.08, 0.96, 0.96, 0.96, 1.08, 1.08, 1.08] },
    "Immunology": { monthlyVolume: 285_710, unitPrice: 1050, seasonality: [0.96, 0.96, 0.96, 1.08, 0.96, 0.96, 0.96, 0.96, 0.96, 1.08, 1.08, 1.08] },
    "Cardiovascular": { monthlyVolume: 500_000, unitPrice: 450, seasonality: [0.96, 0.96, 0.96, 0.96, 0.96, 1.08, 0.96, 0.96, 0.96, 1.08, 1.08, 1.08] },
    "Neuroscience": { monthlyVolume: 250_000, unitPrice: 720, seasonality: [0.96, 0.96, 0.96, 0.96, 1.08, 0.96, 0.96, 0.96, 0.96, 1.08, 1.08, 1.08] },
    "Rare Disease": { monthlyVolume: 6_000, unitPrice: 25000, seasonality: [1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00] },
    "Vaccines": { monthlyVolume: 1_000_000, unitPrice: 120, seasonality: [0.70, 0.60, 0.60, 0.60, 0.60, 0.70, 0.90, 1.20, 1.60, 1.70, 1.50, 1.30] },
  },

  currencyConfig: {
    functionalCurrency: "CHF",
    reportingCurrencies: ["CHF", "USD", "EUR", "JPY"],
    defaultReportingCurrency: "CHF",
    pivotCurrency: "USD",
    entityCurrencyMap: { "Helix US Inc.": "USD", "Helix EU GmbH": "EUR", "Helix Japan KK": "JPY", "Helix China Ltd": "CNY" },
    translationRules: {
      incomeStatement: "AVERAGE",
      balanceSheetMonetary: "CLOSING",
      balanceSheetNonMonetary: "HISTORICAL",
      equity: "HISTORICAL",
      cashFlow: "AVERAGE",
    },
    enableCTA: true,
    ctaEquityAccountId: "bs-oci",
    enableRevaluation: true,
    revalPnLAccountId: "nonop-oth",
    fxRateSource: "MANUAL",
    budgetRatePolicy: "FIXED_AT_CREATION",
  },

  securityConfig: {
    enableRLS: true,
    enableDimensionSecurity: true,
    enableDualApproval: true,
    defaultRole: "PLANNER",
    soxComplianceMode: true,
    segregationRules: [
      { role1: "PLANNER", role2: "APPROVER", rule: "CANNOT_COEXIST" },
      { role1: "ADMIN", role2: "AUDITOR", rule: "CANNOT_COEXIST" },
    ],
    autoLockOnApproval: true,
    autoLockOnPeriodClose: true,
  },

  entityMetadata: {
    "Helix US Inc.": { currency: "USD", region: "Americas", legalSuffix: "Inc." },
    "Helix EU GmbH": { currency: "EUR", region: "EMEA", legalSuffix: "GmbH" },
    "Helix Japan KK": { currency: "JPY", region: "Japan", legalSuffix: "KK" },
    "Helix China Ltd": { currency: "CNY", region: "China", legalSuffix: "Ltd" },
  },

  buEntity: { "Oncology": "Helix EU GmbH", "Immunology": "Helix EU GmbH", "Cardiovascular": "Helix EU GmbH", "Neuroscience": "Helix EU GmbH", "Rare Disease": "Helix US Inc.", "Vaccines": "Helix EU GmbH" },

  buProducts: {
    "Oncology": ["HelixOne (PD-L1)", "HelixDual (bispecific)"],
    "Immunology": ["ImmunoShield (IL-6)"],
    "Cardiovascular": ["CardioSafe (PCSK9)"],
    "Neuroscience": ["NeuroCalm (CGRP)"],
    "Rare Disease": ["RareVita (gene therapy)"],
    "Vaccines": ["VaxGuard (RSV vaccine)", "Legacy Portfolio"],
  },

  productCategory: {
    "HelixOne (PD-L1)": "Medicare Part D",
    "HelixDual (bispecific)": "Commercial",
    "ImmunoShield (IL-6)": "Commercial",
    "CardioSafe (PCSK9)": "Medicare Part D",
    "NeuroCalm (CGRP)": "Commercial",
    "RareVita (gene therapy)": "Ex-US Public Payer",
    "VaxGuard (RSV vaccine)": "Ex-US Public Payer",
    "Legacy Portfolio": "Ex-US Public Payer",
  },

  drillDown: {
    entityClients: {
      "Helix US Inc.": ["Specialty pharmacy networks", "Integrated delivery networks", "Infusion centres"],
      "Helix EU GmbH": ["National hospital tenders", "Regional wholesalers"],
      "Helix Japan KK": ["Pharmaceutical wholesalers (Japan)"],
      "Helix China Ltd": ["Provincial distributors (China)"],
    },
    invoicePrefix: "HLX-INV",
    documentTypes: ["Specialty Pharmacy Invoice", "Hospital Supply Contract", "340B Chargeback", "Managed Care Rebate"],
  },

  narrative: {
    demoScript: {
      commandCenter: "Helix Therapeutics command center — net sales, GTN rate, R&D intensity and operating margin. The GTN waterfall is the pharma-specific view: gross to net is where the complexity lives.",
      revenue: "Revenue in pharma is a gross-to-net waterfall: TRx × WAC gives gross sales, then managed care rebates, Medicaid rebates, chargebacks, 340B discounts, returns and co-pay assistance reduce it to net.",
      cogs: "COGS at about 21% of net sales — biologics carry higher API and fill/finish cost than oral solids. Royalties on in-licensed products are the variable component; product amortization sits in D&A.",
      opex: "OpEx is dominated by R&D at about 17% of net sales. The sales force is the second largest line — TRx per rep is the efficiency metric.",
      headcount: "45,000 FTE. R&D scientists are 27% of headcount and manufacturing & QC 22%. Sales force capacity scales with launch cadence.",
      capex: "CapEx at 6% of net sales — biologics manufacturing facilities dominate, followed by lab infrastructure and cold-chain distribution.",
      financialStatements: "Three-statement model with pharma specifics: the GTN accrual is a major current liability, intangibles and IPR&D come from acquisitions, and strong cash generation funds dividends and buybacks.",
      scenarios: "Four drivers: TRx growth, GTN %, LOE revenue at risk and R&D intensity. A patent cliff can take CHF 3B+ off the top line in a single year.",
      consolidation: "Intercompany is dominated by royalty / license flows from the IP holding entity and cost-plus manufacturing from the EU to the US.",
    },
    cfoAdvisorSignals: [
      "Net sales running at CHF 19.2B annualised vs CHF 19.8B AOP — HelixOne franchise driving 35% of oncology growth",
      "Gross margin at 79.4% — biologics mix improving margin despite higher COGS per unit",
      "R&D at 17.1% of net sales — Phase III readout for HelixDual (bispecific) in Q4",
      "GTN at 44% blended — 340B exposure growing faster than commercial",
      "Key risk: NeuroCalm LOE in 2028 — CHF 2.1B at risk, biosimilar entry expected",
    ],
    competitivePositioning: [
      "vs Excel: real-time GTN waterfall with payer-level drill-through",
      "vs Anaplan: native gross-to-net model with 340B / Medicaid / managed care decomposition",
      "vs SAP IBP: pipeline NPV and LOE impact modelling built into the forecast",
      "vs planning-cube tools: Cortex ML on prescription data for demand forecasting by territory",
    ],
  },

  sites: ["Basel HQ", "Cambridge (US R&D)", "Dublin (Manufacturing)", "Tokyo Office", "Shanghai Office"],
  commodities: [{ label: "CHF/USD exchange rate", unit: "rate" }, { label: "EUR/CHF exchange rate", unit: "rate" }],
  regulations: { primary: "FDA / EMA / PMDA Regulatory Approval", safety: "GxP (GMP, GCP, GLP)" },
  specialistRole: "Chief Medical Officer / Head of R&D",
};
