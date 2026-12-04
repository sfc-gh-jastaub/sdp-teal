"use client";
import { useState, useEffect, useCallback } from "react";
import type { CubeRow, CubeSlice } from "@/lib/cube-types";
import { apiFetch, IS_PAGES } from "@/lib/api-fetch";

interface UseCubeSliceParams {
  version_id: number;
  module: string;
  account_code: string;
  dim_primary: string;
  dim_secondary: string;
  dim_tertiary: string;
  dim_quaternary: string;
  group_by: string;
}

interface CubeMetadata {
  version_id: number;
  module: string;
  account_code: string;
  group_by: string;
  isBase: boolean;
  isLocked: boolean;
  switchover: string | null;
  versionType: string;
}

interface UseCubeSliceResult {
  rows: CubeRow[];
  total: Record<string, number>;
  periods: string[];
  loading: boolean;
  error: string | null;
  isAggregateView: boolean;
  metadata: CubeMetadata | null;
  writeCell: (rowKey: string, period: string, amount: number) => Promise<void>;
  breakback: (rowKey: string, period: string, newTotal: number, method?: string) => Promise<void>;
  refresh: () => void;
}

export function useCubeSlice(params: UseCubeSliceParams): UseCubeSliceResult {
  const { version_id, module, account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, group_by } = params;
  const [rows, setRows] = useState<CubeRow[]>([]);
  const [total, setTotal] = useState<Record<string, number>>({});
  const [periods, setPeriods] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [metadata, setMetadata] = useState<CubeMetadata | null>(null);

  // Determine if current view is aggregated (any dimension is ALL or multi)
  const isAggregateView = dim_primary === "ALL" || dim_secondary === "ALL" || dim_tertiary === "ALL" || dim_quaternary === "ALL";

  const fetchSlice = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        version_id: String(version_id), module, account_code,
        dim_primary, dim_secondary, dim_tertiary, dim_quaternary, group_by,
      });
      const json = await apiFetch<any>(`/api/cube/read?${qs}`);
      if (json && typeof json === "object" && json.rows) {
        setRows(json.rows);
        setTotal(json.total);
        setPeriods(json.periods);
        setMetadata(json.metadata || null);
      } else if (json?.message) {
        setError(json.message);
      }
    } catch (e: any) {
      setError(e.message);
    }
    setLoading(false);
  }, [version_id, module, account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, group_by]);

  useEffect(() => { fetchSlice(); }, [fetchSlice]);

  // Direct cell write (base member level)
  const writeCell = useCallback(async (rowKey: string, period: string, amount: number) => {
    // Optimistic update
    setRows(prev => prev.map(r =>
      r.key === rowKey ? { ...r, values: { ...r.values, [period]: amount } } : r
    ));
    setTotal(prev => {
      const oldRowVal = rows.find(r => r.key === rowKey)?.values[period] || 0;
      return { ...prev, [period]: (prev[period] || 0) - oldRowVal + amount };
    });

    // Server write
    if (IS_PAGES) return;
    const json = await apiFetch<any>("/api/cube/write", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "direct", version_id, module, account_code,
        dim_primary: group_by === "dim_primary" ? rowKey : dim_primary,
        dim_secondary: group_by === "dim_secondary" ? rowKey : dim_secondary,
        dim_tertiary: group_by === "dim_tertiary" ? rowKey : dim_tertiary,
        dim_quaternary: group_by === "dim_quaternary" ? rowKey : dim_quaternary,
        period, amount,
      }),
    });
    if (json?.new_total) {
      setTotal(json.new_total);
    }
  }, [version_id, module, account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, group_by, rows]);

  // Breakback write (aggregate cell → distributes to base members across ALL aggregated dims)
  const breakback = useCallback(async (rowKey: string, period: string, newTotal: number, method = "proportional_plan") => {
    // Optimistic: update the row's cell value immediately
    setRows(prev => prev.map(r =>
      r.key === rowKey ? { ...r, values: { ...r.values, [period]: newTotal } } : r
    ));

    // Server breakback
    if (IS_PAGES) return;
    const json = await apiFetch<any>("/api/cube/write", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "breakback", version_id, module, account_code,
        dim_primary: group_by === "dim_primary" ? rowKey : dim_primary,
        dim_secondary: group_by === "dim_secondary" ? rowKey : dim_secondary,
        dim_tertiary: group_by === "dim_tertiary" ? rowKey : dim_tertiary,
        dim_quaternary: group_by === "dim_quaternary" ? rowKey : dim_quaternary,
        period, new_total: newTotal, method,
      }),
    });
    if (json && typeof json === "object") {
      // Re-fetch to get accurate aggregates after breakback
      await fetchSlice();
    }
  }, [version_id, module, account_code, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, group_by, fetchSlice]);

  return { rows, total, periods, loading, error, isAggregateView, metadata, writeCell, breakback, refresh: fetchSlice };
}
