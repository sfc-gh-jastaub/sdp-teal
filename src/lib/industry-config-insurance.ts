// ═══════════════════════════════════════════════════════════════
// INSURANCE CONFIG — Prudential plc (life & health insurance + Eastspring asset management)
// Tier A insurance template, calibrated to public FY2025 results and the 9M 2026 trading update.
// Reporting currency USD. Revenue base is a demo calibration (insurance revenue net of reinsurance
// plus asset management income), set so Adjusted Operating Profit lands near the reported $3.3bn.
// COA uses the fixed statement-cube leaf ids; labels are IFRS 17 life-insurer specific.
// ═══════════════════════════════════════════════════════════════

import type { IndustryConfig, KpiDef } from "./industry-config";

// Optional calibration hooks read via (CONFIG as any) by statement-cube / seed-generator / page.tsx
interface PrudentialExtras {
  sourceSystem: string;
  revenueBridgeDrivers: { name: string; eurM: number }[];
  cockpit: { revenueLabel: string; marginLabel: string };
  tradeDeductionPctByBu: Record<string, number>;
  nonopRatios: { interestIncome: number; interestExpense: number; other: number };
  cfRatios: { dwcPct: number; acqPct: number };
}

// KPI 4 on the Executive Dashboard: a measured capital KPI with no statement account
const KPI_GWS_COVER = {
  label: "GWS Cover Ratio",
  field: "gwsCover",
  format: "pct" as const,
  target: 250,
  ragThresholds: { green: 200, amber: 150 },
  value: 258,
  sparkData: [280, 275, 268, 262, 260, 258],
};
const PRIMARY_KPIS: KpiDef[] = [
  { label: "New Business Profit Growth", field: "nbpGrowth", format: "pct", target: 10, ragThresholds: { green: 10, amber: 5 } },
  { label: "New Business Margin", field: "nbMargin", format: "pct", target: 42, ragThresholds: { green: 42, amber: 38 } },
  { label: "CSM Release Rate", field: "csmReleaseRate", format: "pct", target: 10, ragThresholds: { green: 10, amber: 9 } },
  KPI_GWS_COVER,
];

const ENTITIES = [
  "Prudential Hong Kong Ltd",
  "Prudential Singapore Pte Ltd",
  "Prudential Malaysia Bhd",
  "PT Prudential Life Assurance",
  "CITIC-Prudential Life (JV)",
  "Growth Markets & Other",
] as const;

export const CONFIG: IndustryConfig & PrudentialExtras = {
  company: {
    full: "Prudential plc",
    short: "Prudential",
    hq: "Hong Kong & London",
    cfo: "Ben Bulmer",
    cfoTitle: "Chief Financial Officer"
  },
  industry: {
    id: "insurance",
    tier: "A",
    description: "Life & health insurer and asset manager across Greater China, ASEAN, India and Africa",
    revenueModel: "IFRS 17 Insurance Revenue (CSM release + risk adjustment + expected claims) + Eastspring fees",
    cogsModel: "Insurance Service Expenses — Claims & Benefits + Acquisition Cash Flow Amortisation + Attributable Costs"
  },
  currency: {
    code: "USD",
    symbol: "$",
    fxPair: "USD/HKD",
    fxRate: 7.8
  },
  fiscalYear: {
    currentYear: 2026,
    actualsLabel: "FY2025 Actuals",
    aopLabel: "FY2026 Budget",
    reforecastLabel: "Q3 2026 Forecast",
    priorYearLabel: "FY2024 Prior Year"
  },
  dimensions: {
    primary: {
      label: "Legal Entity",
      allLabel: "All Entities",
      values: [...ENTITIES]
    },
    secondary: {
      label: "Line of Business",
      allLabel: "All Lines",
      values: [
        "Health & Protection",
        "Participating Savings",
        "Non-Par & Linked Savings",
        "Eastspring Asset Management"
      ]
    },
    tertiary: {
      label: "Product",
      allLabel: "All Products",
      values: [
        "Medical & Health",
        "Critical Illness",
        "Term & Protection",
        "Takaful & Syariah",
        "Participating Endowment",
        "Multi-Currency Legacy",
        "Investment-Linked (ILP)",
        "Indexed & Universal Life",
        "Non-Par Endowment",
        "Retail Funds",
        "Institutional Mandates"
      ]
    },
    quaternary: {
      label: "Distribution Channel",
      allLabel: "All Channels",
      values: [
        "Agency",
        "Bancassurance",
        "Digital & Direct",
        "Brokers & IFA"
      ]
    },
    quinary: {
      label: "Customer Geography",
      allLabel: "All Customers",
      values: [
        "Domestic Customers",
        "Mainland China Visitors",
        "Other Cross-Border"
      ]
    },
    senary: {
      label: "Policy Vintage",
      allLabel: "All Vintages",
      values: ["Pre-2021", "2021", "2022", "2023", "2024", "2025", "2026"]
    }
  },
  pxq: {
    volumeLabel: "Policies Written",
    priceLabel: "Avg Annualised Premium",
    priceUnit: "USD/policy",
    formula: "Insurance Revenue = Policies × Avg Annualised Premium (earned over coverage)",
    streams: [
      { code: "health-protection", label: "Health & Protection", share: 0.418 },
      { code: "par-savings", label: "Participating Savings", share: 0.264 },
      { code: "nonpar-linked", label: "Non-Par & Linked Savings", share: 0.285 },
      { code: "eastspring", label: "Eastspring Asset Management", share: 0.033 }
    ]
  },
  coa: {
    is: [
      { id: "rev", label: "Total Revenue (net of reinsurance)", level: 0, isGroup: true, source: "calc", formula: "Insurance Revenue & Asset Management Income − Reinsurance Premiums Ceded", children: ["rev-gross", "rev-ded"] },
      { id: "rev-gross", label: "Insurance Revenue & Asset Management Income", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "rev-ded", label: "Reinsurance Premiums Ceded", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs", label: "Insurance Service Expenses", level: 0, isGroup: true, source: "calc", formula: "Claims & Benefits + Acquisition Cash Flow Amortisation + Attributable Costs", children: ["cogs-mat", "cogs-lab", "cogs-oh"] },
      { id: "cogs-mat", label: "Claims & Benefits Incurred", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs-lab", label: "Amortisation of Insurance Acquisition Cash Flows", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs-oh", label: "Other Attributable Expenses & Onerous Contract Losses", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "gp", label: "Insurance & Asset Management Service Result", level: 0, isGroup: true, source: "calc", formula: "Total Revenue − Insurance Service Expenses", children: ["rev", "cogs"] },
      { id: "gp-pct", label: "Service Result Margin %", level: 0, isGroup: false, source: "calc", formula: "Service Result / Net Revenue x 100", isPct: true },
      { id: "opex-excl", label: "Non-Attributable Operating Expenses", level: 0, isGroup: true, source: "calc", formula: "Distribution & Partnerships + Technology + Group Functions", children: ["opex-sm", "opex-rd", "opex-ga"] },
      { id: "opex-sm", label: "Distribution & Partnership Costs", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "opex-rd", label: "Technology, Data & AI", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "opex-ga", label: "Actuarial, Finance, Risk & Group Centre", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "ebitda", label: "Operating Result before D&A", level: 0, isGroup: true, source: "calc", formula: "Service Result − Non-Attributable OpEx", children: ["gp", "opex-excl"] },
      { id: "ebitda-pct", label: "Operating Result before D&A %", level: 0, isGroup: false, source: "calc", formula: "Operating Result before D&A / Net Revenue x 100", isPct: true },
      { id: "da", label: "Depreciation & Amortisation", level: 0, isGroup: true, source: "calc", formula: "Premises & Equipment + ROU Leases + Software", children: ["da-plants", "da-facilities", "da-tech"] },
      { id: "da-plants", label: "Depreciation — Premises & Equipment", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "da-facilities", label: "ROU Lease Depreciation", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "da-tech", label: "Software & Intangibles Amortisation", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "ebit", label: "Adjusted Operating Profit", level: 0, isGroup: true, source: "calc", formula: "Operating Result before D&A − D&A", children: ["ebitda", "da"] },
      { id: "ebit-pct", label: "Adjusted Operating Margin %", level: 0, isGroup: false, source: "calc", formula: "Adjusted Operating Profit / Net Revenue x 100", isPct: true },
      { id: "nonop", label: "Net Investment Result & Financing", level: 0, isGroup: true, source: "calc", formula: "Shareholder Investment Return − Interest on Borrowings + FX & Fluctuations", children: ["nonop-ii", "nonop-ie", "nonop-oth"] },
      { id: "nonop-ii", label: "Shareholder Investment Return", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "nonop-ie", label: "Interest on Core Structural Borrowings", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "nonop-oth", label: "FX & Short-Term Fluctuations", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "ebt", label: "Profit Before Tax", level: 0, isGroup: true, source: "calc", formula: "Adjusted Operating Profit + Net Investment Result & Financing", children: ["ebit", "nonop"] },
      { id: "tax", label: "Tax Charge", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "ni", label: "Profit After Tax", level: 0, isGroup: true, source: "calc", formula: "Profit Before Tax − Tax", children: ["ebt", "tax"] },
      { id: "ni-pct", label: "Profit After Tax Margin %", level: 0, isGroup: false, source: "calc", formula: "Profit After Tax / Net Revenue x 100", isPct: true },
    ],
    bs: [
      { id: "bs-assets", label: "Total Assets", level: 0, isGroup: true, source: "calc", formula: "Current Assets + Non-Current Assets", children: ["bs-ca", "bs-nca"] },
      { id: "bs-ca", label: "Current Assets", level: 1, isGroup: true, source: "calc", formula: "Cash + Receivables + Other Short-Term + Prepaids", children: ["bs-cash", "bs-ar", "bs-inv", "bs-prepaid"] },
      { id: "bs-cash", label: "Cash & Equivalents", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-ar", label: "Premium & Reinsurance Receivables", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv", label: "Other Short-Term Assets", level: 2, isGroup: true, source: "calc", formula: "Accrued Investment Income + Reinsurance Contract Assets + Other", children: ["bs-inv-rm", "bs-inv-wip", "bs-inv-fg"] },
      { id: "bs-inv-rm", label: "Accrued Investment Income", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv-wip", label: "Reinsurance Contract Assets", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv-fg", label: "Other Short-Term Assets", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-prepaid", label: "Prepaid Expenses & Other Current Assets", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-nca", label: "Non-Current Assets", level: 1, isGroup: true, source: "calc", formula: "Premises & Equipment + Accum. Depreciation + Goodwill & Intangibles + Investments", children: ["bs-ppe-gross", "bs-accum-dep", "bs-intangibles", "bs-other-nca"] },
      { id: "bs-ppe-gross", label: "Premises, Equipment & ROU Assets (gross)", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-accum-dep", label: "Accumulated Depreciation", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-intangibles", label: "Goodwill, Distribution Rights & Intangibles", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-other-nca", label: "Investments (policyholder & shareholder)", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-liab-eq", label: "Total Liabilities & Equity", level: 0, isGroup: true, source: "calc", formula: "Current Liabilities + Non-Current Liabilities + Equity", children: ["bs-cl", "bs-ncl", "bs-equity"] },
      { id: "bs-cl", label: "Current Liabilities", level: 1, isGroup: true, source: "calc", formula: "Payables + Accruals + ST Debt + Premiums in Advance", children: ["bs-ap", "bs-accrued", "bs-st-debt", "bs-def-rev"] },
      { id: "bs-ap", label: "Payables & Commissions Due", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-accrued", label: "Accrued Expenses", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-st-debt", label: "Short-Term Borrowings", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-def-rev", label: "Premiums Received in Advance", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-ncl", label: "Non-Current Liabilities", level: 1, isGroup: true, source: "calc", formula: "Core Structural Borrowings + Deferred Tax + Insurance Contract Liabilities", children: ["bs-lt-debt", "bs-def-tax", "bs-other-ncl"] },
      { id: "bs-lt-debt", label: "Core Structural Borrowings", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-def-tax", label: "Deferred Tax Liabilities", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-other-ncl", label: "Insurance Contract Liabilities (BEL + RA + CSM)", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-equity", label: "Shareholders' Equity", level: 1, isGroup: true, source: "calc", formula: "Share Capital + Retained Earnings + OCI", children: ["bs-share-cap", "bs-retained", "bs-oci"] },
      { id: "bs-share-cap", label: "Share Capital & Premium", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-retained", label: "Retained Earnings", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-oci", label: "Other Comprehensive Income (incl. CTA)", level: 2, isGroup: false, source: "gl", formula: "" },
    ],
    cf: [
      { id: "cfo", label: "Cash Flow from Operating Activities", level: 0, isGroup: true, source: "calc", formula: "Profit + D&A + Working Capital", children: ["cf-ni", "cf-da", "cf-dar", "cf-dinv", "cf-dap", "cf-dwc"] },
      { id: "cf-ni", label: "Profit After Tax", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-da", label: "Depreciation & Amortisation (add-back)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dar", label: "Change in Premium Receivables", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dinv", label: "Change in Reinsurance Contract Assets", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dap", label: "Change in Payables & Commissions Due", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-dwc", label: "Change in Insurance Contract Liabilities & Other", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cfi", label: "Cash Flow from Investing Activities", level: 0, isGroup: true, source: "calc", formula: "CapEx + Disposals + Acquisitions", children: ["cf-capex", "cf-disposals", "cf-acq"] },
      { id: "cf-capex", label: "Capital Expenditure", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-disposals", label: "Proceeds from Disposals (incl. IPAMC stake sale)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-acq", label: "Acquisitions & Stake Increases", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cff", label: "Cash Flow from Financing Activities", level: 0, isGroup: true, source: "calc", formula: "Borrowings + Share Buyback + Dividends", children: ["cf-debt", "cf-equity", "cf-div"] },
      { id: "cf-debt", label: "Borrowings Issued / Repaid", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-equity", label: "Share Buyback", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-div", label: "Dividends Paid", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-net", label: "Net Change in Cash", level: 0, isGroup: true, source: "calc", formula: "CFO + CFI + CFF", children: ["cfo", "cfi", "cff"] },
      { id: "cf-beg-cash", label: "Beginning Cash", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "cf-end-cash", label: "Ending Cash", level: 0, isGroup: true, source: "calc", formula: "Net Change + Beginning Cash", children: ["cf-net", "cf-beg-cash"] },
      { id: "fcf", label: "Free Cash Flow", level: 0, isGroup: true, source: "calc", formula: "CFO + CapEx", children: ["cfo", "cf-capex"] },
    ],
    statistical: [
      { id: "stat-ape-sales", label: "APE Sales (USD m)", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "stat-nbp", label: "New Business Profit (USD m)", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "stat-nb-margin", label: "New Business Margin (%)", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "stat-csm-release", label: "CSM Release Rate (%)", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "stat-gws-cover", label: "GWS Shareholder Cover Ratio (%)", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "stat-persistency", label: "13-Month Persistency (%)", level: 0, isGroup: false, source: "gl", formula: "" }
    ]
  },
  cogs: {
    categories: [
      { code: "claims-benefits", label: "Claims & Benefits Incurred", share: 0.62, driver: "Medical claims frequency × severity; maturity & surrender benefits" },
      { code: "acquisition-amort", label: "Acquisition Cash Flow Amortisation", share: 0.24, driver: "Agency & bancassurance commissions amortised over coverage" },
      { code: "attributable-other", label: "Other Attributable Expenses & Onerous Losses", share: 0.14, driver: "Policy servicing cost per policy; onerous contract losses" }
    ],
    totalPct: 0.55
  },
  opex: {
    costCenters: [
      {
        code: "4100", label: "Agency Distribution & Sales Support", glRange: "4100-4199",
        hcLines: [{ label: "Agency Distribution & Sales Support — Staff", baseCost: 210000000, headcount: 2600 }],
        nonHcLines: [
          { label: "Agency Distribution — Recruitment, MDRT & Training", baseCost: 120000000 },
          { label: "Agency Distribution — Systems & Other", baseCost: 40000000 }
        ]
      },
      {
        code: "4200", label: "Bancassurance Partnerships & Marketing", glRange: "4200-4299",
        hcLines: [{ label: "Bancassurance Partnerships — Staff", baseCost: 70000000, headcount: 800 }],
        nonHcLines: [
          { label: "Bancassurance — Partner Fees & Joint Marketing", baseCost: 110000000 },
          { label: "Bancassurance — Systems & Other", baseCost: 20000000 }
        ]
      },
      {
        code: "4300", label: "Technology, Data & AI", glRange: "4300-4399",
        hcLines: [{ label: "Technology, Data & AI — Staff", baseCost: 150000000, headcount: 1700 }],
        nonHcLines: [
          { label: "Technology — Vendors & Managed Services", baseCost: 140000000 },
          { label: "Technology — Cloud & Licences", baseCost: 60000000 }
        ]
      },
      {
        code: "4400", label: "Actuarial, Finance & Risk", glRange: "4400-4499",
        hcLines: [{ label: "Actuarial, Finance & Risk — Staff", baseCost: 140000000, headcount: 1500 }],
        nonHcLines: [
          { label: "Actuarial, Finance & Risk — Advisory & Audit", baseCost: 45000000 },
          { label: "Actuarial, Finance & Risk — Systems & Other", baseCost: 20000000 }
        ]
      },
      {
        code: "4500", label: "Group Centre & Corporate", glRange: "4500-4599",
        hcLines: [{ label: "Group Centre & Corporate — Staff", baseCost: 95000000, headcount: 600 }],
        nonHcLines: [
          { label: "Group Centre — Professional Services", baseCost: 45000000 },
          { label: "Group Centre — Premises & Other", baseCost: 20000000 }
        ]
      }
    ],
    totalPct: 0.117
  },
  capex: {
    categories: [
      { label: "Core Policy Administration Modernisation", annualAmount: 95000000, depreciationYears: 7 },
      { label: "PRUServices Digital & Agency Platforms", annualAmount: 70000000, depreciationYears: 5 },
      { label: "Cloud, Data & AI Platform", annualAmount: 55000000, depreciationYears: 5 },
      { label: "Health Ecosystem (Guided Care)", annualAmount: 30000000, depreciationYears: 5 },
      { label: "Offices & Workplace", annualAmount: 25000000, depreciationYears: 15 }
    ],
    openingGross: 1900000000,
    openingAccumDepr: 950000000
  },
  financials: {
    baseRevenue: 11000000000,
    targetRevenue: 12100000000,
    aopCogsPct: 0.55,
    aopOpexPct: 0.117,
    aopGrossMarginPct: 0.45,
    effectiveTaxRate: 0.17,
    tradeDeductionPct: 0.06,
    buRevenues: {
      "Health & Protection": 4600000000,
      "Participating Savings": 2900000000,
      "Non-Par & Linked Savings": 3140000000,
      "Eastspring Asset Management": 360000000
    },
    buCogsPct: {
      "Health & Protection": 0.52,
      "Participating Savings": 0.62,
      "Non-Par & Linked Savings": 0.58,
      "Eastspring Asset Management": 0.1
    },
    buOpexPct: {
      "Health & Protection": 0.11,
      "Participating Savings": 0.09,
      "Non-Par & Linked Savings": 0.11,
      "Eastspring Asset Management": 0.48
    },
    buDaPct: {
      "Health & Protection": 0.025,
      "Participating Savings": 0.025,
      "Non-Par & Linked Savings": 0.025,
      "Eastspring Asset Management": 0.02
    },
    buEntityShares: {
      "Health & Protection": {
        "Prudential Hong Kong Ltd": 0.3, "Prudential Singapore Pte Ltd": 0.14, "Prudential Malaysia Bhd": 0.17,
        "PT Prudential Life Assurance": 0.16, "CITIC-Prudential Life (JV)": 0.06, "Growth Markets & Other": 0.17
      },
      "Participating Savings": {
        "Prudential Hong Kong Ltd": 0.55, "Prudential Singapore Pte Ltd": 0.12, "Prudential Malaysia Bhd": 0.08,
        "PT Prudential Life Assurance": 0.02, "CITIC-Prudential Life (JV)": 0.15, "Growth Markets & Other": 0.08
      },
      "Non-Par & Linked Savings": {
        "Prudential Hong Kong Ltd": 0.3, "Prudential Singapore Pte Ltd": 0.2, "Prudential Malaysia Bhd": 0.1,
        "PT Prudential Life Assurance": 0.12, "CITIC-Prudential Life (JV)": 0.1, "Growth Markets & Other": 0.18
      },
      "Eastspring Asset Management": {
        "Prudential Hong Kong Ltd": 0.1, "Prudential Singapore Pte Ltd": 0.45, "Prudential Malaysia Bhd": 0.08,
        "PT Prudential Life Assurance": 0.07, "CITIC-Prudential Life (JV)": 0.05, "Growth Markets & Other": 0.25
      }
    },
    productShares: {
      "Medical & Health": 0.17,
      "Critical Illness": 0.12,
      "Term & Protection": 0.08,
      "Takaful & Syariah": 0.048,
      "Participating Endowment": 0.19,
      "Multi-Currency Legacy": 0.074,
      "Investment-Linked (ILP)": 0.13,
      "Indexed & Universal Life": 0.06,
      "Non-Par Endowment": 0.095,
      "Retail Funds": 0.018,
      "Institutional Mandates": 0.015
    },
    // keyed by dimension 5 (Customer Geography)
    channelSplits: {
      "Domestic Customers": 0.78,
      "Mainland China Visitors": 0.17,
      "Other Cross-Border": 0.05
    },
    // keyed by dimension 4 (Distribution Channel)
    regionShares: {
      Agency: 0.52,
      Bancassurance: 0.36,
      "Digital & Direct": 0.05,
      "Brokers & IFA": 0.07
    },
    versionMultipliers: {
      actuals: 1,
      "aop-fy26": 1.1,
      "reforecast-q3": 1.065,
      "prior-year": 0.91,
      "actuals-fy26": 1.065
    },
    buGrowthDeltas: {
      "Health & Protection": { actuals: 0, "aop-fy26": 0, "reforecast-q3": 0.01, "prior-year": 0, "actuals-fy26": 0.01 },
      "Participating Savings": { actuals: 0, "aop-fy26": 0, "reforecast-q3": -0.03, "prior-year": 0, "actuals-fy26": -0.03 },
      "Non-Par & Linked Savings": { actuals: 0, "aop-fy26": 0, "reforecast-q3": 0, "prior-year": 0, "actuals-fy26": 0 },
      "Eastspring Asset Management": { actuals: 0, "aop-fy26": 0, "reforecast-q3": -0.02, "prior-year": 0, "actuals-fy26": -0.02 }
    }
  },
  bsRatios: {
    dso: 30,
    dio: 0,
    dpo: 35,
    ppeToRevenue: 0.17,
    capexToRevenue: 0.025,
    dividendPct: 0.25,
    debtRepaymentPct: 0.01
  },
  kpis: {
    primary: PRIMARY_KPIS,
    secondary: [
      { label: "APE Sales Growth", field: "apeGrowth", format: "pct" },
      { label: "Operating Free Surplus Growth", field: "ofsGrowth", format: "pct" },
      { label: "Expense Ratio", field: "expenseRatio", format: "pct" },
      { label: "13-Month Persistency", field: "persistency", format: "pct" }
    ]
  },
  seasonality: {
    revenue: [1.08, 0.94, 1.04, 0.98, 0.98, 1.0, 0.96, 0.96, 0.98, 1.02, 1.02, 1.04],
    byBu: {
      "Health & Protection": [1.02, 0.98, 1.0, 1.0, 0.99, 1.0, 0.99, 0.99, 1.0, 1.01, 1.01, 1.01],
      "Participating Savings": [1.18, 0.88, 1.06, 0.96, 0.96, 1.0, 0.92, 0.92, 0.98, 1.04, 1.04, 1.06],
      "Non-Par & Linked Savings": [1.1, 0.92, 1.06, 0.98, 0.98, 1.02, 0.94, 0.94, 0.98, 1.02, 1.02, 1.04],
      "Eastspring Asset Management": [1.0, 0.98, 1.0, 1.0, 1.0, 1.0, 1.0, 1.01, 1.0, 1.0, 1.0, 1.01]
    }
  },
  scenarios: {
    baseRevenue: 11667000000,
    sliders: [
      { id: "ape_growth", label: "APE Sales Growth", unit: "%", min: -10, max: 20, default: 8, step: 0.5 },
      { id: "health_repricing", label: "Medical Repricing (avg premium rate)", unit: "%", min: 0, max: 15, default: 6.5, step: 0.5 },
      { id: "medical_inflation", label: "Medical Claims Inflation", unit: "%", min: 3, max: 14, default: 8.5, step: 0.25 },
      { id: "agency_mix", label: "Agency Share of New Business", unit: "%", min: 40, max: 70, default: 52, step: 1 }
    ],
    presets: [
      {
        name: "Conservative (China Drag + Medical Spike)",
        description: "APE growth 2%, medical repricing 5%, medical inflation 11.5%, agency share 56%",
        values: { ape_growth: 2, health_repricing: 5, medical_inflation: 11.5, agency_mix: 56 }
      },
      {
        name: "Base Case",
        description: "APE growth 8%, medical repricing 6.5%, medical inflation 8.5%, agency share 52%",
        values: { ape_growth: 8, health_repricing: 6.5, medical_inflation: 8.5, agency_mix: 52 }
      },
      {
        name: "Aggressive (Bancassurance Surge)",
        description: "APE growth 14%, medical repricing 7.5%, medical inflation 7.5%, agency share 47%",
        values: { ape_growth: 14, health_repricing: 7.5, medical_inflation: 7.5, agency_mix: 47 }
      }
    ]
  },
  agents: {
    commandCenter: {
      name: "Prudential Group Command Center",
      greeting: "I'm the Prudential Group Command Center. Try asking: \"Where is FY26 new business profit tracking against the double-digit guidance?\"",
      capabilities: [
        "Where is FY26 new business profit tracking against guidance?",
        "Which markets drive the gap between Forecast and Budget?"
      ]
    },
    revenue: {
      name: "New Business & Premium Agent",
      greeting: "I'm the New Business & Premium Agent. Try asking: \"APE and new business margin by market and channel?\"",
      capabilities: [
        "APE and new business margin by market and channel?",
        "How much of Hong Kong growth comes from Mainland China visitors?"
      ]
    },
    cost: {
      name: "Claims & Medical Cost Agent",
      greeting: "I'm the Claims & Medical Cost Agent. Try asking: \"Medical claims inflation vs repricing by market?\"",
      capabilities: [
        "Medical claims inflation vs repricing by market?",
        "Which portfolios are close to onerous under IFRS 17?"
      ]
    },
    workforce: {
      name: "Agency Productivity Agent",
      greeting: "I'm the Agency Productivity Agent. Try asking: \"New business profit per active agent by market?\"",
      capabilities: [
        "New business profit per active agent by market?",
        "MDRT agent contribution to agency new business profit?"
      ]
    },
    scenario: {
      name: "Market & Capital Scenario Agent",
      greeting: "I'm the Market & Capital Scenario Agent. Try asking: \"If Mainland China NBP falls 15%, what happens to group guidance and GWS cover?\"",
      capabilities: [
        "If Mainland China NBP falls 15%, impact on group guidance?",
        "A 100bp fall in rates — CSM and GWS cover impact?"
      ]
    }
  },
  versions: [
    { id: 1, label: "Actuals", type: "ACTUALS", locked: true, switchoverPeriod: null, status: "system", editable: false },
    { id: 2, label: "Budget", type: "TARGET", locked: true, switchoverPeriod: null, status: "locked", editable: false },
    { id: 3, label: "Q3 Forecast", type: "FORECAST", locked: false, switchoverPeriod: "2026-10", status: "active", editable: true }
  ],
  headcount: {
    baseHc: 15000,
    avgCostPerFte: 52000,
    roles: [
      { label: "Actuarial & Underwriting", count: 1400, costPerFte: 95000 },
      { label: "Claims & Policy Servicing", count: 4200, costPerFte: 38000 },
      { label: "Distribution & Agency Support", count: 3600, costPerFte: 45000 },
      { label: "Technology, Data & AI", count: 2800, costPerFte: 72000 },
      { label: "Finance, Risk & Corporate", count: 3000, costPerFte: 58000 }
    ]
  },
  intercompany: {
    flows: [
      { fromEntity: "Prudential Hong Kong Ltd", toEntity: "Prudential Singapore Pte Ltd", amount: 180000000, description: "Asset Management Fee — Eastspring mandates for the Hong Kong participating fund" },
      { fromEntity: "PT Prudential Life Assurance", toEntity: "Prudential Singapore Pte Ltd", amount: 45000000, description: "Regional Shared Services — technology and operations recharge" },
      { fromEntity: "Prudential Malaysia Bhd", toEntity: "Prudential Singapore Pte Ltd", amount: 38000000, description: "Asset Management Fee — Eastspring Malaysia mandates" }
    ]
  },
  pxqData: {
    "Health & Protection": { monthlyVolume: 207207, unitPrice: 1850, seasonality: [1.02, 0.98, 1.0, 1.0, 0.99, 1.0, 0.99, 0.99, 1.0, 1.01, 1.01, 1.01] },
    "Participating Savings": { monthlyVolume: 25174, unitPrice: 9600, seasonality: [1.18, 0.88, 1.06, 0.96, 0.96, 1.0, 0.92, 0.92, 0.98, 1.04, 1.04, 1.06] },
    "Non-Par & Linked Savings": { monthlyVolume: 40885, unitPrice: 6400, seasonality: [1.1, 0.92, 1.06, 0.98, 0.98, 1.02, 0.94, 0.94, 0.98, 1.02, 1.02, 1.04] },
    "Eastspring Asset Management": { monthlyVolume: 250, unitPrice: 120000, seasonality: [1.0, 0.98, 1.0, 1.0, 1.0, 1.0, 1.0, 1.01, 1.0, 1.0, 1.0, 1.01] }
  },
  currencyConfig: {
    functionalCurrency: "USD",
    reportingCurrencies: ["USD", "HKD", "SGD", "MYR", "IDR", "CNY"],
    defaultReportingCurrency: "USD",
    pivotCurrency: "USD",
    entityCurrencyMap: {
      "Prudential Hong Kong Ltd": "HKD",
      "Prudential Singapore Pte Ltd": "SGD",
      "Prudential Malaysia Bhd": "MYR",
      "PT Prudential Life Assurance": "IDR",
      "CITIC-Prudential Life (JV)": "CNY",
      "Growth Markets & Other": "USD"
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
      { role1: "PLANNER", role2: "APPROVER", rule: "CANNOT_COEXIST" },
      { role1: "ADMIN", role2: "AUDITOR", rule: "CANNOT_COEXIST" }
    ],
    autoLockOnApproval: true,
    autoLockOnPeriodClose: true
  },
  entityMetadata: {
    "Prudential Hong Kong Ltd": { currency: "HKD", region: "Greater China", legalSuffix: "Ltd" },
    "Prudential Singapore Pte Ltd": { currency: "SGD", region: "ASEAN", legalSuffix: "Pte Ltd" },
    "Prudential Malaysia Bhd": { currency: "MYR", region: "ASEAN", legalSuffix: "Bhd" },
    "PT Prudential Life Assurance": { currency: "IDR", region: "ASEAN", legalSuffix: "PT" },
    "CITIC-Prudential Life (JV)": { currency: "CNY", region: "Greater China", legalSuffix: "JV" },
    "Growth Markets & Other": { currency: "USD", region: "India, Africa & Other", legalSuffix: "Various" }
  },
  buEntity: {
    "Health & Protection": "Prudential Hong Kong Ltd",
    "Participating Savings": "Prudential Hong Kong Ltd",
    "Non-Par & Linked Savings": "Prudential Hong Kong Ltd",
    "Eastspring Asset Management": "Prudential Singapore Pte Ltd"
  },
  buProducts: {
    "Health & Protection": ["Medical & Health", "Critical Illness", "Term & Protection", "Takaful & Syariah"],
    "Participating Savings": ["Participating Endowment", "Multi-Currency Legacy"],
    "Non-Par & Linked Savings": ["Investment-Linked (ILP)", "Indexed & Universal Life", "Non-Par Endowment"],
    "Eastspring Asset Management": ["Retail Funds", "Institutional Mandates"]
  },
  productCategory: {
    "Medical & Health": "Agency",
    "Critical Illness": "Agency",
    "Term & Protection": "Bancassurance",
    "Takaful & Syariah": "Bancassurance",
    "Participating Endowment": "Bancassurance",
    "Multi-Currency Legacy": "Agency",
    "Investment-Linked (ILP)": "Agency",
    "Indexed & Universal Life": "Brokers & IFA",
    "Non-Par Endowment": "Bancassurance",
    "Retail Funds": "Digital & Direct",
    "Institutional Mandates": "Brokers & IFA"
  },
  drillDown: {
    entityClients: {
      "Prudential Hong Kong Ltd": ["Standard Chartered Bancassurance — HK", "Agency — Kowloon Premier District", "Mainland China Visitor Premier Clients"],
      "Prudential Singapore Pte Ltd": ["Prudential Financial Advisers", "CIMB Bancassurance — SG", "Corporate Group Health — SG"],
      "Prudential Malaysia Bhd": ["Agency — Klang Valley", "Standard Chartered Bancassurance — MY", "Prudential BSN Takaful"],
      "PT Prudential Life Assurance": ["BSI Syariah Bancassurance", "Agency — Jakarta", "Standard Chartered Bancassurance — ID"],
      "CITIC-Prudential Life (JV)": ["CITIC Bank Bancassurance", "Agency — Guangdong", "Agency — Beijing"],
      "Growth Markets & Other": ["Agency — Vietnam", "TMBThanachart Bancassurance — Thailand", "ICICI Prudential Life (India JV)"]
    },
    invoicePrefix: "PRU-POL",
    documentTypes: ["Policy Contract", "Claims Payment Advice", "Reinsurance Bordereaux", "Commission Statement"]
  },
  narrative: {
    demoScript: {
      commandCenter: "Prudential group command center: new business profit, new business margin, CSM release and GWS cover in one view. Nine-month NBP is $2.09bn, up 6%, but the Q3 Forecast sits below the double-digit Budget because Mainland China bancassurance volumes fell after the expense rule change.",
      revenue: "Revenue planning follows IFRS 17: insurance revenue is earned as the CSM and risk adjustment release, plus expected claims and Eastspring fees. Planners build policies written × average annualised premium by market and channel, with the AI baseline flagging Hong Kong Mainland China visitor demand as the biggest growth driver.",
      cogs: "Insurance service expenses are claims and benefits, amortised acquisition cash flows and attributable costs. Medical claims inflation of 8–10% across Asia is the main pressure on the Health & Protection result, so repricing is planned alongside it.",
      opex: "Non-attributable expenses are planned by cost centre × account × entity: agency distribution, bancassurance partnerships, technology, actuarial and finance, and the Group centre. Central costs are held broadly flat while the agency transformation invests in MDRT productivity.",
      headcount: "15,000 employees across actuarial, claims and servicing, distribution support, technology and group functions. Agents are not employees; agency productivity (NBP per active agent, up 15% in 2025) is tracked as a driver, not as headcount.",
      capex: "CapEx of about 2.5% of revenue, led by core policy administration modernisation, PRUServices digital and agency platforms, and the cloud, data and AI platform.",
      financialStatements: "Life-insurer balance sheet: investments dominate assets and insurance contract liabilities (best estimate, risk adjustment and CSM) dominate liabilities. The $25bn CSM is the store of future profit that drives adjusted operating profit.",
      scenarios: "Four levers: APE sales growth, medical repricing, medical claims inflation and agency share of new business. The conservative case models a deeper Mainland China drag with a medical inflation spike; the aggressive case models a bancassurance surge outside China.",
      consolidation: "Group consolidation across Hong Kong, Singapore, Malaysia, Indonesia, the CITIC-Prudential JV and growth markets, with Eastspring asset management fees and regional shared service recharges eliminated as intercompany flows."
    },
    cfoAdvisorSignals: [
      "Nine-month new business profit $2.09bn, up 6% — Q3 only +1% as Mainland China bancassurance volumes fell",
      "Mainland China NBP now expected 10–15% below 2025, so FY26 double-digit NBP guidance is 'more stretching'",
      "Bancassurance outside Mainland China grew more than 20% in Q3; Hong Kong NBP up double digits on margin",
      "CSM of $25.0bn at FY25 (+14%) with a ~10% annual release rate underpins adjusted operating profit growth",
      "GWS cover ratio 262% at FY25 — capacity for the $1.5bn 2026 buyback and continued new business strain"
    ],
    competitivePositioning: [
      "vs Excel: one governed model for 20+ markets — IFRS 17 CSM roll-forward and NBP forecast refresh in minutes, not a month-end spreadsheet chain",
      "vs Anaplan: planning runs on the same Snowflake data as actuarial and finance — no export of policy-level cash flows into a separate cube",
      "vs SAP BPC: native CSM, new business margin and GWS cover planning with Cortex AI forecasts, not custom BPC logic",
      "vs Oracle EPM: market-by-market drill-down from group NBP to channel, product and Mainland China visitor mix in one place"
    ]
  },
  sites: [
    "Hong Kong (Group HQ)",
    "London (Group HQ)",
    "Singapore (Eastspring HQ)",
    "Kuala Lumpur",
    "Jakarta"
  ],
  commodities: [
    { label: "US 10Y Treasury Yield", unit: "%" },
    { label: "Asia Medical Inflation Index", unit: "index" }
  ],
  regulations: {
    primary: "IFRS 17 / Group-wide Supervision (GWS) — Hong Kong Insurance Authority",
    safety: "HKIA / MAS / BNM / OJK / NFRA"
  },
  specialistRole: "Group Chief Actuary",
  // ─── calibration hooks ───
  sourceSystem: "Group Finance GL (multi-market ledgers)",
  // Budget → Q3 Forecast revenue bridge (USD M; field name is the template's)
  revenueBridgeDrivers: [
    { name: "CITIC-Prudential bancassurance", eurM: -260 },
    { name: "Hong Kong par savings timing", eurM: -150 },
    { name: "Eastspring FUM & IPAMC stake", eurM: -60 },
    { name: "FX (IDR, MYR)", eurM: -73 },
    { name: "H&P repricing & agency", eurM: 110 },
  ],
  cockpit: { revenueLabel: "Revenue", marginLabel: "Adj. Operating Profit" },
  tradeDeductionPctByBu: { "Eastspring Asset Management": 0 },
  nonopRatios: { interestIncome: 0.018, interestExpense: 0.016, other: -0.004 },
  cfRatios: { dwcPct: 0.02, acqPct: 0.008 }
};
