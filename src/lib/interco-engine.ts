"use client";

// ═══════════════════════════════════════════════════════════════
// Intercompany Elimination Engine — TEMPLATE LAYER
// Parameterised: receives IC config from industry file.
// Works for any multi-entity group (chemicals, CPG, insurance, PE).
// ═══════════════════════════════════════════════════════════════

export interface ICConfig {
  entityPairs: [string, string][];
  icRevenueAccounts: string[];
  icCostAccounts: string[];
  marginTreatment: "eliminate_full" | "eliminate_margin_only";
  matchingTolerance: number;
}

export interface ICElimination {
  sellerEntity: string;
  buyerEntity: string;
  icRevenue: number;
  icCost: number;
  matchStatus: "MATCHED" | "UNMATCHED";
  variance: number;
  variancePct: number;
  eliminationJournal: { drRevenueAmount: number; crCostAmount: number };
}

export interface PnLData {
  [lineItem: string]: number;
}

export function calculateICEliminations(
  config: ICConfig,
  entityRevenues: Record<string, number>,
  entityCosts: Record<string, number>,
): {
  eliminations: ICElimination[];
  totalICRevenue: number;
  totalICCost: number;
  matchedCount: number;
  unmatchedCount: number;
} {
  const eliminations: ICElimination[] = config.entityPairs.map(([seller, buyer]) => {
    const icRev = entityRevenues[`${seller}→${buyer}`] ?? 0;
    const icCost = entityCosts[`${seller}→${buyer}`] ?? 0;
    const variance = Math.abs(icRev - icCost);
    const variancePct = icRev > 0 ? (variance / icRev) * 100 : 0;
    const matched = variancePct <= (config.matchingTolerance * 100);

    return {
      sellerEntity: seller,
      buyerEntity: buyer,
      icRevenue: icRev,
      icCost: icCost,
      matchStatus: matched ? "MATCHED" as const : "UNMATCHED" as const,
      variance,
      variancePct,
      eliminationJournal: {
        drRevenueAmount: config.marginTreatment === "eliminate_full" ? icRev : icRev - icCost,
        crCostAmount: config.marginTreatment === "eliminate_full" ? icCost : 0,
      },
    };
  });

  return {
    eliminations,
    totalICRevenue: eliminations.reduce((s, e) => s + e.icRevenue, 0),
    totalICCost: eliminations.reduce((s, e) => s + e.icCost, 0),
    matchedCount: eliminations.filter(e => e.matchStatus === "MATCHED").length,
    unmatchedCount: eliminations.filter(e => e.matchStatus === "UNMATCHED").length,
  };
}

export function applyEliminations(
  buPnLs: Record<string, PnLData>,
  eliminations: ICElimination[],
): PnLData {
  const consolidated: PnLData = {};
  for (const bu of Object.keys(buPnLs)) {
    for (const [line, val] of Object.entries(buPnLs[bu])) {
      consolidated[line] = (consolidated[line] ?? 0) + val;
    }
  }
  const totalElimRevenue = eliminations.reduce((s, e) => s + e.eliminationJournal.drRevenueAmount, 0);
  const totalElimCost = eliminations.reduce((s, e) => s + e.eliminationJournal.crCostAmount, 0);
  consolidated["Revenue"] = (consolidated["Revenue"] ?? 0) - totalElimRevenue;
  consolidated["COGS"] = (consolidated["COGS"] ?? 0) + totalElimCost;
  consolidated["Gross Profit"] = (consolidated["Revenue"] ?? 0) - Math.abs(consolidated["COGS"] ?? 0);
  consolidated["EBITDA"] = (consolidated["Gross Profit"] ?? 0) - Math.abs(consolidated["OpEx"] ?? 0);
  consolidated["Net Income"] = (consolidated["EBITDA"] ?? 0) - Math.abs(consolidated["D&A"] ?? 0) - Math.abs(consolidated["Financial Items"] ?? 0) - Math.abs(consolidated["Tax"] ?? 0);
  return consolidated;
}
