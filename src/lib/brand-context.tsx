"use client";
import { createContext, useContext, useState, useEffect, ReactNode } from "react";

export const CHART_PALETTES: Record<string, string[]> = {
  // Star Blue + Mid Blue, then Snowflake secondaries so 3+ series never collide
  snowflake: ["#29B5E8", "#11567F", "#FF9F36", "#7D44CF", "#71D3DC", "#D45B90", "#003545", "#64748b"],
  ocean: ["#0077b6", "#0096c7", "#00b4d8", "#48cae4", "#90e0ef", "#ade8f4"],
  night: ["#1e293b", "#334155", "#475569", "#64748b", "#94a3b8", "#cbd5e1"],
  dawn: ["#dc2626", "#ea580c", "#d97706", "#ca8a04", "#65a30d", "#0891b2"],
  mono: ["#1e293b", "#374151", "#4b5563", "#6b7280", "#9ca3af", "#d1d5db"],
  // High-contrast categorical palette (from Workforce Planning Studio)
  studio: ["#29B5E8", "#0A2F5A", "#FFB547", "#30A46C", "#7C66DC", "#E5484D", "#94A3B8"],
};

export const PRESET_SWATCHES = ["#29B5E8", "#11567F", "#003545", "#dc2626", "#ea580c", "#10b981", "#8b5cf6", "#64748b"];

export const SEMANTIC_COLORS = {
  success: "#10b981",
  warning: "#f59e0b",
  error: "#dc2626",
  primary: "#29B5E8",
};

type BrandTheme = "snowflake";

interface BrandContextType {
  brand: BrandTheme;
  setBrand: (b: BrandTheme) => void;
  palette: string[];
}

const BrandContext = createContext<BrandContextType>({
  brand: "snowflake",
  setBrand: () => {},
  palette: CHART_PALETTES.snowflake,
});

export function BrandProvider({ children }: { children: ReactNode }) {
  const [brand, setBrand] = useState<BrandTheme>("snowflake");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("brand-theme") as BrandTheme | null;
      if (saved) setBrand(saved);
    } catch {}
  }, []);

  const palette = CHART_PALETTES[brand] || CHART_PALETTES.snowflake;

  const updateBrand = (b: BrandTheme) => {
    setBrand(b);
    try { localStorage.setItem("brand-theme", b); } catch {}
  };

  return (
    <BrandContext.Provider value={{ brand, setBrand: updateBrand, palette }}>
      {children}
    </BrandContext.Provider>
  );
}

export function useBrand() {
  return useContext(BrandContext);
}
