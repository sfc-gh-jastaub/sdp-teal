// ═══════════════════════════════════════════════════════════════
// DATA CUBE — v3.0: Server-first with local fallback
// Primary source: Snowflake CUBE_FACT table via API routes
// Fallback: Client-side generation (v2.0 logic, renamed with _local suffix)
// All types and utility functions preserved for component compatibility.
//
// All industry-varying weights/rates sourced from IndustryConfig.
// ═══════════════════════════════════════════════════════════════

import { LEGAL_ENTITIES, BUSINESS_UNITS, PRODUCT_LINES, CHANNELS, BU_PRODUCTS, CURRENCY_CODE } from "./planning-constants";
import { queryStatements as _queryStatements } from "./statement-cube";
import { apiFetch } from "@/lib/api-fetch";
import { CONFIG } from "./industry-config-data";

// ─── TYPES ───────────────────────────────────────────────────

export interface CubeCell {
  entity: string;
  bu: string;
  category: string;
  channel: string;
  period: string;
  cases: number;
  nrp: number;
  revenue: number;
  cogs: number;
  grossProfit: number;
  opex: number;
  headcount: number;
  currency_code?: string;
}

export type DataCube = CubeCell[];

export interface CubeQuery {
  entities: string[];
  bus: string[];
  categories: string[];
  channels: string[];
}

export interface AggregatedRow {
  key: string;
  label: string;
  values: Record<string, number>;
  cases?: Record<string, number>;
  nrp?: Record<string, number>;
}

// ─── DIMENSION SHORTHANDS (from planning-constants) ──────────
const _entities = LEGAL_ENTITIES.filter(e => e !== "ALL");
const _bus = BUSINESS_UNITS.filter(b => b !== "ALL");
const _channels = CHANNELS.filter(ch => ch !== "ALL");

// ─── MULTIPLIERS (from IndustryConfig) ───────────────────────

const MARKET_WEIGHTS: Record<string, Record<string, number>> = CONFIG.financials.buEntityShares;

// Per-BU product volume share
const BU_PRODUCT_VOLUME_SHARE: Record<string, Record<string, number>> = {};
for (const [bu, products] of Object.entries(BU_PRODUCTS)) {
  BU_PRODUCT_VOLUME_SHARE[bu] = {};
  const share = 1.0 / products.length;
  for (const p of products) {
    BU_PRODUCT_VOLUME_SHARE[bu][p] = products.length === 1 ? 1.0 : (p === products[0] ? 0.55 : 0.45 / (products.length - 1));
  }
}

// Product NRP multiplier
const CATEGORY_PRICE_MULTIPLIER: Record<string, number> = {};
for (const products of Object.values(BU_PRODUCTS)) {
  for (const p of products) {
    CATEGORY_PRICE_MULTIPLIER[p] = 1.0;
  }
}

// Channel weights from config
const CHANNEL_VOLUME_WEIGHT: Record<string, number> = CONFIG.financials.channelSplits;

const CHANNEL_PRICE_MULTIPLIER: Record<string, number> = Object.fromEntries(
  _channels.map(ch => [ch, 1.0])
);

// Regional seasonality from config
const ENTITY_SEASONALITY: Record<string, number[]> = CONFIG.seasonality.byEntity || {};

// PxQ data from config
const PXQ_DATA: Record<string, { monthlyVolume: number; unitPrice: number; seasonality: number[] }> = CONFIG.pxqData;

// Cost ratios from config
const BRAND_COGS_PCT: Record<string, number> = CONFIG.financials.buCogsPct;

const BRAND_OPEX_PCT: Record<string, number> = CONFIG.financials.buOpexPct;

// HC per 100M revenue — derive from config headcount
const _defaultHcPer100M = (CONFIG.headcount.baseHc / (CONFIG.financials.baseRevenue / 100_000_000));
const BRAND_HC_PER_100M: Record<string, number> = Object.fromEntries(
  _bus.map(bu => [bu, _defaultHcPer100M])
);

// ─── CUBE GENERATION ─────────────────────────────────────────

export function generatePeriods(): { key: string; label: string; isActual: boolean; fiscalYear: string }[] {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const periods: { key: string; label: string; isActual: boolean; fiscalYear: string }[] = [];
  for (let offset = 0; offset < 18; offset++) {
    const date = new Date(currentYear, currentMonth - 6 + offset, 1);
    const y = date.getFullYear();
    const m = date.getMonth();
    periods.push({
      key: `${y}-${String(m + 1).padStart(2, "0")}`,
      label: `${monthNames[m]} ${String(y).slice(2)}`,
      isActual: date < new Date(currentYear, currentMonth, 1),
      fiscalYear: `FY${String(y).slice(2)}`,
    });
  }
  return periods;
}

// v2.0 client-side generation (FALLBACK only — server is PRIMARY)
export function generateRevenueCube_local(periods: { key: string }[]): DataCube {
  const cube: DataCube = [];

  for (const bu of _bus) {
    const pxq = PXQ_DATA[bu];
    if (!pxq) {
      console.error(`[DATA-CUBE] PXQ_DATA missing key "${bu}"`);
      continue;
    }

    const buProducts = BU_PRODUCTS[bu] || [];

    for (const entity of _entities) {
      const marketWt = MARKET_WEIGHTS[bu]?.[entity];
      if (marketWt === undefined || marketWt === 0) continue;

      for (const category of buProducts) {
        const catVol = BU_PRODUCT_VOLUME_SHARE[bu]?.[category] ?? 0.5;
        const catPrice = CATEGORY_PRICE_MULTIPLIER[category] || 1.0;

        for (const channel of _channels) {
          const chanVol = CHANNEL_VOLUME_WEIGHT[channel] || 0.25;
          const chanPrice = CHANNEL_PRICE_MULTIPLIER[channel] || 1.0;

          for (const period of periods) {
            const monthIdx = parseInt(period.key.slice(5)) - 1;
            const buSeason = pxq.seasonality[monthIdx] || 1.0;
            const entitySeason = ENTITY_SEASONALITY[entity]?.[monthIdx] ?? 1.0;
            const season = buSeason * entitySeason;

            const cases = Math.round(pxq.monthlyVolume * marketWt * catVol * chanVol * season);
            const nrp = Math.round(pxq.unitPrice * catPrice * chanPrice * 100) / 100;
            const revenue = Math.round(cases * nrp);
            const cogs = Math.round(revenue * (BRAND_COGS_PCT[bu] || 0.37));
            const grossProfit = revenue - cogs;
            const opex = Math.round(revenue * (BRAND_OPEX_PCT[bu] || 0.25));
            const headcount = Math.round(revenue / 1_000_000 * (BRAND_HC_PER_100M[bu] || 160) / 100);

            cube.push({ entity, bu, category, channel, period: period.key, cases, nrp, revenue, cogs, grossProfit, opex, headcount });
          }
        }
      }
    }
  }

  return cube;
}

// ─── QUERY & AGGREGATION ─────────────────────────────────────

export function isAll(selection: string[]): boolean {
  return selection.length === 0 || (selection.length === 1 && selection[0] === "ALL");
}

export function queryCube_local(cube: DataCube, query: CubeQuery): DataCube {
  return cube.filter(cell => {
    if (!isAll(query.entities) && !query.entities.includes(cell.entity)) return false;
    if (!isAll(query.bus) && !query.bus.includes(cell.bu)) return false;
    if (!isAll(query.categories) && !query.categories.includes(cell.category)) return false;
    if (!isAll(query.channels) && !query.channels.includes(cell.channel)) return false;
    return true;
  });
}

export type GroupByDim = "entity" | "bu" | "category" | "channel";

export function aggregateByDimension_local(
  cells: DataCube,
  groupBy: GroupByDim,
  metric: "revenue" | "cases" | "cogs" | "grossProfit" | "opex" | "headcount" = "revenue"
): AggregatedRow[] {
  const grouped: Record<string, Record<string, number>> = {};
  const casesGrouped: Record<string, Record<string, number>> = {};
  const priceGrouped: Record<string, Record<string, { totalRev: number; totalCases: number }>> = {};

  for (const cell of cells) {
    const key = cell[groupBy];
    if (!grouped[key]) {
      grouped[key] = {};
      casesGrouped[key] = {};
      priceGrouped[key] = {};
    }
    grouped[key][cell.period] = (grouped[key][cell.period] || 0) + cell[metric];
    casesGrouped[key][cell.period] = (casesGrouped[key][cell.period] || 0) + cell.cases;
    if (!priceGrouped[key][cell.period]) priceGrouped[key][cell.period] = { totalRev: 0, totalCases: 0 };
    priceGrouped[key][cell.period].totalRev += cell.revenue;
    priceGrouped[key][cell.period].totalCases += cell.cases;
  }

  return Object.entries(grouped).map(([key, values]) => ({
    key,
    label: key,
    values,
    cases: casesGrouped[key],
    nrp: Object.fromEntries(
      Object.entries(priceGrouped[key] || {}).map(([p, v]) => [p, v.totalCases > 0 ? Math.round(v.totalRev / v.totalCases * 100) / 100 : 0])
    ),
  }));
}

export function aggregateTotal(
  cells: DataCube,
  metric: "revenue" | "cases" | "cogs" | "grossProfit" | "opex" | "headcount" = "revenue"
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const cell of cells) {
    totals[cell.period] = (totals[cell.period] || 0) + cell[metric];
  }
  return totals;
}

export interface CubeKpis {
  totalRevenue: number;
  totalCases: number;
  avgUnitPrice: number;
  grossMarginPct: number;
  ebitMarginPct: number;
  totalHeadcount: number;
  totalCOGS: number;
  totalOpEx: number;
  totalGrossProfit: number;
}

export function computeKpisFromCube_local(cells: DataCube): CubeKpis {
  let totalRevenue = 0, totalCases = 0, totalCOGS = 0, totalGrossProfit = 0, totalOpEx = 0, totalHeadcount = 0;

  for (const cell of cells) {
    totalRevenue += cell.revenue;
    totalCases += cell.cases;
    totalCOGS += cell.cogs;
    totalGrossProfit += cell.grossProfit;
    totalOpEx += cell.opex;
    totalHeadcount += cell.headcount;
  }

  const avgUnitPrice = totalCases > 0 ? Math.round(totalRevenue / totalCases * 100) / 100 : 0;
  const grossMarginPct = totalRevenue > 0 ? Math.round(totalGrossProfit / totalRevenue * 1000) / 10 : 0;
  const ebit = totalGrossProfit - totalOpEx;
  const ebitMarginPct = totalRevenue > 0 ? Math.round(ebit / totalRevenue * 1000) / 10 : 0;

  return { totalRevenue, totalCases, avgUnitPrice, grossMarginPct, ebitMarginPct, totalHeadcount, totalCOGS, totalOpEx, totalGrossProfit };
}

// Format helpers
export function fmtCurrency(value: number): string {
  if (Math.abs(value) >= 1_000_000_000) return `${CURRENCY_CODE} ${(value / 1_000_000_000).toFixed(1)}B`;
  if (Math.abs(value) >= 1_000_000) return `${CURRENCY_CODE} ${(value / 1_000_000).toFixed(0)}M`;
  return `${CURRENCY_CODE} ${(value / 1_000).toFixed(0)}K`;
}

export const fmtEurB = fmtCurrency; // backward compat alias

export function fmtPct(value: number): string {
  return `${value.toFixed(1)}%`;
}

// ═══════════════════════════════════════════════════════════════
// v3.0 SPARSE STORAGE UTILITY
// ═══════════════════════════════════════════════════════════════

export function densifySlice(
  sparse: CubeCell[],
  allEntities: string[],
  allBUs: string[],
  allPeriods: string[]
): CubeCell[] {
  const existing = new Set(
    sparse.map(c => `${c.entity}|${c.bu}|${c.period}`)
  );

  const dense = [...sparse];
  for (const entity of allEntities) {
    for (const bu of allBUs) {
      for (const period of allPeriods) {
        const key = `${entity}|${bu}|${period}`;
        if (!existing.has(key)) {
          dense.push({
            entity, bu, category: "ALL", channel: "ALL", period,
            cases: 0, nrp: 0, revenue: 0, cogs: 0,
            grossProfit: 0, opex: 0, headcount: 0,
          });
        }
      }
    }
  }
  return dense;
}

// ═══════════════════════════════════════════════════════════════
// v3.0 SERVER-FIRST FETCH FUNCTIONS
// ═══════════════════════════════════════════════════════════════

export async function fetchCubeSlice(query: CubeQuery, version: string = "actuals", currency?: string): Promise<DataCube> {
  try {
    const params = new URLSearchParams({ version });
    if (currency) params.set("currency", currency);
    if (!isAll(query.entities)) params.set("entities", query.entities.join(","));
    if (!isAll(query.bus)) params.set("bus", query.bus.join(","));
    if (!isAll(query.categories)) params.set("categories", query.categories.join(","));
    if (!isAll(query.channels)) params.set("channels", query.channels.join(","));

    const response = await apiFetch<{ data: CubeCell[] }>(`/api/cube/query?${params.toString()}`);
    if (response?.data && response.data.length > 0) return response.data;
  } catch (err: any) {
    console.error("[DATA-CUBE] fetchCubeSlice failed, falling back to local:", err?.message || err);
  }
  const periods = generatePeriods();
  const cube: DataCube = []; // Snowflake-first: no local fallback
  return queryCube_local(cube, query);
}

export async function fetchAggregated(
  query: CubeQuery,
  groupBy: GroupByDim,
  metric: "revenue" | "cases" | "cogs" | "grossProfit" | "opex" | "headcount" = "revenue",
  version: string = "actuals",
  currency?: string
): Promise<AggregatedRow[]> {
  try {
    const params = new URLSearchParams({ version, groupBy, metric });
    if (currency) params.set("currency", currency);
    if (!isAll(query.entities)) params.set("entities", query.entities.join(","));
    if (!isAll(query.bus)) params.set("bus", query.bus.join(","));
    if (!isAll(query.categories)) params.set("categories", query.categories.join(","));
    if (!isAll(query.channels)) params.set("channels", query.channels.join(","));

    const response = await apiFetch<{ data: AggregatedRow[] }>(`/api/cube/aggregate?${params.toString()}`);
    if (response?.data && response.data.length > 0) return response.data;
  } catch (err: any) {
    console.error("[DATA-CUBE] fetchAggregated failed, falling back to local:", err?.message || err);
  }
  const periods = generatePeriods();
  const cube: DataCube = []; // Snowflake-first: no local fallback
  const filtered = queryCube_local(cube, query);
  return aggregateByDimension_local(filtered, groupBy, metric);
}

export async function fetchKpis(query: CubeQuery, version: string = "actuals", currency?: string): Promise<CubeKpis> {
  try {
    const params = new URLSearchParams({ version });
    if (currency) params.set("currency", currency);
    if (!isAll(query.entities)) params.set("entities", query.entities.join(","));
    if (!isAll(query.bus)) params.set("bus", query.bus.join(","));
    if (!isAll(query.categories)) params.set("categories", query.categories.join(","));
    if (!isAll(query.channels)) params.set("channels", query.channels.join(","));

    const response = await apiFetch<{ data: CubeKpis }>(`/api/cube/kpis?${params.toString()}`);
    if (response?.data) return response.data;
  } catch (err: any) {
    console.error("[DATA-CUBE] fetchKpis failed, falling back to local:", err?.message || err);
  }
  const periods = generatePeriods();
  const cube: DataCube = []; // Snowflake-first: no local fallback
  const filtered = queryCube_local(cube, query);
  return computeKpisFromCube_local(filtered);
}

// ═══════════════════════════════════════════════════════════════
// WRAPPER FUNCTIONS — Maintain backward compatibility
// ═══════════════════════════════════════════════════════════════

export function generateRevenueCube(periods: { key: string }[]): DataCube {
  return [] as DataCube; // Snowflake-first: no local fallback
}

export function queryCube(cube: DataCube, query: CubeQuery): DataCube {
  return queryCube_local(cube, query);
}

export function aggregateByDimension(
  cells: DataCube,
  groupBy: GroupByDim,
  metric: "revenue" | "cases" | "cogs" | "grossProfit" | "opex" | "headcount" = "revenue"
): AggregatedRow[] {
  return aggregateByDimension_local(cells, groupBy, metric);
}

export function computeKpisFromCube(cells: DataCube): CubeKpis {
  return computeKpisFromCube_local(cells);
}

// ─── V3 IS/BS/CF QUERY HELPERS ───────────────────────────────
export { IS_ACCOUNTS, BS_ACCOUNTS, CF_ACCOUNTS, queryStatements, queryAllVersions } from "./statement-cube";

export function checkBSBalance(entities: string[], brands: string[], version: string): {
  totalAssets: number;
  totalLiabEquity: number;
  balanced: boolean;
  variance: number;
} {
  const sums = _queryStatements({ entities, brands, version });
  const totalAssets = sums["bs-assets"] || 0;
  const totalLiabEquity = sums["bs-liab-eq"] || 0;
  const variance = Math.abs(totalAssets - totalLiabEquity);
  return { totalAssets, totalLiabEquity, balanced: variance < 1, variance };
}

// ─── V3 DCE: queryCalculated() ──────────────────────────────────────

// Statement-cube values in the /api/coa/calc-values convention: revenue and cost leaves/subtotals
// positive (costs are subtracted), rev-ded negative, margins in %. Used as the always-available
// primary source (rigid rule 11) and as the fallback when Snowflake returns nothing.
const _COST_ID = /^(cogs|opex|da|tax$|nonop-ie)/;
export function cubeAsCalcValues(filter: { entities: string[]; brands: string[]; version: string }): Record<string, number> {
  const st = _queryStatements({
    entities: filter.entities.length ? filter.entities : ["ALL"],
    brands: filter.brands.length ? filter.brands : ["ALL"],
    version: filter.version,
  });
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(st)) out[k] = _COST_ID.test(k) ? Math.abs(v) : v;
  if (out["rev"]) {
    out["gp-pct"] = (out["gp"] || 0) / out["rev"] * 100;
    out["ebitda-pct"] = (out["ebitda"] || 0) / out["rev"] * 100;
    out["ebit-pct"] = (out["ebit"] || 0) / out["rev"] * 100;
    out["ni-pct"] = (out["ni"] || 0) / out["rev"] * 100;
  }
  return out;
}

export async function queryCalculated(filter: {
  entities: string[];
  brands: string[];
  version: string;
  period?: string;
}): Promise<Record<string, number>> {
  try {
    const entity = filter.entities[0] ?? "ALL";
    const brand  = filter.brands[0]  ?? "ALL";
    const qs = new URLSearchParams({
      version: filter.version,
      entity,
      brand,
      ...(filter.period ? { period: filter.period } : {}),
    });
    const json = await apiFetch<Record<string, number>>(`/api/coa/calc-values?${qs.toString()}`);
    if (json && typeof json === "object" && Object.keys(json).length > 0) {
      return json;
    }
  } catch (err: any) {
    console.error("[DATA-CUBE] Snowflake query failed:", err?.message || err);
  }
  return cubeAsCalcValues(filter);
}
