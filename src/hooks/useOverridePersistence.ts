"use client";
import { useCallback } from "react";
import { apiFetch } from "@/lib/api-fetch";

export type OverrideType = "AI_CLUSTER" | "AI_CELL" | "ANOMALY" | "HUMAN_MANUAL" | "HUMAN_BREAKBACK";

interface WriteOverrideParams {
  version_id: number;
  account_code: string;
  module: string;
  dim_primary?: string;
  dim_secondary?: string;
  dim_tertiary?: string;
  dim_quaternary?: string;
  period: string;
  override_type: OverrideType;
  previous_value?: number;
  new_value: number;
  confidence?: number;
  rationale?: string;
  signal_source?: string;
  proposal_id?: string;
  breakback_method?: string;
  parent_override_id?: string;
  severity?: string;
}

interface DimensionContext {
  version: string;
  dimPrimary: string;
  dimSecondary: string;
  dimTertiary: string;
  dimQuaternary: string;
}

export function useOverridePersistence(module: string, dimensionContext?: DimensionContext) {
  const writeOverride = useCallback(async (params: WriteOverrideParams) => {
    try {
      await apiFetch("/api/overrides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ overrides: [params] }),
      });
    } catch {
      // Silent fail — override still applied locally, persistence is best-effort
    }
  }, []);

  const writeOverrideBatch = useCallback(async (params: WriteOverrideParams[]) => {
    if (params.length === 0) return;
    try {
      await apiFetch("/api/overrides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ overrides: params }),
      });
    } catch {
      // Silent fail
    }
  }, []);

  const persistManualEdit = useCallback((
    accountCode: string, period: string, previousValue: number, newValue: number, versionId: number
  ) => {
    writeOverride({
      version_id: versionId,
      account_code: accountCode,
      module,
      dim_primary: dimensionContext?.dimPrimary || "ALL",
      dim_secondary: dimensionContext?.dimSecondary || "ALL",
      dim_tertiary: dimensionContext?.dimTertiary || "ALL",
      dim_quaternary: dimensionContext?.dimQuaternary || "ALL",
      period,
      override_type: "HUMAN_MANUAL",
      previous_value: previousValue,
      new_value: newValue,
    });
  }, [writeOverride, module, dimensionContext]);

  const persistAiCellAccept = useCallback((
    accountCode: string, period: string, previousValue: number, newValue: number, versionId: number,
    confidence?: number, rationale?: string
  ) => {
    writeOverride({
      version_id: versionId,
      account_code: accountCode,
      module,
      dim_primary: dimensionContext?.dimPrimary || "ALL",
      dim_secondary: dimensionContext?.dimSecondary || "ALL",
      period,
      override_type: "AI_CELL",
      previous_value: previousValue,
      new_value: newValue,
      confidence,
      rationale,
      signal_source: "Cortex AI Cell Advisor",
    });
  }, [writeOverride, module, dimensionContext]);

  const persistAiClusterAccept = useCallback((
    accountCode: string, periods: string[], previousValues: Record<string, number>,
    newValues: Record<string, number>, versionId: number, confidence?: number, rationale?: string
  ) => {
    const proposalId = `cluster-${Date.now()}`;
    const batch: WriteOverrideParams[] = periods.map(p => ({
      version_id: versionId,
      account_code: accountCode,
      module,
      dim_primary: dimensionContext?.dimPrimary || "ALL",
      dim_secondary: dimensionContext?.dimSecondary || "ALL",
      period: p,
      override_type: "AI_CLUSTER",
      previous_value: previousValues[p] || 0,
      new_value: newValues[p] || 0,
      confidence,
      rationale,
      signal_source: "Cortex Category Portfolio Strategy Advisor",
      proposal_id: proposalId,
    }));
    writeOverrideBatch(batch);
  }, [writeOverrideBatch, module, dimensionContext]);

  const persistAnomalyAccept = useCallback((
    accountCode: string, period: string, previousValue: number, newValue: number, versionId: number,
    severity?: string, description?: string
  ) => {
    writeOverride({
      version_id: versionId,
      account_code: accountCode,
      module,
      dim_primary: dimensionContext?.dimPrimary || "ALL",
      dim_secondary: dimensionContext?.dimSecondary || "ALL",
      period,
      override_type: "ANOMALY",
      previous_value: previousValue,
      new_value: newValue,
      severity,
      rationale: description,
      signal_source: "Snowflake ML ANOMALY_DETECTION",
    });
  }, [writeOverride, module, dimensionContext]);

  const persistBreakback = useCallback((
    accountCode: string, period: string, previousValue: number, newValue: number, versionId: number,
    breakbackMethod: string
  ) => {
    writeOverride({
      version_id: versionId,
      account_code: accountCode,
      module,
      dim_primary: dimensionContext?.dimPrimary || "ALL",
      dim_secondary: dimensionContext?.dimSecondary || "ALL",
      period,
      override_type: "HUMAN_BREAKBACK",
      previous_value: previousValue,
      new_value: newValue,
      breakback_method: breakbackMethod,
    });
  }, [writeOverride, module, dimensionContext]);

  return {
    persistManualEdit,
    persistAiCellAccept,
    persistAiClusterAccept,
    persistAnomalyAccept,
    persistBreakback,
    writeOverride,
    writeOverrideBatch,
  };
}
