// ═══════════════════════════════════════════════════════════════
// PLANNING CONSTANTS — Shared between client and server
// No "use client" directive — safe to import from API routes.
//
// *** SINGLE SOURCE OF TRUTH for all industry-varying labels. ***
// All values are now sourced from IndustryConfig (industry-config-data.ts).
// Phase 4C-0a generates the config; this file derives all exports from it.
// ═══════════════════════════════════════════════════════════════

import { CONFIG } from "./industry-config-data";

// ─── Currency code (imported by components for currency= props) ──
export const CURRENCY_CODE = CONFIG.currency.code;
export const CURRENCY_SYMBOL = CONFIG.currency.symbol;

// ─── v5.0 Multi-Currency exports ────────────────────────────────
export const CURRENCY_CONFIG = CONFIG.currencyConfig ?? null;
export const FUNCTIONAL_CURRENCY = CONFIG.currencyConfig?.functionalCurrency ?? CONFIG.currency.code;
export const REPORTING_CURRENCIES = CONFIG.currencyConfig?.reportingCurrencies ?? [CONFIG.currency.code];
export const DEFAULT_REPORTING_CURRENCY = CONFIG.currencyConfig?.defaultReportingCurrency ?? CONFIG.currency.code;
export const PIVOT_CURRENCY = CONFIG.currencyConfig?.pivotCurrency ?? "USD";
export const ENTITY_CURRENCY_MAP = CONFIG.currencyConfig?.entityCurrencyMap ?? {};
export const MULTI_CURRENCY_ENABLED = !!CONFIG.currencyConfig;

// ─── v5.0 Security exports ──────────────────────────────────────
export const SECURITY_CONFIG = CONFIG.securityConfig ?? null;
export const RLS_ENABLED = CONFIG.securityConfig?.enableRLS ?? false;
export const SOX_MODE = CONFIG.securityConfig?.soxComplianceMode ?? false;
export const SECURITY_ENABLED = !!CONFIG.securityConfig;

// ─── Dimension display labels (imported by protected components) ──
export const DIM_1_LABEL = CONFIG.dimensions.primary.label;
export const DIM_1_ALL_LABEL = CONFIG.dimensions.primary.allLabel;
export const DIM_2_LABEL = CONFIG.dimensions.secondary.label;
export const DIM_2_ALL_LABEL = CONFIG.dimensions.secondary.allLabel;
export const DIM_3_LABEL = CONFIG.dimensions.tertiary.label;
export const DIM_3_ALL_LABEL = CONFIG.dimensions.tertiary.allLabel;
export const DIM_4_LABEL = CONFIG.dimensions.quaternary.label;
export const DIM_4_ALL_LABEL = CONFIG.dimensions.quaternary.allLabel;
export const DIM_5_LABEL = CONFIG.dimensions.quinary?.label ?? "";
export const DIM_5_ALL_LABEL = CONFIG.dimensions.quinary?.allLabel ?? "";

// ─── PxQ model labels ────────────────────────────────────────────
// Top-line label from the IS hierarchy ("Total Revenue" → "Revenue", "Net Sales" stays)
export const REVENUE_LABEL = (CONFIG.coa.is.find(a => a.id === "rev")?.label ?? "Revenue").replace(/^Total /, "");
export const PXQ_VOLUME_LABEL = CONFIG.pxq.volumeLabel;
export const PXQ_PRICE_LABEL = CONFIG.pxq.priceLabel;

// ─── Revenue page PxQ data (all BUs, max 6, for the V×P grid) ───────────
const _bus = CONFIG.dimensions.secondary.values;
export const PXQ_PRODUCTS = _bus.slice(0, 6).filter(bu => !!CONFIG.pxqData[bu]);
export const PXQ_BRAND_TO_DIM: Record<string, string> = Object.fromEntries(
  PXQ_PRODUCTS.map((bu, i) => [bu, `dim-${i + 1}`])
);
export const REVENUE_PXQ_DATA: Record<string, { monthlyVolume: number; unitPrice: number; seasonality: number[] }> = CONFIG.pxqData;

export const PXQ_AI_RATIONALE: Record<string, string> = Object.fromEntries(
  PXQ_PRODUCTS.map(bu => [bu, `${bu}: ${CONFIG.pxq.formula}. AI forecast blends the run-rate, seasonality and the latest ${CONFIG.agents.revenue.name} signals.`])
);

// ─── Dimension arrays (with "ALL" sentinel) ──────────────────────
export const LEGAL_ENTITIES = ["ALL", ...CONFIG.dimensions.primary.values];
export const BUSINESS_UNITS = ["ALL", ...CONFIG.dimensions.secondary.values];
export const PRODUCT_LINES = ["ALL", ...CONFIG.dimensions.tertiary.values];
export const REGIONS = ["ALL", ...CONFIG.dimensions.quaternary.values];
export const CHANNELS = CONFIG.dimensions.quinary
  ? ["ALL", ...CONFIG.dimensions.quinary.values]
  : ["ALL"];

// ─── Division → Entity HQ mapping ───────────────────────────────
export const BU_ENTITY: Record<string, string> = CONFIG.buEntity;

// ─── Entity metadata ─────────────────────────────────────────────
export const ENTITY_CURRENCY: Record<string, string> = Object.fromEntries(
  Object.entries(CONFIG.entityMetadata).map(([e, meta]) => [e, meta.currency])
);

export const ENTITY_REGION: Record<string, string> = Object.fromEntries(
  Object.entries(CONFIG.entityMetadata).map(([e, meta]) => [e, meta.region])
);

export const REGION_SHARES: Record<string, number> = CONFIG.financials.regionShares;

// ─── Group-level targets ─────────────────────────────────────────
export const AOP_REVENUE = CONFIG.financials.baseRevenue;
export const TARGET_REVENUE = CONFIG.financials.targetRevenue;
export const AOP_COGS_PCT = CONFIG.financials.aopCogsPct * 100;
export const AOP_OPEX_PCT = CONFIG.financials.aopOpexPct * 100;
export const AOP_GROSS_MARGIN_PCT = CONFIG.financials.aopGrossMarginPct * 100;

// ─── KPI4 (industry-specific 4th KPI on dashboard) ──────────────────────
export const KPI4_DEF = CONFIG.kpis.primary[3] ?? { label: "KPI 4", field: "kpi4", format: "pct" as const };

// ─── Forecast versions ───────────────────────────────────────────
export const FORECAST_VERSIONS = CONFIG.versions.map(v => ({
  id: v.id,
  label: v.label,
  type: v.type as "ACTUALS" | "BASELINE" | "FORECAST" | "TARGET",
  locked: v.locked,
  switchoverPeriod: v.switchoverPeriod,
}));

// ─── Division → Product hierarchy ────────────────────────────────
export const BU_PRODUCTS: Record<string, string[]> = CONFIG.buProducts;

// Reverse lookup: Product → parent Division
export const PRODUCT_BU: Record<string, string> = Object.fromEntries(
  Object.entries(BU_PRODUCTS).flatMap(([bu, products]) =>
    products.map(p => [p, bu])
  )
);

// Region → Entity (reverse of ENTITY_REGION)
export const REGION_ENTITY: Record<string, string> = Object.fromEntries(
  Object.entries(ENTITY_REGION).map(([e, r]) => [r, e])
);

// Backward compat aliases
export const ENTITIES = LEGAL_ENTITIES;
export const CATEGORIES = REGIONS;

// Product → Category mapping
export const BRAND_CATEGORY: Record<string, string> = CONFIG.productCategory;

// Reverse: Category → Products
export const CATEGORY_BRANDS: Record<string, string[]> = {};
for (const [brand, cat] of Object.entries(BRAND_CATEGORY)) {
  if (!CATEGORY_BRANDS[cat]) CATEGORY_BRANDS[cat] = [];
  CATEGORY_BRANDS[cat].push(brand);
}

export const CHANNEL_SPLITS: Record<string, number> = CONFIG.financials.channelSplits;
export const PRODUCT_SHARES: Record<string, number> = CONFIG.financials.productShares;
export const BU_ENTITY_SHARES: Record<string, Record<string, number>> = CONFIG.financials.buEntityShares;

// ─── PlanVersion type (unchanged) ────────────────────────────────
export interface PlanVersion {
  id: number;
  label: string;
  type: "ACTUALS" | "BASELINE" | "FORECAST" | "TARGET";
  locked: boolean;
  switchoverPeriod: string | null;
  isCurrent?: boolean;
  status?: "system" | "active" | "locked" | "draft";
  editable?: boolean;
}

export const DEFAULT_VERSIONS: PlanVersion[] = CONFIG.versions.map(v => ({
  id: v.id,
  label: v.label,
  type: v.type,
  locked: v.locked,
  switchoverPeriod: v.switchoverPeriod,
  status: v.status,
  editable: v.editable,
}));
