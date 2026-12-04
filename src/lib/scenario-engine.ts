import { apiFetch } from "./api-fetch";

// ─── TYPES ───────────────────────────────────────────────────

export interface ScenarioAssumption {
  scenario_id: string;
  assumption_name: string;
  assumption_value: number;
  assumption_unit: string | null;
  dimension_filter: Record<string, string> | null;
}

export interface Scenario {
  id: string;
  assumptions: ScenarioAssumption[];
}

export interface BlendWeight {
  scenario_id: string;
  weight: number;
}

export interface BlendedResult {
  account_code: string;
  period: string;
  blended_value: number;
}

// ─── FETCH SCENARIOS ─────────────────────────────────────────

export async function fetchScenarios(): Promise<Scenario[]> {
  const res = await apiFetch<{ data: ScenarioAssumption[] }>("/api/scenarios/list");
  if (!res?.data) return [];

  // Group by scenario_id
  const grouped = new Map<string, ScenarioAssumption[]>();
  for (const a of res.data) {
    const arr = grouped.get(a.scenario_id) || [];
    arr.push(a);
    grouped.set(a.scenario_id, arr);
  }

  return Array.from(grouped.entries()).map(([id, assumptions]) => ({ id, assumptions }));
}

// ─── SERVER-SIDE BLEND ───────────────────────────────────────

export async function computeBlend(
  blendName: string,
  weights: BlendWeight[],
  accountCodes?: string[],
  periods?: string[]
): Promise<BlendedResult[]> {
  validateWeights(weights);

  const res = await apiFetch<{ data: BlendedResult[] }>("/api/scenarios/blend", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ blend_name: blendName, weights, account_codes: accountCodes, periods }),
  });

  return res?.data ?? [];
}

// ─── CLIENT-SIDE BLEND (fast path for <500 rows) ────────────

export function blendLocal(
  scenarioValues: Map<string, Map<string, number>>,
  weights: BlendWeight[]
): Map<string, number> {
  validateWeights(weights);

  const result = new Map<string, number>();
  for (const { scenario_id, weight } of weights) {
    const values = scenarioValues.get(scenario_id);
    if (!values) continue;
    for (const [key, amount] of values) {
      result.set(key, (result.get(key) ?? 0) + amount * weight);
    }
  }
  return result;
}

// ─── VALIDATION ──────────────────────────────────────────────

function validateWeights(weights: BlendWeight[]) {
  if (weights.length === 0) throw new Error("At least one scenario weight is required");
  const total = weights.reduce((sum, w) => sum + w.weight, 0);
  if (Math.abs(total - 1.0) > 0.01) {
    throw new Error(`Weights must sum to 1.0 (got ${total.toFixed(4)})`);
  }
}
