// ═══════════════════════════════════════════════════════════════
// PE CONFIG — Tier A reference deployment (fictional: Apex Capital Partners LLP)
// Interface-compliant reference (validator + G1–G14). All figures are fictional.
// COA uses the fixed statement-cube leaf ids; labels are industry-specific.
// productCategory and drill-down client lists are illustrative assignments.
// ═══════════════════════════════════════════════════════════════

import type { IndustryConfig } from "./industry-config";

export const CONFIG: IndustryConfig = {
  company: {
    full: "Apex Capital Partners LLP",
    short: "Apex",
    hq: "London, United Kingdom",
    cfo: "James Harrington",
    cfoTitle: "Chief Financial Officer & COO"
  },
  industry: {
    id: "pe",
    tier: "A",
    description: "Mid-market buyout PE — management fees + carried interest",
    revenueModel: "Management Fees + Carried Interest + Transaction Fees",
    cogsModel: "Fund Administration + Custody + Audit + Legal"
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
        "Apex UK LLP",
        "Apex DACH GmbH",
        "Apex Nordics AB"
      ]
    },
    secondary: {
      label: "Fund / Vintage",
      allLabel: "All Funds",
      values: [
        "Fund VII (2024)",
        "Fund VI (2021)",
        "Fund V (2018)",
        "Co-Invest Vehicle",
        "Continuation Fund"
      ]
    },
    tertiary: {
      label: "Portfolio Company",
      allLabel: "All PortCos",
      values: [
        "TechCo Platform",
        "HealthCo Services",
        "IndustrialCo Group",
        "ConsumerCo Brands",
        "FinTechCo Payments",
        "LogiCo Supply Chain",
        "EdTechCo Learning"
      ]
    },
    quaternary: {
      label: "Revenue Type",
      allLabel: "All Revenue",
      values: [
        "Management Fee",
        "Carried Interest",
        "Transaction Fee",
        "Monitoring Fee",
        "Co-Invest Fee"
      ]
    },
    quinary: {
      label: "Geography",
      allLabel: "All Regions",
      values: [
        "UK & Ireland",
        "DACH",
        "Nordics",
        "France & Benelux",
        "US Co-Invest"
      ]
    },
    senary: {
      label: "Fund Lifecycle Stage",
      allLabel: "All Stages",
      values: [
        "Fundraising",
        "Investment Period",
        "Harvest / Value Creation",
        "Exit / Realisation",
        "Wind-Down"
      ]
    }
  },
  pxq: {
    volumeLabel: "Committed Capital (£M)",
    priceLabel: "Fee Rate (bps)",
    priceUnit: "bps",
    formula: "Mgmt Fee = Committed Capital × Fee Rate",
    streams: [
      {
        code: "fund-vii-2024",
        label: "Fund VII (2024)",
        share: 0.2971
      },
      {
        code: "fund-vi-2021",
        label: "Fund VI (2021)",
        share: 0.2514
      },
      {
        code: "fund-v-2018",
        label: "Fund V (2018)",
        share: 0.2
      },
      {
        code: "co-invest-vehicle",
        label: "Co-Invest Vehicle",
        share: 0.1514
      },
      {
        code: "continuation-fund",
        label: "Continuation Fund",
        share: 0.1
      }
    ]
  },
  coa: {
    is: [
      { id: "rev", label: "Total Revenue", level: 0, isGroup: true, source: "calc", formula: "Management, Carry & Transaction Fees − Fee Offsets", children: ["rev-gross", "rev-ded"] },
      { id: "rev-gross", label: "Management Fees, Carried Interest & Transaction Fees", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "rev-ded", label: "Management Fee Offsets & Rebates", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs", label: "Fund Direct Costs", level: 0, isGroup: true, source: "calc", formula: "Fund Admin & Custody + Deal Team Costs + Audit, Legal & Placement", children: ["cogs-mat", "cogs-lab", "cogs-oh"] },
      { id: "cogs-mat", label: "Fund Administration & Custody", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs-lab", label: "Deal Team Direct Costs", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs-oh", label: "Audit, Valuation, Legal & Placement Fees", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "gp", label: "Fee-Related Earnings", level: 0, isGroup: true, source: "calc", formula: "Total Revenue − Fund Direct Costs", children: ["rev", "cogs"] },
      { id: "gp-pct", label: "Gross Margin %", level: 0, isGroup: false, source: "calc", formula: "GP / Net Revenue x 100", isPct: true },
      { id: "opex-excl", label: "Operating Expenses", level: 0, isGroup: true, source: "calc", formula: "Selling & Marketing + R&D + G&A", children: ["opex-sm", "opex-rd", "opex-ga"] },
      { id: "opex-sm", label: "Investor Relations & Fundraising", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "opex-rd", label: "Technology & Data", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "opex-ga", label: "Investment Team, Finance & G&A (incl. carry pool)", level: 1, isGroup: false, source: "gl", formula: "" },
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
      { id: "ni", label: "Distributable Earnings", level: 0, isGroup: true, source: "calc", formula: "Income Before Taxes − Taxes", children: ["ebt", "tax"] },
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
      { id: "bs-other-nca", label: "GP Commitments & Co-Investments", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-liab-eq", label: "Total Liabilities & Equity", level: 0, isGroup: true, source: "calc", formula: "Current Liabilities + Non-Current Liabilities + Equity", children: ["bs-cl", "bs-ncl", "bs-equity"] },
      { id: "bs-cl", label: "Current Liabilities", level: 1, isGroup: true, source: "calc", formula: "Payables + Accruals + ST Debt + Deferred Revenue", children: ["bs-ap", "bs-accrued", "bs-st-debt", "bs-def-rev"] },
      { id: "bs-ap", label: "Trade Payables", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-accrued", label: "Bonus & Carry Accruals", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-st-debt", label: "Short-Term Debt", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-def-rev", label: "Carried Interest Clawback & Deferred Fees", level: 2, isGroup: false, source: "gl", formula: "" },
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
        id: "stat-aum-committed",
        label: "AUM (committed)",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-gross-irr-flagship",
        label: "Gross IRR (flagship)",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-net-moic-flagship",
        label: "Net MOIC (flagship)",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-dpi-distributions-to",
        label: "DPI (distributions to paid-in)",
        level: 0,
        isGroup: false,
        source: "gl",
        formula: ""
      },
      {
        id: "stat-dry-powder",
        label: "Dry Powder",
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
        code: "fund-administration-acco",
        label: "Fund Administration & Accounting",
        share: 0.3
      },
      {
        code: "custody-banking",
        label: "Custody & Banking",
        share: 0.15
      },
      {
        code: "audit-valuation",
        label: "Audit & Valuation",
        share: 0.2
      },
      {
        code: "legal-regulatory",
        label: "Legal & Regulatory",
        share: 0.25
      },
      {
        code: "placement-agent-fees-amo",
        label: "Placement Agent Fees (amortised)",
        share: 0.1
      }
    ],
    totalPct: 0.08
  },
  opex: {
    costCenters: [
      {
        code: "4100",
        label: "Investment Professionals",
        glRange: "4100-4199",
        hcLines: [
          {
            label: "Investment Professionals — Staff",
            baseCost: 43800000,
            headcount: 156
          }
        ],
        nonHcLines: [
          {
            label: "Investment Professionals — Third-Party & Services",
            baseCost: 16800000
          },
          {
            label: "Investment Professionals — Systems & Other",
            baseCost: 6700000
          }
        ]
      },
      {
        code: "4200",
        label: "Operating / Finance Team",
        glRange: "4200-4299",
        hcLines: [
          {
            label: "Operating / Finance Team — Staff",
            baseCost: 18800000,
            headcount: 67
          }
        ],
        nonHcLines: [
          {
            label: "Operating / Finance Team — Third-Party & Services",
            baseCost: 7200000
          },
          {
            label: "Operating / Finance Team — Systems & Other",
            baseCost: 2900000
          }
        ]
      },
      {
        code: "4300",
        label: "Investor Relations & Fundraising",
        glRange: "4300-4399",
        hcLines: [
          {
            label: "Investor Relations & Fundraising — Staff",
            baseCost: 12500000,
            headcount: 45
          }
        ],
        nonHcLines: [
          {
            label: "Investor Relations & Fundraising — Third-Party & Services",
            baseCost: 4800000
          },
          {
            label: "Investor Relations & Fundraising — Systems & Other",
            baseCost: 1900000
          }
        ]
      },
      {
        code: "4400",
        label: "Technology & Data",
        glRange: "4400-4499",
        hcLines: [],
        nonHcLines: [
          {
            label: "Technology & Data — Third-Party & Services",
            baseCost: 10800000
          },
          {
            label: "Technology & Data — Systems & Other",
            baseCost: 4600000
          }
        ]
      },
      {
        code: "4500",
        label: "Office & G&A",
        glRange: "4500-4599",
        hcLines: [],
        nonHcLines: [
          {
            label: "Office & G&A — Third-Party & Services",
            baseCost: 9400000
          },
          {
            label: "Office & G&A — Systems & Other",
            baseCost: 4000000
          }
        ]
      },
      {
        code: "4600",
        label: "Carry Compensation Pool",
        glRange: "4600-4699",
        hcLines: [],
        nonHcLines: [
          {
            label: "Carry Compensation Pool — Third-Party & Services",
            baseCost: 33700000
          },
          {
            label: "Carry Compensation Pool — Systems & Other",
            baseCost: 14400000
          }
        ]
      }
    ],
    totalPct: 0.55
  },
  capex: {
    categories: [
      {
        label: "Deal Origination Platform",
        annualAmount: 1100000,
        depreciationYears: 5
      },
      {
        label: "Portfolio Monitoring System",
        annualAmount: 900000,
        depreciationYears: 5
      },
      {
        label: "LP Reporting Portal",
        annualAmount: 700000,
        depreciationYears: 10
      },
      {
        label: "Office Fit-Out",
        annualAmount: 900000,
        depreciationYears: 20
      }
    ],
    openingGross: 15000000,
    openingAccumDepr: 9000000
  },
  financials: {
    baseRevenue: 350000000,
    targetRevenue: 380000000,
    aopCogsPct: 0.08,
    aopOpexPct: 0.55,
    aopGrossMarginPct: 0.92,
    effectiveTaxRate: 0.2,
    tradeDeductionPct: 0,
    buRevenues: {
      "Fund VII (2024)": 104000000,
      "Fund VI (2021)": 88000000,
      "Fund V (2018)": 70000000,
      "Co-Invest Vehicle": 53000000,
      "Continuation Fund": 35000000
    },
    buCogsPct: {
      "Fund VII (2024)": 0.08,
      "Fund VI (2021)": 0.07,
      "Fund V (2018)": 0.06,
      "Co-Invest Vehicle": 0.1,
      "Continuation Fund": 0.09
    },
    buOpexPct: {
      "Fund VII (2024)": 0.52,
      "Fund VI (2021)": 0.5,
      "Fund V (2018)": 0.48,
      "Co-Invest Vehicle": 0.6,
      "Continuation Fund": 0.55
    },
    buDaPct: {
      "Fund VII (2024)": 0.01,
      "Fund VI (2021)": 0.01,
      "Fund V (2018)": 0.01,
      "Co-Invest Vehicle": 0.01,
      "Continuation Fund": 0.01
    },
    buEntityShares: {
      "Fund VII (2024)": {
        "Apex UK LLP": 0.6,
        "Apex DACH GmbH": 0.25,
        "Apex Nordics AB": 0.15
      },
      "Fund VI (2021)": {
        "Apex UK LLP": 0.55,
        "Apex DACH GmbH": 0.3,
        "Apex Nordics AB": 0.15
      },
      "Fund V (2018)": {
        "Apex UK LLP": 0.5,
        "Apex DACH GmbH": 0.3,
        "Apex Nordics AB": 0.2
      },
      "Co-Invest Vehicle": {
        "Apex UK LLP": 0.7,
        "Apex DACH GmbH": 0.2,
        "Apex Nordics AB": 0.1
      },
      "Continuation Fund": {
        "Apex UK LLP": 0.65,
        "Apex DACH GmbH": 0.25,
        "Apex Nordics AB": 0.1
      }
    },
    productShares: {
      "TechCo Platform": 0.1748,
      "HealthCo Services": 0.1595,
      "IndustrialCo Group": 0.1838,
      "ConsumerCo Brands": 0.2,
      "FinTechCo Payments": 0.099,
      "LogiCo Supply Chain": 0.0838,
      "EdTechCo Learning": 0.099
    },
    channelSplits: {
      "UK & Ireland": 0.2,
      DACH: 0.2,
      Nordics: 0.2,
      "France & Benelux": 0.2,
      "US Co-Invest": 0.2
    },
    regionShares: {
      "Management Fee": 0.2,
      "Carried Interest": 0.2,
      "Transaction Fee": 0.2,
      "Monitoring Fee": 0.2,
      "Co-Invest Fee": 0.2
    },
    versionMultipliers: {
      actuals: 1,
      "aop-fy26": 1.086,
      "reforecast-q3": 1.14,
      "prior-year": 0.924,
      "actuals-fy26": 1.113
    },
    buGrowthDeltas: {
      "Fund VII (2024)": {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": 0.08,
        "prior-year": 0,
        "actuals-fy26": 0.08
      },
      "Fund VI (2021)": {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": 0.04,
        "prior-year": 0,
        "actuals-fy26": 0.04
      },
      "Fund V (2018)": {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": 0.02,
        "prior-year": 0,
        "actuals-fy26": 0.02
      },
      "Co-Invest Vehicle": {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": 0.06,
        "prior-year": 0,
        "actuals-fy26": 0.06
      },
      "Continuation Fund": {
        actuals: 0,
        "aop-fy26": 0,
        "reforecast-q3": 0.03,
        "prior-year": 0,
        "actuals-fy26": 0.03
      }
    }
  },
  bsRatios: {
    dso: 30,
    dio: 0,
    dpo: 20,
    ppeToRevenue: 0.04,
    capexToRevenue: 0.01,
    dividendPct: 0.7,
    debtRepaymentPct: 0
  },
  kpis: {
    primary: [
      {
        label: "Gross IRR",
        field: "grossIrr",
        format: "pct",
        target: 25,
        ragThresholds: {
          green: 25,
          amber: 15
        }
      },
      {
        label: "Net MOIC",
        field: "netMoic",
        format: "ratio",
        target: 2,
        ragThresholds: {
          green: 2,
          amber: 1.5
        }
      },
      {
        label: "Fee-Related Revenue (£M)",
        field: "frr",
        format: "currency",
        target: 200,
        ragThresholds: {
          green: 200,
          amber: 160
        }
      },
      {
        label: "Distributable Earnings (£M)",
        field: "de",
        format: "currency",
        target: 120,
        ragThresholds: {
          green: 120,
          amber: 80
        }
      }
    ],
    secondary: [
      {
        label: "DPI",
        field: "dpi",
        format: "ratio"
      },
      {
        label: "Dry Powder (£B)",
        field: "dryPowder",
        format: "currency"
      },
      {
        label: "Deployment Pace (£M/quarter)",
        field: "deployPace",
        format: "currency"
      },
      {
        label: "AUM per Investment Professional",
        field: "aumPerIp",
        format: "currency"
      }
    ]
  },
  seasonality: {
    revenue: [
      0.96,
      0.96,
      0.96,
      0.96,
      0.96,
      0.96,
      0.96,
      0.96,
      0.96,
      1.2,
      1.2,
      0.96
    ],
    byBu: {
      "Fund VII (2024)": [
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        1.2,
        1.2,
        0.96
      ],
      "Fund VI (2021)": [
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        1.2,
        1.2,
        0.96
      ],
      "Fund V (2018)": [
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        1.2,
        1.2,
        0.96
      ],
      "Co-Invest Vehicle": [
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        1.2,
        1.2,
        0.96
      ],
      "Continuation Fund": [
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        0.96,
        1.2,
        1.2,
        0.96
      ]
    }
  },
  scenarios: {
    baseRevenue: 350000000,
    sliders: [
      {
        id: "fund_size",
        label: "Next Fund Size",
        unit: "£M",
        min: 1000,
        max: 5000,
        default: 3000,
        step: 250
      },
      {
        id: "gross_irr",
        label: "Gross IRR Target",
        unit: "%",
        min: 10,
        max: 35,
        default: 25,
        step: 1
      },
      {
        id: "exit_pace",
        label: "Exits per Year",
        unit: "exits",
        min: 0,
        max: 6,
        default: 3,
        step: 1
      },
      {
        id: "mgmt_fee_rate",
        label: "Mgmt Fee Rate",
        unit: "bps",
        min: 100,
        max: 200,
        default: 175,
        step: 10
      }
    ],
    presets: [
      {
        name: "Conservative (Fundraising Lull)",
        description: "Next Fund Size 2000 £M, Gross IRR Target 15%, Exits per Year 1 exits, Mgmt Fee Rate 150 bps",
        values: {
          fund_size: 2000,
          gross_irr: 15,
          exit_pace: 1,
          mgmt_fee_rate: 150
        }
      },
      {
        name: "Base Case",
        description: "Next Fund Size 3000 £M, Gross IRR Target 25%, Exits per Year 3 exits, Mgmt Fee Rate 175 bps",
        values: {
          fund_size: 3000,
          gross_irr: 25,
          exit_pace: 3,
          mgmt_fee_rate: 175
        }
      },
      {
        name: "Aggressive (Exit Year)",
        description: "Next Fund Size 4000 £M, Gross IRR Target 30%, Exits per Year 5 exits, Mgmt Fee Rate 200 bps",
        values: {
          fund_size: 4000,
          gross_irr: 30,
          exit_pace: 5,
          mgmt_fee_rate: 200
        }
      }
    ]
  },
  agents: {
    commandCenter: {
      name: "PE Command Center",
      greeting: "I'm the PE Command Center. Try asking: \"Gross IRR by fund vintage?\"",
      capabilities: [
        "Gross IRR by fund vintage?",
        "Distributable earnings vs prior year?"
      ]
    },
    revenue: {
      name: "Fee & Carry Agent",
      greeting: "I'm the Fee & Carry Agent. Try asking: \"Management fee step-down schedule?\"",
      capabilities: [
        "Management fee step-down schedule?",
        "Unrealised carry mark-to-market?"
      ]
    },
    cost: {
      name: "Fund Costs Agent",
      greeting: "I'm the Fund Costs Agent. Try asking: \"Fund-level expense ratio by vintage?\"",
      capabilities: [
        "Fund-level expense ratio by vintage?",
        "Placement agent amortisation remaining?"
      ]
    },
    workforce: {
      name: "Team & Capacity Agent",
      greeting: "I'm the Team & Capacity Agent. Try asking: \"AUM per investment professional?\"",
      capabilities: [
        "AUM per investment professional?",
        "Deal team capacity for Fund VII deployment?"
      ]
    },
    scenario: {
      name: "Exit & Fundraising Agent",
      greeting: "I'm the Exit & Fundraising Agent. Try asking: \"If we exit HealthCo at 3.5x, carry distribution?\"",
      capabilities: [
        "If we exit HealthCo at 3.5x, carry distribution?",
        "Fund VIII sizing vs market?"
      ]
    }
  },
  versions: [
    { id: 1, label: "Actuals", type: "ACTUALS", locked: true, switchoverPeriod: null, status: "system", editable: false },
    { id: 2, label: "Budget", type: "TARGET", locked: true, switchoverPeriod: null, status: "locked", editable: false },
    { id: 3, label: "Q3 Forecast", type: "FORECAST", locked: false, switchoverPeriod: "2026-10", status: "active", editable: true }
  ],
  headcount: {
    baseHc: 120,
    avgCostPerFte: 280000,
    roles: [
      {
        label: "Partners / MDs",
        count: 12,
        costPerFte: 800000
      },
      {
        label: "Principals / Directors",
        count: 18,
        costPerFte: 450000
      },
      {
        label: "VPs / Associates",
        count: 25,
        costPerFte: 250000
      },
      {
        label: "Analysts",
        count: 15,
        costPerFte: 150000
      },
      {
        label: "Operating / Value Creation",
        count: 10,
        costPerFte: 350000
      },
      {
        label: "Investor Relations",
        count: 8,
        costPerFte: 200000
      },
      {
        label: "Finance & Compliance",
        count: 15,
        costPerFte: 180000
      },
      {
        label: "Support & Admin",
        count: 17,
        costPerFte: 85000
      }
    ]
  },
  intercompany: {
    flows: [
      {
        fromEntity: "Apex UK LLP",
        toEntity: "Apex DACH GmbH",
        amount: 45000000,
        description: "Co-Investment Allocation — DACH team co-invest participation in UK-led deals"
      },
      {
        fromEntity: "Apex UK LLP",
        toEntity: "Apex Nordics AB",
        amount: 18000000,
        description: "Management Fee Share — Nordic advisory fee share for deal origination"
      }
    ]
  },
  pxqData: {
    "Fund VII (2024)": {
      monthlyVolume: 1,
      unitPrice: 9500000,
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
        1.2,
        1.2,
        0.96
      ]
    },
    "Fund VI (2021)": {
      monthlyVolume: 1,
      unitPrice: 7900000,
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
        1.2,
        1.2,
        0.96
      ]
    },
    "Fund V (2018)": {
      monthlyVolume: 1,
      unitPrice: 6300000,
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
        1.2,
        1.2,
        0.96
      ]
    },
    "Co-Invest Vehicle": {
      monthlyVolume: 1,
      unitPrice: 4750000,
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
        1.2,
        1.2,
        0.96
      ]
    },
    "Continuation Fund": {
      monthlyVolume: 0,
      unitPrice: 7900000,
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
        1.2,
        1.2,
        0.96
      ]
    }
  },
  currencyConfig: {
    functionalCurrency: "GBP",
    reportingCurrencies: [
      "GBP",
      "EUR",
      "USD"
    ],
    defaultReportingCurrency: "GBP",
    pivotCurrency: "USD",
    entityCurrencyMap: {
      "Apex UK LLP": "GBP",
      "Apex DACH GmbH": "EUR",
      "Apex Nordics AB": "SEK"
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
    defaultRole: "VIEWER",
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
    "Apex UK LLP": {
      currency: "GBP",
      region: "UK",
      legalSuffix: "LLP"
    },
    "Apex DACH GmbH": {
      currency: "EUR",
      region: "DACH",
      legalSuffix: "GmbH"
    },
    "Apex Nordics AB": {
      currency: "SEK",
      region: "Nordics",
      legalSuffix: "AB"
    }
  },
  buEntity: {
    "Fund VII (2024)": "Apex UK LLP",
    "Fund VI (2021)": "Apex UK LLP",
    "Fund V (2018)": "Apex UK LLP",
    "Co-Invest Vehicle": "Apex UK LLP",
    "Continuation Fund": "Apex UK LLP"
  },
  buProducts: {
    "Fund VII (2024)": [
      "TechCo Platform",
      "FinTechCo Payments",
      "EdTechCo Learning"
    ],
    "Fund VI (2021)": [
      "HealthCo Services",
      "IndustrialCo Group",
      "LogiCo Supply Chain"
    ],
    "Fund V (2018)": [
      "ConsumerCo Brands"
    ],
    "Co-Invest Vehicle": [
      "TechCo Platform",
      "HealthCo Services"
    ],
    "Continuation Fund": [
      "IndustrialCo Group"
    ]
  },
  productCategory: {
    "TechCo Platform": "Management Fee",
    "HealthCo Services": "Carried Interest",
    "IndustrialCo Group": "Transaction Fee",
    "ConsumerCo Brands": "Monitoring Fee",
    "FinTechCo Payments": "Co-Invest Fee",
    "LogiCo Supply Chain": "Management Fee",
    "EdTechCo Learning": "Carried Interest"
  },
  drillDown: {
    entityClients: {
      "Apex UK LLP": [
        "UK Pension Fund LP",
        "Nordic Sovereign Wealth",
        "US Endowment",
        "Family Office Network"
      ],
      "Apex DACH GmbH": [
        "Dutch Pension",
        "Swiss Insurance Co-Invest",
        "Middle East SWF"
      ],
      "Apex Nordics AB": [
        "UK Pension Fund LP",
        "Nordic Sovereign Wealth",
        "US Endowment",
        "Family Office Network"
      ]
    },
    invoicePrefix: "APEX-FEE",
    documentTypes: [
      "Management Fee Invoice",
      "Capital Call Notice",
      "Distribution Notice",
      "Quarterly Valuation Report"
    ]
  },
  narrative: {
    demoScript: {
      commandCenter: "Apex Capital command center — Gross IRR, Net MOIC, FRR, and Distributable Earnings at a glance. PE is about vintage performance — the J-curve drives everything.",
      revenue: "Revenue splits into two streams: management fees (stable, contractual) and carried interest (lumpy, exit-driven). The J-curve means negative returns in early years, positive in years 4-8.",
      cogs: "Direct costs are fund admin, custody, audit, and legal — minimal at 8% of revenue. The real cost is in the OpEx (investment team compensation).",
      opex: "OpEx dominated by investment professional compensation including the carry pool. Partners take 60% of the 20% carry. FRR margin (mgmt fees − fund costs − overhead) is the base earnings metric.",
      headcount: "120 FTE — lean by design. 12 Partners, 18 Principals, 25 VPs, 15 Analysts. AUM per investment professional is the capacity metric.",
      capex: "Minimal CapEx at 1% of revenue — deal origination platform, LP portal, and office.",
      financialStatements: "Unique BS: GP co-investment at fair value, accrued carry as an asset, clawback obligation as a contingent liability. Partners' capital replaces share capital.",
      scenarios: "Four drivers: next fund size (fundraising), gross IRR (value creation), exit pace (realisation), and fee rate (LP negotiation). An exit year can 3x distributable earnings.",
      consolidation: "Minimal IC flows — co-investment allocations and management fee shares between UK, DACH, and Nordics offices."
    },
    cfoAdvisorSignals: [
      "Fund VI Gross IRR at 28% — HealthCo and IndustrialCo driving multiple expansion",
      "Fund VII 40% deployed — on pace for 3-year investment period, 4 deals closed",
      "FRR at £195M — stable management fee base covering overhead 1.2x",
      "Distributable Earnings at £115M — 2 exits in H2 generating £65M realised carry",
      "Key Risk: Fund VII dry powder deployment slowing — deal multiples remain elevated"
    ],
    competitivePositioning: [
      "vs Excel: real-time fund-level P&L with portfolio company fair value marks",
      "vs Anaplan: native J-curve, IRR/MOIC/DPI modelling — not a custom spreadsheet",
      "vs iLevel / Burgiss: planning-first (forward-looking AOP) vs reporting-first (backward-looking)",
      "vs eFront: carry waterfall with hurdle, catch-up, and clawback built into the model"
    ]
  },
  sites: [
    "Mayfair (London HQ)",
    "Munich Office",
    "Stockholm Office"
  ],
  commodities: [
    {
      label: "LBO Financing Rate (SONIA + spread)",
      unit: "%"
    },
    {
      label: "EV/EBITDA Entry Multiple",
      unit: "x"
    }
  ],
  regulations: {
    primary: "FCA AIFMD / ILPA Guidelines",
    safety: "ESG Due Diligence (SFDR)"
  },
  specialistRole: "Head of Portfolio Value Creation"
};
