// ═══════════════════════════════════════════════════════════════
// BANKING CONFIG — Tier A reference deployment (fictional: European Universal Bank AG)
// Interface-compliant reference (validator + G1–G14). All figures are fictional.
// COA uses the fixed statement-cube leaf ids; labels are industry-specific.
// productCategory and drill-down client lists are illustrative assignments.
// ═══════════════════════════════════════════════════════════════

import type { IndustryConfig } from "./industry-config";

export const CONFIG: IndustryConfig = {
  company: {
    full: "European Universal Bank AG",
    short: "EUB",
    hq: "Frankfurt, Germany",
    cfo: "Klaus Richter",
    cfoTitle: "Chief Financial Officer"
  },
  industry: {
    id: "banking",
    tier: "A",
    description: "European universal bank — retail, commercial, wealth, and treasury",
    revenueModel: "NII (Rate × Book) + Fee Income − Provisions",
    cogsModel: "Cost of Funds + Provision for Credit Losses"
  },
  currency: {
    code: "EUR",
    symbol: "€",
    fxPair: "EUR/USD",
    fxRate: 1.09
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
        "EUB Germany AG",
        "EUB France SA",
        "EUB Benelux NV",
        "EUB Polska SA"
      ]
    },
    secondary: {
      label: "Business Line",
      allLabel: "All Business Lines",
      values: [
        "Retail Banking",
        "Commercial Banking",
        "Wealth & Private Banking",
        "Treasury & Markets"
      ]
    },
    tertiary: {
      label: "Product",
      allLabel: "All Products",
      values: [
        "Mortgages",
        "Personal Loans",
        "Cards",
        "SME Lending",
        "Trade Finance",
        "Corporate Lending",
        "Discretionary",
        "Advisory",
        "Custody",
        "Fixed Income Desk",
        "FX Desk",
        "Equity Flow"
      ]
    },
    quaternary: {
      label: "Customer Segment",
      allLabel: "All Segments",
      values: [
        "Mass Market",
        "Affluent",
        "SME",
        "Mid-Corporate",
        "Large Corporate",
        "HNWI",
        "Institutional"
      ]
    },
    quinary: {
      label: "Channel",
      allLabel: "All Channels",
      values: [
        "Branch Network",
        "Digital / App",
        "Contact Centre",
        "Relationship Manager",
        "Broker / IFA"
      ]
    },
    senary: {
      label: "Counterparty Segment",
      allLabel: "All Counterparties",
      values: [
        "Sovereign",
        "Financial Institutions",
        "Corporate",
        "SME",
        "Retail",
        "Government"
      ]
    }
  },
  pxq: {
    volumeLabel: "Avg Book Size (€M)",
    priceLabel: "Yield / Margin (bps)",
    priceUnit: "basis points",
    formula: "NII = Avg Earning Assets × (Asset Yield − Cost of Funds)",
    streams: [
      {
        code: "retail-banking",
        label: "Retail Banking",
        share: 0.42
      },
      {
        code: "commercial-banking",
        label: "Commercial Banking",
        share: 0.3
      },
      {
        code: "wealth-private-banking",
        label: "Wealth & Private Banking",
        share: 0.16
      },
      {
        code: "treasury-markets",
        label: "Treasury & Markets",
        share: 0.12
      }
    ]
  },
  coa: {
    is: [
      { id: "rev", label: "Total Operating Income", level: 0, isGroup: true, source: "calc", formula: "Interest, Fee & Trading Income − Interest Expense", children: ["rev-gross", "rev-ded"] },
      { id: "rev-gross", label: "Interest, Fee & Trading Income", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "rev-ded", label: "Interest Expense (deposits & wholesale funding)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs", label: "Credit Impairment & Funding Costs", level: 0, isGroup: true, source: "calc", formula: "Expected Credit Loss + Direct Staff + Model Overlays", children: ["cogs-mat", "cogs-lab", "cogs-oh"] },
      { id: "cogs-mat", label: "Provision for Credit Losses (IFRS 9 ECL)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs-lab", label: "Direct Staff Costs", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs-oh", label: "Model Overlays & Other Credit Costs", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "gp", label: "Net Revenue (after Provisions)", level: 0, isGroup: true, source: "calc", formula: "Total Operating Income − Credit & Funding Costs", children: ["rev", "cogs"] },
      { id: "gp-pct", label: "Gross Margin %", level: 0, isGroup: false, source: "calc", formula: "GP / Net Revenue x 100", isPct: true },
      { id: "opex-excl", label: "Operating Expenses", level: 0, isGroup: true, source: "calc", formula: "Selling & Marketing + R&D + G&A", children: ["opex-sm", "opex-rd", "opex-ga"] },
      { id: "opex-sm", label: "Front Office, Branches & Marketing", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "opex-rd", label: "IT & Digital", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "opex-ga", label: "Operations, Risk, Compliance & G&A", level: 1, isGroup: false, source: "gl", formula: "" },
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
      { id: "bs-cash", label: "Cash & Central Bank Balances", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-ar", label: "Loans & Advances to Customers", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv", label: "Other Short-Term Assets", level: 2, isGroup: true, source: "calc", formula: "Accrued Income + Work in Progress + Other", children: ["bs-inv-rm", "bs-inv-wip", "bs-inv-fg"] },
      { id: "bs-inv-rm", label: "Accrued Income", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv-wip", label: "Work in Progress (deals & mandates)", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv-fg", label: "Other Short-Term Assets", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-prepaid", label: "Prepaid Expenses & Other Current Assets", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-nca", label: "Non-Current Assets", level: 1, isGroup: true, source: "calc", formula: "PP&E + Accum. Depreciation + Intangibles & Goodwill + Other", children: ["bs-ppe-gross", "bs-accum-dep", "bs-intangibles", "bs-other-nca"] },
      { id: "bs-ppe-gross", label: "Premises, Equipment & ROU Assets (gross)", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-accum-dep", label: "Accumulated Depreciation", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-intangibles", label: "Goodwill & Intangibles", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-other-nca", label: "Investment Securities", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-liab-eq", label: "Total Liabilities & Equity", level: 0, isGroup: true, source: "calc", formula: "Current Liabilities + Non-Current Liabilities + Equity", children: ["bs-cl", "bs-ncl", "bs-equity"] },
      { id: "bs-cl", label: "Current Liabilities", level: 1, isGroup: true, source: "calc", formula: "Payables + Accruals + ST Debt + Deferred Revenue", children: ["bs-ap", "bs-accrued", "bs-st-debt", "bs-def-rev"] },
      { id: "bs-ap", label: "Due to Banks", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-accrued", label: "Accrued Expenses", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-st-debt", label: "Short-Term Debt", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-def-rev", label: "Customer Deposits", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-ncl", label: "Non-Current Liabilities", level: 1, isGroup: true, source: "calc", formula: "LT Debt + Deferred Tax + Other", children: ["bs-lt-debt", "bs-def-tax", "bs-other-ncl"] },
      { id: "bs-lt-debt", label: "Debt Securities Issued", level: 2, isGroup: false, source: "gl", formula: "" },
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
      { id: "cf-dar", label: "Change in Loans & Advances", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dinv", label: "Change in Inventories", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dap", label: "Change in Customer Deposits", level: 1, isGroup: false, source: "gl", formula: "" },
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
        id: "stat-avg-earning-assets",
        label: "Avg Earning Assets",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-risk-weighted-assets",
        label: "Risk-Weighted Assets (RWA)",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-cet1-capital",
        label: "CET1 Capital",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-high-quality-liquid-",
        label: "High Quality Liquid Assets (HQLA)",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-npl-balance",
        label: "NPL Balance",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-cir",
        label: "CIR (%)",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-cost-of-risk-bps",
        label: "Cost of Risk (bps)",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-cet1-ratio",
        label: "CET1 Ratio (%)",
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
        code: "cost-of-funds-deposit-in",
        label: "Cost of Funds (Deposit Interest)",
        share: 0.4
      },
      {
        code: "cost-of-funds-wholesale",
        label: "Cost of Funds (Wholesale)",
        share: 0.25
      },
      {
        code: "provision-for-credit-los",
        label: "Provision for Credit Losses — Stage 1",
        share: 0.15
      },
      {
        code: "provision-for-credit-los",
        label: "Provision for Credit Losses — Stage 2",
        share: 0.1
      },
      {
        code: "provision-for-credit-los",
        label: "Provision for Credit Losses — Stage 3",
        share: 0.08
      },
      {
        code: "ecl-recoveries-contra",
        label: "ECL Recoveries (contra)",
        share: -0.03
      },
      {
        code: "model-overlays",
        label: "Model Overlays",
        share: 0.05
      }
    ],
    totalPct: 0.45
  },
  opex: {
    costCenters: [
      {
        code: "8100",
        label: "Front Office Staff",
        glRange: "8100-8199",
        hcLines: [
          {
            label: "Front Office Staff — Staff",
            baseCost: 402100000,
            headcount: 4232
          }
        ],
        nonHcLines: [
          {
            label: "Front Office Staff — Third-Party & Services",
            baseCost: 154600000
          },
          {
            label: "Front Office Staff — Systems & Other",
            baseCost: 61900000
          }
        ]
      },
      {
        code: "8110",
        label: "Operations & Support",
        glRange: "8110-8209",
        hcLines: [
          {
            label: "Operations & Support — Staff",
            baseCost: 241200000,
            headcount: 2539
          }
        ],
        nonHcLines: [
          {
            label: "Operations & Support — Third-Party & Services",
            baseCost: 92800000
          },
          {
            label: "Operations & Support — Systems & Other",
            baseCost: 37100000
          }
        ]
      },
      {
        code: "8120",
        label: "Risk, Compliance & Legal",
        glRange: "8120-8219",
        hcLines: [
          {
            label: "Risk, Compliance & Legal — Staff",
            baseCost: 193000000,
            headcount: 2031
          }
        ],
        nonHcLines: [
          {
            label: "Risk, Compliance & Legal — Third-Party & Services",
            baseCost: 74200000
          },
          {
            label: "Risk, Compliance & Legal — Systems & Other",
            baseCost: 29700000
          }
        ]
      },
      {
        code: "8130",
        label: "IT & Digital",
        glRange: "8130-8229",
        hcLines: [],
        nonHcLines: [
          {
            label: "IT & Digital — Third-Party & Services",
            baseCost: 311800000
          },
          {
            label: "IT & Digital — Systems & Other",
            baseCost: 133600000
          }
        ]
      },
      {
        code: "8140",
        label: "Corporate & G&A",
        glRange: "8140-8239",
        hcLines: [
          {
            label: "Corporate & G&A — Staff",
            baseCost: 128700000,
            headcount: 1354
          }
        ],
        nonHcLines: [
          {
            label: "Corporate & G&A — Third-Party & Services",
            baseCost: 49500000
          },
          {
            label: "Corporate & G&A — Systems & Other",
            baseCost: 19800000
          }
        ]
      },
      {
        code: "8210",
        label: "Branch Network & Occupancy",
        glRange: "8210-8309",
        hcLines: [],
        nonHcLines: [
          {
            label: "Branch Network & Occupancy — Third-Party & Services",
            baseCost: 138600000
          },
          {
            label: "Branch Network & Occupancy — Systems & Other",
            baseCost: 59400000
          }
        ]
      },
      {
        code: "8220",
        label: "Marketing & Customer Acquisition",
        glRange: "8220-8319",
        hcLines: [],
        nonHcLines: [
          {
            label: "Marketing & Customer Acquisition — Third-Party & Services",
            baseCost: 86600000
          },
          {
            label: "Marketing & Customer Acquisition — Systems & Other",
            baseCost: 37100000
          }
        ]
      },
      {
        code: "8230",
        label: "Regulatory & Compliance Costs",
        glRange: "8230-8329",
        hcLines: [],
        nonHcLines: [
          {
            label: "Regulatory & Compliance Costs — Third-Party & Services",
            baseCost: 52000000
          },
          {
            label: "Regulatory & Compliance Costs — Systems & Other",
            baseCost: 22300000
          }
        ]
      },
      {
        code: "8240",
        label: "Professional Services",
        glRange: "8240-8339",
        hcLines: [],
        nonHcLines: [
          {
            label: "Professional Services — Third-Party & Services",
            baseCost: 34600000
          },
          {
            label: "Professional Services — Systems & Other",
            baseCost: 14800000
          }
        ]
      },
      {
        code: "8260",
        label: "Other Admin",
        glRange: "8260-8359",
        hcLines: [],
        nonHcLines: [
          {
            label: "Other Admin — Third-Party & Services",
            baseCost: 17300000
          },
          {
            label: "Other Admin — Systems & Other",
            baseCost: 7400000
          }
        ]
      }
    ],
    totalPct: 0.5
  },
  capex: {
    categories: [
      {
        label: "Core Banking Platform & IT Transformation",
        annualAmount: 43200000,
        depreciationYears: 5
      },
      {
        label: "Branch Refurbishment & New Format",
        annualAmount: 19200000,
        depreciationYears: 20
      },
      {
        label: "Cybersecurity & Resilience",
        annualAmount: 14400000,
        depreciationYears: 10
      },
      {
        label: "Regulatory Technology",
        annualAmount: 9600000,
        depreciationYears: 5
      },
      {
        label: "Sustainability / ESG Systems",
        annualAmount: 9600000,
        depreciationYears: 5
      }
    ],
    openingGross: 2400000000,
    openingAccumDepr: 1600000000
  },
  financials: {
    baseRevenue: 4800000000,
    targetRevenue: 5040000000,
    aopCogsPct: 0.45,
    aopOpexPct: 0.5,
    aopGrossMarginPct: 0.55,
    effectiveTaxRate: 0.28,
    tradeDeductionPct: 0,
    buRevenues: {
      "Retail Banking": 2016000000,
      "Commercial Banking": 1440000000,
      "Wealth & Private Banking": 768000000,
      "Treasury & Markets": 576000000
    },
    buCogsPct: {
      "Retail Banking": 0.42,
      "Commercial Banking": 0.48,
      "Wealth & Private Banking": 0.22,
      "Treasury & Markets": 0.65
    },
    buOpexPct: {
      "Retail Banking": 0.55,
      "Commercial Banking": 0.48,
      "Wealth & Private Banking": 0.62,
      "Treasury & Markets": 0.38
    },
    buDaPct: {
      "Retail Banking": 0.03,
      "Commercial Banking": 0.02,
      "Wealth & Private Banking": 0.02,
      "Treasury & Markets": 0.01
    },
    buEntityShares: {
      "Retail Banking": {
        "EUB Germany AG": 0.5,
        "EUB France SA": 0.2,
        "EUB Benelux NV": 0.15,
        "EUB Polska SA": 0.15
      },
      "Commercial Banking": {
        "EUB Germany AG": 0.45,
        "EUB France SA": 0.25,
        "EUB Benelux NV": 0.2,
        "EUB Polska SA": 0.1
      },
      "Wealth & Private Banking": {
        "EUB Germany AG": 0.35,
        "EUB France SA": 0.3,
        "EUB Benelux NV": 0.25,
        "EUB Polska SA": 0.1
      },
      "Treasury & Markets": {
        "EUB Germany AG": 0.6,
        "EUB France SA": 0.2,
        "EUB Benelux NV": 0.15,
        "EUB Polska SA": 0.05
      }
    },
    productShares: {
      Mortgages: 0.14,
      "Personal Loans": 0.14,
      Cards: 0.14,
      "SME Lending": 0.1,
      "Trade Finance": 0.1,
      "Corporate Lending": 0.1,
      Discretionary: 0.0533,
      Advisory: 0.0533,
      Custody: 0.0533,
      "Fixed Income Desk": 0.04,
      "FX Desk": 0.04,
      "Equity Flow": 0.04
    },
    channelSplits: {
      "Branch Network": 0.3,
      "Digital / App": 0.4,
      "Contact Centre": 0.1,
      "Relationship Manager": 0.15,
      "Broker / IFA": 0.05
    },
    regionShares: {
      "Mass Market": 0.1429,
      Affluent: 0.1429,
      SME: 0.1429,
      "Mid-Corporate": 0.1429,
      "Large Corporate": 0.1429,
      HNWI: 0.1429,
      Institutional: 0.1429
    },
    versionMultipliers: {
      actuals: 1,
      "aop-fy26": 1.05,
      "reforecast-q3": 1.071,
      "prior-year": 0.959,
      "actuals-fy26": 1.061
    },
    buGrowthDeltas: {
      "Retail Banking": {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": 0.02,
        "prior-year": 0,
        "actuals-fy26": 0.02
      },
      "Commercial Banking": {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": 0.03,
        "prior-year": 0,
        "actuals-fy26": 0.03
      },
      "Wealth & Private Banking": {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": 0.01,
        "prior-year": 0,
        "actuals-fy26": 0.01
      },
      "Treasury & Markets": {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": -0.01,
        "prior-year": 0,
        "actuals-fy26": -0.01
      }
    }
  },
  bsRatios: {
    dso: 0,
    dio: 0,
    dpo: 0,
    ppeToRevenue: 0.5,
    capexToRevenue: 0.02,
    dividendPct: 0.4,
    debtRepaymentPct: 0.05
  },
  kpis: {
    primary: [
      {
        label: "Net Interest Margin",
        field: "nim",
        format: "pct",
        target: 1.8,
        ragThresholds: {
          green: 1.8,
          amber: 1.3
        }
      },
      {
        label: "Cost-to-Income Ratio",
        field: "cir",
        format: "pct",
        target: 50,
        ragThresholds: {
          green: 50,
          amber: 60
        }
      },
      {
        label: "Return on Equity",
        field: "roe",
        format: "pct",
        target: 12,
        ragThresholds: {
          green: 12,
          amber: 8
        }
      },
      {
        label: "CET1 Ratio",
        field: "cet1",
        format: "pct",
        target: 14,
        ragThresholds: {
          green: 14,
          amber: 12
        }
      }
    ],
    secondary: [
      {
        label: "Cost of Risk",
        field: "cor",
        format: "number"
      },
      {
        label: "Loan-to-Deposit Ratio",
        field: "ldr",
        format: "pct"
      },
      {
        label: "NPL Ratio",
        field: "npl",
        format: "pct"
      },
      {
        label: "Liquidity Coverage Ratio",
        field: "lcr",
        format: "pct"
      },
      {
        label: "Fee Income Ratio",
        field: "feeRatio",
        format: "pct"
      },
      {
        label: "Return on Assets",
        field: "roa",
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
      1.08,
      1.32
    ],
    byBu: {
      "Retail Banking": [
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        1.08,
        1.08,
        1.2
      ],
      "Commercial Banking": [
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
        1.08,
        1.32
      ],
      "Wealth & Private Banking": [
        0.84,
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
        1.32
      ],
      "Treasury & Markets": [
        1.08,
        0.96,
        1.08,
        1.08,
        0.96,
        0.96,
        0.72,
        0.72,
        0.96,
        1.2,
        1.08,
        1.2
      ]
    }
  },
  scenarios: {
    baseRevenue: 4800000000,
    sliders: [
      {
        id: "base_rate",
        label: "Base Rate Change",
        unit: "bps",
        min: -200,
        max: 200,
        default: 0,
        step: 25
      },
      {
        id: "loan_growth",
        label: "Loan Growth",
        unit: "%",
        min: -5,
        max: 15,
        default: 5,
        step: 1
      },
      {
        id: "cost_of_risk",
        label: "Cost of Risk",
        unit: "bps",
        min: 10,
        max: 200,
        default: 35,
        step: 5
      },
      {
        id: "cir_target",
        label: "CIR Target",
        unit: "%",
        min: 40,
        max: 70,
        default: 50,
        step: 1
      }
    ],
    presets: [
      {
        name: "Conservative (Downturn)",
        description: "Base Rate Change -100 bps, Loan Growth 0%, Cost of Risk 120 bps, CIR Target 62%",
        values: {
          base_rate: -100,
          loan_growth: 0,
          cost_of_risk: 120,
          cir_target: 62
        }
      },
      {
        name: "Base Case",
        description: "Base Rate Change 0 bps, Loan Growth 5%, Cost of Risk 35 bps, CIR Target 50%",
        values: {
          base_rate: 0,
          loan_growth: 5,
          cost_of_risk: 35,
          cir_target: 50
        }
      },
      {
        name: "Aggressive (Rate Tailwind)",
        description: "Base Rate Change 100 bps, Loan Growth 10%, Cost of Risk 20 bps, CIR Target 44%",
        values: {
          base_rate: 100,
          loan_growth: 10,
          cost_of_risk: 20,
          cir_target: 44
        }
      }
    ]
  },
  agents: {
    commandCenter: {
      name: "Banking Command Center",
      greeting: "I'm the Banking Command Center. Try asking: \"NIM trend vs plan?\"",
      capabilities: [
        "NIM trend vs plan?",
        "CET1 waterfall: opening → earnings → RWA → distributions",
        "CIR on track for FY target?"
      ]
    },
    revenue: {
      name: "NII & Fee Income Agent",
      greeting: "I'm the NII & Fee Income Agent. Try asking: \"Decompose NII: rate vs volume vs mix\"",
      capabilities: [
        "Decompose NII: rate vs volume vs mix",
        "Fee breakdown: cards vs payments vs wealth"
      ]
    },
    cost: {
      name: "Credit Risk & Provisions Agent",
      greeting: "I'm the Credit Risk & Provisions Agent. Try asking: \"ECL stage migration: Stage 1→2 movers?\"",
      capabilities: [
        "ECL stage migration: Stage 1→2 movers?",
        "CoR by BU — commercial or retail driving?"
      ]
    },
    workforce: {
      name: "Workforce & CIR Agent",
      greeting: "I'm the Workforce & CIR Agent. Try asking: \"Front-office vs support ratio?\"",
      capabilities: [
        "Front-office vs support ratio?",
        "Revenue per FTE by BU"
      ]
    },
    scenario: {
      name: "Rate & Credit Scenario Agent",
      greeting: "I'm the Rate & Credit Scenario Agent. Try asking: \"Rates -200bps — 12-month NII impact?\"",
      capabilities: [
        "Rates -200bps — 12-month NII impact?",
        "Max loan growth sustaining CET1 >13%?"
      ]
    }
  },
  versions: [
    { id: 1, label: "Actuals", type: "ACTUALS", locked: true, switchoverPeriod: null, status: "system", editable: false },
    { id: 2, label: "Budget", type: "TARGET", locked: true, switchoverPeriod: null, status: "locked", editable: false },
    { id: 3, label: "Q3 Forecast", type: "FORECAST", locked: false, switchoverPeriod: "2026-10", status: "active", editable: true }
  ],
  headcount: {
    baseHc: 28000,
    avgCostPerFte: 95000,
    roles: [
      {
        label: "Front Office — Relationship Managers",
        count: 3500,
        costPerFte: 140000
      },
      {
        label: "Front Office — Traders & Sales",
        count: 800,
        costPerFte: 200000
      },
      {
        label: "Operations & Back Office",
        count: 8000,
        costPerFte: 65000
      },
      {
        label: "Risk & Compliance",
        count: 3200,
        costPerFte: 110000
      },
      {
        label: "IT & Technology",
        count: 5500,
        costPerFte: 105000
      },
      {
        label: "Branch Staff",
        count: 4200,
        costPerFte: 55000
      },
      {
        label: "Corporate Functions",
        count: 2800,
        costPerFte: 90000
      }
    ]
  },
  intercompany: {
    flows: [
      {
        fromEntity: "Treasury & Markets",
        toEntity: "Retail Banking",
        amount: 1200000000,
        description: "FTP — Funds Transfer Pricing — Internal funding rate for retail deposit pool"
      },
      {
        fromEntity: "Treasury & Markets",
        toEntity: "Commercial Banking",
        amount: 800000000,
        description: "FTP — Funds Transfer Pricing — Internal funding rate for commercial loan book"
      },
      {
        fromEntity: "IT & Digital (shared)",
        toEntity: "All BUs",
        amount: 450000000,
        description: "IT Cost Allocation — IT costs allocated by FTE and transaction volume"
      }
    ]
  },
  pxqData: {
    "Retail Banking": {
      monthlyVolume: 933333,
      unitPrice: 180,
      seasonality: [
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        1.08,
        1.08,
        1.2
      ]
    },
    "Commercial Banking": {
      monthlyVolume: 960000,
      unitPrice: 125,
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
        1.08,
        1.32
      ]
    },
    "Wealth & Private Banking": {
      monthlyVolume: 752941,
      unitPrice: 85,
      seasonality: [
        0.84,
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
        1.32
      ]
    },
    "Treasury & Markets": {
      monthlyVolume: 872727,
      unitPrice: 55,
      seasonality: [
        1.08,
        0.96,
        1.08,
        1.08,
        0.96,
        0.96,
        0.72,
        0.72,
        0.96,
        1.2,
        1.08,
        1.2
      ]
    }
  },
  currencyConfig: {
    functionalCurrency: "EUR",
    reportingCurrencies: [
      "EUR",
      "USD",
      "GBP",
      "CHF",
      "PLN"
    ],
    defaultReportingCurrency: "EUR",
    pivotCurrency: "USD",
    entityCurrencyMap: {
      "EUB Germany AG": "EUR",
      "EUB France SA": "EUR",
      "EUB Benelux NV": "EUR",
      "EUB Polska SA": "PLN"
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
      },
      {
        role1: "PLANNER",
        role2: "AUDITOR",
        rule: "CANNOT_COEXIST"
      }
    ],
    autoLockOnApproval: true,
    autoLockOnPeriodClose: true
  },
  entityMetadata: {
    "EUB Germany AG": {
      currency: "EUR",
      region: "DACH",
      legalSuffix: "AG"
    },
    "EUB France SA": {
      currency: "EUR",
      region: "Western Europe",
      legalSuffix: "SA"
    },
    "EUB Benelux NV": {
      currency: "EUR",
      region: "Benelux",
      legalSuffix: "NV"
    },
    "EUB Polska SA": {
      currency: "PLN",
      region: "CEE",
      legalSuffix: "SA"
    }
  },
  buEntity: {
    "Retail Banking": "EUB Germany AG",
    "Commercial Banking": "EUB Germany AG",
    "Wealth & Private Banking": "EUB Germany AG",
    "Treasury & Markets": "EUB Germany AG"
  },
  buProducts: {
    "Retail Banking": [
      "Mortgages",
      "Personal Loans",
      "Cards"
    ],
    "Commercial Banking": [
      "SME Lending",
      "Trade Finance",
      "Corporate Lending"
    ],
    "Wealth & Private Banking": [
      "Discretionary",
      "Advisory",
      "Custody"
    ],
    "Treasury & Markets": [
      "Fixed Income Desk",
      "FX Desk",
      "Equity Flow"
    ]
  },
  productCategory: {
    Mortgages: "Mass Market",
    "Personal Loans": "Affluent",
    Cards: "SME",
    "SME Lending": "Mid-Corporate",
    "Trade Finance": "Large Corporate",
    "Corporate Lending": "HNWI",
    Discretionary: "Institutional",
    Advisory: "Mass Market",
    Custody: "Affluent",
    "Fixed Income Desk": "SME",
    "FX Desk": "Mid-Corporate",
    "Equity Flow": "Large Corporate"
  },
  drillDown: {
    entityClients: {
      "EUB Germany AG": [
        "Mass-market consumers",
        "Affluent individuals",
        "Self-employed"
      ],
      "EUB France SA": [
        "SME Manufacturing GmbH",
        "Logistics Holdings AG",
        "Retail Chain S.A.",
        "Tech Startup Inc."
      ],
      "EUB Benelux NV": [
        "Von Richter Family Office",
        "Investco Trust",
        "HNW Estates Ltd",
        "Dynasty Capital"
      ],
      "EUB Polska SA": [
        "Central counterparties",
        "Interbank counterparts",
        "Institutional fund managers"
      ]
    },
    invoicePrefix: "TXN",
    documentTypes: [
      "Loan Drawdown",
      "Deposit Certificate",
      "Trade Finance LC",
      "Wealth Advisory Mandate"
    ]
  },
  narrative: {
    demoScript: {
      commandCenter: "This is the EUB Group command centre. NIM, CIR, RoE, and CET1 at a glance. Everything is live from the planning model — NII updates instantly when rate assumptions change.",
      revenue: "Revenue for banking decomposes into NII (rate × book), fee income, and trading. NII is 60% of income — the rate environment is the single biggest driver.",
      cogs: "Banking has no traditional COGS. The equivalent swing variables are Cost of Funds and Provisions. IFRS 9 ECL staging drives provision volatility.",
      opex: "OpEx is tracked via the Cost-to-Income Ratio (CIR). Target: 50%. The 11 cost centres cover front office, operations, risk, IT, and branch network.",
      headcount: "28,000 FTE across four business lines. Branch staff represents 15% but is declining as digital adoption rises. Front-office RM cost is the premium line.",
      capex: "CapEx is minimal at 2% of income — dominated by core banking platform migration and branch network modernisation.",
      financialStatements: "Three-statement model with banking-specific items: the balance sheet IS the product. Loans and deposits replace inventory and AR/AP. Regulatory capital memo is mandatory.",
      scenarios: "Four scenario drivers: Base Rate, Loan Growth, Cost of Risk, CIR. Rate shocks and credit cycles are the existential risks for bank earnings.",
      consolidation: "Group consolidation with Funds Transfer Pricing (FTP) as the primary intercompany flow — treasury charges BUs for their funding consumption."
    },
    cfoAdvisorSignals: [
      "NIM at 1.82% — 2bps above AOP, driven by asset repricing in rising rate environment",
      "CIR at 49.5% — on track for sub-50% target, IT cost optimisation contributing 80bps",
      "CET1 at 14.2% — 70bps above MDA trigger, comfortable for proposed dividend",
      "Cost of Risk at 32bps — benign credit environment, Stage 2 migration stable",
      "Key Risk: PLN entity deposit outflows accelerating — FTP cost rising for Polska SA"
    ],
    competitivePositioning: [
      "vs Excel: replaces treasury's monthly NII sensitivity model with real-time rate scenario engine",
      "vs Anaplan: native IFRS 9 ECL staging and CET1 waterfall — no custom model build",
      "vs SAP BPC: banking-specific KPIs (NIM, CIR, CET1, LCR) pre-built with regulatory thresholds",
      "vs Oracle EPM: integrated FTP and BU-level CIR with cost allocation engine"
    ]
  },
  sites: [
    "Frankfurt HQ",
    "Paris Office",
    "Amsterdam Office",
    "Warsaw Office",
    "London Branch"
  ],
  commodities: [
    {
      label: "ECB Main Refinancing Rate",
      unit: "%"
    },
    {
      label: "Euribor 3M",
      unit: "%"
    },
    {
      label: "EU ETS Carbon Price",
      unit: "EUR/tCO2"
    }
  ],
  regulations: {
    primary: "CRR III / CRD VI (Basel III finalisation)",
    safety: "ECB SSM Supervisory Review (SREP)"
  },
  specialistRole: "Group Chief Risk Officer / Head of ALM"
};
