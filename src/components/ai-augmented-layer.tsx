"use client";
import { useState, useMemo, useCallback } from "react";

/*
 * AI-Augmented Layer — extracted from the shipped Revenue Forecast pattern.
 * Data-source-agnostic: accepts suggestions as data, manages review mode state,
 * provides the summary chip and triage panel per Appendix A spec.
 *
 * Usage:
 *   const ai = useAiAugmented({ suggestions, onAccept, onDismiss });
 *   // In toolbar: <AiSummaryChip {...ai.chipProps} />
 *   // In page:    {ai.reviewMode && <AiTriagePanelShared {...ai.panelProps} />}
 *   // Per row:    ai.rowCounts.get(rowId) for indicator badge
 *   // Per cell:   ai.isActive(rowId, periodKey) for ghost delta visibility
 */

// ─── Types (spec A9: data-source-agnostic) ───

export interface AiSuggestion {
  rowId: string;
  rowLabel: string;
  periodKey: string;
  periodLabel: string;
  currentValue: number;
  suggestedValue: number;
  magnitude?: number;
  rationale?: string;
  rowType?: string;
  flag?: { severity: "HIGH" | "MEDIUM" | "LOW"; description: string };
}

interface UseAiAugmentedOptions {
  suggestions: AiSuggestion[];
  onAccept: (rowId: string, periodKey: string) => void;
  onDismiss?: (rowId: string, periodKey: string) => void;
  formatValue?: (v: number, rowType?: string) => string;
}

// ─── Hook ───

export function useAiAugmented({ suggestions, onAccept, onDismiss, formatValue }: UseAiAugmentedOptions) {
  const [reviewMode, setReviewMode] = useState(false);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  const fmt = formatValue || ((v: number) => v.toLocaleString());

  const active = useMemo(() => {
    return suggestions.filter(s => !dismissed.has(`${s.rowId}:${s.periodKey}`));
  }, [suggestions, dismissed]);

  const stats = useMemo(() => {
    const rowCounts = new Map<string, number>();
    let netImpact = 0;
    let flagCount = 0;
    for (const s of active) {
      rowCounts.set(s.rowId, (rowCounts.get(s.rowId) || 0) + 1);
      netImpact += s.suggestedValue - s.currentValue;
      if (s.flag) flagCount++;
    }
    return { count: active.length, netImpact, flagCount, rowCounts };
  }, [active]);

  const dismiss = useCallback((rowId: string, periodKey: string) => {
    setDismissed(prev => { const next = new Set(prev); next.add(`${rowId}:${periodKey}`); return next; });
    onDismiss?.(rowId, periodKey);
  }, [onDismiss]);

  const acceptOne = useCallback((rowId: string, periodKey: string) => {
    onAccept(rowId, periodKey);
    setDismissed(prev => { const next = new Set(prev); next.add(`${rowId}:${periodKey}`); return next; });
  }, [onAccept]);

  const acceptAll = useCallback(() => {
    active.forEach(s => onAccept(s.rowId, s.periodKey));
    setDismissed(prev => {
      const next = new Set(prev);
      active.forEach(s => next.add(`${s.rowId}:${s.periodKey}`));
      return next;
    });
    setReviewMode(false);
  }, [active, onAccept]);

  const dismissAll = useCallback(() => {
    setDismissed(prev => {
      const next = new Set(prev);
      active.forEach(s => { next.add(`${s.rowId}:${s.periodKey}`); onDismiss?.(s.rowId, s.periodKey); });
      return next;
    });
    setReviewMode(false);
  }, [active, onDismiss]);

  const isActive = useCallback((rowId: string, periodKey: string) => {
    return !dismissed.has(`${rowId}:${periodKey}`) && suggestions.some(s => s.rowId === rowId && s.periodKey === periodKey);
  }, [dismissed, suggestions]);

  return {
    reviewMode,
    setReviewMode,
    active,
    stats,
    isActive,
    acceptOne,
    dismiss,
    acceptAll,
    dismissAll,
    chipProps: {
      count: stats.count,
      netImpact: stats.netImpact,
      flagCount: stats.flagCount,
      reviewMode,
      onToggle: () => setReviewMode(prev => !prev),
      formatValue: fmt,
    },
    panelProps: {
      recommendations: active,
      anomalyCount: stats.flagCount,
      onAccept: acceptOne,
      onDismiss: dismiss,
      onAcceptAll: acceptAll,
      onDismissAll: dismissAll,
      onClose: () => setReviewMode(false),
      formatValue: fmt,
    },
  };
}

// ─── Summary Chip (A5 — visible in DEFAULT, above the grid) ───

interface AiSummaryChipProps {
  count: number;
  netImpact: number;
  flagCount: number;
  reviewMode: boolean;
  onToggle: () => void;
  formatValue: (v: number) => string;
}

export function AiSummaryChip({ count, netImpact, flagCount, reviewMode, onToggle, formatValue }: AiSummaryChipProps) {
  if (count === 0) return null;
  return (
    <button className={`ai-summary-chip${reviewMode ? " active" : ""}`} onClick={onToggle}>
      <span style={{ fontSize: 13 }}>✦</span>
      {reviewMode ? "Exit Review" : `${count} recommendation${count !== 1 ? "s" : ""}`}
      {!reviewMode && (
        <span style={{ fontFeatureSettings: '"tnum"' }}>
          · {netImpact >= 0 ? "+" : ""}{formatValue(netImpact)}
        </span>
      )}
      {flagCount > 0 && !reviewMode && (
        <span style={{ color: "var(--warning)" }}>· {flagCount} flag{flagCount !== 1 ? "s" : ""}</span>
      )}
    </button>
  );
}

// ─── Triage Panel (A4 — REVIEW mode only) ───
// Re-exports the standalone panel from ai-triage-panel.tsx for backward compatibility.
// The inline copy in time-planning-grid.tsx stays as-is (it's the shipped pattern).
export { AiTriagePanel as AiTriagePanelShared } from "./ai-triage-panel";
