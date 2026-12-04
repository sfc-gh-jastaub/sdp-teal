// ═══════════════════════════════════════════════════════════════
// v5.0 W3: Multi-Factor Variance Decomposition Engine
// Sequential substitution (Laspeyres-style) for N-factor analysis.
// Server-side: PROC_VARIANCE_DECOMPOSE in 24_dce_v4.sql
// This module provides client-side preview and model definitions.
// ═══════════════════════════════════════════════════════════════

export type DecompositionModel =
  | "TWO_FACTOR"
  | "THREE_FACTOR"
  | "FOUR_FACTOR"
  | "FIVE_FACTOR"
  | "CUSTOM";

export interface DecompositionFactor {
  name: string;
  order: number;
  value: number;
}

export interface DecompositionResult {
  entityId: string;
  buId: string;
  periodKey: string;
  totalVariance: number;
  factors: DecompositionFactor[];
  residual: number;
  modelUsed: DecompositionModel;
}

export const STANDARD_MODELS: Record<string, string[]> = {
  TWO_FACTOR: ["VOLUME", "PRICE"],
  THREE_FACTOR: ["VOLUME", "PRICE", "MIX"],
  FOUR_FACTOR: ["VOLUME", "PRICE", "MIX", "FX"],
  FIVE_FACTOR: ["VOLUME", "PRICE", "MIX", "FX", "CALENDAR"],
};

export const INDUSTRY_MODELS: Record<string, { model: DecompositionModel; factors: string[] }> = {
  airlines:     { model: "CUSTOM", factors: ["ASK", "LOAD_FACTOR", "YIELD", "FX", "MIX"] },
  banking:      { model: "CUSTOM", factors: ["VOLUME", "RATE", "MIX", "PROVISION"] },
  insurance:    { model: "CUSTOM", factors: ["EXPOSURE", "RATE", "RETENTION", "MIX"] },
  saas:         { model: "CUSTOM", factors: ["NEW_LOGO", "EXPANSION", "CONTRACTION", "CHURN", "PRICE"] },
  itservices:   { model: "CUSTOM", factors: ["UTILIZATION", "BILL_RATE", "HEADCOUNT", "MIX"] },
  pharma:       { model: "CUSTOM", factors: ["VOLUME", "PRICE", "MIX", "GTN"] },
  retail:       { model: "CUSTOM", factors: ["COMP_SALES", "NEW_STORES", "PRICE", "MIX"] },
  igaming:      { model: "CUSTOM", factors: ["ACTIVE_PLAYERS", "STAKES", "MARGIN", "MIX"] },
  energy:       { model: "CUSTOM", factors: ["VOLUME", "COMMODITY_PRICE", "SPREAD", "MIX"] },
  manufacturing:{ model: "CUSTOM", factors: ["UNITS", "PRICE", "YIELD", "MIX"] },
  finserv:      { model: "CUSTOM", factors: ["AUM", "FEE_RATE", "PERFORMANCE", "MIX"] },
  cpg:          { model: "CUSTOM", factors: ["VOLUME", "PRICE", "MIX", "TRADE_SPEND"] },
};

export function getModelForIndustry(industryId: string): { model: DecompositionModel; factors: string[] } {
  const custom = INDUSTRY_MODELS[industryId.toLowerCase()];
  if (custom) return custom;
  return { model: "THREE_FACTOR", factors: STANDARD_MODELS.THREE_FACTOR };
}

export interface RevenueLineData {
  entityId: string;
  buId: string;
  periodKey: string;
  revenue: number;
  volume: number;
  price: number;
  mix?: number;
}

export function decomposeVariance(
  actual: RevenueLineData,
  budget: RevenueLineData,
  model: DecompositionModel = "THREE_FACTOR"
): DecompositionResult {
  const totalVariance = actual.revenue - budget.revenue;
  const factors: DecompositionFactor[] = [];

  // Volume effect: (Actual Volume - Budget Volume) x Budget Price
  const volEffect = (actual.volume - budget.volume) * (budget.price || 1);
  factors.push({ name: "VOLUME", order: 1, value: volEffect });

  // Price effect: (Actual Price - Budget Price) x Budget Volume
  const priceEffect = (actual.price - budget.price) * (budget.volume || 1);
  factors.push({ name: "PRICE", order: 2, value: priceEffect });

  if (model !== "TWO_FACTOR") {
    // Mix/interaction: residual after volume + price
    const mixEffect = totalVariance - volEffect - priceEffect;
    factors.push({ name: "MIX", order: 3, value: mixEffect });
  }

  const factorSum = factors.reduce((s, f) => s + f.value, 0);
  const residual = totalVariance - factorSum;

  return {
    entityId: actual.entityId,
    buId: actual.buId,
    periodKey: actual.periodKey,
    totalVariance,
    factors,
    residual,
    modelUsed: model,
  };
}

export function decomposeVarianceBatch(
  actuals: RevenueLineData[],
  budgets: Map<string, RevenueLineData>,
  model: DecompositionModel = "THREE_FACTOR"
): DecompositionResult[] {
  return actuals.map((a) => {
    const key = `${a.entityId}|${a.buId}|${a.periodKey}`;
    const b = budgets.get(key) || { entityId: a.entityId, buId: a.buId, periodKey: a.periodKey, revenue: 0, volume: 0, price: 0 };
    return decomposeVariance(a, b, model);
  });
}

export function validateDecomposition(result: DecompositionResult): { valid: boolean; residualPct: number } {
  const residualPct = result.totalVariance !== 0
    ? Math.abs(result.residual / result.totalVariance) * 100
    : (result.residual === 0 ? 0 : 100);
  return { valid: residualPct < 0.01, residualPct };
}
