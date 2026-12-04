"use client";
import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "@/lib/api-fetch";

// Inline code→name mapping to avoid cross-module bundling issues
const DIM_SEC_MAP: Record<string, string> = {
  HR: "Health & Protection", SOL: "Participating Savings", NF: "Non-Par & Linked Savings",
  BOT: "", CAR: "", SPK: "",
};
function resolveSecName(codeOrName: string): string {
  return DIM_SEC_MAP[codeOrName] || codeOrName;
}

export interface CommittedEntry {
  ACCOUNT_CODE: string;
  DIM_PRIMARY: string;
  DIM_SECONDARY: string;
  DIM_TERTIARY: string;
  PERIOD: string;
  AMOUNT: number;
  INPUT_METHOD: string;
}

// Shared hook for loading committed plan data from Snowflake
// All planning pages use this to hydrate their baseline from the database
export function useCommittedData(module: string, versionId: number = 2) {
  const [committed, setCommitted] = useState<Record<string, Record<string, number>>>({});
  const [rawEntries, setRawEntries] = useState<CommittedEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(() => {
    setLoading(true);
    apiFetch<any>(`/api/plan-data?module=${module}&version=${versionId}`)
      .then((res) => {
        if (Array.isArray(res) && res.length > 0) {
          setRawEntries(res);
          const map: Record<string, Record<string, number>> = {};
          for (const entry of res) {
            // Translate codes (HR, SOL, etc.) to display names (Health & Protection, Participating Savings, etc.)
            const key = resolveSecName(entry.DIM_SECONDARY || entry.ACCOUNT_CODE);
            if (!map[key]) map[key] = {};
            // Sum amounts across dim_primary/tertiary for the same key+period
            map[key][entry.PERIOD] = (map[key][entry.PERIOD] || 0) + (entry.AMOUNT || 0);
          }
          setCommitted(map);
        }
      })
      .catch((err) => console.error("[useCommittedData]", err))
      .finally(() => setLoading(false));
  }, [module, versionId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { committed, rawEntries, loading, refresh: fetchData };
}
