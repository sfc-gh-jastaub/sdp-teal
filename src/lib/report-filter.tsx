"use client";
import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { apiFetch } from "@/lib/api-fetch";

// Types
export interface ReportFilter {
  versionId: number;
  versionName: string;
  compareVersionId: number | null;
  period: string;
  viewMode: "PERIODIC" | "YTD" | "FULL_YEAR";
  dimPrimary: string;
  dimSecondary: string;
  dimTertiary: string;
  dimQuaternary: string;
}

export interface FilterOption {
  dimType: string;
  code: string;
  label: string;
  meta: string | null;
}

interface ReportFilterContextType {
  filter: ReportFilter;
  setFilter: (updates: Partial<ReportFilter>) => void;
  options: FilterOption[];
  loading: boolean;
  versionOptions: FilterOption[];
  periodOptions: FilterOption[];
  dimPrimaryOptions: FilterOption[];
  dimSecondaryOptions: FilterOption[];
  dimTertiaryOptions: FilterOption[];
  dimQuaternaryOptions: FilterOption[];
}

const DEFAULT_FILTER: ReportFilter = {
  versionId: 2,
  versionName: "Budget",
  compareVersionId: null,
  period: "2026-07",
  viewMode: "PERIODIC",
  dimPrimary: "ALL",
  dimSecondary: "ALL",
  dimTertiary: "ALL",
  dimQuaternary: "ALL",
};

const ReportFilterContext = createContext<ReportFilterContextType>({
  filter: DEFAULT_FILTER,
  setFilter: () => {},
  options: [],
  loading: true,
  versionOptions: [],
  periodOptions: [],
  dimPrimaryOptions: [],
  dimSecondaryOptions: [],
  dimTertiaryOptions: [],
  dimQuaternaryOptions: [],
});

export function ReportFilterProvider({ children }: { children: ReactNode }) {
  const [filter, setFilterState] = useState<ReportFilter>(DEFAULT_FILTER);
  const [options, setOptions] = useState<FilterOption[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<FilterOption[]>("/api/reports/filter-options")
      .then((res) => {
        const items = Array.isArray(res) ? res : [];
        if (items.length > 0) {
          setOptions(items);
          const periods = items.filter((o) => o.dimType === "period");
          if (periods.length > 0) {
            const now = new Date();
            const currentPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
            const match = periods.find((p) => p.code === currentPeriod);
            const defaultPeriod = match ? currentPeriod : periods[Math.min(periods.length - 1, 7)].code;
            setFilterState((f) => ({ ...f, period: defaultPeriod }));
          }
          const versions = items.filter((o) => o.dimType === "version" && o.meta === "FORECAST");
          if (versions.length > 0) {
            setFilterState((f) => ({ ...f, versionId: parseInt(versions[0].code), versionName: versions[0].label }));
          }
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const setFilter = (updates: Partial<ReportFilter>) => {
    setFilterState((prev) => ({ ...prev, ...updates }));
  };

  const versionOptions = options.filter((o) => o.dimType === "version");
  const periodOptions = options.filter((o) => o.dimType === "period");
  const dimPrimaryOptions = options.filter((o) => o.dimType === "dim_primary");
  const dimSecondaryOptions = options.filter((o) => o.dimType === "dim_secondary");
  const dimTertiaryOptions = options.filter((o) => o.dimType === "dim_tertiary");
  const dimQuaternaryOptions = options.filter((o) => o.dimType === "dim_quaternary");

  return (
    <ReportFilterContext.Provider value={{ filter, setFilter, options, loading, versionOptions, periodOptions, dimPrimaryOptions, dimSecondaryOptions, dimTertiaryOptions, dimQuaternaryOptions }}>
      {children}
    </ReportFilterContext.Provider>
  );
}

export function useReportFilter() {
  return useContext(ReportFilterContext);
}
