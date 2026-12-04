// ═══════════════════════════════════════════════════════════════
// AIRLINES INDUSTRY CONFIG — End-to-end validation test
// Generated from: industry-templates/tier-a-full/airlines/
// ═══════════════════════════════════════════════════════════════

import type { IndustryConfig } from "./industry-config";

export const CONFIG: IndustryConfig = {
  company: {
    full: "British Airways plc (IAG Group)",
    short: "BA",
    hq: "London, United Kingdom",
    cfo: "Vanessa Hudson",
    cfoTitle: "Chief Financial Officer",
  },
  industry: {
    id: "airlines",
    tier: "A",
    description: "Global network airline",
    revenueModel: "ASK x Load Factor x Yield + Cargo + Ancillary",
    cogsModel: "Fuel + Airport + Crew + MRO + Fleet Depreciation + Leases",
  },
  currency: {
    code: "GBP",
    symbol: "£",
    fxPair: "GBP/USD",
    fxRate: 1.27,
  },
  fiscalYear: {
    currentYear: 2026,
    actualsLabel: "FY2025 Actuals",
    aopLabel: "FY2026 AOP",
    reforecastLabel: "Q3 2026 Reforecast",
    priorYearLabel: "FY2024 Prior Year",
  },

  dimensions: {
    primary: {
      label: "Legal Entity",
      allLabel: "All Entities",
      values: ["BA Europe Ltd", "BA Americas Inc.", "BA APAC Pte", "BA MidEast LLC"],
    },
    secondary: {
      label: "Route Network",
      allLabel: "All Routes",
      values: ["Domestic", "European Short-Haul", "Transatlantic", "Asia-Pacific", "Middle East"],
    },
    tertiary: {
      label: "Fleet Type",
      allLabel: "All Fleet",
      values: ["Narrow-Body", "Wide-Body", "Regional", "Freighter"],
    },
    quaternary: {
      label: "Cabin Class",
      allLabel: "All Cabins",
      values: ["Economy", "Premium Economy", "Business", "First"],
    },
    quinary: {
      label: "Hub",
      allLabel: "All Hubs",
      values: ["LHR", "FRA", "CDG", "AMS", "JFK", "SIN", "DXB"],
    },
    senary: {
      label: "Season",
      allLabel: "All Seasons",
      values: ["Summer IATA", "Winter IATA", "Peak Holiday", "Shoulder"],
    },
  },

  pxq: {
    volumeLabel: "ASK (millions)",
    priceLabel: "RASK (GBP/ASK)",
    priceUnit: "pence/ASK",
    formula: "ASK x Load Factor x Yield",
    streams: [
      { code: "pax-business", label: "Business & First Class", share: 0.30 },
      { code: "pax-economy", label: "Economy & Premium Economy", share: 0.40 },
      { code: "ancillary", label: "Ancillary Revenue", share: 0.14 },
      { code: "cargo", label: "Cargo & Mail", share: 0.08 },
      { code: "loyalty", label: "Loyalty Programme", share: 0.08 },
    ],
  },

  coa: {
    is: [
      { id: "rev", label: "Total Revenue", level: 0, isGroup: true, source: "calc", formula: "Gross Revenue − Commissions, Refunds & Loyalty Deferral", children: ["rev-gross", "rev-ded"] },
      { id: "rev-gross", label: "Passenger, Cargo & Ancillary Revenue (gross)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "rev-ded", label: "Agency Commissions, Refunds & Loyalty Deferral", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs", label: "Direct Operating Costs", level: 0, isGroup: true, source: "calc", formula: "Fuel + Crew + Airport, Navigation, MRO & Catering", children: ["cogs-mat", "cogs-lab", "cogs-oh"] },
      { id: "cogs-mat", label: "Fuel & Fuel Hedging", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs-lab", label: "Flight & Cabin Crew", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cogs-oh", label: "Airport, Navigation, MRO & Catering", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "gp", label: "Gross Profit", level: 0, isGroup: true, source: "calc", formula: "Net Revenue − Cost of Revenue", children: ["rev", "cogs"] },
      { id: "gp-pct", label: "Gross Margin %", level: 0, isGroup: false, source: "calc", formula: "GP / Net Revenue x 100", isPct: true },
      { id: "opex-excl", label: "Operating Expenses", level: 0, isGroup: true, source: "calc", formula: "Sales & Distribution + IT & Digital + Stations & G&A", children: ["opex-sm", "opex-rd", "opex-ga"] },
      { id: "opex-sm", label: "Sales, Distribution & Marketing", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "opex-rd", label: "IT & Digital", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "opex-ga", label: "Stations, G&A & Insurance", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "ebitda", label: "EBITDA", level: 0, isGroup: true, source: "calc", formula: "GP − OpEx", children: ["gp", "opex-excl"] },
      { id: "ebitda-pct", label: "EBITDA Margin %", level: 0, isGroup: false, source: "calc", formula: "EBITDA / Net Revenue x 100", isPct: true },
      { id: "da", label: "Depreciation & Amortization", level: 0, isGroup: true, source: "calc", formula: "Fleet + ROU Leases + Software & Ground Equipment", children: ["da-plants", "da-facilities", "da-tech"] },
      { id: "da-plants", label: "Aircraft & Engine Depreciation", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "da-facilities", label: "ROU Lease Depreciation", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "da-tech", label: "Software, Slots & Ground Equipment D&A", level: 1, isGroup: false, source: "gl", formula: "" },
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
      { id: "bs-inv", label: "Spares & Consumables", level: 2, isGroup: true, source: "calc", formula: "Rotable Spares + MRO WIP + Catering Stock", children: ["bs-inv-rm", "bs-inv-wip", "bs-inv-fg"] },
      { id: "bs-inv-rm", label: "Aircraft Spares & Consumables", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv-wip", label: "MRO Work in Progress", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-inv-fg", label: "Catering & Retail Stock", level: 3, isGroup: false, source: "gl", formula: "" },
      { id: "bs-prepaid", label: "Prepaid Expenses & Other Current Assets", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-nca", label: "Non-Current Assets", level: 1, isGroup: true, source: "calc", formula: "PP&E + Accum. Depreciation + Intangibles & Goodwill + Other", children: ["bs-ppe-gross", "bs-accum-dep", "bs-intangibles", "bs-other-nca"] },
      { id: "bs-ppe-gross", label: "Fleet & Ground Equipment (gross, incl. ROU)", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-accum-dep", label: "Accumulated Depreciation", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-intangibles", label: "Landing Slots, Goodwill & Software", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-other-nca", label: "Other Non-Current Assets", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-liab-eq", label: "Total Liabilities & Equity", level: 0, isGroup: true, source: "calc", formula: "Current Liabilities + Non-Current Liabilities + Equity", children: ["bs-cl", "bs-ncl", "bs-equity"] },
      { id: "bs-cl", label: "Current Liabilities", level: 1, isGroup: true, source: "calc", formula: "Payables + Accruals + ST Debt + Forward Sales", children: ["bs-ap", "bs-accrued", "bs-st-debt", "bs-def-rev"] },
      { id: "bs-ap", label: "Trade Payables", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-accrued", label: "Accrued Expenses", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-st-debt", label: "Short-Term Debt", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-def-rev", label: "Ticket Sales in Advance & Loyalty Liability", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-ncl", label: "Non-Current Liabilities", level: 1, isGroup: true, source: "calc", formula: "LT Debt + Deferred Tax + Other", children: ["bs-lt-debt", "bs-def-tax", "bs-other-ncl"] },
      { id: "bs-lt-debt", label: "Long-Term Debt", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-def-tax", label: "Deferred Tax Liabilities", level: 2, isGroup: false, source: "gl", formula: "" },
      { id: "bs-other-ncl", label: "Lease Liabilities, MRO Reserves & Pensions", level: 2, isGroup: false, source: "gl", formula: "" },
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
      { id: "cf-dwc", label: "Change in Forward Sales & Other", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cfi", label: "Cash Flow from Investing Activities", level: 0, isGroup: true, source: "calc", formula: "CapEx + Disposals + Acquisitions / Licensing", children: ["cf-capex", "cf-disposals", "cf-acq"] },
      { id: "cf-capex", label: "Fleet & Ground CapEx (aircraft deliveries)", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-disposals", label: "Proceeds from Disposals", level: 1, isGroup: false, source: "gl", formula: "" },
      { id: "cf-acq", label: "Acquisitions & Slot Purchases", level: 1, isGroup: false, source: "gl", formula: "" },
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
      { id: "stat-ask", label: "ASK (Available Seat Kilometres)", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "stat-rpk", label: "RPK (Revenue Passenger Kilometres)", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "stat-lf", label: "Load Factor %", level: 0, isGroup: false, source: "calc", formula: "RPK / ASK", isPct: true },
      { id: "stat-pax", label: "Passengers (000s)", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "stat-departures", label: "Departures", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "stat-bh", label: "Block Hours", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "stat-fleet", label: "Fleet Size", level: 0, isGroup: false, source: "gl", formula: "" },
      { id: "stat-fuel", label: "Fuel Consumption (litres)", level: 0, isGroup: false, source: "gl", formula: "" },
    ],
  },

  cogs: {
    categories: [
      { code: "cogs-fuel", label: "Fuel Costs", share: 0.35, driver: "Block Hours x Fuel Burn Rate x Fuel Price" },
      { code: "cogs-airport", label: "Airport & Navigation Charges", share: 0.15, driver: "Departures x Avg Charge" },
      { code: "cogs-crew", label: "Flight Crew Costs", share: 0.18, driver: "FTE + Block Hour variable" },
      { code: "cogs-mro", label: "Maintenance, Repair & Overhaul", share: 0.14, driver: "Flight Hours x Rate + Engine Cycles" },
      { code: "cogs-fleet", label: "Fleet Costs (D&A + Leases)", share: 0.12, driver: "Aircraft NBV / Useful Life + IFRS 16" },
      { code: "cogs-catering", label: "Catering & Inflight Services", share: 0.06, driver: "PAX x Cost/Pax" },
    ],
    totalPct: 0.72,
  },

  opex: {
    costCenters: [
      { code: "4100", label: "Distribution & GDS", glRange: "4100-4199",
        hcLines: [{ label: "Distribution Staff", baseCost: 120_000_000, headcount: 800 }],
        nonHcLines: [{ label: "GDS & Travel Agent Commissions", baseCost: 380_000_000 }, { label: "Direct Channel Costs", baseCost: 95_000_000 }] },
      { code: "4200", label: "Sales & Marketing", glRange: "4200-4299",
        hcLines: [{ label: "Sales & Revenue Management", baseCost: 185_000_000, headcount: 1200 }],
        nonHcLines: [{ label: "Advertising & Brand", baseCost: 210_000_000 }, { label: "Loyalty Programme Costs", baseCost: 150_000_000 }] },
      { code: "4300", label: "Station & Ground Operations", glRange: "4300-4349",
        hcLines: [{ label: "Ground Handling Staff", baseCost: 420_000_000, headcount: 5500 }],
        nonHcLines: [{ label: "Airport Service Contracts", baseCost: 280_000_000 }] },
      { code: "4350", label: "In-Flight Services", glRange: "4350-4399",
        hcLines: [],
        nonHcLines: [{ label: "Catering & Provisioning", baseCost: 180_000_000 }, { label: "Entertainment Systems", baseCost: 45_000_000 }] },
      { code: "4400", label: "IT & Digital", glRange: "4400-4499",
        hcLines: [{ label: "IT & Data Staff", baseCost: 95_000_000, headcount: 650 }],
        nonHcLines: [{ label: "Infrastructure & Licences", baseCost: 120_000_000 }, { label: "Digital & E-Commerce", baseCost: 65_000_000 }] },
      { code: "4500", label: "Insurance & Regulatory", glRange: "4500-4599",
        hcLines: [],
        nonHcLines: [{ label: "Hull & Liability Insurance", baseCost: 85_000_000 }, { label: "Regulatory & Compliance", baseCost: 40_000_000 }] },
      { code: "4600", label: "General & Administrative", glRange: "4600-4699",
        hcLines: [{ label: "Finance, Legal, HR", baseCost: 210_000_000, headcount: 1800 }],
        nonHcLines: [{ label: "Advisory & Professional Fees", baseCost: 55_000_000 }, { label: "Office & Facilities", baseCost: 75_000_000 }] },
    ],
    totalPct: 0.18,
  },

  capex: {
    categories: [
      { label: "Fleet Deliveries (new aircraft)", annualAmount: 1_200_000_000, depreciationYears: 25 },
      { label: "Cabin Refurbishment", annualAmount: 180_000_000, depreciationYears: 8 },
      { label: "IT & Digital Infrastructure", annualAmount: 60_000_000, depreciationYears: 5 },
    ],
    openingGross: 18_000_000_000,
    openingAccumDepr: 8_500_000_000,
  },

  financials: {
    baseRevenue: 14_600_000_000,
    targetRevenue: 15_330_000_000,
    aopCogsPct: 0.72,
    aopOpexPct: 0.18,
    aopGrossMarginPct: 0.28,
    effectiveTaxRate: 0.22,
    tradeDeductionPct: 0.01,
    buRevenues: {
      "Domestic": 2_156_000_000,
      "European Short-Haul": 3_638_000_000,
      "Transatlantic": 5_135_000_000,
      "Asia-Pacific": 2_210_000_000,
      "Middle East": 1_461_000_000,
    },
    buCogsPct: { "Domestic": 0.74, "European Short-Haul": 0.73, "Transatlantic": 0.70, "Asia-Pacific": 0.72, "Middle East": 0.71 },
    buOpexPct: { "Domestic": 0.19, "European Short-Haul": 0.18, "Transatlantic": 0.17, "Asia-Pacific": 0.18, "Middle East": 0.19 },
    buDaPct: { "Domestic": 0.02, "European Short-Haul": 0.02, "Transatlantic": 0.03, "Asia-Pacific": 0.03, "Middle East": 0.02 },
    buEntityShares: {
      "Domestic": { "BA Europe Ltd": 0.85, "BA Americas Inc.": 0.10, "BA APAC Pte": 0.03, "BA MidEast LLC": 0.02 },
      "European Short-Haul": { "BA Europe Ltd": 0.90, "BA Americas Inc.": 0.05, "BA APAC Pte": 0.03, "BA MidEast LLC": 0.02 },
      "Transatlantic": { "BA Europe Ltd": 0.45, "BA Americas Inc.": 0.45, "BA APAC Pte": 0.05, "BA MidEast LLC": 0.05 },
      "Asia-Pacific": { "BA Europe Ltd": 0.20, "BA Americas Inc.": 0.10, "BA APAC Pte": 0.60, "BA MidEast LLC": 0.10 },
      "Middle East": { "BA Europe Ltd": 0.15, "BA Americas Inc.": 0.05, "BA APAC Pte": 0.10, "BA MidEast LLC": 0.70 },
    },
    productShares: { "Narrow-Body": 0.35, "Wide-Body": 0.45, "Regional": 0.10, "Freighter": 0.10 },
    channelSplits: { "LHR": 0.35, "FRA": 0.15, "CDG": 0.12, "AMS": 0.10, "JFK": 0.15, "SIN": 0.08, "DXB": 0.05 },
    regionShares: { "Economy": 0.40, "Premium Economy": 0.15, "Business": 0.30, "First": 0.15 },
    versionMultipliers: { "actuals": 1.000, "aop-fy26": 1.050, "reforecast-q3": 1.035, "prior-year": 0.965, "actuals-fy26": 1.060 },
    buGrowthDeltas: {
      "Domestic": { "actuals": 0, "aop-fy26": 0.003, "reforecast-q3": -0.005, "prior-year": 0, "actuals-fy26": 0.005 },
      "European Short-Haul": { "actuals": 0, "aop-fy26": 0.008, "reforecast-q3": 0.005, "prior-year": 0, "actuals-fy26": 0.010 },
      "Transatlantic": { "actuals": 0, "aop-fy26": 0.015, "reforecast-q3": 0.010, "prior-year": 0, "actuals-fy26": 0.018 },
      "Asia-Pacific": { "actuals": 0, "aop-fy26": 0.020, "reforecast-q3": 0.012, "prior-year": 0, "actuals-fy26": 0.022 },
      "Middle East": { "actuals": 0, "aop-fy26": 0.012, "reforecast-q3": 0.008, "prior-year": 0, "actuals-fy26": 0.015 },
    },
  },

  bsRatios: { dso: 18, dio: 15, dpo: 30, ppeToRevenue: 1.50, capexToRevenue: 0.12, dividendPct: 0.02, debtRepaymentPct: 0.03 },

  kpis: {
    primary: [
      { label: "RASK", field: "rask", format: "ratio", target: 7.5, ragThresholds: { green: 7.0, amber: 6.0 } },
      { label: "CASK", field: "cask", format: "ratio", target: 6.8, ragThresholds: { green: 7.0, amber: 8.0 } },
      { label: "Load Factor", field: "loadFactor", format: "pct", target: 84, ragThresholds: { green: 82, amber: 78 } },
      { label: "EBITDAR Margin", field: "ebitdarMargin", format: "pct", target: 22, ragThresholds: { green: 20, amber: 15 } },
    ],
    secondary: [
      { label: "Yield", field: "yield", format: "ratio" },
      { label: "Ancillary/Pax", field: "ancillaryPerPax", format: "currency" },
      { label: "CASK-ex-Fuel", field: "caskExFuel", format: "ratio" },
      { label: "Fuel Cost/ASK", field: "fuelCostPerAsk", format: "ratio" },
    ],
  },

  seasonality: {
    revenue: [0.60, 0.60, 0.84, 0.96, 1.08, 1.20, 1.44, 1.44, 1.08, 0.96, 0.72, 1.08],
    byBu: {
      "Domestic": [0.70, 0.70, 0.85, 0.95, 1.05, 1.15, 1.30, 1.30, 1.05, 0.95, 0.80, 1.05],
      "European Short-Haul": [0.55, 0.55, 0.80, 0.95, 1.10, 1.25, 1.50, 1.50, 1.10, 0.90, 0.65, 1.00],
      "Transatlantic": [0.65, 0.60, 0.80, 0.90, 1.05, 1.25, 1.50, 1.50, 1.10, 0.95, 0.70, 1.00],
      "Asia-Pacific": [0.80, 0.85, 0.90, 0.95, 1.00, 1.05, 1.15, 1.10, 1.00, 1.00, 1.05, 1.15],
      "Middle East": [0.90, 0.85, 0.95, 0.95, 0.90, 0.85, 0.95, 0.95, 1.00, 1.10, 1.25, 1.35],
    },
    byEntity: {
      "BA Europe Ltd": [0.60, 0.60, 0.82, 0.95, 1.08, 1.22, 1.45, 1.45, 1.08, 0.95, 0.72, 1.05],
      "BA Americas Inc.": [0.70, 0.65, 0.85, 0.92, 1.05, 1.20, 1.42, 1.42, 1.08, 0.95, 0.75, 1.00],
      "BA APAC Pte": [0.85, 0.90, 0.92, 0.95, 1.00, 1.02, 1.10, 1.08, 1.00, 1.00, 1.05, 1.12],
      "BA MidEast LLC": [0.92, 0.88, 0.95, 0.95, 0.88, 0.82, 0.90, 0.92, 1.00, 1.12, 1.28, 1.38],
    },
  },

  scenarios: {
    baseRevenue: 14_600_000_000,
    sliders: [
      { id: "fuel_price", label: "Jet Fuel Price (USD/bbl)", unit: "USD/bbl", min: 50, max: 130, default: 80, step: 1 },
      { id: "load_factor", label: "Load Factor", unit: "%", min: 70, max: 95, default: 84, step: 0.5 },
      { id: "ask_growth", label: "ASK Growth", unit: "%", min: -5, max: 12, default: 5, step: 0.5 },
      { id: "ancillary_per_pax", label: "Ancillary Revenue per Pax", unit: "GBP", min: 10, max: 40, default: 22, step: 1 },
    ],
    presets: [
      { name: "Conservative", description: "High fuel, low demand", values: { fuel_price: 95, load_factor: 78, ask_growth: 2, ancillary_per_pax: 18 } },
      { name: "Base Case", description: "Current consensus", values: { fuel_price: 80, load_factor: 84, ask_growth: 5, ancillary_per_pax: 22 } },
      { name: "Aggressive", description: "Low fuel, strong demand", values: { fuel_price: 65, load_factor: 88, ask_growth: 8, ancillary_per_pax: 28 } },
    ],
  },

  agents: {
    commandCenter: { name: "BA Group Command Center", greeting: "I'm the British Airways Group Command Center agent. Ask me about RASK trends, network performance, EBITDAR margin, or fleet utilisation across all routes.", capabilities: ["Consolidated RASK/CASK vs AOP", "Network performance by route", "EBITDAR margin analysis", "Fleet utilisation trends"] },
    revenue: { name: "BA Revenue Management Advisor", greeting: "I'm the Revenue Management advisor. I can analyse yield by cabin class, load factor trends, ancillary attach rates, and route-level RASK performance.", capabilities: ["Yield by cabin class", "Load factor trends by route", "Ancillary attach rate analysis", "Route-level RASK performance"] },
    cost: { name: "BA Fuel & Cost Advisor", greeting: "I'm the Fuel & Cost advisor. I can analyse fuel cost per ASK, hedge coverage, airport charge benchmarks, and MRO cost trends.", capabilities: ["Fuel cost per ASK analysis", "Hedge coverage and P&L impact", "Airport charge benchmarking", "MRO cost trends by fleet type"] },
    workforce: { name: "BA Crew & Workforce Advisor", greeting: "I'm the Crew & Workforce advisor. I can analyse crew cost per block hour, pilot/cabin crew ratios, training costs, and station staffing levels.", capabilities: ["Crew cost per block hour", "Pilot/cabin crew ratio analysis", "Training cost trends", "Station staffing vs departures"] },
    scenario: { name: "BA Scenario Planner", greeting: "I'm the Scenario Planner. I can model fuel price shocks, capacity changes, load factor sensitivity, and ancillary revenue optimisation.", capabilities: ["Fuel price shock modelling", "Capacity (ASK) scenario analysis", "Load factor sensitivity", "Ancillary revenue optimisation"] },
  },

  versions: [
    { id: 1, label: "Actuals", type: "ACTUALS", locked: true, switchoverPeriod: null, status: "system", editable: false },
    { id: 2, label: "Budget", type: "TARGET", locked: true, switchoverPeriod: null, status: "locked", editable: false },
    { id: 3, label: "Q3 Forecast", type: "FORECAST", locked: false, switchoverPeriod: "2026-10", status: "active", editable: true }
  ],

  headcount: {
    baseHc: 35000,
    avgCostPerFte: 65000,
    roles: [
      { label: "Pilots & First Officers", count: 4200, costPerFte: 145000 },
      { label: "Cabin Crew", count: 12000, costPerFte: 42000 },
      { label: "Ground Handling & Station", count: 5500, costPerFte: 38000 },
      { label: "Engineering & MRO", count: 3800, costPerFte: 72000 },
      { label: "Sales & Revenue Management", count: 2000, costPerFte: 78000 },
      { label: "IT & Digital", count: 650, costPerFte: 92000 },
      { label: "Finance, Legal, HR", count: 1800, costPerFte: 75000 },
      { label: "Management & Other", count: 5050, costPerFte: 68000 },
    ],
  },

  intercompany: {
    flows: [
      { fromEntity: "BA Europe Ltd", toEntity: "BA Americas Inc.", amount: 450_000_000, description: "Codeshare revenue settlement" },
      { fromEntity: "BA Europe Ltd", toEntity: "BA APAC Pte", amount: 220_000_000, description: "Joint venture revenue allocation" },
      { fromEntity: "BA APAC Pte", toEntity: "BA MidEast LLC", amount: 85_000_000, description: "Interline prorate settlement" },
    ],
  },

  pxqData: {
    "Domestic": { monthlyVolume: 4_192_000, unitPrice: 43, seasonality: [0.709, 0.709, 0.861, 0.962, 1.063, 1.165, 1.316, 1.316, 1.063, 0.962, 0.810, 1.063] },
    "European Short-Haul": { monthlyVolume: 6_737_000, unitPrice: 45, seasonality: [0.557, 0.557, 0.810, 0.962, 1.114, 1.266, 1.519, 1.519, 1.114, 0.911, 0.658, 1.013] },
    "Transatlantic": { monthlyVolume: 7_785_000, unitPrice: 55, seasonality: [0.650, 0.600, 0.800, 0.900, 1.050, 1.250, 1.500, 1.500, 1.100, 0.950, 0.700, 1.000] },
    "Asia-Pacific": { monthlyVolume: 4_491_000, unitPrice: 41, seasonality: [0.800, 0.850, 0.900, 0.950, 1.000, 1.050, 1.150, 1.100, 1.000, 1.000, 1.050, 1.150] },
    "Middle East": { monthlyVolume: 3_294_000, unitPrice: 37, seasonality: [0.900, 0.850, 0.950, 0.950, 0.900, 0.850, 0.950, 0.950, 1.000, 1.100, 1.250, 1.350] },
  },

  entityMetadata: {
    "BA Europe Ltd": { currency: "GBP", region: "Europe", legalSuffix: "Ltd" },
    "BA Americas Inc.": { currency: "USD", region: "Americas", legalSuffix: "Inc." },
    "BA APAC Pte": { currency: "SGD", region: "Asia-Pacific", legalSuffix: "Pte" },
    "BA MidEast LLC": { currency: "AED", region: "Middle East", legalSuffix: "LLC" },
  },

  buEntity: {
    "Domestic": "BA Europe Ltd",
    "European Short-Haul": "BA Europe Ltd",
    "Transatlantic": "BA Europe Ltd",
    "Asia-Pacific": "BA APAC Pte",
    "Middle East": "BA MidEast LLC",
  },

  buProducts: {
    "Domestic": ["Narrow-Body", "Regional"],
    "European Short-Haul": ["Narrow-Body"],
    "Transatlantic": ["Wide-Body"],
    "Asia-Pacific": ["Wide-Body"],
    "Middle East": ["Wide-Body", "Freighter"],
  },

  productCategory: {
    "Narrow-Body": "Economy",
    "Wide-Body": "Business",
    "Regional": "Economy",
    "Freighter": "Economy",
  },

  drillDown: {
    entityClients: {
      "BA Europe Ltd": ["Heathrow Connect Ltd", "Eurostar Interlining", "Iberia Group"],
      "BA Americas Inc.": ["American Airlines JV", "JetBlue NE Alliance", "Alaska Air Partners"],
      "BA APAC Pte": ["Qantas JV", "JAL Partner Revenue", "Cathay Codeshare"],
      "BA MidEast LLC": ["Gulf Air Interline", "Emirates Codeshare"],
    },
    invoicePrefix: "BA-INV",
    documentTypes: ["Ticket Settlement", "Cargo Waybill", "Interline Prorate", "MRO Invoice"],
  },

  narrative: {
    demoScript: {
      commandCenter: "This is the BA Group command centre. Revenue, EBITDAR, Load Factor, and RASK at a glance. Everything is live from the planning model — no overnight batch from Amadeus. This replaces the weekly commercial performance pack.",
      revenue: "Revenue management is the heart of any airline FP&A process. We decompose revenue into ASK x Load Factor x Yield by cabin class. Each route network has its own demand curve and pricing strategy.",
      cogs: "COGS for airlines is dominated by fuel (35% of operating costs), airport charges, crew costs, and MRO. Fuel hedging P&L is shown separately so you can see underlying fuel exposure vs hedge gains/losses.",
      opex: "OpEx is structured by cost centre: Distribution & GDS, Sales & Marketing, Station & Ground Ops, In-Flight Services, IT & Digital, Insurance, and G&A. Seasonal hiring for summer peaks flows through station ops.",
      headcount: "Headcount runs as a movement waterfall: about 35,000 FTE group-wide. Pilots and cabin crew make up 46% of headcount. Summer seasonal ramp-up adds 2,000-3,000 temporary ground staff.",
      capex: "Fleet CapEx dominates: new aircraft deliveries, cabin refurbishment, and IT infrastructure. The fleet plan drives the next 10 years of D&A and lease commitments.",
      financialStatements: "Full three-statement model with airline-specific items: Advance Ticket Sales as a major current liability, ROU Leased Aircraft dominating the balance sheet, and IFRS 16 lease principal payments in financing cash flows.",
      scenarios: "Four scenario drivers: Fuel Price, Load Factor, ASK Growth, and Ancillary Revenue per Pax. These are the levers that move airline profitability. Three presets: Conservative (high fuel), Base, Aggressive (low fuel, high demand).",
      consolidation: "Group consolidation with codeshare revenue settlement, joint venture allocations, and interline prorate as the main intercompany flows. GBP 755M in IC revenue nets to zero at group level.",
    },
    cfoAdvisorSignals: [
      "Revenue tracking at GBP 12.3B, +3.2% vs AOP — Transatlantic premium cabin strong",
      "EBITDAR at GBP 2.7B (22.0% margin), fuel hedge gains offsetting Brent spike",
      "Load Factor holding at 84.2% despite capacity growth of 5.1% ASK YoY",
      "Fleet delivery programme on track — 8 A350s delivered, 4 remaining for FY26",
      "Key Risk: Heathrow slot constraints limiting summer peak capacity growth",
    ],
    competitivePositioning: [
      "vs Excel: replaces weekly commercial performance pack with real-time network view",
      "vs Anaplan: native fuel hedging P&L, no separate treasury model needed",
      "vs SAP IBP: airline-specific KPIs (RASK, CASK, Load Factor) built in",
      "vs Oracle EPM: real-time fleet utilisation and route profitability",
    ],
  },

  sites: ["Heathrow Hub", "Gatwick", "London City", "JFK Terminal 7", "Singapore Changi"],

  commodities: [
    { label: "Jet Fuel (Brent)", unit: "USD/bbl" },
    { label: "Carbon Credits (EU ETS)", unit: "EUR/tCO2" },
  ],

  regulations: {
    primary: "UK CAA & EASA Aviation Safety Regulations",
    safety: "EU Aviation Safety Regulation (EASA)",
  },

  specialistRole: "VP Network Planning & Revenue Management",

  // ─── v5.0 Multi-Currency Configuration ──────────────────────
  currencyConfig: {
    functionalCurrency: "GBP",
    reportingCurrencies: ["GBP", "USD", "EUR"],
    defaultReportingCurrency: "GBP",
    pivotCurrency: "USD",
    entityCurrencyMap: {
      "BA Europe Ltd": "GBP",
      "BA Americas Inc.": "USD",
      "BA APAC Pte": "SGD",
      "BA MidEast LLC": "AED",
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
    enableRevaluation: true,
    revalPnLAccountId: "nonop-oth",
    fxRateSource: "MANUAL",
    budgetRatePolicy: "FIXED_AT_CREATION",
  },

  // ─── v5.0 Security Configuration ───────────────────────────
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
};
