// ═══════════════════════════════════════════════════════════════
// v5.0 W1: Client-Side FX Engine
// Translation, triangulation, and CTA computation for the browser.
// Server-side proc (PROC_TRANSLATE_CURRENCY) is the canonical
// source; this module provides client-side preview and fallback.
// ═══════════════════════════════════════════════════════════════

import type { FxRateType, TranslationRules } from "../industry-config";

export interface FxRate {
  fromCurrency: string;
  toCurrency: string;
  rateTypeId: FxRateType;
  periodKey: string;
  rate: number;
  inverseRate: number;
  source: string;
}

export interface FxRateStore {
  rates: FxRate[];
}

export interface TranslationResult {
  originalAmount: number;
  translatedAmount: number;
  rate: number;
  rateSource: "DIRECT" | "INVERSE" | "TRIANGULATED" | "IDENTITY" | "FALLBACK";
  fromCurrency: string;
  toCurrency: string;
  rateType: FxRateType;
  periodKey: string;
}

export interface CTAResult {
  periodKey: string;
  entityId: string;
  ctaAmount: number;
  closingBSTranslated: number;
  openingBSTranslated: number;
  isMovementsTranslated: number;
}

// Look up rate from a flat array; returns null if not found
function findRate(
  store: FxRateStore,
  from: string,
  to: string,
  rateType: FxRateType,
  period: string
): number | null {
  const match = store.rates.find(
    (r) =>
      r.fromCurrency === from &&
      r.toCurrency === to &&
      r.rateTypeId === rateType &&
      r.periodKey === period
  );
  return match ? match.rate : null;
}

export function lookupRate(
  store: FxRateStore,
  from: string,
  to: string,
  rateType: FxRateType,
  period: string,
  pivotCurrency: string = "USD"
): { rate: number; source: TranslationResult["rateSource"] } {
  if (from === to) return { rate: 1.0, source: "IDENTITY" };

  // Direct
  const direct = findRate(store, from, to, rateType, period);
  if (direct !== null) return { rate: direct, source: "DIRECT" };

  // Inverse
  const inverse = findRate(store, to, from, rateType, period);
  if (inverse !== null && inverse !== 0) return { rate: 1 / inverse, source: "INVERSE" };

  // Triangulation via pivot — try direct and inverse for each leg
  let leg1 = findRate(store, from, pivotCurrency, rateType, period);
  if (leg1 === null) {
    const inv = findRate(store, pivotCurrency, from, rateType, period);
    if (inv !== null && inv !== 0) leg1 = 1 / inv;
  }
  let leg2 = findRate(store, pivotCurrency, to, rateType, period);
  if (leg2 === null) {
    const inv = findRate(store, to, pivotCurrency, rateType, period);
    if (inv !== null && inv !== 0) leg2 = 1 / inv;
  }
  if (leg1 !== null && leg2 !== null) {
    return { rate: leg1 * leg2, source: "TRIANGULATED" };
  }

  return { rate: 1.0, source: "FALLBACK" };
}

export function translateValue(
  amount: number,
  from: string,
  to: string,
  rateType: FxRateType,
  period: string,
  store: FxRateStore,
  pivotCurrency: string = "USD"
): TranslationResult {
  const { rate, source } = lookupRate(store, from, to, rateType, period, pivotCurrency);
  return {
    originalAmount: amount,
    translatedAmount: amount * rate,
    rate,
    rateSource: source,
    fromCurrency: from,
    toCurrency: to,
    rateType,
    periodKey: period,
  };
}

export function getRateTypeForAccount(
  accountType: "IS" | "BS" | "CF",
  statementSection: string,
  rules: TranslationRules
): FxRateType {
  if (accountType === "IS") return rules.incomeStatement;
  if (accountType === "CF") return rules.cashFlow;

  // BS accounts
  const monetarySections = ["Cash", "Receivables", "Payables", "Debt", "Current Assets", "Current Liabilities"];
  const equitySections = ["Equity", "Retained Earnings", "Capital"];

  if (equitySections.some((s) => statementSection.includes(s))) {
    return rules.equity;
  }
  if (monetarySections.some((s) => statementSection.includes(s))) {
    return rules.balanceSheetMonetary;
  }
  return rules.balanceSheetNonMonetary;
}

export function computeCTA(
  openingBSLocal: number,
  closingBSLocal: number,
  isMovementsLocal: number,
  openingRate: number,
  closingRate: number,
  averageRate: number
): number {
  const closingBSTranslated = closingBSLocal * closingRate;
  const openingBSTranslated = openingBSLocal * openingRate;
  const isMovementsTranslated = isMovementsLocal * averageRate;
  return closingBSTranslated - openingBSTranslated - isMovementsTranslated;
}

export function computeRevaluation(
  localAmount: number,
  originalRate: number,
  closingRate: number
): number {
  return localAmount * (closingRate - originalRate);
}

export function computeFxEffect(
  currentYearRevenue: number,
  priorYearRate: number,
  currentYearRate: number
): number {
  return currentYearRevenue * (currentYearRate - priorYearRate);
}
