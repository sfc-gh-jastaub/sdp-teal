// ═══════════════════════════════════════════════════════════════
// INDUSTRY CONFIG — Typed contract for industry parameterization
//
// This is the SINGLE SOURCE OF TRUTH for all industry-varying data.
// Phase 4C-0 generates this file from the industry pack + generation-guide.
// All data layer files (planning-constants, statement-cube, data-cube,
// executive-data, card-registry) consume this config instead of
// hardcoding values.
//
// The schema validator (validateIndustryConfig) runs as a Phase 4F gate:
// deployment is BLOCKED until the config passes all structural checks.
// ═══════════════════════════════════════════════════════════════

// ─── STATEMENT ACCOUNT DEFINITION ────────────────────────────
// Defines one line item in the IS, BS, or CF.
// Generated from the industry pack's COA skeleton (§8) or core COA.

export interface StatementAccountDef {
  id: string;                      // e.g. "cogs-mat", "bs-inv-wip"
  label: string;                   // e.g. "Fuel Costs" (airlines), "Cloud Hosting" (SaaS)
  level: number;                   // 0=top, 1=section, 2=detail, 3=sub-detail
  isGroup: boolean;                // true = calculated from children
  source: "gl" | "calc";          // "gl" = input, "calc" = derived
  formula: string;                 // human-readable formula for calc accounts
  isPct?: boolean;                 // true for margin % rows
  children?: string[];             // child account IDs (for group accounts)
}

// ─── DIMENSION DEFINITION ────────────────────────────────────
// Variable cardinality: 2-10 members per dimension.

export interface DimensionDef {
  label: string;                   // display name, e.g. "Legal Entity"
  allLabel: string;                // "All Entities"
  values: string[];                // member names (2-10), e.g. ["BA Europe Ltd", "BA Americas Inc"]
}

// ─── PXQ MODEL ───────────────────────────────────────────────
// Revenue decomposition formula varies by industry:
// Airlines: ASK × Load Factor × Yield
// SaaS: Customers × ARPU
// Retail: Stores × Revenue/Store

export interface PxqModelDef {
  volumeLabel: string;             // "ASK (000s)" | "Seats" | "Stores"
  priceLabel: string;              // "Yield (EUR/ASK)" | "ARPU" | "Rev/Store"
  priceUnit: string;               // "EUR/ASK" | "EUR/mo" | "EUR/sqm"
  formula: string;                 // "ASK × Load Factor × Yield"
  streams: Array<{
    code: string;                  // internal key for BU_PRODUCTS mapping
    label: string;                 // display name
    share: number;                 // % of total revenue (sum to 1.0)
  }>;
}

// ─── COGS CATEGORY ───────────────────────────────────────────

export interface CogsCategoryDef {
  code: string;                    // internal key, e.g. "fuel", "cloud-hosting"
  label: string;                   // display name, e.g. "Fuel Costs"
  share: number;                   // % of total COGS (sum to 1.0)
  driver?: string;                 // optional driver label, e.g. "Fuel price × consumption"
}

// ─── OPEX COST CENTER ────────────────────────────────────────

export interface OpexCostCenterDef {
  code: string;                    // e.g. "4100"
  label: string;                   // e.g. "Flight Operations"
  glRange: string;                 // e.g. "4100-4199"
  hcLines: Array<{
    label: string;                 // e.g. "Pilots & First Officers"
    baseCost: number;              // annual budget in base currency units
    headcount: number;             // FTE count
  }>;
  nonHcLines: Array<{
    label: string;                 // e.g. "Simulator Training"
    baseCost: number;
  }>;
}

// ─── CAPEX CATEGORY ──────────────────────────────────────────

export interface CapexCategoryDef {
  label: string;                   // e.g. "Fleet Acquisitions"
  annualAmount: number;            // annual CapEx in base currency units
  depreciationYears: number;       // useful life for depreciation
}

// ─── KPI DEFINITION ──────────────────────────────────────────

export interface KpiDef {
  label: string;                   // e.g. "RASK", "ARR", "Comp Sales"
  field: string;                   // maps to computed field in executive-data
  format: "currency" | "pct" | "number" | "ratio";
  target?: number;                 // optional RAG target
  ragThresholds?: {
    green: number;
    amber: number;
  };
}

// ─── SCENARIO SLIDER ─────────────────────────────────────────

export interface ScenarioSliderDef {
  id: string;                      // e.g. "fuel_price"
  label: string;                   // e.g. "Jet Fuel Price (USD/bbl)"
  unit: string;                    // e.g. "USD/bbl"
  min: number;
  max: number;
  default: number;
  step: number;
}

export interface ScenarioPresetDef {
  name: string;                    // e.g. "Fuel Shock"
  description: string;
  values: Record<string, number>;  // slider id → value
}

// ─── AGENT CONFIGURATION ─────────────────────────────────────

export interface AgentDef {
  name: string;                    // e.g. "BA Revenue Advisor"
  greeting: string;                // first message shown in chat
  capabilities: string[];          // bullet points of what the agent can do
}

// ─── FORECAST VERSION ────────────────────────────────────────

export interface ForecastVersionDef {
  id: number;
  label: string;                   // e.g. "FY2026 AOP"
  type: "ACTUALS" | "BASELINE" | "FORECAST" | "TARGET";
  locked: boolean;
  switchoverPeriod: string | null; // e.g. "2026-08"
  status?: "system" | "active" | "locked" | "draft";
  editable?: boolean;
}

// ─── INTERCOMPANY FLOW ───────────────────────────────────────

export interface IntercompanyFlowDef {
  fromEntity: string;
  toEntity: string;
  amount: number;                  // annual amount in base currency units
  description: string;             // e.g. "Codeshare revenue"
}

// ─── HEADCOUNT ROLE CATEGORY ─────────────────────────────────

export interface HeadcountRoleDef {
  label: string;                   // e.g. "Pilots & First Officers"
  count: number;                   // FTE count
  costPerFte: number;              // fully loaded annual cost
}

// ─── v5.0 MULTI-CURRENCY CONFIG ────────────────────────────────
// Full multi-currency configuration for enterprise deployments.
// Controls translation methodology, CTA, revaluation, and FX sources.

export type FxRateType = 'CLOSING' | 'AVERAGE' | 'HISTORICAL' | 'BUDGET';
export type FxRateSource = 'MANUAL' | 'ECB' | 'BLOOMBERG' | 'SNOWFLAKE_MARKETPLACE';
export type BudgetRatePolicy = 'FIXED_AT_CREATION' | 'MONTHLY_REFRESH';

export interface TranslationRules {
  incomeStatement: 'AVERAGE' | 'CLOSING' | 'HISTORICAL';
  balanceSheetMonetary: 'CLOSING';
  balanceSheetNonMonetary: 'HISTORICAL' | 'CLOSING';
  equity: 'HISTORICAL';
  cashFlow: 'AVERAGE' | 'CLOSING';
}

export interface CurrencyConfig {
  /** Functional currency of the deployment (ISO 4217) */
  functionalCurrency: string;
  /** Reporting currencies — can report in any of these */
  reportingCurrencies: string[];
  /** Default reporting currency for dashboards */
  defaultReportingCurrency: string;
  /** Pivot currency for triangulation (default: USD) */
  pivotCurrency: string;
  /** Entity → functional currency mapping */
  entityCurrencyMap: Record<string, string>;
  /** Translation methodology per statement */
  translationRules: TranslationRules;
  /** Whether to compute CTA (requires multi-entity with different functional currencies) */
  enableCTA: boolean;
  /** CTA target equity account ID from the COA */
  ctaEquityAccountId: string;
  /** Whether to compute revaluation on monetary items */
  enableRevaluation: boolean;
  /** P&L account for FX revaluation gains/losses */
  revalPnLAccountId: string;
  /** FX rate source for automated loading */
  fxRateSource: FxRateSource;
  /** Budget rates: fixed at plan creation or floating */
  budgetRatePolicy: BudgetRatePolicy;
}

// ─── v5.0 SECURITY CONFIG ─────────────────────────────────────────
// Enterprise security configuration for RBAC, RLS, SOX compliance.

export interface SegregationRule {
  role1: string;
  role2: string;
  rule: "CANNOT_COEXIST";
}

export interface SecurityConfig {
  /** Whether RLS is enabled for this deployment */
  enableRLS: boolean;
  /** Whether dimension-level security is enabled */
  enableDimensionSecurity: boolean;
  /** Whether dual-approval thresholds are enabled */
  enableDualApproval: boolean;
  /** Default role for new users */
  defaultRole: "VIEWER" | "PLANNER";
  /** SOX compliance mode: enables immutable audit, segregation checks */
  soxComplianceMode: boolean;
  /** Segregation of duties rules */
  segregationRules: SegregationRule[];
  /** Auto-lock entity+version when approved */
  autoLockOnApproval: boolean;
  /** Auto-lock period when GL actuals are imported */
  autoLockOnPeriodClose: boolean;
}

// ═══════════════════════════════════════════════════════════════
// THE MAIN INTERFACE
// ═══════════════════════════════════════════════════════════════

export interface IndustryConfig {
  /** CFO Cockpit (/reports/cockpit) wording. All optional; figures always come from the cube. */
  cockpit?: {
    revenueLabel?: string;         // headline revenue word, default = COA "rev" label
    marginLabel?: string;          // profit measure name, default "EBITDA" (e.g. "Adj. EBITDA")
    asks?: string;                 // "The asks" card text; default derived from the largest gap
    kpi3?: { label: string; value: string; meaning?: string; tone?: "blue" | "gold" | "red" | "green" | "ink" };
  };
  // ─── §1 Company & Industry ─────────────────────────────────
  company: {
    full: string;                  // "British Airways plc (IAG Group)"
    short: string;                 // "BA"
    hq: string;                    // "London, UK"
    cfo: string;                   // "Vanessa Hudson"
    cfoTitle: string;              // "Chief Financial Officer"
  };
  industry: {
    id: string;                    // "airlines" | "saas" | "retail" | ...
    tier: "A" | "B" | "C";
    description: string;           // "Global network airline"
    revenueModel: string;          // "ASK × Load Factor × Yield"
    cogsModel: string;             // "Fuel + Airport + Crew + MRO + Lease"
  };
  currency: {
    code: string;                  // "GBP"
    symbol: string;                // "£"
    fxPair: string;                // "GBP/USD"
    fxRate: number;                // 1.27
  };
  fiscalYear: {
    currentYear: number;           // 2026
    actualsLabel: string;          // "FY2025 Actuals"
    aopLabel: string;              // "FY2026 AOP"
    reforecastLabel: string;       // "Q3 2026 Reforecast"
    priorYearLabel: string;        // "FY2024 Prior Year"
  };

  // ─── Dimensions (variable cardinality) ─────────────────────
  dimensions: {
    primary: DimensionDef;         // Entity
    secondary: DimensionDef;       // Business Unit
    tertiary: DimensionDef;        // Product / Brand
    quaternary: DimensionDef;      // Category / Region
    quinary?: DimensionDef;        // Channel (optional 5th dim)
    senary?: DimensionDef;         // Optional 6th dim (Tier A only)
  };

  // ─── §2 Revenue model (PxQ) ────────────────────────────────
  pxq: PxqModelDef;

  // ─── §3+§8 Chart of Accounts ───────────────────────────────
  coa: {
    is: StatementAccountDef[];     // Income Statement hierarchy
    bs: StatementAccountDef[];     // Balance Sheet hierarchy
    cf: StatementAccountDef[];     // Cash Flow hierarchy
    statistical?: StatementAccountDef[];  // Statistical accounts (airlines: ASK, RPK, etc.)
  };

  // ─── §3 COGS model ────────────────────────────────────────
  cogs: {
    categories: CogsCategoryDef[];
    totalPct: number;              // COGS as % of revenue, e.g. 0.663
  };

  // ─── §4 OpEx structure ─────────────────────────────────────
  opex: {
    costCenters: OpexCostCenterDef[];
    totalPct: number;              // OpEx as % of revenue, e.g. 0.168
  };

  // ─── §5 CapEx profile ─────────────────────────────────────
  capex: {
    categories: CapexCategoryDef[];
    openingGross: number;          // opening gross PP&E
    openingAccumDepr: number;      // opening accumulated depreciation
  };

  // ─── Financial calibration ─────────────────────────────────
  financials: {
    baseRevenue: number;           // annual revenue in base currency units
    targetRevenue: number;         // AOP target
    aopCogsPct: number;            // e.g. 0.533
    aopOpexPct: number;            // e.g. 0.272
    aopGrossMarginPct: number;     // e.g. 0.467
    effectiveTaxRate: number;      // e.g. 0.25
    tradeDeductionPct: number;     // e.g. 0.02

    // Per-BU calibration (keyed by BU name)
    buRevenues: Record<string, number>;
    buCogsPct: Record<string, number>;
    buOpexPct: Record<string, number>;
    buDaPct: Record<string, number>;

    // Cross-dimensional allocation
    buEntityShares: Record<string, Record<string, number>>;
    productShares: Record<string, number>;
    channelSplits: Record<string, number>;
    regionShares: Record<string, number>;

    // Version multipliers
    versionMultipliers: Record<string, number>;
    buGrowthDeltas: Record<string, Record<string, number>>;
  };

  // ─── §12 Balance Sheet ratios ──────────────────────────────
  bsRatios: {
    dso: number;                   // Days Sales Outstanding
    dio: number;                   // Days Inventory Outstanding (0 for SaaS)
    dpo: number;                   // Days Payable Outstanding
    ppeToRevenue: number;          // PP&E / Revenue ratio
    capexToRevenue: number;
    dividendPct: number;
    debtRepaymentPct: number;
  };

  // ─── §6 KPI definitions ────────────────────────────────────
  kpis: {
    primary: KpiDef[];             // 3-4 primary KPIs for executive dashboard
    secondary: KpiDef[];           // additional KPIs
  };

  // ─── §14 Seasonality ───────────────────────────────────────
  seasonality: {
    revenue: number[];             // 12 monthly weights (should average ~1.0)
    byBu?: Record<string, number[]>;
    byEntity?: Record<string, number[]>;
  };

  // ─── §15 Scenario sliders ──────────────────────────────────
  scenarios: {
    baseRevenue: number;           // for scenario page (may differ from financials.baseRevenue)
    sliders: ScenarioSliderDef[];
    presets: ScenarioPresetDef[];
  };

  // ─── §16 Agent configurations ──────────────────────────────
  agents: {
    commandCenter: AgentDef;
    revenue: AgentDef;
    cost: AgentDef;
    workforce: AgentDef;
    scenario: AgentDef;
  };

  // ─── Forecast versions ─────────────────────────────────────
  versions: ForecastVersionDef[];

  // ─── Headcount ─────────────────────────────────────────────
  headcount: {
    baseHc: number;                // total group FTE
    avgCostPerFte: number;         // fully loaded average
    roles: HeadcountRoleDef[];
  };

  // ─── Intercompany (optional, for consolidation page) ───────
  intercompany?: {
    flows: IntercompanyFlowDef[];
  };

  // ─── PxQ seed data per BU ──────────────────────────────────
  pxqData: Record<string, {
    monthlyVolume: number;
    unitPrice: number;
    seasonality: number[];         // 12 monthly multipliers
  }>;

  // ─── v5.0 Multi-Currency (optional — omit for single-currency) ──
  currencyConfig?: CurrencyConfig;

  // ─── v5.0 Security (optional — omit for no RBAC/RLS) ──────────
  securityConfig?: SecurityConfig;

  // ─── Entity metadata ───────────────────────────────────────
  entityMetadata: Record<string, {
    currency: string;
    region: string;
    legalSuffix: string;           // "SA", "Inc.", "Pte Ltd"
  }>;

  // ─── BU → Entity HQ mapping ────────────────────────────────
  buEntity: Record<string, string>;

  // ─── BU → Products mapping ─────────────────────────────────
  buProducts: Record<string, string[]>;

  // ─── Product → Category mapping ────────────────────────────
  productCategory: Record<string, string>;

  // ─── §18 Drill-down content ────────────────────────────────
  drillDown: {
    entityClients: Record<string, string[]>;
    invoicePrefix: string;
    documentTypes: string[];
  };

  // ─── Demo narrative & competitive positioning ──────────────
  narrative: {
    demoScript: {
      commandCenter: string;
      revenue: string;
      cogs: string;
      opex: string;
      headcount: string;
      capex: string;
      financialStatements: string;
      scenarios: string;
      consolidation: string;
    };
    cfoAdvisorSignals: string[];   // 5 intelligence signals for CFO panel
    competitivePositioning: string[]; // vs competing planning tools
  };

  // ─── Sites / Facilities (for agents and narrative) ─────────
  sites: string[];                 // e.g. ["Heathrow Hub", "Gatwick", "JFK Terminal 7"]

  // ─── Commodities / External drivers ────────────────────────
  commodities: Array<{
    label: string;                 // e.g. "Jet Fuel (Brent)"
    unit: string;                  // e.g. "USD/bbl"
  }>;

  // ─── Regulations ───────────────────────────────────────────
  regulations: {
    primary: string;               // e.g. "UK CAA & EASA Safety Regulations"
    safety: string;                // e.g. "EU Aviation Safety Regulation"
  };

  // ─── Specialist role label ─────────────────────────────────
  specialistRole: string;          // e.g. "VP Network Planning & Revenue Management"
}

// ═══════════════════════════════════════════════════════════════
// SCHEMA VALIDATOR — Phase 4F gate
// ═══════════════════════════════════════════════════════════════

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

const KNOWN_INDUSTRY_TERMS: Record<string, string[]> = {
  chemicals: ["chemical", "reactor", "feedstock", "Lacq", "Serquigny", "Changshu", "Cary", "PVDF", "fluoropolymer", "monomer", "polyamide", "acetic acid", "methanol", "molecule development", "Bostik"],
  airlines: ["airline", "flight crew", "aircraft lease", "route profitability", "passenger revenue", "RPK", "RASK", "CASK", "load factor", "fuel burn", "MRO", "codeshare"],
  saas: ["ARR waterfall", "MRR", "NRR", "churn rate", "ARPU", "subscription revenue", "cloud hosting", "CAC payback", "LTV"],
  retail: ["markdown optimization", "shrinkage", "footfall", "comp sales", "open-to-buy", "assortment"],
  banking: ["net interest margin", "NII", "capital adequacy", "RWA optimization", "provision for loss", "loan book", "deposit base", "credit risk"],
  insurance: ["premium written", "loss ratio", "combined ratio", "IFRS17", "CSM amortization", "reinsurance"],
  pharma: ["drug pipeline", "patent cliff", "GTN waterfall", "launch curve", "payer mix"],
};

export function validateIndustryConfig(config: IndustryConfig): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // ─── Structural checks ─────────────────────────────────────

  // Company
  if (!config.company.full || config.company.full.includes("{{")) {
    errors.push("company.full is missing or contains unreplaced tokens");
  }
  if (!config.company.short) errors.push("company.short is required");
  if (!config.company.cfo) errors.push("company.cfo is required");

  // Industry
  if (!config.industry.id) errors.push("industry.id is required");
  if (!["A", "B", "C"].includes(config.industry.tier)) {
    errors.push(`industry.tier must be A, B, or C (got "${config.industry.tier}")`);
  }

  // Dimensions — must have at least 2 values each
  const dimNames = ["primary", "secondary", "tertiary", "quaternary"] as const;
  for (const dim of dimNames) {
    const d = config.dimensions[dim];
    if (!d) { errors.push(`dimensions.${dim} is required`); continue; }
    if (!d.label) errors.push(`dimensions.${dim}.label is required`);
    if (!d.allLabel) errors.push(`dimensions.${dim}.allLabel is required`);
    if (d.values.length < 2) errors.push(`dimensions.${dim} must have at least 2 values (got ${d.values.length})`);
    if (d.values.length > 10) warnings.push(`dimensions.${dim} has ${d.values.length} values — consider grouping`);
    // Check for unreplaced tokens
    for (const v of d.values) {
      if (v.includes("{{")) errors.push(`dimensions.${dim} contains unreplaced token: "${v}"`);
    }
  }

  // COA — must have minimum accounts
  if (config.coa.is.length < 10) errors.push(`COA IS must have at least 10 accounts (got ${config.coa.is.length})`);
  if (config.coa.bs.length < 10) errors.push(`COA BS must have at least 10 accounts (got ${config.coa.bs.length})`);
  if (config.coa.cf.length < 8) errors.push(`COA CF must have at least 8 accounts (got ${config.coa.cf.length})`);

  // COGS
  if (config.cogs.categories.length < 2) {
    errors.push(`COGS must have at least 2 categories (got ${config.cogs.categories.length})`);
  }
  const cogsShareSum = config.cogs.categories.reduce((s, c) => s + c.share, 0);
  if (Math.abs(cogsShareSum - 1.0) > 0.05) {
    errors.push(`COGS category shares must sum to ~1.0 (got ${cogsShareSum.toFixed(3)})`);
  }

  // OpEx
  if (config.opex.costCenters.length < 3) {
    errors.push(`OpEx must have at least 3 cost centers (got ${config.opex.costCenters.length})`);
  }

  // Financials
  if (config.financials.baseRevenue <= 0) errors.push("financials.baseRevenue must be positive");
  if (config.financials.aopCogsPct <= 0 || config.financials.aopCogsPct >= 1) {
    errors.push(`financials.aopCogsPct must be between 0 and 1 (got ${config.financials.aopCogsPct})`);
  }

  // BU revenues — every secondary dimension value should have a revenue entry
  const buValues = config.dimensions.secondary.values;
  for (const bu of buValues) {
    if (config.financials.buRevenues[bu] === undefined) {
      errors.push(`financials.buRevenues missing entry for BU "${bu}"`);
    }
  }

  // Versions
  if (config.versions.length < 3) {
    errors.push(`Must have at least 3 forecast versions (got ${config.versions.length})`);
  }

  // KPIs
  if (config.kpis.primary.length < 3 || config.kpis.primary.length > 5) {
    warnings.push(`kpis.primary should have 3-5 entries (got ${config.kpis.primary.length})`);
  }

  // Agents
  const agentNames = ["commandCenter", "revenue", "cost", "workforce", "scenario"] as const;
  for (const agent of agentNames) {
    if (!config.agents[agent]?.name) errors.push(`agents.${agent}.name is required`);
    if (!config.agents[agent]?.greeting) errors.push(`agents.${agent}.greeting is required`);
  }

  // Scenarios
  if (config.scenarios.sliders.length < 3) {
    warnings.push(`scenarios should have at least 3 sliders (got ${config.scenarios.sliders.length})`);
  }

  // Headcount
  if (config.headcount.baseHc <= 0) errors.push("headcount.baseHc must be positive");
  if (config.headcount.avgCostPerFte <= 0) errors.push("headcount.avgCostPerFte must be positive");

  // PxQ data — every BU should have seed data
  for (const bu of buValues) {
    if (!config.pxqData[bu]) {
      errors.push(`pxqData missing entry for BU "${bu}"`);
    } else {
      if (config.pxqData[bu].seasonality.length !== 12) {
        errors.push(`pxqData["${bu}"].seasonality must have 12 entries (got ${config.pxqData[bu].seasonality.length})`);
      }
    }
  }

  // ─── Cross-industry residue detection ──────────────────────
  // The most important check: ensure no content from a DIFFERENT
  // industry leaked into this config.

  const targetIndustry = config.industry.id.toLowerCase();
  const configJson = JSON.stringify(config).toLowerCase();

  for (const [industry, terms] of Object.entries(KNOWN_INDUSTRY_TERMS)) {
    if (industry === targetIndustry) continue; // skip own industry terms
    for (const term of terms) {
      if (configJson.includes(term.toLowerCase())) {
        // Check if it's in a field that's expected to have it (e.g., competitive positioning)
        const inCompetitive = config.narrative?.competitivePositioning?.some(
          p => p.toLowerCase().includes(term.toLowerCase())
        );
        if (!inCompetitive) {
          errors.push(`CROSS-INDUSTRY RESIDUE: Found "${term}" (${industry} industry) in config for ${targetIndustry} industry`);
        }
      }
    }
  }

  // ─── v5.0 Currency config validation ───────────────────────
  if (config.currencyConfig) {
    const cc = config.currencyConfig;
    const iso4217 = /^[A-Z]{3}$/;

    if (!iso4217.test(cc.functionalCurrency)) {
      errors.push(`currencyConfig.functionalCurrency must be valid ISO 4217 (got "${cc.functionalCurrency}")`);
    }
    if (!iso4217.test(cc.pivotCurrency)) {
      errors.push(`currencyConfig.pivotCurrency must be valid ISO 4217 (got "${cc.pivotCurrency}")`);
    }
    if (cc.reportingCurrencies.length === 0) {
      errors.push('currencyConfig.reportingCurrencies must have at least one entry');
    }
    for (const rc of cc.reportingCurrencies) {
      if (!iso4217.test(rc)) {
        errors.push(`currencyConfig.reportingCurrencies contains invalid ISO 4217: "${rc}"`);
      }
    }
    if (!cc.reportingCurrencies.includes(cc.defaultReportingCurrency)) {
      errors.push(`currencyConfig.defaultReportingCurrency "${cc.defaultReportingCurrency}" must be in reportingCurrencies`);
    }
    for (const [entity, cur] of Object.entries(cc.entityCurrencyMap)) {
      if (!iso4217.test(cur)) {
        errors.push(`currencyConfig.entityCurrencyMap["${entity}"] has invalid ISO 4217: "${cur}"`);
      }
    }
    // CTA account must exist in COA as equity
    if (cc.enableCTA && cc.ctaEquityAccountId) {
      const ctaAccount = config.coa.bs.find(a => a.id === cc.ctaEquityAccountId);
      if (!ctaAccount) {
        errors.push(`currencyConfig.ctaEquityAccountId "${cc.ctaEquityAccountId}" not found in COA BS`);
      }
    }
    // Revaluation P&L account must exist in COA as IS
    if (cc.enableRevaluation && cc.revalPnLAccountId) {
      const revalAccount = config.coa.is.find(a => a.id === cc.revalPnLAccountId);
      if (!revalAccount) {
        errors.push(`currencyConfig.revalPnLAccountId "${cc.revalPnLAccountId}" not found in COA IS`);
      }
    }
    // Translation rules consistency: IS should not use HISTORICAL
    if (cc.translationRules.incomeStatement === 'HISTORICAL') {
      errors.push('currencyConfig.translationRules.incomeStatement should not be HISTORICAL (use AVERAGE or CLOSING)');
    }
  }

  // ─── v5.0 Security config validation ─────────────────────────
  if (config.securityConfig) {
    const sc = config.securityConfig;
    const validRoles = ["ADMIN", "PLANNER", "APPROVER", "VIEWER", "AUDITOR"];

    if (!["VIEWER", "PLANNER"].includes(sc.defaultRole)) {
      errors.push(`securityConfig.defaultRole must be VIEWER or PLANNER (got "${sc.defaultRole}")`);
    }

    for (const rule of sc.segregationRules) {
      if (!validRoles.includes(rule.role1)) {
        errors.push(`securityConfig.segregationRules: unknown role "${rule.role1}"`);
      }
      if (!validRoles.includes(rule.role2)) {
        errors.push(`securityConfig.segregationRules: unknown role "${rule.role2}"`);
      }
      if (rule.role1 === rule.role2) {
        errors.push(`securityConfig.segregationRules: role1 and role2 cannot be the same ("${rule.role1}")`);
      }
    }

    if (sc.soxComplianceMode && sc.segregationRules.length === 0) {
      warnings.push("securityConfig: SOX compliance mode enabled but no segregation rules defined");
    }
  }

  // ─── Reconciliation checks ─────────────────────────────────

  // COGS + OpEx + Gross Margin should approximately sum to revenue
  const costRatioSum = config.financials.aopCogsPct + config.financials.aopOpexPct;
  const impliedMargin = 1.0 - costRatioSum;
  if (impliedMargin < 0) {
    errors.push(`Cost ratios exceed 100%: COGS ${config.financials.aopCogsPct} + OpEx ${config.financials.aopOpexPct} = ${costRatioSum}`);
  }

  // BU revenues should approximately sum to base revenue
  const buRevenueSum = Object.values(config.financials.buRevenues).reduce((s, v) => s + v, 0);
  const revVariance = Math.abs(buRevenueSum - config.financials.baseRevenue) / config.financials.baseRevenue;
  if (revVariance > 0.05) {
    warnings.push(`BU revenues sum to ${buRevenueSum} but baseRevenue is ${config.financials.baseRevenue} (${(revVariance * 100).toFixed(1)}% variance)`);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

// ═══════════════════════════════════════════════════════════════
// CONVENIENCE: Load config (placeholder for now — will be
// generated by Phase 4C-0 and imported by all data layer files)
// ═══════════════════════════════════════════════════════════════

// During template development, this returns the default chemicals config.
// After Phase 4C-0, this file is rewritten with the target industry config.
// All data layer files import { INDUSTRY_CONFIG } from "./industry-config"
// instead of hardcoding values.

let _config: IndustryConfig | null = null;

export function getIndustryConfig(): IndustryConfig {
  if (!_config) {
    // This will be replaced by Phase 4C-0 with the actual config.
    // For now, throw to make it clear this must be generated.
    throw new Error(
      "[INDUSTRY-CONFIG] No config loaded. Phase 4C-0 must generate " +
      "industry-config-data.ts before the app can run. " +
      "Run the SDP Configurator skill to generate this file."
    );
  }
  return _config;
}

export function setIndustryConfig(config: IndustryConfig): void {
  const result = validateIndustryConfig(config);
  if (!result.valid) {
    console.error("[INDUSTRY-CONFIG] Validation failed:");
    for (const err of result.errors) console.error(`  ERROR: ${err}`);
    for (const warn of result.warnings) console.warn(`  WARNING: ${warn}`);
    throw new Error(`[INDUSTRY-CONFIG] ${result.errors.length} validation errors — see console`);
  }
  if (result.warnings.length > 0) {
    console.warn(`[INDUSTRY-CONFIG] ${result.warnings.length} warnings:`);
    for (const warn of result.warnings) console.warn(`  WARNING: ${warn}`);
  }
  _config = config;
}
