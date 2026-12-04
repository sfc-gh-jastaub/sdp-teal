// ═══════════════════════════════════════════════════════════════
// v5.0 W7: AI Explainability — Feature Importance + Rationale
// ═══════════════════════════════════════════════════════════════

export interface ExplainabilityOutput {
  rationale: string;
  featureImportance: Record<string, number>;
  referenceData: Record<string, unknown>;
}

export function generateRationale(
  suggestionType: string,
  currentValue: number,
  suggestedValue: number,
  factors: Record<string, number>,
  context: Record<string, unknown> = {}
): string {
  const delta = suggestedValue - currentValue;
  const deltaPct = currentValue !== 0 ? (delta / Math.abs(currentValue)) * 100 : 0;
  const direction = delta > 0 ? "increase" : "decrease";

  const topFactors = Object.entries(factors)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3)
    .map(([name, weight]) => `${name.replace(/_/g, " ")} (${(weight * 100).toFixed(0)}%)`);

  const factorStr = topFactors.join(", ");

  switch (suggestionType) {
    case "FORECAST":
      return `AI forecasts a ${Math.abs(deltaPct).toFixed(1)}% ${direction} based on: ${factorStr}. The model analyzed ${context.dataPoints || "historical"} data points across ${context.periods || "multiple"} periods.`;
    case "ANOMALY":
      return `Anomaly detected: current value deviates significantly from expected range. Key drivers: ${factorStr}. Suggested correction brings the value within ${context.stdDevs || "2"} standard deviations.`;
    case "OPTIMIZATION":
      return `Optimization opportunity: ${direction} of ${Math.abs(deltaPct).toFixed(1)}% suggested to improve ${context.targetKpi || "plan accuracy"}. Factors: ${factorStr}.`;
    case "SCENARIO":
      return `Scenario analysis suggests ${direction} based on ${factorStr}. This reflects ${context.scenarioName || "the selected scenario"} assumptions.`;
    default:
      return `AI suggests a ${Math.abs(deltaPct).toFixed(1)}% ${direction} based on: ${factorStr}.`;
  }
}

export function normalizeFeatureImportance(
  rawWeights: Record<string, number>
): Record<string, number> {
  const total = Object.values(rawWeights).reduce((s, v) => s + Math.abs(v), 0);
  if (total === 0) return rawWeights;
  const normalized: Record<string, number> = {};
  for (const [key, value] of Object.entries(rawWeights)) {
    normalized[key] = Math.abs(value) / total;
  }
  return normalized;
}

export function extractReferenceData(
  historicalValues: number[],
  periods: string[],
  metadata: Record<string, unknown> = {}
): Record<string, unknown> {
  const mean = historicalValues.reduce((s, v) => s + v, 0) / historicalValues.length;
  const variance = historicalValues.reduce((s, v) => s + (v - mean) ** 2, 0) / historicalValues.length;
  const stdDev = Math.sqrt(variance);

  return {
    dataPoints: historicalValues.length,
    periods: periods.length,
    mean: Math.round(mean * 100) / 100,
    stdDev: Math.round(stdDev * 100) / 100,
    min: Math.min(...historicalValues),
    max: Math.max(...historicalValues),
    trend: historicalValues.length >= 2
      ? (historicalValues[historicalValues.length - 1] - historicalValues[0]) / historicalValues[0]
      : 0,
    ...metadata,
  };
}
