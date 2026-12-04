// ═══════════════════════════════════════════════════════════════
// v5.0 W7: Confidence Scoring Pipeline
// Maps model outputs to standardized confidence scores + bands.
// ═══════════════════════════════════════════════════════════════

export type ConfidenceBand = "HIGH" | "MEDIUM" | "LOW";

export interface ConfidenceResult {
  score: number;         // 0.0 to 1.0
  band: ConfidenceBand;
  factors: Record<string, number>;
}

export function classifyConfidenceBand(score: number): ConfidenceBand {
  if (score >= 0.8) return "HIGH";
  if (score >= 0.5) return "MEDIUM";
  return "LOW";
}

export function scoreFromPredictionInterval(
  predictedValue: number,
  lowerBound: number,
  upperBound: number
): ConfidenceResult {
  if (predictedValue === 0) {
    return { score: 0, band: "LOW", factors: { zero_prediction: 1.0 } };
  }
  const ciWidth = upperBound - lowerBound;
  const ciPct = Math.abs(ciWidth / predictedValue);

  let score: number;
  if (ciPct < 0.10) score = 0.95;
  else if (ciPct < 0.15) score = 0.85;
  else if (ciPct < 0.25) score = 0.65;
  else if (ciPct < 0.50) score = 0.40;
  else score = 0.20;

  return {
    score,
    band: classifyConfidenceBand(score),
    factors: {
      prediction_interval_width: ciPct,
      interval_tightness: 1 - Math.min(ciPct, 1),
    },
  };
}

export function scoreFromAnomalyPValue(pValue: number): ConfidenceResult {
  const score = Math.max(0, Math.min(1, 1 - pValue));
  return {
    score,
    band: classifyConfidenceBand(score),
    factors: { p_value: pValue, statistical_significance: score },
  };
}

export function scoreFromLLMSelfAssessment(
  llmConfidence: number,
  factors: Record<string, number>
): ConfidenceResult {
  const clampedScore = Math.max(0, Math.min(1, llmConfidence));
  return {
    score: clampedScore,
    band: classifyConfidenceBand(clampedScore),
    factors,
  };
}

export function validateFeatureImportance(factors: Record<string, number>): {
  valid: boolean;
  sum: number;
  deviation: number;
} {
  const sum = Object.values(factors).reduce((s, v) => s + v, 0);
  const deviation = Math.abs(sum - 1.0);
  return { valid: deviation <= 0.01, sum, deviation };
}

export const CONFIDENCE_BAND_COLORS: Record<ConfidenceBand, { bg: string; fg: string; label: string }> = {
  HIGH: { bg: "#dcfce7", fg: "#166534", label: "High Confidence" },
  MEDIUM: { bg: "#fef3c7", fg: "#92400e", label: "Medium Confidence" },
  LOW: { bg: "#fee2e2", fg: "#991b1b", label: "Low Confidence" },
};
