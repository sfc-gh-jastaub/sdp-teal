"use client";
import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { apiFetch } from "./api-fetch";

// Re-export all constants from the shared (server-safe) module
export {
  LEGAL_ENTITIES, BUSINESS_UNITS, PRODUCT_LINES, REGIONS, CHANNELS,
  BU_ENTITY, ENTITY_CURRENCY, ENTITY_REGION, REGION_SHARES,
  AOP_REVENUE, TARGET_REVENUE, AOP_COGS_PCT, AOP_OPEX_PCT, AOP_GROSS_MARGIN_PCT,
  FORECAST_VERSIONS, ENTITIES, CATEGORIES, CHANNEL_SPLITS, PRODUCT_SHARES,
  BU_ENTITY_SHARES, DEFAULT_VERSIONS,
  BU_PRODUCTS, PRODUCT_BU, REGION_ENTITY,
  BRAND_CATEGORY, CATEGORY_BRANDS,
  KPI4_DEF,
} from "./planning-constants";
export type { PlanVersion } from "./planning-constants";

import {
  LEGAL_ENTITIES, REGIONS, ENTITY_REGION, DEFAULT_VERSIONS,
} from "./planning-constants";
import type { PlanVersion } from "./planning-constants";
import { CURRENT_FY } from "./version-time";
import { fyStartPeriod, fyEndPeriod } from "./fiscal";

export interface TimePeriod { period: string; fiscalYear: number; quarter: string; label: string; closed: boolean }

// ─── MULTI-SELECT CONTEXT ────────────────────────────────────

interface PlanningContextType {
  selectedEntities: string[];
  setSelectedEntities: (v: string[]) => void;
  selectedBusinessUnits: string[];
  setSelectedBusinessUnits: (v: string[]) => void;
  selectedProducts: string[];
  setSelectedProducts: (v: string[]) => void;
  selectedRegions: string[];
  setSelectedRegions: (v: string[]) => void;
  selectedChannels: string[];
  setSelectedChannels: (v: string[]) => void;
  selectedVersion: number;
  setSelectedVersion: (v: number) => void;
  versions: PlanVersion[];
  setVersions: (v: PlanVersion[]) => void;
  currentVersion: PlanVersion | undefined;
  // TIME dimension — independent of VERSION
  selectedYear: number;
  setSelectedYear: (y: number) => void;
  periodFrom: string;               // "YYYY-MM" (inclusive)
  periodTo: string;                 // "YYYY-MM" (inclusive)
  setPeriodRange: (from: string, to: string) => void;
  years: number[];
  timePeriods: TimePeriod[];
  closePeriod: string | null;       // last month with actuals
  selectedEntity: string;
  selectedBusinessUnit: string;
  selectedProduct: string;
  selectedRegion: string;
  selectedChannel: string;
}

const PlanningContext = createContext<PlanningContextType>({
  selectedEntities: ["ALL"], setSelectedEntities: () => {},
  selectedBusinessUnits: ["ALL"], setSelectedBusinessUnits: () => {},
  selectedProducts: ["ALL"], setSelectedProducts: () => {},
  selectedRegions: ["ALL"], setSelectedRegions: () => {},
  selectedChannels: ["ALL"], setSelectedChannels: () => {},
  selectedVersion: 1, setSelectedVersion: () => {},
  versions: DEFAULT_VERSIONS, setVersions: () => {},
  currentVersion: DEFAULT_VERSIONS[0],
  selectedYear: CURRENT_FY, setSelectedYear: () => {},
  periodFrom: fyStartPeriod(CURRENT_FY), periodTo: fyEndPeriod(CURRENT_FY), setPeriodRange: () => {},
  years: [CURRENT_FY - 2, CURRENT_FY - 1, CURRENT_FY, CURRENT_FY + 1], timePeriods: [], closePeriod: null,
  selectedEntity: "ALL", selectedBusinessUnit: "ALL", selectedProduct: "ALL", selectedRegion: "ALL", selectedChannel: "ALL",
});

export function PlanningProvider({ children }: { children: ReactNode }) {
  const [selectedEntities, setSelectedEntities] = useState<string[]>(["ALL"]);
  const [selectedBusinessUnits, setSelectedBusinessUnits] = useState<string[]>(["ALL"]);
  const [selectedProducts, setSelectedProducts] = useState<string[]>(["ALL"]);
  const [selectedRegions, setSelectedRegions] = useState<string[]>(["ALL"]);
  const [selectedChannels, setSelectedChannels] = useState<string[]>(["ALL"]);
  const [selectedVersion, setSelectedVersion] = useState<number>(1);
  const [versions, setVersions] = useState<PlanVersion[]>(DEFAULT_VERSIONS);
  const [selectedYear, setSelectedYearRaw] = useState<number>(CURRENT_FY);
  const [periodFrom, setPeriodFrom] = useState(fyStartPeriod(CURRENT_FY));
  const [periodTo, setPeriodTo] = useState(fyEndPeriod(CURRENT_FY));
  const [timePeriods, setTimePeriods] = useState<TimePeriod[]>([]);
  const [years, setYears] = useState<number[]>([CURRENT_FY - 2, CURRENT_FY - 1, CURRENT_FY, CURRENT_FY + 1]);
  const [closePeriod, setClosePeriod] = useState<string | null>(null);

  // Changing the year resets the period range to the full fiscal year
  const setSelectedYear = (y: number) => {
    setSelectedYearRaw(y);
    setPeriodFrom(fyStartPeriod(y));
    setPeriodTo(fyEndPeriod(y));
  };
  const setPeriodRange = (from: string, to: string) => {
    if (from <= to) { setPeriodFrom(from); setPeriodTo(to); }
    else { setPeriodFrom(to); setPeriodTo(from); }
  };

  useEffect(() => {
    apiFetch<any>("/api/time")
      .then(d => {
        if (d?.status === "ok" && d.periods?.length) {
          setTimePeriods(d.periods);
          setYears(d.years);
          setClosePeriod(d.closePeriod);
        }
      })
      .catch(() => {});
  }, []);

  // Fetch real versions from DB on mount
  useEffect(() => {
    fetch("/api/versions")
      .then(r => r.json())
      .then(data => {
        if (data.status === "ok" && data.versions?.length > 0) {
          setVersions(data.versions);
          // Select the current version, or the first one
          const current = data.versions.find((v: any) => v.isCurrent);
          if (current) setSelectedVersion(current.id);
          else if (!data.versions.find((v: any) => v.id === 1)) setSelectedVersion(data.versions[0].id);
        }
      })
      .catch(() => {}); // fall back to DEFAULT_VERSIONS
  }, []);

  const currentVersion = versions.find(v => v.id === selectedVersion);

  const selectedEntity = selectedEntities.includes("ALL") ? "ALL" : selectedEntities[0] || "ALL";
  const selectedBusinessUnit = selectedBusinessUnits.includes("ALL") ? "ALL" : selectedBusinessUnits[0] || "ALL";
  const selectedProduct = selectedProducts.includes("ALL") ? "ALL" : selectedProducts[0] || "ALL";
  const selectedRegion = selectedRegions.includes("ALL") ? "ALL" : selectedRegions[0] || "ALL";
  const selectedChannel = selectedChannels.includes("ALL") ? "ALL" : selectedChannels[0] || "ALL";

  return (
    <PlanningContext.Provider value={{
      selectedEntities, setSelectedEntities,
      selectedBusinessUnits, setSelectedBusinessUnits,
      selectedProducts, setSelectedProducts,
      selectedRegions, setSelectedRegions,
      selectedChannels, setSelectedChannels,
      selectedVersion, setSelectedVersion,
      versions, setVersions, currentVersion,
      selectedYear, setSelectedYear, periodFrom, periodTo, setPeriodRange,
      years, timePeriods, closePeriod,
      selectedEntity, selectedBusinessUnit, selectedProduct, selectedRegion, selectedChannel,
    }}>
      {children}
    </PlanningContext.Provider>
  );
}

export function usePlanning() {
  return useContext(PlanningContext);
}

export function useSelectedEntity(): string {
  const { selectedEntities } = usePlanning();
  return selectedEntities.includes("ALL") ? "ALL" : selectedEntities[0] || "ALL";
}
export function useSelectedBusinessUnit(): string {
  const { selectedBusinessUnits } = usePlanning();
  return selectedBusinessUnits.includes("ALL") ? "ALL" : selectedBusinessUnits[0] || "ALL";
}

// Region→Entity translation
export function useEffectiveEntityFilter(): string[] {
  const { selectedEntities, selectedRegions } = usePlanning();
  const entityAll = selectedEntities.length === 0 || (selectedEntities.length === 1 && selectedEntities[0] === "ALL");
  const regionAll = selectedRegions.length === 0 || (selectedRegions.length === 1 && selectedRegions[0] === "ALL");

  if (entityAll && regionAll) return ["ALL"];

  const allEntityNames = LEGAL_ENTITIES.filter(e => e !== "ALL");
  let entities = entityAll ? allEntityNames : selectedEntities.filter(e => e !== "ALL");

  if (!regionAll) {
    const regionEntities = allEntityNames.filter(e => {
      const r = ENTITY_REGION[e];
      return r && selectedRegions.filter(s => s !== "ALL").includes(r);
    });
    entities = entityAll ? regionEntities : entities.filter(e => regionEntities.includes(e));
  }

  return entities.length > 0 ? entities : ["ALL"];
}
