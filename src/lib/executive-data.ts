// Shared executive demo data layer — powered by data-cube + IndustryConfig

import { generateRevenueCube, generatePeriods, queryCube, computeKpisFromCube, isAll, CubeQuery } from "./data-cube";
import { CONFIG } from "./industry-config-data";
import { queryStatements } from "./statement-cube";

// Legacy interface kept for card-registry backward compat
export interface ExecutiveKpis {
  totalCapexB: number;           // actually: total revenue in billions
  totalCapexSparkData: number[];
  renewablesGw: number;          // actually: gross margin %
  renewablesGwSparkData: number[];
  co2Mt: number;                 // actually: EBIT margin %
  co2SparkData: number[];
  greenSharePct: number;         // actually: forecast accuracy %
  greenShareSparkData: number[];
  monthlyAvgM: number;
  initiatives: number;
  regions: number;
  revGrowthPct?: number;         // plan revenue vs current-year forecast
}

// BU → Entity mapping from IndustryConfig
export const PRODUCT_LINE_TO_PILLAR: Record<string, string> = CONFIG.buEntity;

// Cube-powered KPI computation
let _cube: ReturnType<typeof generateRevenueCube> | null = null;
let _periods: ReturnType<typeof generatePeriods> | null = null;

function getCube() {
  if (!_periods) _periods = generatePeriods();
  if (!_cube) _cube = generateRevenueCube(_periods);
  return { cube: _cube, periods: _periods };
}

// KPIs from the statement cube (synchronous, always available) — plan version (aop-fy26).
// Region filter scales by CONFIG.financials.regionShares (the statement cube is entity × BU).
const VERSION_SEQ = ["prior-year", "actuals", "reforecast-q3", "aop-fy26"];
export function computeExecutiveKpis(segment: string, initiative: string, region: string): ExecutiveKpis {
  const { periods } = getCube();
  const filter = (version: string) => queryStatements({
    entities: segment === "ALL" ? ["ALL"] : [segment],
    brands: initiative === "ALL" ? ["ALL"] : [initiative],
    version,
  });
  const regionShare = region === "ALL" ? 1 : (CONFIG.financials.regionShares[region] ?? 1 / CONFIG.dimensions.quaternary.values.length);
  const byVersion = VERSION_SEQ.map(v => filter(v));
  const plan = byVersion[3], fcst = byVersion[2];
  const rev = (plan.rev || 0) * regionShare;
  const pct = (st: Record<string, number>, id: string) => (st.rev ? (st[id] || 0) / st.rev * 100 : 0);
  const r1 = (x: number) => Math.round(x * 10) / 10;

  const buCount = initiative === "ALL" ? CONFIG.dimensions.secondary.values.filter(bu => segment === "ALL" || (CONFIG.financials.buEntityShares[bu]?.[segment] ?? 0) > 0).length : 1;

  return {
    totalCapexB: Math.round(rev / 1e9 * 100) / 100,
    totalCapexSparkData: byVersion.map(st => Math.round((st.rev || 0) * regionShare / 1e9 * 100) / 100),
    renewablesGw: r1(pct(plan, "gp")),
    renewablesGwSparkData: byVersion.map(st => r1(pct(st, "gp"))),
    co2Mt: r1(pct(plan, "ebit")),
    co2SparkData: byVersion.map(st => r1(pct(st, "ebit"))),
    greenSharePct: 93.8,
    greenShareSparkData: [90, 91, 92, 93, 93.5, 93.8],
    monthlyAvgM: Math.round(rev / 12 / 1e6),
    initiatives: buCount,
    regions: region === "ALL" ? CONFIG.dimensions.quaternary.values.length : 1,
    revGrowthPct: fcst.rev ? r1(((plan.rev || 0) / fcst.rev - 1) * 100) : 0,
  };
}

export function getAvailableDimensions(segment: string, initiative: string, region: string) {
  const { cube } = getCube();

  const query: CubeQuery = {
    entities: segment === "ALL" ? ["ALL"] : [segment],
    bus: initiative === "ALL" ? ["ALL"] : [initiative],
    categories: region === "ALL" ? ["ALL"] : [region],
    channels: ["ALL"],
  };

  const filtered = queryCube(cube, query);

  return {
    segments: [...new Set(filtered.map(c => c.entity))].sort(),
    initiatives: [...new Set(filtered.map(c => c.bu))].sort(),
    regions: [...new Set(filtered.map(c => c.category))].sort(),
  };
}
