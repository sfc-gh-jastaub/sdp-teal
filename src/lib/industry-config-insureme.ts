// ═══════════════════════════════════════════════════════════════
// INSURANCE CONFIG — InsureMe reference deployment (fictional general insurer)
// Interface-compliant reference for a Singapore/Malaysia health and motor insurer.
// COA uses the fixed statement-cube leaf ids; labels are industry-specific.
// productCategory and drill-down client lists are illustrative assignments.
// ═══════════════════════════════════════════════════════════════

import type { IndustryConfig } from "./industry-config";

export const CONFIG: IndustryConfig = {
  company: {
    full: "InsureMe Holdings",
    short: "InsureMe",
    hq: "Singapore",
    cfo: "Alicia Tan",
    cfoTitle: "Chief Financial Officer"
  },
  industry: {
    id: "insurance",
    tier: "A",
    description: "General insurer focused on health and motor cover in Singapore and Malaysia",
    revenueModel: "Premium Revenue Waterfall (GWP → NWP → NEP)",
    cogsModel: "Claims incurred + acquisition costs + operating expenses against earned premium"
  },
  currency: {
    code: "SGD",
    symbol: "S$",
    fxPair: "SGD/USD",
    fxRate: 0.74
  },
  fiscalYear: {
    currentYear: 2026,
    actualsLabel: "FY2025 Actuals",
    aopLabel: "FY2026 Budget",
    reforecastLabel: "Q3 2026 Reforecast",
    priorYearLabel: "FY2024 Prior Year"
  },
  dimensions: {
    primary: {
      label: "Legal Entity",
      allLabel: "All Entities",
      values: [
        "InsureMe Singapore",
        "InsureMe Malaysia"
      ]
    },
    secondary: {
      label: "Line of Business",
      allLabel: "All Lines",
      values: [
        "Health",
        "Motor"
      ]
    },
    tertiary: {
      label: "Product",
      allLabel: "All Products",
      values: [
        "Health Essential",
        "Health Plus",
        "Health Premier",
        "Motor Comprehensive",
        "Motor Third Party",
        "Flood Add-on"
      ]
    },
    quaternary: {
      label: "Distribution Channel",
      allLabel: "All Channels",
      values: [
        "Direct digital",
        "Agency/consultants",
        "Bancassurance",
        "Brokers"
      ]
    },
    quinary: {
      label: "Market",
      allLabel: "All Markets",
      values: [
        "Singapore",
        "Malaysia"
      ]
    },
    senary: {
      label: "Policy Segment",
      allLabel: "All Segments",
      values: [
        "Retail Individual",
        "SME Fleet",
        "Family",
        "Affluent"
      ]
    }
  },
  pxq: {
    volumeLabel: "Policies Written",
    priceLabel: "Avg Premium per Policy",
    priceUnit: "SGD/policy",
    formula: "GWP = Policies × Avg Premium",
    streams: [
      {
        code: "health",
        label: "Health",
        share: 0.6071
      },
      {
        code: "motor",
        label: "Motor",
        share: 0.3929
      }
    ]
  },
  coa: {
    is: [
      { id: "rev", label: "Net Written Premium", level: 0, isGroup: true, source: "calc", formula: "Gross Written Premium − Reinsurance Ceded", children: ["rev-gross", "rev-ded"] },
      { id: "rev-gross", label: "Gross Written Premium", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "rev-ded", label: "Reinsurance Ceded & Unearned Premium Movement", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs", label: "Claims Incurred & Acquisition Costs", level: 0, isGroup: true, source: "calc", formula: "Claims Incurred + Acquisition Costs + Reserve Movement", children: ["cogs-mat", "cogs-lab", "cogs-oh"] },
      { id: "cogs-mat", label: "Claims Incurred", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs-lab", label: "Acquisition Costs", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs-oh", label: "Reserve Movement (IBNR / Unearned Premium)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "gp", label: "Underwriting Result", level: 0, isGroup: true, source: "calc", formula: "Net Written Premium − Claims Incurred & Acquisition Costs", children: ["rev", "cogs"] },
      { id: "gp-pct", label: "Underwriting Margin %", level: 0, isGroup: false, source: "calc", formula: "Underwriting Result / Net Written Premium x 100", isPct: true },
      { id: "opex-excl", label: "Operating Expenses", level: 0, isGroup: true, source: "calc", formula: "Distribution + Technology + Operations & G&A", children: ["opex-sm", "opex-rd", "opex-ga"] },
      { id: "opex-sm", label: "Distribution & Channel Costs", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "opex-rd", label: "Technology & Digital", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "opex-ga", label: "Claims Operations, Underwriting & G&A", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "ebitda", label: "Operating Profit before D&A", level: 0, isGroup: true, source: "calc", formula: "Underwriting Result − Operating Expenses", children: ["gp", "opex-excl"] },
      { id: "ebitda-pct", label: "Operating Margin before D&A %", level: 0, isGroup: false, source: "calc", formula: "Operating Profit before D&A / Net Written Premium x 100", isPct: true },
      { id: "da", label: "Depreciation & Amortization", level: 0, isGroup: true, source: "calc", formula: "Plant & Equipment + Facilities + Technology", children: ["da-plants", "da-facilities", "da-tech"] },
      { id: "da-plants", label: "Depreciation — Premises & Equipment", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "da-facilities", label: "ROU Lease Depreciation", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "da-tech", label: "Software & Intangibles Amortisation", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "ebit", label: "Profit before Investment Income", level: 0, isGroup: true, source: "calc", formula: "Operating Profit before D&A − D&A", children: ["ebitda", "da"] },
      { id: "ebit-pct", label: "Profit before Investment Income %", level: 0, isGroup: false, source: "calc", formula: "Profit before Investment Income / Net Written Premium x 100", isPct: true },
      { id: "nonop", label: "Investment Income & Financing", level: 0, isGroup: true, source: "calc", formula: "Investment Income − Financing Costs + FX & Other", children: ["nonop-ii", "nonop-ie", "nonop-oth"] },
      { id: "nonop-ii", label: "Investment Income", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "nonop-ie", label: "Financing Costs", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "nonop-oth", label: "FX & Other Non-Operating Items", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "ebt", label: "Profit Before Tax", level: 0, isGroup: true, source: "calc", formula: "Profit before Investment Income + Investment Income & Financing", children: ["ebit", "nonop"] },
      { id: "tax", label: "Tax Expense", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "ni", label: "Profit After Tax", level: 0, isGroup: true, source: "calc", formula: "Profit Before Tax − Tax Expense", children: ["ebt", "tax"] },
      { id: "ni-pct", label: "Profit After Tax Margin %", level: 0, isGroup: false, source: "calc", formula: "Profit After Tax / Net Written Premium x 100", isPct: true },
    ],
    bs: [
      { id: "bs-assets", label: "Total Assets", level: 0, isGroup: true, source: "calc", formula: "Current Assets + Non-Current Assets", children: ["bs-ca", "bs-nca"] },
      { id: "bs-ca", label: "Current Assets", level: 1, isGroup: true, source: "calc", formula: "Cash + Receivables + Inventories + Prepaids", children: ["bs-cash", "bs-ar", "bs-inv", "bs-prepaid"] },
      { id: "bs-cash", label: "Cash & Equivalents", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-ar", label: "Premium & Reinsurance Receivables", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv", label: "Other Short-Term Assets", level: 2, isGroup: true, source: "calc", formula: "Accrued Income + Work in Progress + Other", children: ["bs-inv-rm", "bs-inv-wip", "bs-inv-fg"] },
      { id: "bs-inv-rm", label: "Accrued Income", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv-wip", label: "Work in Progress (deals & mandates)", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv-fg", label: "Other Short-Term Assets", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-prepaid", label: "Prepaid Expenses & Other Current Assets", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-nca", label: "Non-Current Assets", level: 1, isGroup: true, source: "calc", formula: "PP&E + Accum. Depreciation + Intangibles & Goodwill + Other", children: ["bs-ppe-gross", "bs-accum-dep", "bs-intangibles", "bs-other-nca"] },
      { id: "bs-ppe-gross", label: "Premises, Equipment & ROU Assets (gross)", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-accum-dep", label: "Accumulated Depreciation", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-intangibles", label: "Goodwill & Intangibles", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-other-nca", label: "Investment Portfolio", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-liab-eq", label: "Total Liabilities & Equity", level: 0, isGroup: true, source: "calc", formula: "Current Liabilities + Non-Current Liabilities + Equity", children: ["bs-cl", "bs-ncl", "bs-equity"] },
      { id: "bs-cl", label: "Current Liabilities", level: 1, isGroup: true, source: "calc", formula: "Payables + Accruals + ST Debt + Deferred Revenue", children: ["bs-ap", "bs-accrued", "bs-st-debt", "bs-def-rev"] },
      { id: "bs-ap", label: "Trade Payables", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-accrued", label: "Accrued Expenses", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-st-debt", label: "Short-Term Debt", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-def-rev", label: "Unearned Premium Reserve", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-ncl", label: "Non-Current Liabilities", level: 1, isGroup: true, source: "calc", formula: "LT Debt + Deferred Tax + Other", children: ["bs-lt-debt", "bs-def-tax", "bs-other-ncl"] },
      { id: "bs-lt-debt", label: "Long-Term Debt", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-def-tax", label: "Deferred Tax Liabilities", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-other-ncl", label: "Technical Reserves (claims & IBNR)", level: 2, isGroup: false, source: "gl", formula: "" },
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
      { id: "cf-dwc", label: "Change in Technical Reserves & Other", level: 1, isGroup: false, source: "gl", formula: "" },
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
        id: "stat-combined-ratio",
        label: "Combined Ratio (%)",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-loss-ratio",
        label: "Loss Ratio (%)",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-expense-ratio",
        label: "Expense Ratio (%)",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-retention-rate",
        label: "Retention Rate (%)",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-investment-yield",
        label: "Investment Yield (%)",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-gwp-growth",
        label: "GWP Growth (%)",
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
        code: "claims-incurred",
        label: "Claims Incurred",
        share: 0.72
      },
      {
        code: "acquisition-costs",
        label: "Acquisition Costs",
        share: 0.18
      },
      {
        code: "reserve-movement-upr-ibnr",
        label: "Reserve Movement (UPR / IBNR)",
        share: 0.1
      }
    ],
    totalPct: 0.69
  },
  opex: {
    costCenters: [
      {
        code: "4100",
        label: "Underwriting & Product",
        glRange: "4100-4199",
        hcLines: [
          {
            label: "Underwriting & Product — Staff",
            baseCost: 5200000,
            headcount: 72
          }
        ],
        nonHcLines: [
          {
            label: "Underwriting & Product — Advisory & Services",
            baseCost: 1800000
          },
          {
            label: "Underwriting & Product — Systems & Other",
            baseCost: 900000
          }
        ]
      },
      {
        code: "4200",
        label: "Claims Operations",
        glRange: "4200-4299",
        hcLines: [
          {
            label: "Claims Operations — Staff",
            baseCost: 6400000,
            headcount: 118
          }
        ],
        nonHcLines: [
          {
            label: "Claims Operations — Third-Party & Services",
            baseCost: 2200000
          },
          {
            label: "Claims Operations — Systems & Other",
            baseCost: 800000
          }
        ]
      },
      {
        code: "4300",
        label: "Distribution & Channels",
        glRange: "4300-4399",
        hcLines: [
          {
            label: "Distribution & Channels — Staff",
            baseCost: 4800000,
            headcount: 84
          }
        ],
        nonHcLines: [
          {
            label: "Distribution & Channels — Partner Support",
            baseCost: 2600000
          },
          {
            label: "Distribution & Channels — Systems & Other",
            baseCost: 900000
          }
        ]
      },
      {
        code: "4400",
        label: "Technology & Digital",
        glRange: "4400-4499",
        hcLines: [],
        nonHcLines: [
          {
            label: "Technology & Digital — Third-Party & Services",
            baseCost: 4200000
          },
          {
            label: "Technology & Digital — Systems & Other",
            baseCost: 1800000
          }
        ]
      },
      {
        code: "4500",
        label: "Finance, Risk & Corporate",
        glRange: "4500-4599",
        hcLines: [
          {
            label: "Finance, Risk & Corporate — Staff",
            baseCost: 4300000,
            headcount: 66
          }
        ],
        nonHcLines: [
          {
            label: "Finance, Risk & Corporate — Advisory & Services",
            baseCost: 1700000
          },
          {
            label: "Finance, Risk & Corporate — Systems & Other",
            baseCost: 700000
          }
        ]
      }
    ],
    totalPct: 0.17
  },
  capex: {
    categories: [
      {
        label: "Core policy administration platform",
        annualAmount: 4200000,
        depreciationYears: 5
      },
      {
        label: "Claims automation and fraud tooling",
        annualAmount: 2600000,
        depreciationYears: 5
      },
      {
        label: "Direct digital app and self-service journeys",
        annualAmount: 2200000,
        depreciationYears: 5
      },
      {
        label: "Pricing, underwriting and geospatial analytics",
        annualAmount: 1800000,
        depreciationYears: 6
      },
      {
        label: "Branch refresh and assessor equipment",
        annualAmount: 1200000,
        depreciationYears: 10
      }
    ],
    openingGross: 82000000,
    openingAccumDepr: 46000000
  },
  financials: {
    baseRevenue: 140000000,
    targetRevenue: 148500000,
    aopCogsPct: 0.69,
    aopOpexPct: 0.17,
    aopGrossMarginPct: 0.31,
    effectiveTaxRate: 0.17,
    tradeDeductionPct: 0.08,
    buRevenues: {
      "Health": 85000000,
      "Motor": 55000000
    },
    buCogsPct: {
      "Health": 0.67,
      "Motor": 0.72
    },
    buOpexPct: {
      "Health": 0.16,
      "Motor": 0.18
    },
    buDaPct: {
      "Health": 0.018,
      "Motor": 0.015
    },
    buEntityShares: {
      "Health": {
        "InsureMe Singapore": 0.65,
        "InsureMe Malaysia": 0.35
      },
      "Motor": {
        "InsureMe Singapore": 0.53,
        "InsureMe Malaysia": 0.47
      }
    },
    productShares: {
      "Health Essential": 0.2,
      "Health Plus": 0.18,
      "Health Premier": 0.2271,
      "Motor Comprehensive": 0.25,
      "Motor Third Party": 0.11,
      "Flood Add-on": 0.0329
    },
    channelSplits: {
      Singapore: 0.6,
      Malaysia: 0.4
    },
    regionShares: {
      "Direct digital": 0.28,
      "Agency/consultants": 0.34,
      Bancassurance: 0.2,
      Brokers: 0.18
    },
    versionMultipliers: {
      actuals: 1,
      "aop-fy26": 1.061,
      "reforecast-q3": 1.043,
      "prior-year": 0.934,
      "actuals-fy26": 1.043
    },
    buGrowthDeltas: {
      "Health": {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": 0.012,
        "prior-year": 0,
        "actuals-fy26": 0.012
      },
      "Motor": {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": -0.008,
        "prior-year": 0,
        "actuals-fy26": -0.008
      }
    }
  },
  bsRatios: {
    dso: 34,
    dio: 0,
    dpo: 38,
    ppeToRevenue: 0.11,
    capexToRevenue: 0.086,
    dividendPct: 0.3,
    debtRepaymentPct: 0.02
  },
  kpis: {
    primary: [
      {
        label: "Combined Ratio",
        field: "combinedRatio",
        format: "pct",
        target: 95,
        ragThresholds: {
          green: 95,
          amber: 100
        }
      },
      {
        label: "Loss Ratio",
        field: "lossRatio",
        format: "pct",
        target: 62,
        ragThresholds: {
          green: 62,
          amber: 68
        }
      },
      {
        label: "Expense Ratio",
        field: "expenseRatio",
        format: "pct",
        target: 27,
        ragThresholds: {
          green: 27,
          amber: 30
        }
      }
    ],
    secondary: [
      {
        label: "Expense Ratio",
        field: "expenseRatio",
        format: "pct"
      },
      {
        label: "Combined Ratio",
        field: "combinedRatio",
        format: "pct"
      },
      {
        label: "GWP Growth",
        field: "gwpGrowth",
        format: "pct"
      },
      {
        label: "Retention",
        field: "retention",
        format: "pct"
      }
    ]
  },
  seasonality: {
    revenue: [1.06, 1.03, 1.02, 0.99, 0.97, 0.95, 0.94, 0.94, 0.97, 1.0, 1.01, 1.12],
    byBu: {
      "Health": [1.04, 1.03, 1.02, 1.0, 0.98, 0.97, 0.96, 0.96, 0.98, 0.99, 1.0, 1.07],
      "Motor": [1.09, 1.04, 1.03, 0.98, 0.96, 0.92, 0.91, 0.91, 0.95, 1.02, 1.03, 1.16]
    }
  },
  scenarios: {
    baseRevenue: 140000000,
    sliders: [
      {
        id: "gwp_growth",
        label: "GWP Growth",
        unit: "%",
        min: -4,
        max: 12,
        default: 4.3,
        step: 0.5
      },
      {
        id: "loss_ratio",
        label: "Loss Ratio",
        unit: "%",
        min: 50,
        max: 80,
        default: 61,
        step: 0.5
      },
      {
        id: "expense_ratio",
        label: "Expense Ratio",
        unit: "%",
        min: 18,
        max: 32,
        default: 24,
        step: 0.25
      },
      {
        id: "retention",
        label: "Retention",
        unit: "%",
        min: 0,
        max: 100,
        default: 86,
        step: 1
      }
    ],
    presets: [
      {
        name: "Conservative (Claims Inflation + Haze Disruption)",
        description: "GWP Growth 1.5%, Loss Ratio 67%, Expense Ratio 25.5%, Retention 83%",
        values: {
          gwp_growth: 1.5,
          loss_ratio: 67,
          expense_ratio: 25.5,
          retention: 83
        }
      },
      {
        name: "Base Case",
        description: "GWP Growth 4.3%, Loss Ratio 61%, Expense Ratio 24%, Retention 86%",
        values: {
          gwp_growth: 4.3,
          loss_ratio: 61,
          expense_ratio: 24,
          retention: 86
        }
      },
      {
        name: "Aggressive (Digital Mix + Health Upgrade)",
        description: "GWP Growth 7.5%, Loss Ratio 58.5%, Expense Ratio 22.5%, Retention 89%",
        values: {
          gwp_growth: 7.5,
          loss_ratio: 58.5,
          expense_ratio: 22.5,
          retention: 89
        }
      }
    ]
  },
  agents: {
    commandCenter: {
      name: "InsureMe Command Center",
      greeting: "I'm the InsureMe Command Center. Try asking: \"Combined ratio and GWP growth by market?\"",
      capabilities: [
        "Combined ratio and GWP growth by market?",
        "Which line explains the gap between Budget and Q3 Reforecast?"
      ]
    },
    revenue: {
      name: "Premium Growth Agent",
      greeting: "I'm the Premium Growth Agent. Try asking: \"GWP by product and channel in Singapore vs Malaysia?\"",
      capabilities: [
        "GWP by product and channel in Singapore vs Malaysia?",
        "How much growth comes from Health Premier and Motor Comprehensive?"
      ]
    },
    cost: {
      name: "Claims & Underwriting Agent",
      greeting: "I'm the Claims & Underwriting Agent. Try asking: \"Loss ratio and expense ratio by line?\"",
      capabilities: [
        "Loss ratio and expense ratio by line?",
        "How is October 2026 haze affecting health claims and motor incident frequency?"
      ]
    },
    workforce: {
      name: "Operations Capacity Agent",
      greeting: "I'm the Operations Capacity Agent. Try asking: \"Claims staffing and channel support costs by market?\"",
      capabilities: [
        "Claims staffing and channel support costs by market?",
        "Where are underwriting and claims teams absorbing the forecast pressure?"
      ]
    },
    scenario: {
      name: "Pricing & Retention Scenario Agent",
      greeting: "I'm the Pricing & Retention Scenario Agent. Try asking: \"If retention slips 2 points, what happens to GWP and underwriting result?\"",
      capabilities: [
        "If retention slips 2 points, what happens to GWP and underwriting result?",
        "What if health claims inflation stays elevated through Q4 2026?"
      ]
    }
  },
  versions: [
    { id: 1, label: "Actuals", type: "ACTUALS", locked: true, switchoverPeriod: null, status: "system", editable: false },
    { id: 2, label: "Budget", type: "TARGET", locked: true, switchoverPeriod: null, status: "locked", editable: false },
    { id: 3, label: "Q3 Forecast", type: "FORECAST", locked: false, switchoverPeriod: "2026-10", status: "active", editable: true }
  ],
  headcount: {
    baseHc: 430,
    avgCostPerFte: 48000,
    roles: [
      {
        label: "Underwriting & Product",
        count: 82,
        costPerFte: 72000
      },
      {
        label: "Claims Handlers",
        count: 128,
        costPerFte: 52000
      },
      {
        label: "Channel Support & Distribution",
        count: 92,
        costPerFte: 50000
      },
      {
        label: "Technology & Data",
        count: 64,
        costPerFte: 68000
      },
      {
        label: "Finance, Risk & Corporate",
        count: 64,
        costPerFte: 54000
      }
    ]
  },
  intercompany: {
    flows: [
      {
        fromEntity: "InsureMe Malaysia",
        toEntity: "InsureMe Singapore",
        amount: 1800000,
        description: "Regional technology and analytics recharge"
      },
      {
        fromEntity: "InsureMe Singapore",
        toEntity: "InsureMe Malaysia",
        amount: 950000,
        description: "Claims transformation support and training recharge"
      }
    ]
  },
  pxqData: {
    "Health": {
      monthlyVolume: 7708,
      unitPrice: 919,
      seasonality: [1.04, 1.03, 1.02, 1.0, 0.98, 0.97, 0.96, 0.96, 0.98, 0.99, 1.0, 1.07]
    },
    "Motor": {
      monthlyVolume: 8594,
      unitPrice: 533,
      seasonality: [1.09, 1.04, 1.03, 0.98, 0.96, 0.92, 0.91, 0.91, 0.95, 1.02, 1.03, 1.16]
    }
  },
  currencyConfig: {
    functionalCurrency: "SGD",
    reportingCurrencies: [
      "SGD",
      "MYR",
      "USD",
      "EUR"
    ],
    defaultReportingCurrency: "SGD",
    pivotCurrency: "USD",
    entityCurrencyMap: {
      "InsureMe Singapore": "SGD",
      "InsureMe Malaysia": "MYR"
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
    enableRevaluation: true,
    revalPnLAccountId: "nonop-oth",
    fxRateSource: "MANUAL",
    budgetRatePolicy: "FIXED_AT_CREATION"
  },
  securityConfig: {
    enableRLS: true,
    enableDimensionSecurity: true,
    enableDualApproval: true,
    defaultRole: "VIEWER",
    soxComplianceMode: true,
    segregationRules: [
      {
        role1: "PLANNER",
        role2: "APPROVER",
        rule: "CANNOT_COEXIST"
      },
      {
        role1: "ADMIN",
        role2: "AUDITOR",
        rule: "CANNOT_COEXIST"
      }
    ],
    autoLockOnApproval: true,
    autoLockOnPeriodClose: true
  },
  entityMetadata: {
    "InsureMe Singapore": {
      currency: "SGD",
      region: "Singapore",
      legalSuffix: "Pte Ltd"
    },
    "InsureMe Malaysia": {
      currency: "MYR",
      region: "Malaysia",
      legalSuffix: "Sdn Bhd"
    }
  },
  buEntity: {
    "Health": "InsureMe Singapore",
    "Motor": "InsureMe Singapore"
  },
  buProducts: {
    "Health": [
      "Health Essential",
      "Health Plus",
      "Health Premier"
    ],
    "Motor": [
      "Motor Comprehensive",
      "Motor Third Party",
      "Flood Add-on"
    ]
  },
  productCategory: {
    "Health Essential": "Direct digital",
    "Health Plus": "Agency/consultants",
    "Health Premier": "Bancassurance",
    "Motor Comprehensive": "Agency/consultants",
    "Motor Third Party": "Direct digital",
    "Flood Add-on": "Brokers"
  },
  drillDown: {
    entityClients: {
      "InsureMe Singapore": [
        "Lion City Family Clinics",
        "Marina Fleet Services",
        "Straits Digital Bank referral desk"
      ],
      "InsureMe Malaysia": [
        "Johor Auto Hub",
        "Klang Valley Care Network",
        "Penang broker panel"
      ]
    },
    invoicePrefix: "IM-POL",
    documentTypes: [
      "Policy Schedule",
      "Claims Advice",
      "Bancassurance Statement",
      "Broker Bordereaux"
    ]
  },
  narrative: {
    demoScript: {
      commandCenter: "InsureMe command center puts GWP, loss ratio, expense ratio, combined ratio and retention in one view. Q3 2026 reforecast is still ahead of FY2025, but motor is softer than Budget while Singapore health holds up.",
      revenue: "Revenue planning follows a general-insurance waterfall: gross written premium to net written to net earned premium. Health Essential, Plus and Premier drive the core book, while Motor Comprehensive and Third Party supply policy volume across Singapore and Malaysia.",
      cogs: "Claims incurred are the main cost lever, with health utilization and motor severity doing most of the work. October 2026 haze in Singapore lifted outpatient health claims while motor frequency stayed manageable, so the pressure is more on severity and retention than pure volume.",
      opex: "Operating expenses are planned by channel support, technology, underwriting and claims operations. The biggest spend choices are direct digital acquisition, bancassurance servicing and claims turnaround capacity.",
      headcount: "InsureMe runs a lean 430-FTE operation across underwriting, claims, channel support, technology and corporate teams. Claims handlers and underwriting staff flex fastest when health utilization or motor incident severity moves.",
      capex: "CapEx is focused on policy administration, claims automation, fraud tooling and direct digital servicing, with selective spend on geospatial analytics for flood and motor underwriting.",
      financialStatements: "The income statement follows a general insurer chart: gross written premium, net written premium, net earned premium logic in revenue, then claims incurred, acquisition costs, operating expenses, underwriting result, investment income and profit before tax.",
      scenarios: "Scenario levers focus on GWP growth, loss ratio, expense ratio and retention. They test whether pricing and channel mix can offset elevated health claims and motor repair inflation through the rest of 2026.",
      consolidation: "Group consolidation is simple: Singapore headquarters recharges shared technology and analytics into Malaysia, and claims transformation support flows back into the regional book."
    },
    cfoAdvisorSignals: [
      "FY2026 GWP is tracking around S$146m in the Q3 reforecast, ahead of FY2025 but below Budget on softer Malaysia motor new business",
      "Health remains about 61% of group GWP, with Singapore Health Premier upgrades offsetting slower consultant-driven acquisition in Malaysia",
      "Combined ratio is hovering near 93%, with loss ratio pressure from outpatient and specialist claims partly offset by tighter operating expense control",
      "Retention is holding in the mid-80s, but direct digital motor renewals need attention as price comparison activity rises into year-end",
      "Investment income is steady, while the main watch item through 16 Oct 2026 is haze-related health utilization in Singapore"
    ],
    competitivePositioning: [
      "vs Excel: one governed model for Singapore and Malaysia with GWP-to-underwriting-result bridges instead of parallel underwriting workbooks",
      "vs Anaplan: native premium waterfall from gross written premium to net earned premium on Snowflake data, not a separate cube export",
      "vs SAP BPC: health and motor planning with combined ratio, retention and channel drill-down already modelled",
      "vs Oracle EPM: faster drill-down from market to line to product and channel without rebuilding the same insurance logic in multiple modules"
    ]
  },
  sites: [
    "Singapore HQ",
    "Kuala Lumpur Service Hub",
    "Johor Bahru Claims Office",
    "Penang Partner Desk"
  ],
  commodities: [
    {
      label: "Singapore 10Y Government Yield",
      unit: "%"
    },
    {
      label: "Motor Repair Cost Index",
      unit: "index"
    }
  ],
  regulations: {
    primary: "MAS and BNM general insurance capital and conduct rules",
    safety: "MAS / BNM / PDPA-aligned customer data controls"
  },
  specialistRole: "Chief Underwriting Officer"
};
