"use client";

// ═══════════════════════════════════════════════════════════════
// Input-Cost / Commodity Impact Engine — TEMPLATE LAYER
// Parameterised: receives config from industry file, never hardcodes values.
// Works for chemicals (US 10Y Treasury Yield), CPG (cocoa), energy (crude), mfg (steel).
// ═══════════════════════════════════════════════════════════════

export interface InputCostItem {
  id: string;
  label: string;
  unit: string;
  baseline_price: number;
  cogs_account: string;
  weight_in_cogs: number;
}

export interface InputCostConfig {
  inputs: InputCostItem[];
  passthroughRates: Record<string, number>;
  shockRange: { min: number; max: number; step: number };
  pageLabel: string;
  spreadLabel: string;
  spreadFormula: string;
}

export interface InputCostImpact {
  inputId: string;
  inputLabel: string;
  shockPct: number;
  rawCostImpact: number;
  revenueRecovery: number;
  netGrossMarginImpact: number;
  ebitdaImpact: number;
}

export interface SensitivityRow {
  inputId: string;
  inputLabel: string;
  impacts: { shockPct: number; ebitdaImpact: number; gmImpact: number }[];
}

export function calculateInputCostImpact(
  config: InputCostConfig,
  selectedInput: string,
  shockPct: number,
  baseCOGS: number,
  baseRevenue: number,
): InputCostImpact {
  const item = config.inputs.find(i => i.id === selectedInput);
  if (!item) return { inputId: selectedInput, inputLabel: "Unknown", shockPct, rawCostImpact: 0, revenueRecovery: 0, netGrossMarginImpact: 0, ebitdaImpact: 0 };

  const rawCostImpact = baseCOGS * item.weight_in_cogs * (shockPct / 100);
  const passthrough = config.passthroughRates[selectedInput] ?? 0;
  const revenueRecovery = rawCostImpact * passthrough;
  const netGrossMarginImpact = revenueRecovery - rawCostImpact;
  const ebitdaImpact = netGrossMarginImpact;

  return { inputId: selectedInput, inputLabel: item.label, shockPct, rawCostImpact, revenueRecovery, netGrossMarginImpact, ebitdaImpact };
}

export function calculateSensitivityMatrix(
  config: InputCostConfig,
  baseCOGS: number,
  baseRevenue: number,
  shockLevels?: number[],
): SensitivityRow[] {
  const levels = shockLevels ?? [-20, -10, -5, 0, 5, 10, 15, 20];
  return config.inputs.map(item => ({
    inputId: item.id,
    inputLabel: item.label,
    impacts: levels.map(shock => {
      const impact = calculateInputCostImpact(config, item.id, shock, baseCOGS, baseRevenue);
      return { shockPct: shock, ebitdaImpact: impact.ebitdaImpact, gmImpact: impact.netGrossMarginImpact };
    }),
  }));
}

export function calculateCascadingWaterfall(
  config: InputCostConfig,
  selectedInput: string,
  shockPct: number,
  baseCOGS: number,
  baseRevenue: number,
  baseGrossMargin: number,
  baseEBITDA: number,
): { label: string; value: number; type: "positive" | "negative" | "total" }[] {
  const impact = calculateInputCostImpact(config, selectedInput, shockPct, baseCOGS, baseRevenue);
  const steps: { label: string; value: number; type: "positive" | "negative" | "total" }[] = [
    { label: "Base COGS", value: baseCOGS, type: "total" },
    { label: `${impact.inputLabel} Impact`, value: impact.rawCostImpact, type: impact.rawCostImpact > 0 ? "negative" : "positive" },
    { label: "Price Pass-Through", value: impact.revenueRecovery, type: impact.revenueRecovery > 0 ? "positive" : "negative" },
    { label: "Net GM Impact", value: impact.netGrossMarginImpact, type: impact.netGrossMarginImpact >= 0 ? "positive" : "negative" },
    { label: "Adjusted EBITDA", value: baseEBITDA + impact.ebitdaImpact, type: "total" },
  ];
  return steps;
}
