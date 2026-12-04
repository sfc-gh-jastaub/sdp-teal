// ═══════════════════════════════════════════════════════════════
// FINSERV CONFIG — Tier A reference deployment (fictional: Meridian Asset Management Group plc)
// Interface-compliant reference (validator + G1–G14). All figures are fictional.
// COA uses the fixed statement-cube leaf ids; labels are industry-specific.
// productCategory and drill-down client lists are illustrative assignments.
// ═══════════════════════════════════════════════════════════════

import type { IndustryConfig } from "./industry-config";

export const CONFIG: IndustryConfig = {
  company: {
    full: "Meridian Asset Management Group plc",
    short: "Meridian AM",
    hq: "London, United Kingdom",
    cfo: "Sarah Mitchell",
    cfoTitle: "Chief Financial Officer"
  },
  industry: {
    id: "finserv",
    tier: "A",
    description: "Asset & Wealth Management — AUM-based fee revenue",
    revenueModel: "AUM × Fee Rate + Performance Fee + Advisory",
    cogsModel: "Fund Operations & Direct Costs"
  },
  currency: {
    code: "GBP",
    symbol: "£",
    fxPair: "GBP/USD",
    fxRate: 1.27
  },
  fiscalYear: {
    currentYear: 2026,
    actualsLabel: "FY2025 Actuals",
    aopLabel: "FY2026 AOP",
    reforecastLabel: "Q3 2026 Reforecast",
    priorYearLabel: "FY2024 Prior Year"
  },
  dimensions: {
    primary: {
      label: "Legal Entity",
      allLabel: "All Entities",
      values: [
        "Meridian UK Ltd",
        "Meridian US Inc.",
        "Meridian Asia Pte",
        "Meridian EMEA GmbH"
      ]
    },
    secondary: {
      label: "Asset Class",
      allLabel: "All Asset Classes",
      values: [
        "Equities",
        "Fixed Income",
        "Multi-Asset",
        "Alternatives",
        "Real Assets",
        "Cash & Liquidity"
      ]
    },
    tertiary: {
      label: "Strategy",
      allLabel: "All Strategies",
      values: [
        "Global Equity",
        "UK Equity",
        "EM Equity",
        "Small Cap",
        "Investment Grade",
        "High Yield",
        "EM Debt",
        "Govt Bonds",
        "Balanced",
        "Income",
        "Growth",
        "Target Date",
        "Hedge Funds",
        "PE Fund-of-Funds",
        "Infrastructure",
        "Real Estate",
        "Commodities",
        "Natural Resources",
        "Money Market",
        "Short Duration"
      ]
    },
    quaternary: {
      label: "Client Segment",
      allLabel: "All Segments",
      values: [
        "Institutional",
        "Wholesale / IFA",
        "Private Wealth",
        "Retail Direct"
      ]
    },
    quinary: {
      label: "Distribution Channel",
      allLabel: "All Channels",
      values: [
        "Direct Sales",
        "Platform / Intermediary",
        "Sub-Advisory",
        "Private Banker"
      ]
    },
    senary: {
      label: "Fund Vehicle",
      allLabel: "All Vehicles",
      values: [
        "UCITS / OEIC",
        "LP / Closed-End",
        "Segregated Mandate",
        "ETF",
        "SMA"
      ]
    }
  },
  pxq: {
    volumeLabel: "AUM (£M)",
    priceLabel: "Fee Rate (bps)",
    priceUnit: "bps",
    formula: "Management Fee = AUM × Fee Rate",
    streams: [
      {
        code: "equities",
        label: "Equities",
        share: 0.3
      },
      {
        code: "fixed-income",
        label: "Fixed Income",
        share: 0.2
      },
      {
        code: "multi-asset",
        label: "Multi-Asset",
        share: 0.16
      },
      {
        code: "alternatives",
        label: "Alternatives",
        share: 0.2
      },
      {
        code: "real-assets",
        label: "Real Assets",
        share: 0.1
      },
      {
        code: "cash-liquidity",
        label: "Cash & Liquidity",
        share: 0.04
      }
    ]
  },
  coa: {
    is: [
      { id: "rev", label: "Total Revenue", level: 0, isGroup: true, source: "calc", formula: "Management, Performance & Advisory Fees − Fee Rebates", children: ["rev-gross", "rev-ded"] },
      { id: "rev-gross", label: "Management, Performance & Advisory Fees", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "rev-ded", label: "Fee Rebates & Platform Discounts", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs", label: "Direct Costs", level: 0, isGroup: true, source: "calc", formula: "Fund Admin & Custody + Distribution Fees + Data, Research & Compliance", children: ["cogs-mat", "cogs-lab", "cogs-oh"] },
      { id: "cogs-mat", label: "Fund Administration & Custody", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs-lab", label: "Distribution / Platform & Sub-Advisory Fees", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs-oh", label: "Data, Research & Regulatory Costs", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "gp", label: "Gross Profit", level: 0, isGroup: true, source: "calc", formula: "Net Revenue − Cost of Revenue", children: ["rev", "cogs"] },
      { id: "gp-pct", label: "Gross Margin %", level: 0, isGroup: false, source: "calc", formula: "GP / Net Revenue x 100", isPct: true },
      { id: "opex-excl", label: "Operating Expenses", level: 0, isGroup: true, source: "calc", formula: "Selling & Marketing + R&D + G&A", children: ["opex-sm", "opex-rd", "opex-ga"] },
      { id: "opex-sm", label: "Distribution & Sales", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "opex-rd", label: "Operations & Technology", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "opex-ga", label: "Investment Teams, Compensation Pool & G&A", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "ebitda", label: "EBITDA", level: 0, isGroup: true, source: "calc", formula: "GP − OpEx", children: ["gp", "opex-excl"] },
      { id: "ebitda-pct", label: "EBITDA Margin %", level: 0, isGroup: false, source: "calc", formula: "EBITDA / Net Revenue x 100", isPct: true },
      { id: "da", label: "Depreciation & Amortization", level: 0, isGroup: true, source: "calc", formula: "Plant & Equipment + Facilities + Technology", children: ["da-plants", "da-facilities", "da-tech"] },
      { id: "da-plants", label: "Depreciation — Premises & Equipment", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "da-facilities", label: "ROU Lease Depreciation", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "da-tech", label: "Software & Intangibles Amortisation", level: 1, isGroup: false, source: "gl", formula: "" },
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
      { id: "bs-ar", label: "Management Fee Receivables", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv", label: "Other Short-Term Assets", level: 2, isGroup: true, source: "calc", formula: "Accrued Income + Work in Progress + Other", children: ["bs-inv-rm", "bs-inv-wip", "bs-inv-fg"] },
      { id: "bs-inv-rm", label: "Accrued Income", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv-wip", label: "Work in Progress (deals & mandates)", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv-fg", label: "Other Short-Term Assets", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-prepaid", label: "Prepaid Expenses & Other Current Assets", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-nca", label: "Non-Current Assets", level: 1, isGroup: true, source: "calc", formula: "PP&E + Accum. Depreciation + Intangibles & Goodwill + Other", children: ["bs-ppe-gross", "bs-accum-dep", "bs-intangibles", "bs-other-nca"] },
      { id: "bs-ppe-gross", label: "Premises, Equipment & ROU Assets (gross)", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-accum-dep", label: "Accumulated Depreciation", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-intangibles", label: "Goodwill & Intangibles", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-other-nca", label: "Seed Capital Investments", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-liab-eq", label: "Total Liabilities & Equity", level: 0, isGroup: true, source: "calc", formula: "Current Liabilities + Non-Current Liabilities + Equity", children: ["bs-cl", "bs-ncl", "bs-equity"] },
      { id: "bs-cl", label: "Current Liabilities", level: 1, isGroup: true, source: "calc", formula: "Payables + Accruals + ST Debt + Deferred Revenue", children: ["bs-ap", "bs-accrued", "bs-st-debt", "bs-def-rev"] },
      { id: "bs-ap", label: "Trade Payables", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-accrued", label: "Bonus Accrual", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-st-debt", label: "Short-Term Debt", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-def-rev", label: "Deferred Revenue & Customer Liabilities", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-ncl", label: "Non-Current Liabilities", level: 1, isGroup: true, source: "calc", formula: "LT Debt + Deferred Tax + Other", children: ["bs-lt-debt", "bs-def-tax", "bs-other-ncl"] },
      { id: "bs-lt-debt", label: "Long-Term Debt", level: 2, isGroup: false, source: "gl", formula: "" },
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
      { id: "cf-da", label: "Depreciation & Amortization (add-back)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dar", label: "Change in Trade Receivables", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dinv", label: "Change in Inventories", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dap", label: "Change in Trade Payables", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dwc", label: "Change in Other Working Capital", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cfi", label: "Cash Flow from Investing Activities", level: 0, isGroup: true, source: "calc", formula: "CapEx + Disposals + Acquisitions / Licensing", children: ["cf-capex", "cf-disposals", "cf-acq"] },
      { id: "cf-capex", label: "Capital Expenditure", level: 1, isGroup: false, source: "gl", formula: "" },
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
      {
        id: "stat-aum-period-end",
        label: "AUM (period end)",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-net-flows",
        label: "Net Flows",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-avg-fee-rate-bps",
        label: "Avg Fee Rate (bps)",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-compensation-ratio",
        label: "Compensation Ratio (%)",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      }
    ]
  },
  cogs: {
    categories: [
      {
        code: "fund-administration-cust",
        label: "Fund Administration & Custody",
        share: 0.25
      },
      {
        code: "distribution-platform-fe",
        label: "Distribution / Platform Fees",
        share: 0.375
      },
      {
        code: "data-research-bloomberg",
        label: "Data, Research & Bloomberg",
        share: 0.125
      },
      {
        code: "regulatory-compliance",
        label: "Regulatory & Compliance",
        share: 0.0938
      },
      {
        code: "sub-advisory-delegate-fe",
        label: "Sub-Advisory / Delegate Fees",
        share: 0.1563
      }
    ],
    totalPct: 0.32
  },
  opex: {
    costCenters: [
      {
        code: "4100",
        label: "Investment Teams",
        glRange: "4100-4199",
        hcLines: [
          {
            label: "Investment Teams — Staff",
            baseCost: 147400000,
            headcount: 819
          }
        ],
        nonHcLines: [
          {
            label: "Investment Teams — Third-Party & Services",
            baseCost: 56700000
          },
          {
            label: "Investment Teams — Systems & Other",
            baseCost: 22700000
          }
        ]
      },
      {
        code: "4200",
        label: "Distribution & Sales",
        glRange: "4200-4299",
        hcLines: [
          {
            label: "Distribution & Sales — Staff",
            baseCost: 88500000,
            headcount: 491
          }
        ],
        nonHcLines: [
          {
            label: "Distribution & Sales — Third-Party & Services",
            baseCost: 34000000
          },
          {
            label: "Distribution & Sales — Systems & Other",
            baseCost: 13600000
          }
        ]
      },
      {
        code: "4300",
        label: "Operations & Technology",
        glRange: "4300-4399",
        hcLines: [],
        nonHcLines: [
          {
            label: "Operations & Technology — Third-Party & Services",
            baseCost: 79400000
          },
          {
            label: "Operations & Technology — Systems & Other",
            baseCost: 34000000
          }
        ]
      },
      {
        code: "4400",
        label: "Corporate & G&A",
        glRange: "4400-4499",
        hcLines: [
          {
            label: "Corporate & G&A — Staff",
            baseCost: 49100000,
            headcount: 273
          }
        ],
        nonHcLines: [
          {
            label: "Corporate & G&A — Third-Party & Services",
            baseCost: 18900000
          },
          {
            label: "Corporate & G&A — Systems & Other",
            baseCost: 7600000
          }
        ]
      },
      {
        code: "4500",
        label: "Compensation & Bonus Pool",
        glRange: "4500-4599",
        hcLines: [
          {
            label: "Compensation & Bonus Pool — Staff",
            baseCost: 132700000,
            headcount: 737
          }
        ],
        nonHcLines: [
          {
            label: "Compensation & Bonus Pool — Third-Party & Services",
            baseCost: 51000000
          },
          {
            label: "Compensation & Bonus Pool — Systems & Other",
            baseCost: 20400000
          }
        ]
      }
    ],
    totalPct: 0.42
  },
  capex: {
    categories: [
      {
        label: "Trading & Portfolio Systems",
        annualAmount: 9500000,
        depreciationYears: 5
      },
      {
        label: "Client Reporting Platform",
        annualAmount: 6800000,
        depreciationYears: 5
      },
      {
        label: "Office Fit-Out",
        annualAmount: 5400000,
        depreciationYears: 20
      },
      {
        label: "Compliance & RegTech",
        annualAmount: 5400000,
        depreciationYears: 5
      }
    ],
    openingGross: 120000000,
    openingAccumDepr: 75000000
  },
  financials: {
    baseRevenue: 1800000000,
    targetRevenue: 1950000000,
    aopCogsPct: 0.32,
    aopOpexPct: 0.42,
    aopGrossMarginPct: 0.68,
    effectiveTaxRate: 0.22,
    tradeDeductionPct: 0,
    buRevenues: {
      Equities: 540000000,
      "Fixed Income": 360000000,
      "Multi-Asset": 288000000,
      Alternatives: 360000000,
      "Real Assets": 180000000,
      "Cash & Liquidity": 72000000
    },
    buCogsPct: {
      Equities: 0.28,
      "Fixed Income": 0.3,
      "Multi-Asset": 0.32,
      Alternatives: 0.38,
      "Real Assets": 0.35,
      "Cash & Liquidity": 0.2
    },
    buOpexPct: {
      Equities: 0.4,
      "Fixed Income": 0.38,
      "Multi-Asset": 0.42,
      Alternatives: 0.48,
      "Real Assets": 0.45,
      "Cash & Liquidity": 0.3
    },
    buDaPct: {
      Equities: 0.02,
      "Fixed Income": 0.02,
      "Multi-Asset": 0.02,
      Alternatives: 0.02,
      "Real Assets": 0.02,
      "Cash & Liquidity": 0.01
    },
    buEntityShares: {
      Equities: {
        "Meridian UK Ltd": 0.4,
        "Meridian US Inc.": 0.3,
        "Meridian Asia Pte": 0.2,
        "Meridian EMEA GmbH": 0.1
      },
      "Fixed Income": {
        "Meridian UK Ltd": 0.35,
        "Meridian US Inc.": 0.35,
        "Meridian Asia Pte": 0.15,
        "Meridian EMEA GmbH": 0.15
      },
      "Multi-Asset": {
        "Meridian UK Ltd": 0.45,
        "Meridian US Inc.": 0.25,
        "Meridian Asia Pte": 0.15,
        "Meridian EMEA GmbH": 0.15
      },
      Alternatives: {
        "Meridian UK Ltd": 0.3,
        "Meridian US Inc.": 0.4,
        "Meridian Asia Pte": 0.2,
        "Meridian EMEA GmbH": 0.1
      },
      "Real Assets": {
        "Meridian UK Ltd": 0.35,
        "Meridian US Inc.": 0.3,
        "Meridian Asia Pte": 0.2,
        "Meridian EMEA GmbH": 0.15
      },
      "Cash & Liquidity": {
        "Meridian UK Ltd": 0.5,
        "Meridian US Inc.": 0.25,
        "Meridian Asia Pte": 0.15,
        "Meridian EMEA GmbH": 0.1
      }
    },
    productShares: {
      "Global Equity": 0.075,
      "UK Equity": 0.075,
      "EM Equity": 0.075,
      "Small Cap": 0.075,
      "Investment Grade": 0.05,
      "High Yield": 0.05,
      "EM Debt": 0.05,
      "Govt Bonds": 0.05,
      Balanced: 0.04,
      Income: 0.04,
      Growth: 0.04,
      "Target Date": 0.04,
      "Hedge Funds": 0.0667,
      "PE Fund-of-Funds": 0.0667,
      Infrastructure: 0.0667,
      "Real Estate": 0.0333,
      Commodities: 0.0333,
      "Natural Resources": 0.0333,
      "Money Market": 0.02,
      "Short Duration": 0.02
    },
    channelSplits: {
      "Direct Sales": 0.3,
      "Platform / Intermediary": 0.35,
      "Sub-Advisory": 0.15,
      "Private Banker": 0.2
    },
    regionShares: {
      Institutional: 0.25,
      "Wholesale / IFA": 0.25,
      "Private Wealth": 0.25,
      "Retail Direct": 0.25
    },
    versionMultipliers: {
      actuals: 1,
      "aop-fy26": 1.083,
      "reforecast-q3": 1.115,
      "prior-year": 0.947,
      "actuals-fy26": 1.099
    },
    buGrowthDeltas: {
      Equities: {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": 0.04,
        "prior-year": 0,
        "actuals-fy26": 0.04
      },
      "Fixed Income": {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": 0.02,
        "prior-year": 0,
        "actuals-fy26": 0.02
      },
      "Multi-Asset": {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": 0.03,
        "prior-year": 0,
        "actuals-fy26": 0.03
      },
      Alternatives: {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": 0.05,
        "prior-year": 0,
        "actuals-fy26": 0.05
      },
      "Real Assets": {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": 0.01,
        "prior-year": 0,
        "actuals-fy26": 0.01
      },
      "Cash & Liquidity": {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": 0,
        "prior-year": 0,
        "actuals-fy26": 0
      }
    }
  },
  bsRatios: {
    dso: 35,
    dio: 0,
    dpo: 25,
    ppeToRevenue: 0.07,
    capexToRevenue: 0.015,
    dividendPct: 0.55,
    debtRepaymentPct: 0
  },
  kpis: {
    primary: [
      {
        label: "AUM (£B)",
        field: "aum",
        format: "currency",
        target: 250,
        ragThresholds: {
          green: 250,
          amber: 200
        }
      },
      {
        label: "Net Flows (£B)",
        field: "netFlows",
        format: "currency",
        target: 5,
        ragThresholds: {
          green: 5,
          amber: 0
        }
      },
      {
        label: "Operating Margin",
        field: "opMargin",
        format: "pct",
        target: 30,
        ragThresholds: {
          green: 30,
          amber: 22
        }
      },
      {
        label: "Compensation Ratio",
        field: "compRatio",
        format: "pct",
        target: 40,
        ragThresholds: {
          green: 40,
          amber: 48
        }
      }
    ],
    secondary: [
      {
        label: "Avg Fee Rate (bps)",
        field: "avgFee",
        format: "number"
      },
      {
        label: "Revenue per Head",
        field: "revenuePerHead",
        format: "currency"
      },
      {
        label: "Perf Fee % of Rev",
        field: "perfFeePct",
        format: "pct"
      }
    ]
  },
  seasonality: {
    revenue: [
      0.96,
      0.96,
      1.08,
      0.96,
      0.96,
      0.96,
      0.84,
      0.84,
      0.96,
      1.08,
      1.2,
      1.2
    ],
    byBu: {
      Equities: [
        0.96,
        0.96,
        1.08,
        0.96,
        0.96,
        0.96,
        0.84,
        0.84,
        0.96,
        1.08,
        1.2,
        1.2
      ],
      "Fixed Income": [
        0.96,
        0.96,
        0.96,
        0.96,
        1.08,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        1.08,
        1.2
      ],
      "Multi-Asset": [
        0.96,
        0.96,
        1.08,
        0.96,
        0.96,
        0.96,
        0.84,
        0.84,
        0.96,
        1.08,
        1.2,
        1.2
      ],
      Alternatives: [
        0.84,
        0.96,
        1.08,
        0.96,
        0.96,
        0.96,
        0.84,
        0.84,
        1.08,
        1.2,
        1.2,
        1.08
      ],
      "Real Assets": [
        0.96,
        0.96,
        1.08,
        0.96,
        0.96,
        0.96,
        0.84,
        0.84,
        0.96,
        1.08,
        1.2,
        1.2
      ],
      "Cash & Liquidity": [
        0.96,
        0.96,
        1.08,
        0.96,
        0.96,
        0.96,
        0.84,
        0.84,
        0.96,
        1.08,
        1.2,
        1.2
      ]
    }
  },
  scenarios: {
    baseRevenue: 1800000000,
    sliders: [
      {
        id: "market_return",
        label: "Market Return",
        unit: "%",
        min: -20,
        max: 25,
        default: 8,
        step: 1
      },
      {
        id: "net_flows",
        label: "Net Flows (£B)",
        unit: "£B",
        min: -10,
        max: 20,
        default: 5,
        step: 1
      },
      {
        id: "fee_compression",
        label: "Fee Compression",
        unit: "bps",
        min: -15,
        max: 0,
        default: -3,
        step: 1
      },
      {
        id: "comp_ratio",
        label: "Compensation Ratio",
        unit: "%",
        min: 35,
        max: 55,
        default: 42,
        step: 1
      }
    ],
    presets: [
      {
        name: "Conservative (Bear Market)",
        description: "Market Return -5%, Net Flows (£B) -2 £B, Fee Compression -8 bps, Compensation Ratio 48%",
        values: {
          market_return: -5,
          net_flows: -2,
          fee_compression: -8,
          comp_ratio: 48
        }
      },
      {
        name: "Base Case",
        description: "Market Return 8%, Net Flows (£B) 5 £B, Fee Compression -3 bps, Compensation Ratio 42%",
        values: {
          market_return: 8,
          net_flows: 5,
          fee_compression: -3,
          comp_ratio: 42
        }
      },
      {
        name: "Aggressive (Bull Market)",
        description: "Market Return 18%, Net Flows (£B) 12 £B, Fee Compression -1 bps, Compensation Ratio 38%",
        values: {
          market_return: 18,
          net_flows: 12,
          fee_compression: -1,
          comp_ratio: 38
        }
      }
    ]
  },
  agents: {
    commandCenter: {
      name: "AM Command Center",
      greeting: "I'm the AM Command Center. Try asking: \"AUM vs target and net flow trend?\"",
      capabilities: [
        "AUM vs target and net flow trend?",
        "Operating margin by asset class?"
      ]
    },
    revenue: {
      name: "AUM & Fee Agent",
      greeting: "I'm the AUM & Fee Agent. Try asking: \"Fee rate trend by asset class?\"",
      capabilities: [
        "Fee rate trend by asset class?",
        "Performance fee crystallisation forecast?"
      ]
    },
    cost: {
      name: "Cost & Efficiency Agent",
      greeting: "I'm the Cost & Efficiency Agent. Try asking: \"Compensation ratio trend?\"",
      capabilities: [
        "Compensation ratio trend?",
        "Cost per £1B AUM by entity?"
      ]
    },
    workforce: {
      name: "Talent Agent",
      greeting: "I'm the Talent Agent. Try asking: \"Revenue per portfolio manager?\"",
      capabilities: [
        "Revenue per portfolio manager?",
        "Client:advisor ratio?"
      ]
    },
    scenario: {
      name: "Market Scenario Agent",
      greeting: "I'm the Market Scenario Agent. Try asking: \"If markets drop 15%, AUM and fee impact?\"",
      capabilities: [
        "If markets drop 15%, AUM and fee impact?",
        "Break-even AUM level at current cost base?"
      ]
    }
  },
  versions: [
    { id: 1, label: "Actuals", type: "ACTUALS", locked: true, switchoverPeriod: null, status: "system", editable: false },
    { id: 2, label: "Budget", type: "TARGET", locked: true, switchoverPeriod: null, status: "locked", editable: false },
    { id: 3, label: "Q3 Forecast", type: "FORECAST", locked: false, switchoverPeriod: "2026-10", status: "active", editable: true }
  ],
  headcount: {
    baseHc: 2200,
    avgCostPerFte: 180000,
    roles: [
      {
        label: "Portfolio Managers",
        count: 180,
        costPerFte: 350000
      },
      {
        label: "Analysts & Researchers",
        count: 280,
        costPerFte: 200000
      },
      {
        label: "Distribution & Sales",
        count: 350,
        costPerFte: 220000
      },
      {
        label: "Operations & Fund Admin",
        count: 550,
        costPerFte: 95000
      },
      {
        label: "Technology",
        count: 380,
        costPerFte: 130000
      },
      {
        label: "Compliance & Risk",
        count: 200,
        costPerFte: 140000
      },
      {
        label: "Corporate Functions",
        count: 260,
        costPerFte: 120000
      }
    ]
  },
  intercompany: {
    flows: [
      {
        fromEntity: "Meridian UK Ltd",
        toEntity: "Meridian US Inc.",
        amount: 120000000,
        description: "Sub-Advisory Fee — UK equity team managing US-domiciled fund"
      },
      {
        fromEntity: "Meridian UK Ltd",
        toEntity: "Meridian Asia Pte",
        amount: 45000000,
        description: "Distribution Fee — Asia distribution of UK-managed UCITS funds"
      }
    ]
  },
  pxqData: {
    Equities: {
      monthlyVolume: 818182,
      unitPrice: 55,
      seasonality: [
        0.96,
        0.96,
        1.08,
        0.96,
        0.96,
        0.96,
        0.84,
        0.84,
        0.96,
        1.08,
        1.2,
        1.2
      ]
    },
    "Fixed Income": {
      monthlyVolume: 1000000,
      unitPrice: 30,
      seasonality: [
        0.96,
        0.96,
        0.96,
        0.96,
        1.08,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        1.08,
        1.2
      ]
    },
    "Multi-Asset": {
      monthlyVolume: 533333,
      unitPrice: 45,
      seasonality: [
        0.96,
        0.96,
        1.08,
        0.96,
        0.96,
        0.96,
        0.84,
        0.84,
        0.96,
        1.08,
        1.2,
        1.2
      ]
    },
    Alternatives: {
      monthlyVolume: 250000,
      unitPrice: 120,
      seasonality: [
        0.84,
        0.96,
        1.08,
        0.96,
        0.96,
        0.96,
        0.84,
        0.84,
        1.08,
        1.2,
        1.2,
        1.08
      ]
    },
    "Real Assets": {
      monthlyVolume: 272727,
      unitPrice: 55,
      seasonality: [
        0.96,
        0.96,
        1.08,
        0.96,
        0.96,
        0.96,
        0.84,
        0.84,
        0.96,
        1.08,
        1.2,
        1.2
      ]
    },
    "Cash & Liquidity": {
      monthlyVolume: 109091,
      unitPrice: 55,
      seasonality: [
        0.96,
        0.96,
        1.08,
        0.96,
        0.96,
        0.96,
        0.84,
        0.84,
        0.96,
        1.08,
        1.2,
        1.2
      ]
    }
  },
  currencyConfig: {
    functionalCurrency: "GBP",
    reportingCurrencies: [
      "GBP",
      "USD",
      "EUR"
    ],
    defaultReportingCurrency: "GBP",
    pivotCurrency: "USD",
    entityCurrencyMap: {
      "Meridian UK Ltd": "GBP",
      "Meridian US Inc.": "USD",
      "Meridian Asia Pte": "SGD",
      "Meridian EMEA GmbH": "EUR"
    },
    translationRules: {
      incomeStatement: "AVERAGE",
      balanceSheetMonetary: "CLOSING",
      balanceSheetNonMonetary: "HISTORICAL",
      equity: "HISTORICAL",
      cashFlow: "AVERAGE"
    },
    enableCTA: true,
    ctaEquityAccountId: "bs-oci",
    enableRevaluation: false,
    revalPnLAccountId: "nonop-oth",
    fxRateSource: "MANUAL",
    budgetRatePolicy: "FIXED_AT_CREATION"
  },
  securityConfig: {
    enableRLS: true,
    enableDimensionSecurity: true,
    enableDualApproval: true,
    defaultRole: "PLANNER",
    soxComplianceMode: false,
    segregationRules: [
      {
        role1: "PLANNER",
        role2: "APPROVER",
        rule: "CANNOT_COEXIST"
      }
    ],
    autoLockOnApproval: true,
    autoLockOnPeriodClose: false
  },
  entityMetadata: {
    "Meridian UK Ltd": {
      currency: "GBP",
      region: "UK",
      legalSuffix: "Ltd"
    },
    "Meridian US Inc.": {
      currency: "USD",
      region: "Americas",
      legalSuffix: "Inc."
    },
    "Meridian Asia Pte": {
      currency: "SGD",
      region: "Asia-Pacific",
      legalSuffix: "Pte Ltd"
    },
    "Meridian EMEA GmbH": {
      currency: "EUR",
      region: "EMEA",
      legalSuffix: "GmbH"
    }
  },
  buEntity: {
    Equities: "Meridian UK Ltd",
    "Fixed Income": "Meridian UK Ltd",
    "Multi-Asset": "Meridian UK Ltd",
    Alternatives: "Meridian US Inc.",
    "Real Assets": "Meridian UK Ltd",
    "Cash & Liquidity": "Meridian UK Ltd"
  },
  buProducts: {
    Equities: [
      "Global Equity",
      "UK Equity",
      "EM Equity",
      "Small Cap"
    ],
    "Fixed Income": [
      "Investment Grade",
      "High Yield",
      "EM Debt",
      "Govt Bonds"
    ],
    "Multi-Asset": [
      "Balanced",
      "Income",
      "Growth",
      "Target Date"
    ],
    Alternatives: [
      "Hedge Funds",
      "PE Fund-of-Funds",
      "Infrastructure"
    ],
    "Real Assets": [
      "Real Estate",
      "Commodities",
      "Natural Resources"
    ],
    "Cash & Liquidity": [
      "Money Market",
      "Short Duration"
    ]
  },
  productCategory: {
    "Global Equity": "Institutional",
    "UK Equity": "Wholesale / IFA",
    "EM Equity": "Private Wealth",
    "Small Cap": "Retail Direct",
    "Investment Grade": "Institutional",
    "High Yield": "Wholesale / IFA",
    "EM Debt": "Private Wealth",
    "Govt Bonds": "Retail Direct",
    Balanced: "Institutional",
    Income: "Wholesale / IFA",
    Growth: "Private Wealth",
    "Target Date": "Retail Direct",
    "Hedge Funds": "Institutional",
    "PE Fund-of-Funds": "Wholesale / IFA",
    Infrastructure: "Private Wealth",
    "Real Estate": "Retail Direct",
    Commodities: "Institutional",
    "Natural Resources": "Wholesale / IFA",
    "Money Market": "Private Wealth",
    "Short Duration": "Retail Direct"
  },
  drillDown: {
    entityClients: {
      "Meridian UK Ltd": [
        "UK Pension Fund",
        "US Endowment",
        "Sovereign Wealth Fund"
      ],
      "Meridian US Inc.": [
        "Insurance Company",
        "Corporate Treasury",
        "Central Bank Reserve Manager"
      ],
      "Meridian Asia Pte": [
        "Family Office",
        "Fund-of-Funds",
        "University Endowment"
      ],
      "Meridian EMEA GmbH": [
        "UK Pension Fund",
        "US Endowment",
        "Sovereign Wealth Fund"
      ]
    },
    invoicePrefix: "MAM-INV",
    documentTypes: [
      "Management Fee Invoice",
      "Performance Fee Settlement",
      "Advisory Mandate"
    ]
  },
  narrative: {
    demoScript: {
      commandCenter: "Meridian AM command center — AUM, net flows, operating margin, and compensation ratio at a glance. AUM-driven revenue means market movements dominate the top line.",
      revenue: "Revenue decomposes into management fees (AUM × bps), performance fees, and advisory. Fee compression is the secular headwind — organic growth must offset it.",
      cogs: "Direct costs are fund admin, custody, platform fees, and data. Keeping the cost-per-£1B-AUM ratio below £1.2M is the efficiency benchmark.",
      opex: "OpEx is dominated by compensation — the compensation ratio (total comp / revenue) is THE metric. Target: 42%. Investment teams command 60% of the bonus pool.",
      headcount: "2,200 FTE. Portfolio managers and analysts represent 21% of headcount but 45% of total compensation. Revenue per head is the key efficiency KPI.",
      capex: "Minimal CapEx at 1.5% of revenue — trading systems, client reporting platform, and office fit-out.",
      financialStatements: "Three-statement model with asset management specifics: seed capital investments, bonus accrual as the main working capital swing, and high dividend payout ratio.",
      scenarios: "Four drivers: market return (moves AUM), net flows, fee compression, and comp ratio. A 10% market decline wipes ~£190M off revenue with fixed costs unchanged.",
      consolidation: "Group consolidation with sub-advisory fees and distribution fees as the main intercompany flows across UK, US, Asia, and EMEA entities."
    },
    cfoAdvisorSignals: [
      "AUM at £245B — up 8% YTD driven by market returns (+6%) and net inflows (+£8B)",
      "Operating margin at 28% — 2pp above prior year, comp ratio managed at 41%",
      "Fee compression continuing: avg rate down 2bps YoY to 47bps, offset by AUM growth",
      "Performance fees tracking £95M — equity strategies crystallising above hurdle",
      "Key Risk: Alternatives outflows — two institutional mandates under review"
    ],
    competitivePositioning: [
      "vs Excel: real-time AUM-to-fee waterfall with market-return sensitivity",
      "vs Anaplan: native AUM dynamics (flows + returns → fee revenue) — not a custom model",
      "vs SAP BPC: pre-built compensation ratio management with bonus pool allocation",
      "vs Workday Adaptive: fund-level P&L with sub-advisory and platform fee modelling"
    ]
  },
  sites: [
    "London HQ (Mayfair)",
    "New York Office",
    "Singapore Office",
    "Frankfurt Office"
  ],
  commodities: [
    {
      label: "MSCI World (benchmark)",
      unit: "index"
    },
    {
      label: "BBG Global Agg (FI benchmark)",
      unit: "index"
    }
  ],
  regulations: {
    primary: "FCA IFPR / SEC Investment Advisers Act",
    safety: "MiFID II / AIFMD"
  },
  specialistRole: "Chief Investment Officer"
};
