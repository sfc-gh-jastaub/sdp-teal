"use client";

// ═══════════════════════════════════════════════════════════════
// Multi-BU Consolidation Engine — TEMPLATE LAYER
// Parameterised: receives BU list, entity map, adjustment types.
// Works for any multi-BU group (chemicals, insurance, retail, tech).
// ═══════════════════════════════════════════════════════════════

import { ICElimination, PnLData } from "./interco-engine";

export interface ConsolidationConfig {
  businessUnits: string[];
  buEntityMap: Record<string, string[]>;
  adjustmentTypes: ("interco" | "fx" | "corporate_alloc" | "minority")[];
  reportingCurrency: string;
  bridgeChartLines: string[];
}

export interface BridgeStep {
  label: string;
  value: number;
  type: "positive" | "negative" | "total";
}

export interface ConsolidatedResult {
  buPnLs: Record<string, PnLData>;
  adjustments: {
    intercoElimination: PnLData;
    fxTranslation: PnLData;
    corporateAllocation: PnLData;
  };
  groupPnL: PnLData;
  bridgeData: Record<string, BridgeStep[]>;
}

export function consolidate(
  config: ConsolidationConfig,
  buPnLs: Record<string, PnLData>,
  icEliminations: ICElimination[],
): ConsolidatedResult {
  const totalElimRevenue = icEliminations.reduce((s, e) => s + e.eliminationJournal.drRevenueAmount, 0);
  const totalElimCost = icEliminations.reduce((s, e) => s + e.eliminationJournal.crCostAmount, 0);

  const intercoAdj: PnLData = {
    "Revenue": -totalElimRevenue,
    "COGS": totalElimCost,
    "Gross Profit": -totalElimRevenue + totalElimCost,
    "EBITDA": -totalElimRevenue + totalElimCost,
    "Net Income": -totalElimRevenue + totalElimCost,
  };

  const fxAdj: PnLData = {};
  const corpAdj: PnLData = {};
  config.bridgeChartLines.forEach(line => { fxAdj[line] = 0; corpAdj[line] = 0; });

  const groupPnL: PnLData = {};
  for (const bu of config.businessUnits) {
    const pnl = buPnLs[bu] ?? {};
    for (const [line, val] of Object.entries(pnl)) {
      groupPnL[line] = (groupPnL[line] ?? 0) + val;
    }
  }
  for (const [line, val] of Object.entries(intercoAdj)) {
    groupPnL[line] = (groupPnL[line] ?? 0) + val;
  }
  for (const [line, val] of Object.entries(fxAdj)) {
    groupPnL[line] = (groupPnL[line] ?? 0) + val;
  }

  const bridgeData: Record<string, BridgeStep[]> = {};
  for (const line of config.bridgeChartLines) {
    const steps: BridgeStep[] = [];
    for (const bu of config.businessUnits) {
      const val = buPnLs[bu]?.[line] ?? 0;
      steps.push({ label: bu, value: val, type: val >= 0 ? "positive" : "negative" });
    }
    if (config.adjustmentTypes.includes("interco")) {
      const elimVal = intercoAdj[line] ?? 0;
      if (elimVal !== 0) steps.push({ label: "IC Elimination", value: elimVal, type: elimVal >= 0 ? "positive" : "negative" });
    }
    if (config.adjustmentTypes.includes("fx")) {
      const fxVal = fxAdj[line] ?? 0;
      if (fxVal !== 0) steps.push({ label: "FX Translation", value: fxVal, type: fxVal >= 0 ? "positive" : "negative" });
    }
    steps.push({ label: "Group", value: groupPnL[line] ?? 0, type: "total" });
    bridgeData[line] = steps;
  }

  return {
    buPnLs,
    adjustments: { intercoElimination: intercoAdj, fxTranslation: fxAdj, corporateAllocation: corpAdj },
    groupPnL,
    bridgeData,
  };
}
