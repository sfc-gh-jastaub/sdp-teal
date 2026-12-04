"use client";
import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { Lock, Unlock, Zap, AlertTriangle } from "lucide-react";
import { computeRangeAgg } from "@/lib/range-aggregation";
import FormulaExplorer from "@/components/formula-explorer";
import DataSourceBadge from "@/components/data-source-badge";
import { CellCommentPopover, CellCommentIndicator } from "@/components/cell-comment-popover";
import AuditTrailDrawer from "@/components/audit-trail-drawer";
import { useFormulas, buildCurrentValues } from "@/hooks/useFormulas";

// Universal override tracking system for SDP planning grids
// 3-color visual: amber=manual, purple=method/driver, blue=AI
// All changes logged to audit trail for traceability

export type ForecastMethod = "YoY" | "MoM" | "SMA" | "RunRate" | "Manual" | "DirectInput" | "MLForecast";
export type TimeGranularity = "month" | "quarter" | "year";
export type OverrideOrigin = "human_manual" | "human_breakback" | "ai_cluster" | "ai_cell" | "anomaly" | "method";

export interface Period {
  key: string;
  label: string;
  isActual: boolean;
  fiscalYear: string;
  isAggregate?: boolean;
  aggregateOf?: string[];
}

export interface TimeRow {
  id: string;
  label: string;
  level: number;
  isGroup: boolean;
  accountCode?: string;
  dimOverrides?: Record<string, string>; // row-level dimension overrides for drill context
  children?: string[];
  values: Record<string, number>;
  originalValues?: Record<string, number>;
  overrides?: Record<string, OverrideOrigin>; // periodKey → origin type
  method?: ForecastMethod;
  overrideRate?: number;
  aiSuggestions?: Record<string, number>;
  aiRationale?: string; // Per-row explanation of AI signal (external factors, data sources)
  isCalculated?: boolean;
  isBreakback?: boolean; // cell will trigger breakback modal (aggregated view)
  isBaseLevel?: boolean; // at lowest dimensional intersection — direct edit, yellow cells
  rowType?: "amount" | "units" | "price" | "adjustment" | "method" | "override";
  total?: "sum" | "avg" | "first" | "last"; // FY total aggregation: rates average, balances take the closing value
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  rowId: string;
  rowLabel: string;
  periodKey: string;
  previousValue: number;
  newValue: number;
  origin: OverrideOrigin;
  method?: ForecastMethod;
  rate?: number;
}

export interface DetectedAnomaly {
  id: string;
  rowId: string;
  periodKey: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  description: string;
  suggestedValue?: number;
}

interface TimePlanningGridProps {
  rows: TimeRow[];
  periods: Period[];
  methods?: ForecastMethod[];
  currency: string;
  timeGranularity?: TimeGranularity;
  activeGranularities?: Set<TimeGranularity>;
  onTimeGranularityChange?: (g: TimeGranularity) => void;
  onGranularityToggle?: (g: TimeGranularity) => void;
  onCellChange?: (rowId: string, periodKey: string, value: number) => void;
  onMethodChange?: (rowId: string, method: ForecastMethod, rate?: number) => void;
  onAcceptAi?: (rowId: string, periodKey: string) => void;
  onAcceptAnomaly?: (anomalyId: string, rowId: string, periodKey: string, suggestedValue: number) => void;
  onBreakbackEdit?: (rowId: string, rowLabel: string, periodKey: string, currentValue: number) => void;
  onResetAll?: () => void;
  onDrillDown?: (rowId: string, rowLabel: string, periodKey: string, periodLabel: string, value: number) => void;
  showAiSuggestions?: boolean;
  anomalies?: DetectedAnomaly[];
  title?: string;
  auditLog?: AuditEntry[];
  onRollback?: (entry: AuditEntry) => void;
  headerExtra?: React.ReactNode;
  dimensionContext?: { version?: string; dimPrimary?: string; dimSecondary?: string; dimTertiary?: string; dimQuaternary?: string };
  onTriageToggle?: (open: boolean) => void;
  onExploreFormula?: (accountCode: string, accountLabel: string, periodKey: string, periodLabel: string, value: number) => void;
}

// Override color system
const OVERRIDE_COLORS: Record<string, { bg: string; border: string; label: string }> = {
  human_manual: { bg: "rgba(251,191,36,0.10)", border: "#F59E0B", label: "Manual" },
  human_breakback: { bg: "rgba(6,182,212,0.08)", border: "#06B6D4", label: "Breakback" },
  method: { bg: "rgba(139,92,246,0.08)", border: "#8B5CF6", label: "Method" },
  ai_cluster: { bg: "rgba(30,95,160,0.08)", border: "#1E5FA0", label: "AI Cluster" },
  ai_cell: { bg: "rgba(30,95,160,0.10)", border: "#3B82F6", label: "AI Cell" },
  anomaly: { bg: "rgba(245,158,11,0.08)", border: "#EA580C", label: "Anomaly" },
};

// Inline AiTriagePanel to avoid cross-file bundler init issues
interface AiTriageRec { rowId: string; rowLabel: string; periodKey: string; periodLabel: string; currentValue: number; suggestedValue: number; rationale?: string; rowType?: string; }
interface AiTriagePanelProps { recommendations: AiTriageRec[]; anomalyCount: number; onAccept: (rowId: string, periodKey: string) => void; onDismiss: (rowId: string, periodKey: string) => void; onAcceptAll: () => void; onDismissAll: () => void; onClose: () => void; formatValue: (v: number | undefined, rowType?: string) => string; }
function AiTriagePanel({ recommendations, anomalyCount, onAccept, onDismiss, onAcceptAll, onDismissAll, onClose, formatValue }: AiTriagePanelProps) {
  const grouped = useMemo(() => { const map = new Map<string, AiTriageRec[]>(); for (const rec of recommendations) { const existing = map.get(rec.rowLabel) || []; existing.push(rec); map.set(rec.rowLabel, existing); } return Array.from(map.entries()); }, [recommendations]);
  const netImpact = recommendations.reduce((s, r) => s + (r.suggestedValue - r.currentValue), 0);
  return (
    <div className="ai-triage-panel">
      <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--bg-card-border)", flexShrink: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>Cortex AI Review</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>{recommendations.length} recommendation{recommendations.length !== 1 ? "s" : ""}{anomalyCount > 0 && <> · <span style={{ color: "var(--warning)" }}>{anomalyCount} flag{anomalyCount !== 1 ? "s" : ""}</span></>}</div>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 16, color: "var(--text-muted)", cursor: "pointer", padding: "2px 6px" }}>×</button>
        </div>
        <div style={{ display: "flex", gap: 12, marginTop: 10 }}>
          <div style={{ flex: 1, padding: "6px 10px", borderRadius: 6, background: "var(--bg-secondary)", textAlign: "center" }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "var(--accent)", fontFeatureSettings: '"tnum"' }}>{recommendations.length}</div>
            <div style={{ fontSize: 9, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>Pending</div>
          </div>
          <div style={{ flex: 1, padding: "6px 10px", borderRadius: 6, background: "var(--bg-secondary)", textAlign: "center" }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: netImpact >= 0 ? "var(--success)" : "var(--text-secondary)", fontFeatureSettings: '"tnum"' }}>{netImpact >= 0 ? "+" : ""}{formatValue(netImpact)}</div>
            <div style={{ fontSize: 9, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>Net Impact</div>
          </div>
        </div>
        {recommendations.length > 0 && (
          <>
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button onClick={onAcceptAll} style={{ flex: 1, padding: "6px 0", fontSize: 11, fontWeight: 600, background: "var(--accent)", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>Accept All ({recommendations.length})</button>
            <button onClick={onDismissAll} style={{ flex: 1, padding: "6px 0", fontSize: 11, fontWeight: 500, background: "transparent", color: "var(--text-muted)", border: "1px solid var(--bg-card-border)", borderRadius: 6, cursor: "pointer" }}>Dismiss All</button>
          </div>
          <div style={{ fontSize: 9, color: "var(--text-muted)", marginTop: 6, lineHeight: 1.4 }}>{`Applies to ${recommendations.length} visible recommendation${recommendations.length !== 1 ? "s" : ""} for the current filter selection.`}</div>
          </>
        )}
      </div>
      <div style={{ flex: 1, overflow: "auto", padding: "8px 0" }}>
        {grouped.map(([rowLabel, recs]) => (
          <div key={rowLabel}>
            <div style={{ padding: "6px 18px 4px", fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.3 }}>{rowLabel}</div>
            {recs.map(rec => { const delta = rec.suggestedValue - rec.currentValue; const pct = rec.currentValue !== 0 ? ((delta / Math.abs(rec.currentValue)) * 100) : 0; return (
              <div key={`${rec.rowId}:${rec.periodKey}`} style={{ padding: "8px 18px", borderBottom: "1px solid rgba(230,232,236,0.4)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                  <span style={{ fontSize: 11, fontWeight: 500, color: "var(--text-primary)" }}>{rec.periodLabel}</span>
                  <span style={{ fontSize: 11, fontWeight: 600, fontFeatureSettings: '"tnum"', color: delta >= 0 ? "var(--success)" : "var(--text-secondary)" }}>{delta >= 0 ? "+" : ""}{pct.toFixed(1)}%</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, fontFeatureSettings: '"tnum"', color: "var(--text-secondary)", marginBottom: 6 }}>
                  <span>{formatValue(rec.currentValue, rec.rowType)}</span><span style={{ color: "var(--text-muted)" }}>→</span><span style={{ fontWeight: 600, color: "var(--accent)" }}>{formatValue(rec.suggestedValue, rec.rowType)}</span>
                  <span style={{ color: "var(--text-muted)", fontSize: 10 }}>({delta >= 0 ? "+" : ""}{formatValue(delta, rec.rowType)})</span>
                </div>
                {rec.rationale && <p style={{ fontSize: 10, color: "var(--text-muted)", lineHeight: 1.5, margin: "0 0 6px", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as const, overflow: "hidden" }}>{rec.rationale}</p>}
                <div style={{ display: "flex", gap: 6 }}>
                  <button onClick={() => onAccept(rec.rowId, rec.periodKey)} style={{ fontSize: 10, fontWeight: 600, padding: "3px 10px", borderRadius: 4, background: "var(--accent)", color: "#fff", border: "none", cursor: "pointer" }}>Accept</button>
                  <button onClick={() => onDismiss(rec.rowId, rec.periodKey)} style={{ fontSize: 10, fontWeight: 500, padding: "3px 10px", borderRadius: 4, background: "transparent", color: "var(--text-muted)", border: "1px solid var(--bg-card-border)", cursor: "pointer" }}>Dismiss</button>
                </div>
              </div>
            ); })}
          </div>
        ))}
        {recommendations.length === 0 && (
          <div style={{ padding: "40px 18px", textAlign: "center" }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>✓</div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>All clear</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>No pending AI recommendations.</div>
          </div>
        )}
    </div>
    </div>
  );
}

// EPM-style inline method chip
// Method descriptions for the expanded picker
const METHOD_INFO: Record<string, { label: string; desc: string; icon: string }> = {
  YoY: { label: "Year-over-Year", desc: "Apply a fixed % growth rate to the same month in the prior year. Best for products with strong seasonality.", icon: "↗" },
  MoM: { label: "Month-over-Month", desc: "Apply a fixed % change to the immediately preceding month. Works well for trending categories.", icon: "→" },
  SMA: { label: "Simple Moving Average", desc: "Average of the last 3 months, smoothing out volatility. Good for stable, non-seasonal lines.", icon: "∿" },
  RunRate: { label: "Run Rate", desc: "Annualise the latest month and distribute evenly. Quick baseline when history is limited.", icon: "═" },
  MLForecast: { label: "ML Forecast (Cortex)", desc: "Snowflake SNOWFLAKE.ML.FORECAST with exogenous signals (market data, weather, events). Highest accuracy.", icon: "⚙" },
  Manual: { label: "Direct Input", desc: "No driver — values entered directly by the planner. Use for one-off adjustments or known commitments.", icon: "✎" },
};

function MethodChip({ method, rate, onChange, methods }: { method: ForecastMethod; rate?: number; onChange: (m: ForecastMethod, r?: number) => void; methods: ForecastMethod[] }) {
  const [open, setOpen] = useState(false);
  const [editingRate, setEditingRate] = useState(false);
  const [rateValue, setRateValue] = useState(String(rate || ""));

  return (
    <div style={{ position: "relative", display: "inline-flex", alignItems: "center", gap: 3 }}>
      <button onClick={() => setOpen(!open)} style={{ display: "inline-flex", alignItems: "center", gap: 3, padding: "2px 6px", borderRadius: 3, border: "none", cursor: "pointer", background: "transparent", color: "var(--text-muted)", fontSize: 10, fontWeight: 500 }}>
        <span style={{ color: "#8B5CF6", fontSize: 9 }}>●</span>
        {method}
        {rate !== undefined && rate !== 0 && (
          <span onClick={e => { e.stopPropagation(); setEditingRate(true); setRateValue(String(rate)); }} style={{ color: "#8B5CF6", fontWeight: 600, cursor: "text" }}>
            {rate > 0 ? "+" : ""}{rate}%
          </span>
        )}
      </button>
      {editingRate && (
        <input autoFocus value={rateValue}
          onChange={e => setRateValue(e.target.value)}
          onBlur={() => { setEditingRate(false); const n = parseFloat(rateValue); if (!isNaN(n)) onChange(method, n); }}
          onKeyDown={e => { if (e.key === "Enter") { setEditingRate(false); const n = parseFloat(rateValue); if (!isNaN(n)) onChange(method, n); } if (e.key === "Escape") setEditingRate(false); }}
          style={{ width: 36, fontSize: 10, padding: "1px 3px", border: "1px solid #8B5CF6", borderRadius: 2, textAlign: "right", outline: "none", background: "var(--bg-card)", color: "var(--text-primary)" }}
        />
      )}
      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 999 }} />
          <div style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%, -50%)", zIndex: 1000, background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 10, overflow: "hidden", width: 360, maxHeight: "70vh", overflowY: "auto", boxShadow: "0 12px 40px rgba(0,0,0,0.2)" }}>
            <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--bg-card-border)", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.04em" }}>Forecast Method</div>
            {methods.map(m => {
              const info = METHOD_INFO[m] || { label: m, desc: "", icon: "●" };
              return (
                <button key={m} onClick={() => { onChange(m, rate); setOpen(false); }} style={{ display: "flex", alignItems: "flex-start", gap: 12, width: "100%", textAlign: "left", padding: "14px 16px", border: "none", cursor: "pointer", background: m === method ? "var(--bg-hover)" : "transparent", borderLeft: m === method ? "3px solid #8B5CF6" : "3px solid transparent" }}>
                  <span style={{ fontSize: 20, lineHeight: "22px", color: m === method ? "#8B5CF6" : "var(--text-muted)", minWidth: 24, textAlign: "center" }}>{info.icon}</span>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: m === method ? 600 : 500, color: m === method ? "#8B5CF6" : "var(--text-primary)" }}>{info.label}</div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 3, lineHeight: 1.5 }}>{info.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export function TimePlanningGrid({
  rows, periods, methods = ["YoY", "MoM", "SMA", "RunRate", "MLForecast", "Manual"],
  currency, timeGranularity, activeGranularities: activeGransProp, onTimeGranularityChange, onGranularityToggle,
  onCellChange, onMethodChange, onAcceptAi, onAcceptAnomaly, onBreakbackEdit, onResetAll, onDrillDown,
  showAiSuggestions = false, anomalies = [], title, auditLog, onRollback, headerExtra, dimensionContext, onTriageToggle, onExploreFormula,
}: TimePlanningGridProps) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [editingCell, setEditingCell] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);
  const [selectedCell, setSelectedCell] = useState<{rowId: string; periodKey: string} | null>(null);
  const [fillDrag, setFillDrag] = useState<{sourceRowId: string; sourcePeriodKey: string; targetPeriodKeys: string[]} | null>(null);
  const [expanded, setExpanded] = useState(false);

  // Built-in Formula Explorer — works on every grid automatically
  const __formulas = useFormulas();
  const [formulaState, setFormulaState] = useState<{ accountCode: string; rowId: string; accountLabel: string; periodKey: string; periodLabel: string; value: number; method?: string; overrideRate?: number; priorValue?: number; moduleFormula?: { expression: string; inputs: { label: string; value: number }[]; result: number; op?: string } } | null>(null);
  const handleExploreFormula = useCallback((code: string, rowId: string, label: string, pKey: string, pLabel: string, val: number) => {
    if (onExploreFormula) { onExploreFormula(code, label, pKey, pLabel, val); }
    else {
      const row = rows.find(r => r.id === rowId) || rows.find(r => (r.accountCode || r.id) === code);
      const allPeriods = Object.keys(row?.values || {}).sort();
      const currentIdx = allPeriods.indexOf(pKey);
      const priorPeriodKey = currentIdx > 0 ? allPeriods[currentIdx - 1] : null;
      const priorVal = priorPeriodKey ? row?.values?.[priorPeriodKey] : undefined;

      // Build module-level formula for calculated rows (e.g. Revenue = Units × ASP)
      let moduleFormula: { expression: string; inputs: { label: string; value: number }[]; result: number; op?: string } | undefined;
      if (row?.isCalculated && row.rowType === "amount") {
        const prefix = rowId.replace(/-revenue$|-amount$/, "");
        const unitsRow = rows.find(r => r.id === `${prefix}-units` && r.rowType === "units");
        const priceRow = rows.find(r => r.id === `${prefix}-price` && r.rowType === "price");
        if (unitsRow && priceRow) {
          const uVal = unitsRow.values[pKey] ?? 0;
          const pVal = priceRow.values[pKey] ?? 0;
          moduleFormula = {
            expression: `${unitsRow.label} × ${priceRow.label}`,
            inputs: [
              { label: unitsRow.label, value: uVal },
              { label: priceRow.label, value: pVal },
            ],
            result: val,
          };
        }
      }

      // Subtotal rows: explain as the sum of their child rows (no DB formula needed)
      if (!moduleFormula && row?.isGroup) {
        const idx = rows.indexOf(row);
        let kids = rows.filter(r => row.children?.includes(r.id));
        if (!kids.length && idx >= 0) {
          kids = [];
          for (let i = idx + 1; i < rows.length && rows[i].level > row.level; i++) if (rows[i].level === row.level + 1) kids.push(rows[i]);
        }
        if (kids.length) moduleFormula = { expression: kids.map(k => k.label).join(" + "), inputs: kids.map(k => ({ label: k.label, value: k.values[pKey] ?? 0 })), result: val, op: " + " };
      }
      setFormulaState({ accountCode: code, rowId, accountLabel: label, periodKey: pKey, periodLabel: pLabel, value: val, method: row?.method ?? (row && !row.isGroup ? "Manual" : undefined), overrideRate: row?.overrideRate, priorValue: priorVal, moduleFormula });
    }
  }, [onExploreFormula, rows]);

  // Resolve active granularities — supports both old single-select and new multi-select
  const activeGranularities = activeGransProp || new Set<TimeGranularity>([timeGranularity || "month"]);
  const [showAudit, setShowAudit] = useState(false);
  const [freezeActuals, setFreezeActuals] = useState(true);
  const [aiReviewMode, setAiReviewMode] = useState(false);

  // Notify parent when triage panel opens/closes (for AI surface coordination)
  useEffect(() => { onTriageToggle?.(aiReviewMode); }, [aiReviewMode, onTriageToggle]);
  const [dismissedAi, setDismissedAi] = useState<Set<string>>(new Set());
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; rowId: string; rowLabel: string; accountCode?: string; dimOverrides?: Record<string, string>; periodKey: string; periodLabel: string; value: number } | null>(null);
  const [overlayPage, setOverlayPage] = useState<{ url: string; title: string } | null>(null);
  const [anomalyPopup, setAnomalyPopup] = useState<{ x: number; y: number; anomaly: DetectedAnomaly; currentValue: number } | null>(null);
  const [commentCell, setCommentCell] = useState<{ module: string; accountCode: string; period: string; versionId: number; anchorX: number; anchorY: number } | null>(null);
  const [cellComments, setCellComments] = useState<Record<string, Record<string, number>>>({});
  const [auditDrawerCell, setAuditDrawerCell] = useState<{ module: string; accountCode: string; period: string; versionId: number; currentValue: number } | null>(null);

  // Excel-style cell range selection for aggregation
  const [rangeStart, setRangeStart] = useState<{ rowIdx: number; colIdx: number } | null>(null);
  const [rangeEnd, setRangeEnd] = useState<{ rowIdx: number; colIdx: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const tableRef = useRef<HTMLDivElement>(null);

  // Undo stack — stores last 10 changes
  const [undoStack, setUndoStack] = useState<{ rowId: string; periodKey: string; previousValue: number }[][]>([]);
  // Clipboard for Ctrl+C/V
  const [clipboard, setClipboard] = useState<{ values: number[][]; rowCount: number; colCount: number } | null>(null);

  const visibleRows = useMemo(() => {
    const hidden = new Set<string>();
    for (const row of rows) {
      if (row.isGroup && collapsed.has(row.id) && row.children) {
        const collectChildren = (ids: string[]) => {
          for (const id of ids) { hidden.add(id); const child = rows.find(r => r.id === id); if (child?.children) collectChildren(child.children); }
        };
        collectChildren(row.children);
      }
    }
    return rows.filter(r => !hidden.has(r.id));
  }, [rows, collapsed]);

  const rangeAgg = useMemo(() => {
    if (!rangeStart || !rangeEnd) return null;
    const rMin = Math.min(rangeStart.rowIdx, rangeEnd.rowIdx);
    const rMax = Math.max(rangeStart.rowIdx, rangeEnd.rowIdx);
    const cMin = Math.min(rangeStart.colIdx, rangeEnd.colIdx);
    const cMax = Math.max(rangeStart.colIdx, rangeEnd.colIdx);
    const keys = periods.map(p => p.key);
    return computeRangeAgg(visibleRows, keys, rMin, rMax, cMin, cMax);
  }, [rangeStart, rangeEnd, visibleRows, periods]);

  useEffect(() => {
    const handleMouseUp = () => { if (isDragging) setIsDragging(false); };
    window.addEventListener("mouseup", handleMouseUp);
    return () => window.removeEventListener("mouseup", handleMouseUp);
  }, [isDragging]);

  // Ctrl+C / Ctrl+V / Ctrl+Z keyboard handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!tableRef.current?.contains(document.activeElement) && !tableRef.current?.matches(":hover")) return;
      const isCtrl = e.ctrlKey || e.metaKey;
      if (!isCtrl) return;

      if (e.key === "c" || e.key === "C") {
        // Copy: selected cell or range
        if (rangeStart && rangeEnd) {
          const rMin = Math.min(rangeStart.rowIdx, rangeEnd.rowIdx);
          const rMax = Math.max(rangeStart.rowIdx, rangeEnd.rowIdx);
          const cMin = Math.min(rangeStart.colIdx, rangeEnd.colIdx);
          const cMax = Math.max(rangeStart.colIdx, rangeEnd.colIdx);
          const keys = periods.map(p => p.key);
          const values: number[][] = [];
          for (let r = rMin; r <= rMax; r++) {
            const rowVals: number[] = [];
            for (let c = cMin; c <= cMax; c++) {
              rowVals.push(visibleRows[r]?.values[keys[c]] || 0);
            }
            values.push(rowVals);
          }
          setClipboard({ values, rowCount: rMax - rMin + 1, colCount: cMax - cMin + 1 });
          e.preventDefault();
        } else if (selectedCell) {
          const row = rows.find(r => r.id === selectedCell.rowId);
          if (row) setClipboard({ values: [[row.values[selectedCell.periodKey] || 0]], rowCount: 1, colCount: 1 });
          e.preventDefault();
        }
      }

      if (e.key === "v" || e.key === "V") {
        // Paste from internal clipboard
        if (!clipboard || !selectedCell) return;
        e.preventDefault();
        const startRowIdx = visibleRows.findIndex(r => r.id === selectedCell.rowId);
        const keys = periods.map(p => p.key);
        const startColIdx = keys.indexOf(selectedCell.periodKey);
        if (startRowIdx < 0 || startColIdx < 0) return;
        const undoEntries: { rowId: string; periodKey: string; previousValue: number }[] = [];
        for (let r = 0; r < clipboard.rowCount; r++) {
          for (let c = 0; c < clipboard.colCount; c++) {
            const targetRow = visibleRows[startRowIdx + r];
            const targetPeriod = periods[startColIdx + c];
            if (!targetRow || !targetPeriod || targetPeriod.isActual || targetPeriod.isAggregate || targetRow.isGroup || targetRow.isCalculated) continue;
            undoEntries.push({ rowId: targetRow.id, periodKey: targetPeriod.key, previousValue: targetRow.values[targetPeriod.key] || 0 });
            onCellChange?.(targetRow.id, targetPeriod.key, clipboard.values[r][c]);
          }
        }
        if (undoEntries.length > 0) setUndoStack(stack => [...stack.slice(-9), undoEntries]);
      }

      if (e.key === "z" || e.key === "Z") {
        // Undo last change batch
        e.preventDefault();
        setUndoStack(stack => {
          if (stack.length === 0) return stack;
          const last = stack[stack.length - 1];
          last.forEach(entry => onCellChange?.(entry.rowId, entry.periodKey, entry.previousValue));
          return stack.slice(0, -1);
        });
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [rangeStart, rangeEnd, selectedCell, clipboard, visibleRows, periods, rows, onCellChange]);

  const toggleCollapse = (rowId: string) => {
    setCollapsed(prev => { const next = new Set(prev); next.has(rowId) ? next.delete(rowId) : next.add(rowId); return next; });
  };

  // Override statistics
  const overrideStats = useMemo(() => {
    let manual = 0, method = 0, ai = 0, netImpact = 0;
    rows.forEach(row => {
      if (!row.overrides || !row.originalValues) return;
      Object.entries(row.overrides).forEach(([key, origin]) => {
        if (origin === "human_manual" || origin === "human_breakback") manual++;
        else if (origin === "method") method++;
        else if (origin === "ai_cluster" || origin === "ai_cell") ai++;
        netImpact += (row.values[key] || 0) - (row.originalValues![key] || 0);
      });
    });
    return { manual, method, ai, total: manual + method + ai, netImpact };
  }, [rows]);

  const formatValue = useCallback((value: number | undefined, rowType?: string) => {
    if (value === undefined || value === null) return "";
    if (rowType === "units") return value.toLocaleString();
    if (rowType === "price") return `${value.toLocaleString()}`;
    if (rowType === "adjustment") return value === 0 ? "" : (value > 0 ? `+${value}` : `${value}`);
    const abs = Math.abs(value);
    if (abs >= 1e9) return `${value < 0 ? "(" : ""}${(abs / 1e9).toFixed(2)}B${value < 0 ? ")" : ""}`;
    if (abs >= 1e6) return `${value < 0 ? "(" : ""}${(abs / 1e6).toFixed(1)}M${value < 0 ? ")" : ""}`;
    if (abs >= 1e3) return `${value < 0 ? "(" : ""}${(abs / 1e3).toFixed(0)}K${value < 0 ? ")" : ""}`;
    return value.toLocaleString();
  }, []);

  const formatNetImpact = (v: number) => {
    const sign = v >= 0 ? "+" : "";
    if (Math.abs(v) >= 1e9) return `${sign}${(v / 1e9).toFixed(2)}B`;
    if (Math.abs(v) >= 1e6) return `${sign}${(v / 1e6).toFixed(1)}M`;
    if (Math.abs(v) >= 1e3) return `${sign}${(v / 1e3).toFixed(0)}K`;
    return `${sign}${v.toLocaleString()}`;
  };

  const startEdit = (rowId: string, periodKey: string, currentValue: number) => {
    setEditingCell(`${rowId}:${periodKey}`);
    setEditValue(String(currentValue || ""));
    setSelectedCell(null);
  };

  const commitEdit = (rowId: string, periodKey: string) => {
    const parsed = parseSmartInput(editValue);
    if (!isNaN(parsed) && onCellChange) {
      const row = rows.find(r => r.id === rowId);
      const prevVal = row?.values[periodKey] || 0;
      setUndoStack(stack => [...stack.slice(-9), [{ rowId, periodKey, previousValue: prevVal }]]);
      onCellChange(rowId, periodKey, parsed);
    }
    setEditingCell(null);
  };

  // Smart input parser: supports K/M suffixes and basic arithmetic
  const parseSmartInput = (input: string): number => {
    let expr = input.trim().replace(/,/g, "").replace(/\s/g, "");
    // Handle K/M/B suffixes (case-insensitive)
    expr = expr.replace(/(\d+\.?\d*)\s*[bB]/g, (_, n) => String(parseFloat(n) * 1e9));
    expr = expr.replace(/(\d+\.?\d*)\s*[mM]/g, (_, n) => String(parseFloat(n) * 1e6));
    expr = expr.replace(/(\d+\.?\d*)\s*[kK]/g, (_, n) => String(parseFloat(n) * 1e3));
    // Evaluate safe arithmetic (only digits, ., +, -, *, /, (, ))
    if (/^[\d.+\-*/()]+$/.test(expr)) {
      try { return Math.round(Function(`"use strict"; return (${expr})`)() as number); } catch { /* fall through */ }
    }
    const num = parseFloat(expr);
    return isNaN(num) ? NaN : Math.round(num);
  };

  const actualsCount = periods.filter(p => p.isActual).length;

  // Get override origin for a cell (must be before aiStats useMemo which references it)
  const getCellOrigin = (row: TimeRow, periodKey: string): OverrideOrigin | null => {
    if (row.overrides?.[periodKey]) return row.overrides[periodKey];
    if (!row.originalValues) return null;
    if (row.values[periodKey] !== row.originalValues[periodKey]) return "human_manual";
    return null;
  };

  // AI recommendation stats for summary chip + triage panel
  const aiStats = useMemo(() => {
    if (!showAiSuggestions) return { cells: [] as { rowId: string; rowLabel: string; periodKey: string; periodLabel: string; currentValue: number; suggestedValue: number; rationale?: string; rowType?: string }[], count: 0, netImpact: 0, rowCounts: new Map<string, number>() };
    const cells: { rowId: string; rowLabel: string; periodKey: string; periodLabel: string; currentValue: number; suggestedValue: number; rationale?: string; rowType?: string }[] = [];
    const rowCounts = new Map<string, number>();
    for (const r of visibleRows) {
      if (!r.aiSuggestions) continue;
      let rowCount = 0;
      for (const p of periods) {
        if (p.isActual) continue;
        const aiVal = r.aiSuggestions[p.key];
        const curVal = r.values[p.key];
        const origin = getCellOrigin(r, p.key);
        const key = `${r.id}:${p.key}`;
        if (aiVal !== undefined && aiVal !== curVal && origin !== "ai_cell" && origin !== "ai_cluster" && origin !== "human_manual" && !dismissedAi.has(key)) {
          cells.push({ rowId: r.id, rowLabel: r.label, periodKey: p.key, periodLabel: p.label, currentValue: curVal || 0, suggestedValue: aiVal, rationale: r.aiRationale, rowType: r.rowType });
          rowCount++;
        }
      }
      if (rowCount > 0) rowCounts.set(r.id, rowCount);
    }
    const netImpact = cells.reduce((s, c) => s + (c.suggestedValue - c.currentValue), 0);
    return { cells, count: cells.length, netImpact, rowCounts };
  }, [showAiSuggestions, visibleRows, periods, dismissedAi]);

  // Fill handle: get editable period keys after a given period (skip aggregates)
  const getPeriodsAfter = useCallback((periodKey: string): string[] => {
    const idx = periods.findIndex(p => p.key === periodKey);
    if (idx < 0) return [];
    return periods.slice(idx + 1).filter(p => !p.isActual && !p.isAggregate).map(p => p.key);
  }, [periods]);

  // Fill handle: double-click fills all remaining forecast periods
  const handleFillDoubleClick = useCallback((rowId: string, periodKey: string) => {
    const row = rows.find(r => r.id === rowId);
    if (!row) return;
    const value = row.values[periodKey];
    const targets = getPeriodsAfter(periodKey);
    targets.forEach(pk => onCellChange?.(rowId, pk, value));
  }, [rows, getPeriodsAfter, onCellChange]);

  // Fill handle: drag interaction
  const handleFillDragStart = useCallback((e: React.MouseEvent, rowId: string, periodKey: string) => {
    e.preventDefault();
    e.stopPropagation();
    const row = rows.find(r => r.id === rowId);
    if (!row) return;
    const sourceValue = row.values[periodKey];
    const editablePeriods = periods.filter(p => !p.isActual && !p.isAggregate).map(p => p.key);
    const sourceIdx = editablePeriods.indexOf(periodKey);
    if (sourceIdx < 0) return;

    setFillDrag({ sourceRowId: rowId, sourcePeriodKey: periodKey, targetPeriodKeys: [] });

    const handleMouseMove = (ev: MouseEvent) => {
      const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
      if (!el) return;
      const cell = el.closest("[data-cell-id]") as HTMLElement | null;
      if (!cell) return;
      const cellId = cell.getAttribute("data-cell-id");
      if (!cellId || !cellId.startsWith(rowId + ":")) return;
      const targetPk = cellId.split(":")[1];
      const targetIdx = editablePeriods.indexOf(targetPk);
      if (targetIdx < 0 || targetIdx === sourceIdx) return;
      // Support both left and right drag
      const minIdx = Math.min(sourceIdx, targetIdx);
      const maxIdx = Math.max(sourceIdx, targetIdx);
      const targets = editablePeriods.slice(minIdx, maxIdx + 1).filter(pk => pk !== periodKey);
      setFillDrag(prev => prev ? { ...prev, targetPeriodKeys: targets } : null);
    };

    const handleMouseUp = () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      setFillDrag(prev => {
        if (prev && prev.targetPeriodKeys.length > 0) {
          // Push to undo stack
          const undoEntries = prev.targetPeriodKeys.map(pk => ({ rowId, periodKey: pk, previousValue: row.values[pk] || 0 }));
          setUndoStack(stack => [...stack.slice(-9), undoEntries]);
          prev.targetPeriodKeys.forEach(pk => onCellChange?.(rowId, pk, sourceValue));
        }
        return null;
      });
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  }, [rows, periods, onCellChange]);

  return (
    <div style={expanded ? { position: "fixed", inset: 0, zIndex: 1200, background: "var(--bg-card)", overflow: "auto", padding: 16 } : { border: "1px solid var(--bg-card-border)", borderRadius: 6, overflow: "hidden", background: "var(--bg-card)", marginTop: 16 }}>
    <div style={{ border: expanded ? "1px solid var(--bg-card-border)" : "none", borderRadius: 6, overflow: "hidden" }}>
      {/* Header bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderBottom: "1px solid var(--bg-card-border)", background: "var(--bg-card)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {title && <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{title}</span>}
          <span style={{ fontSize: 10, color: "var(--text-muted)", background: "var(--bg-secondary)", padding: "2px 6px", borderRadius: 3 }}>{actualsCount} locked · {periods.length - actualsCount} editable</span>
          {headerExtra}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{ display: "flex", gap: 1, background: "var(--bg-secondary)", borderRadius: 4, padding: 1 }}>
            {(["month", "quarter", "year"] as TimeGranularity[]).map(g => {
              const isActive = activeGranularities.has(g);
              return (
                <button key={g} onClick={() => {
                  if (onGranularityToggle) { onGranularityToggle(g); }
                  else if (onTimeGranularityChange) { onTimeGranularityChange(g); }
                }} style={{ padding: "3px 8px", fontSize: 10, fontWeight: 500, borderRadius: 3, border: "none", cursor: "pointer", background: isActive ? "var(--bg-card)" : "transparent", color: isActive ? "var(--accent)" : "var(--text-muted)" }}>
                  {g === "month" ? "M" : g === "quarter" ? "Q" : "Y"}
                </button>
              );
            })}
          </div>
          <button onClick={() => setExpanded(!expanded)} title={expanded ? "Minimize" : "Maximize"} style={{ padding: "3px 6px", fontSize: 12, border: "none", cursor: "pointer", background: "transparent", color: "var(--text-muted)", borderRadius: 3 }} onMouseOver={e => (e.currentTarget.style.color = "var(--accent)")} onMouseOut={e => (e.currentTarget.style.color = "var(--text-muted)")}>
            {expanded ? "⊡" : "⛶"}
          </button>
        </div>
      </div>

      {/* Override summary bar — only shows when overrides exist */}
      {overrideStats.total > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "5px 12px", borderBottom: "1px solid var(--bg-card-border)", background: "rgba(249,250,251,0.5)", fontSize: 10 }}>
          {overrideStats.manual > 0 && (
            <span style={{ display: "flex", alignItems: "center", gap: 3 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: OVERRIDE_COLORS.human_manual.border, display: "inline-block" }} />
              <span style={{ color: "var(--text-secondary)" }}>{overrideStats.manual} manual</span>
            </span>
          )}
          {overrideStats.method > 0 && (
            <span style={{ display: "flex", alignItems: "center", gap: 3 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: OVERRIDE_COLORS.method.border, display: "inline-block" }} />
              <span style={{ color: "var(--text-secondary)" }}>{overrideStats.method} method</span>
            </span>
          )}
          {overrideStats.ai > 0 && (
            <span style={{ display: "flex", alignItems: "center", gap: 3 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: OVERRIDE_COLORS.ai_cell.border, display: "inline-block" }} />
              <span style={{ color: "var(--text-secondary)" }}>{overrideStats.ai} AI</span>
            </span>
          )}
          <span style={{ color: "var(--text-muted)" }}>|</span>
          <span style={{ fontWeight: 600, color: overrideStats.netImpact >= 0 ? "var(--success)" : "var(--error)", fontFeatureSettings: '"tnum"' }}>
            Net: {currency} {formatNetImpact(overrideStats.netImpact)}
          </span>
          {onResetAll && (
            <>
              <span style={{ color: "var(--text-muted)" }}>|</span>
              <button onClick={onResetAll} style={{ border: "none", background: "transparent", color: "var(--text-muted)", fontSize: 10, cursor: "pointer", textDecoration: "underline" }}>Reset All</button>
            </>
          )}
          {auditLog && auditLog.length > 0 && (
            <>
              <span style={{ color: "var(--text-muted)" }}>|</span>
              <button onClick={() => setShowAudit(!showAudit)} style={{ border: "none", background: "transparent", color: "var(--accent)", fontSize: 10, cursor: "pointer" }}>{showAudit ? "Hide" : "Show"} Trail ({auditLog.length})</button>
            </>
          )}
        </div>
      )}

      {/* Audit trail — collapsible */}
      {showAudit && auditLog && auditLog.length > 0 && (
        <div style={{ maxHeight: 160, overflowY: "auto", padding: "6px 12px", borderBottom: "1px solid var(--bg-card-border)", background: "var(--bg-secondary)", fontSize: 10 }}>
          {auditLog.slice(-20).reverse().map(entry => {
            const colors = OVERRIDE_COLORS[entry.origin];
            return (
              <div key={entry.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "3px 0", borderBottom: "1px solid rgba(230,232,236,0.3)" }}>
                <span style={{ color: "var(--text-muted)", minWidth: 42, fontFeatureSettings: '"tnum"' }}>{entry.timestamp.slice(11, 16)}</span>
                <span style={{ background: colors.bg, border: `1px solid ${colors.border}`, borderRadius: 3, padding: "1px 4px", fontSize: 9, fontWeight: 600, color: colors.border }}>{colors.label}</span>
                <span style={{ color: "var(--text-primary)", fontWeight: 500 }}>{entry.rowLabel}</span>
                <span style={{ color: "var(--text-muted)" }}>{entry.periodKey.slice(5)}/{entry.periodKey.slice(2, 4)}</span>
                <span style={{ color: "var(--text-muted)", fontFeatureSettings: '"tnum"' }}>{formatValue(entry.previousValue)} → <span style={{ color: "var(--text-primary)", fontWeight: 600 }}>{formatValue(entry.newValue)}</span></span>
                {entry.method && <span style={{ color: "#8B5CF6", fontSize: 9 }}>({entry.method}{entry.rate ? ` ${entry.rate > 0 ? "+" : ""}${entry.rate}%` : ""})</span>}
                {onRollback && <button onClick={() => onRollback(entry)} style={{ marginLeft: "auto", border: "1px solid var(--bg-card-border)", background: "var(--bg-card)", color: "var(--text-muted)", fontSize: 9, borderRadius: 3, padding: "1px 6px", cursor: "pointer", whiteSpace: "nowrap" }} title={`Revert to ${formatValue(entry.previousValue)}`}>↩ Undo</button>}
              </div>
            );
          })}
        </div>
      )}

      {/* Toolbar: AI review chip + Freeze panes */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "2px 4px", borderBottom: "1px solid var(--bg-card-border)" }}>
        <div>
          {showAiSuggestions && aiStats.count > 0 && (
            <button className={`ai-summary-chip${aiReviewMode ? " active" : ""}`} onClick={() => setAiReviewMode(prev => !prev)}>
              <span style={{ fontSize: 13 }}>✦</span>
              {aiReviewMode ? "Exit Review" : `Review AI Recommendations (${aiStats.count})`}
              {!aiReviewMode && <span style={{ fontFeatureSettings: '"tnum"' }}>· {aiStats.netImpact >= 0 ? "+" : ""}{formatValue(aiStats.netImpact)}</span>}
              {anomalies.length > 0 && !aiReviewMode && <span style={{ color: "var(--warning)" }}>· {anomalies.length} flag{anomalies.length !== 1 ? "s" : ""}</span>}
            </button>
          )}
        </div>
        <button
          onClick={() => setFreezeActuals(f => !f)}
          style={{ fontSize: 9, fontWeight: 600, color: freezeActuals ? "var(--accent)" : "var(--text-muted)", background: "transparent", border: `1px solid ${freezeActuals ? "var(--accent)" : "var(--bg-card-border)"}`, borderRadius: 4, padding: "2px 8px", cursor: "pointer", display: "flex", alignItems: "center", gap: 4, transition: "all 120ms" }}
        >
          {freezeActuals ? <Lock size={10} /> : <Unlock size={10} />} Freeze Actuals
        </button>
      </div>

      {/* Dense grid table */}
      <div style={{ overflowX: "auto", maxHeight: "calc(100vh - 280px)", overflowY: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, fontFeatureSettings: '"tnum"', lineHeight: 1.2 }}>
          <thead className="sticky-thead">
            <tr>
              <th style={{ position: "sticky", left: 0, zIndex: 3, background: "var(--bg-card)", padding: "6px 12px", textAlign: "left", fontWeight: 600, color: "var(--text-muted)", fontSize: 10, letterSpacing: "0.3px", minWidth: 200, borderBottom: "1px solid var(--bg-card-border)", borderRight: "1px solid var(--bg-card-border)" }}>ACCOUNT</th>
              <th style={{ padding: "6px 6px", textAlign: "center", fontWeight: 500, color: "var(--text-muted)", fontSize: 9, minWidth: 70, borderBottom: "1px solid var(--bg-card-border)", borderRight: "1px solid var(--bg-card-border)", letterSpacing: "0.3px", ...(freezeActuals ? { position: "sticky" as const, left: 200, zIndex: 3, background: "var(--bg-card)" } : {}) }}>METHOD</th>
              {periods.map((p, i) => (
                <th key={p.key} style={{ padding: "4px 6px", textAlign: "right", fontWeight: 500, fontSize: 10, minWidth: 68, color: "var(--text-secondary)", background: p.isActual ? "rgba(107,114,128,0.04)" : "transparent", borderBottom: `2px solid ${p.isActual ? "var(--text-muted)" : "var(--accent)"}`, borderRight: i === actualsCount - 1 ? "2px solid var(--bg-card-border)" : "none", ...(freezeActuals && p.isActual ? { position: "sticky" as const, left: 270 + i * 68, zIndex: 3, background: "var(--bg-card)" } : {}), ...(freezeActuals && i === actualsCount - 1 ? { boxShadow: "2px 0 6px rgba(0,0,0,0.08)" } : {}) }}>
                  <div>{p.label}</div>
                  <div style={{ fontSize: 8, fontWeight: 600, color: p.isActual ? "var(--text-muted)" : "var(--accent)", marginTop: 1 }}>{p.isActual ? "ACT" : "FCST"}</div>
                </th>
              ))}
              <th style={{ padding: "6px 10px", textAlign: "right", fontWeight: 700, fontSize: 10, minWidth: 78, borderBottom: "2px solid var(--text-primary)", borderLeft: "2px solid var(--bg-card-border)", color: "var(--text-primary)" }}>FY TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row, rowIdx) => {
              const vals = periods.map(p => row.values[p.key]).filter((v): v is number => Number.isFinite(v));
              const sum = Object.values(row.values).reduce((s, v) => s + (v || 0), 0);
              const fyRaw = row.total === "avg" ? (vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : 0) : row.total === "last" ? (vals[vals.length - 1] ?? 0) : row.total === "first" ? (vals[0] ?? 0) : sum;
              const fyTotal = Math.round(fyRaw * 100) / 100;
              const isHovered = hoveredRow === row.id;

              return (
                <tr key={row.id} className={`grid-row${row.isGroup ? " row-group-header" : ""}`} onMouseEnter={() => setHoveredRow(row.id)} onMouseLeave={() => setHoveredRow(null)} style={{ borderBottom: row.isGroup ? "1px solid var(--bg-card-border)" : "1px solid rgba(230,232,236,0.5)", background: row.isGroup || row.isCalculated ? "var(--bg-secondary)" : (isHovered ? "var(--bg-hover)" : "transparent"), transition: "background 0.1s" }}>
                  {/* Row label */}
                  <td className={!aiReviewMode && aiStats.rowCounts.has(row.id) ? "ai-row-bar" : undefined} style={{ position: "sticky", left: 0, zIndex: 2, background: row.isGroup || row.isCalculated ? "var(--bg-secondary)" : (isHovered ? "var(--bg-hover)" : "var(--bg-card)"), padding: "5px 12px", paddingLeft: `${12 + row.level * 14}px`, fontWeight: row.isGroup ? 600 : 400, color: "var(--text-primary)", fontSize: 11, borderRight: "1px solid var(--bg-card-border)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 240, boxShadow: "2px 0 4px rgba(0,0,0,0.02)" }}>
                    {row.isGroup && <span onClick={() => toggleCollapse(row.id)} style={{ cursor: "pointer", marginRight: 4, display: "inline-block", transform: collapsed.has(row.id) ? "rotate(-90deg)" : "rotate(0deg)", transition: "transform 0.12s", fontSize: 9, color: "var(--text-muted)" }}>▾</span>}
                    {row.label}
                    {/* accountCode hidden — clutters row labels */}
                    {!aiReviewMode && aiStats.rowCounts.has(row.id) && (
                      <span className="ai-row-badge" onClick={e => { e.stopPropagation(); setAiReviewMode(true); }}>
                        {aiStats.rowCounts.get(row.id)} AI
                      </span>
                    )}
                  </td>

                  {/* Method chip */}
                  <td style={{ padding: "2px 4px", textAlign: "center", borderRight: "1px solid var(--bg-card-border)", background: row.isGroup ? "var(--bg-secondary)" : (isHovered ? "var(--bg-hover)" : "var(--bg-card)"), ...(freezeActuals ? { position: "sticky" as const, left: 200, zIndex: 2 } : {}) }}>
                    {!row.isGroup && !row.isCalculated && row.method && (
                      <MethodChip method={row.method} rate={row.overrideRate} onChange={(m, r) => onMethodChange?.(row.id, m, r)} methods={methods} />
                    )}
                  </td>

                  {/* Period cells */}
                  {periods.map((p, i) => {
                    const value = p.isAggregate && p.aggregateOf
                      ? p.aggregateOf.reduce((sum, k) => sum + (row.values[k] || 0), 0)
                      : row.values[p.key];
                    const aiValue = row.aiSuggestions?.[p.key];
                    const cellId = `${row.id}:${p.key}`;
                    const isEditing = editingCell === cellId;
                    const canEdit = !p.isActual && !p.isAggregate && !row.isGroup && !row.isCalculated && !row.isBreakback;
                    const canBreakback = !p.isActual && !p.isAggregate && row.isBreakback;
                    const origin = p.isActual ? undefined : getCellOrigin(row, p.key);
                    const hasAi = showAiSuggestions && aiValue !== undefined && aiValue !== value && origin !== "ai_cell" && origin !== "ai_cluster" && origin !== "human_manual" && !dismissedAi.has(`${row.id}:${p.key}`);
                    const showAiInCell = hasAi && aiReviewMode; // Only show AI decoration in review mode
                    const cellAnomaly = aiReviewMode ? anomalies.find(a => a.rowId === row.id && a.periodKey === p.key) : undefined; // Anomalies only in review mode

                    if (isEditing) {
                      return (
                        <td key={p.key} style={{ padding: "2px 3px", borderRight: i === actualsCount - 1 ? "2px solid var(--bg-card-border)" : "none" }}>
                          <input autoFocus value={editValue}
                            onFocus={e => e.target.select()}
                            onChange={e => setEditValue(e.target.value)}
                            onBlur={() => commitEdit(row.id, p.key)}
                            onKeyDown={e => { if (e.key === "Enter") commitEdit(row.id, p.key); if (e.key === "Escape") setEditingCell(null); if (e.key === "Tab") { e.preventDefault(); commitEdit(row.id, p.key); } }}
                            style={{ width: "100%", padding: "2px 4px", border: "1.5px solid var(--accent)", borderRadius: 2, textAlign: "right", fontSize: 11, outline: "none", background: "#fff", color: "var(--text-primary)", fontFeatureSettings: '"tnum"' }}
                          />
                        </td>
                      );
                    }

                    // Cell styling based on override origin
                    const isBaseLevelEdit = canEdit && row.isBaseLevel && !p.isActual;
                    const isFrozen = freezeActuals && p.isActual;
                    const cellBg = p.isAggregate ? "rgba(107,114,128,0.06)"
                      : canBreakback ? "color-mix(in srgb, var(--accent) 4%, var(--bg-card))"
                      : isBaseLevelEdit ? "rgba(251,191,36,0.12)"
                      : origin ? OVERRIDE_COLORS[origin].bg
                      : isFrozen ? (row.isGroup || row.isCalculated ? "var(--bg-secondary)" : "var(--bg-card)")
                      : (p.isActual ? "rgba(107,114,128,0.03)" : (showAiInCell ? "var(--ai-tint)" : "transparent"));
                    const cellBorder = canBreakback ? "1px dashed var(--accent)"
                      : isBaseLevelEdit ? "1.5px solid #F59E0B"
                      : origin
                      ? `2.5px solid ${OVERRIDE_COLORS[origin].border}`
                      : "none";

                    const isSelected = selectedCell?.rowId === row.id && selectedCell?.periodKey === p.key;
                    const isFillTarget = fillDrag?.sourceRowId === row.id && fillDrag?.targetPeriodKeys.includes(p.key);
                    const inRange = rangeStart && rangeEnd && rowIdx >= Math.min(rangeStart.rowIdx, rangeEnd.rowIdx) && rowIdx <= Math.max(rangeStart.rowIdx, rangeEnd.rowIdx) && i >= Math.min(rangeStart.colIdx, rangeEnd.colIdx) && i <= Math.max(rangeStart.colIdx, rangeEnd.colIdx);

                    return (
                      <td key={p.key}
                        className={showAiInCell && !p.isActual ? "ai-review-cell" : undefined}
                        data-cell-id={`${row.id}:${p.key}`}
                        onClick={() => { (canEdit || canBreakback) && setSelectedCell({ rowId: row.id, periodKey: p.key }); if (!isDragging) { setRangeStart(null); setRangeEnd(null); } }}
                        onMouseDown={e => { if (e.button === 0 && !e.shiftKey) { setRangeStart({ rowIdx, colIdx: i }); setRangeEnd({ rowIdx, colIdx: i }); setIsDragging(true); } }}
                        onMouseEnter={() => { if (isDragging) setRangeEnd({ rowIdx, colIdx: i }); }}
                        onDoubleClick={() => {
                          if (canBreakback || canEdit) { startEdit(row.id, p.key, value); }
                        }}
                        onContextMenu={e => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, rowId: row.id, rowLabel: row.label, accountCode: row.accountCode, dimOverrides: row.dimOverrides, periodKey: p.key, periodLabel: p.label, value: value || 0 }); }}
                        style={{
                        padding: "5px 6px", textAlign: "right",
                        background: inRange ? "rgba(30,95,160,0.10)" : (isFillTarget ? "rgba(30,95,160,0.08)" : cellBg),
                        color: p.isActual ? "var(--text-muted)" : (value < 0 ? "var(--error)" : "var(--text-primary)"),
                        cursor: canEdit ? "cell" : (canBreakback ? "pointer" : "crosshair"),
                        fontWeight: row.isGroup ? 600 : (origin ? 600 : 400),
                        borderLeft: isFillTarget ? "1.5px dashed var(--accent)" : cellBorder,
                        borderRight: i === actualsCount - 1 ? "2px solid var(--bg-card-border)" : "none",
                        outline: isSelected ? "2px solid var(--accent)" : "none",
                        outlineOffset: -1,
                        fontSize: 11,
                        position: (freezeActuals && p.isActual) ? "sticky" as const : "relative",
                        left: (freezeActuals && p.isActual) ? 270 + i * 68 : undefined,
                        zIndex: (freezeActuals && p.isActual) ? 2 : undefined,
                        ...(freezeActuals && i === actualsCount - 1 ? { boxShadow: "2px 0 6px rgba(0,0,0,0.08)" } : {}),
                      }}
                        title={origin ? `${OVERRIDE_COLORS[origin].label} override` : (hasAi ? `AI suggests: ${formatValue(aiValue, row.rowType)}` : undefined)}
                      >
                        {formatValue(value, row.rowType)}
                        {showAiInCell && !p.isActual && (
                          <span className="ai-ghost-delta"> → {formatValue(aiValue, row.rowType)}</span>
                        )}
                        {(origin === "ai_cell" || origin === "ai_cluster") && <span style={{ position: "absolute", top: 2, right: 2, fontSize: 7, color: "var(--accent)" }}>AI</span>}
                        {origin === "anomaly" && <span style={{ position: "absolute", top: 2, right: 2, fontSize: 7, color: "var(--warning)" }}>!</span>}
                        {origin === "human_breakback" && <span style={{ position: "absolute", top: 2, right: 2, fontSize: 7, color: "var(--info, #06b6d4)" }}>↓</span>}
                        {origin === "method" && <span style={{ position: "absolute", top: 2, right: 2, fontSize: 7, color: "#8B5CF6" }}>M</span>}
                        {row.isCalculated && !p.isActual && !p.isAggregate && (
                          <span
                            onMouseDown={e => { e.stopPropagation(); e.preventDefault(); }}
                            onClick={e => { e.stopPropagation(); handleExploreFormula(row.accountCode || row.id, row.id, row.label, p.key, p.label, value || 0); }}
                            style={{ position: "absolute", bottom: 1, left: 2, fontSize: 8, cursor: "pointer", color: "var(--accent)", opacity: 0.6 }}
                            title="Explore formula"
                          >fx</span>
                        )}
                        {canBreakback && <span style={{ position: "absolute", bottom: 1, right: 2, fontSize: 8, color: "var(--accent)" }} title="Break-back: will distribute to base members">&#x2935;</span>}
                        {!canBreakback && !isSelected && (
                          <DataSourceBadge source={origin === "human_manual" ? "MANUAL" : origin === "ai_cell" || origin === "ai_cluster" ? "AI_ACCEPTED" : p.isActual ? "SEED" : "CALCULATED"} />
                        )}
                        {cellAnomaly && !origin && (
                          <span
                            onMouseDown={e => { e.stopPropagation(); e.preventDefault(); }}
                            onClick={e => { e.stopPropagation(); const rect = e.currentTarget.getBoundingClientRect(); setAnomalyPopup({ x: rect.left - 100, y: rect.bottom + 4, anomaly: cellAnomaly, currentValue: value || 0 }); }}
                            style={{ position: "absolute", top: 1, left: 2, fontSize: 9, cursor: "pointer", color: "var(--warning)" }}
                            title={`Anomaly: ${cellAnomaly.description}`}
                          >⚠</span>
                        )}
                        {/* Fill handle — small square at bottom-right of selected editable cell */}
                        {isSelected && (canEdit || canBreakback) && (
                          <span
                            onMouseDown={e => handleFillDragStart(e, row.id, p.key)}
                            onDoubleClick={e => { e.stopPropagation(); handleFillDoubleClick(row.id, p.key); }}
                            style={{ position: "absolute", bottom: -1, right: -1, width: 7, height: 7, background: "var(--accent)", border: "1px solid #fff", cursor: "crosshair", zIndex: 5 }}
                          />
                        )}
                      </td>
                    );
                  })}

                  {/* FY Total */}
                  <td style={{ padding: "5px 10px", textAlign: "right", fontWeight: 700, fontSize: 11, color: fyTotal < 0 ? "var(--error)" : "var(--text-primary)", borderLeft: "2px solid var(--bg-card-border)", background: "rgba(240,242,245,0.5)" }}>
                    {formatValue(fyTotal, row.rowType)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div style={{ padding: "4px 12px", fontSize: 9, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 6, borderTop: "1px solid var(--bg-card-border)" }}>
          <span style={{ width: 6, height: 6, borderRadius: 3, background: "var(--success)", display: "inline-block" }} />
          {visibleRows.length} rows scanned · {periods.length} periods · {actualsCount} actuals frozen
        </div>
      </div>

      {/* Footer */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "5px 12px", borderTop: "1px solid var(--bg-card-border)", fontSize: 10, color: "var(--text-muted)" }}>
        <span>{visibleRows.length} rows · {periods.length} periods</span>
        {rangeAgg ? (
          <span style={{ display: "flex", gap: 12, fontFeatureSettings: '"tnum"', fontSize: 10, color: "var(--text-primary)", fontWeight: 500 }}>
            <span>Count: <b>{rangeAgg.count}</b></span>
            <span>Sum: <b>{rangeAgg.sum >= 1e6 ? `ZAR${(rangeAgg.sum / 1e6).toFixed(1)}M` : rangeAgg.sum.toLocaleString("en", { maximumFractionDigits: 0 })}</b></span>
            <span>Avg: <b>{rangeAgg.avg >= 1e6 ? `ZAR${(rangeAgg.avg / 1e6).toFixed(1)}M` : rangeAgg.avg.toLocaleString("en", { maximumFractionDigits: 0 })}</b></span>
            <span>Min: <b>{rangeAgg.min >= 1e6 ? `ZAR${(rangeAgg.min / 1e6).toFixed(1)}M` : rangeAgg.min.toLocaleString("en", { maximumFractionDigits: 0 })}</b></span>
            <span>Max: <b>{rangeAgg.max >= 1e6 ? `ZAR${(rangeAgg.max / 1e6).toFixed(1)}M` : rangeAgg.max.toLocaleString("en", { maximumFractionDigits: 0 })}</b></span>
          </span>
        ) : (
          <span style={{ fontFeatureSettings: '"tnum"' }}>Hybrid Table · {overrideStats.total > 0 ? `${overrideStats.total} changes tracked` : "No overrides"}</span>
        )}
      </div>

      {/* Right-click context menu — WAI-ARIA menu pattern (Review Fix #15, #20) */}
      {contextMenu && (
        <>
          <div onClick={() => setContextMenu(null)} style={{ position: "fixed", inset: 0, zIndex: 998 }} />
          <div role="menu" aria-label={`${contextMenu.rowLabel} ${contextMenu.periodLabel}`} onKeyDown={e => { if (e.key === "Escape") setContextMenu(null); }} style={{ position: "fixed", left: contextMenu.x, top: contextMenu.y, zIndex: 999, background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: "var(--radius-sm)", overflow: "hidden", width: 220, boxShadow: "var(--shadow-md)" }}>
            <div style={{ padding: "6px 12px", borderBottom: "1px solid var(--bg-card-border)", fontSize: 10, color: "var(--text-muted)", fontWeight: 500 }}>
              {contextMenu.rowLabel} · {contextMenu.periodLabel} · {formatValue(contextMenu.value)}
              {dimensionContext && (
                <div style={{ marginTop: 2, fontSize: 9, color: "var(--text-muted)", opacity: 0.7 }}>
                  {[dimensionContext.dimPrimary, dimensionContext.dimSecondary, dimensionContext.dimTertiary, dimensionContext.dimQuaternary].filter(d => d && d !== "ALL").join(" / ") || "All dimensions"}
                </div>
              )}
            </div>
            <div role="menuitem" tabIndex={0} onClick={() => { navigator.clipboard?.writeText(String(contextMenu.value || 0)); setContextMenu(null); }} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 12px", fontSize: 12, color: "var(--text-primary)", cursor: "pointer", background: "transparent" }} onMouseOver={e => (e.currentTarget.style.background = "var(--bg-hover)")} onMouseOut={e => (e.currentTarget.style.background = "transparent")}>
              <span>Copy Value</span><span style={{ fontSize: 10, color: "var(--text-muted)" }}>Ctrl+C</span>
            </div>
            <div role="menuitem" tabIndex={0} onClick={() => { const acct = contextMenu.accountCode || contextMenu.rowId; const ov = contextMenu.dimOverrides || {}; const dimP = ov.dim_primary || dimensionContext?.dimPrimary || "ALL"; const dimS = ov.dim_secondary || dimensionContext?.dimSecondary || "ALL"; const dimT = ov.dim_tertiary || dimensionContext?.dimTertiary || "ALL"; const dimQ = ov.dim_quaternary || dimensionContext?.dimQuaternary || "ALL"; const ver = dimensionContext?.version || "3"; const period = contextMenu.periodKey || ""; const cellVal = contextMenu.value != null ? contextMenu.value : ""; setOverlayPage({ url: `/admin-calc?account=${encodeURIComponent(acct)}&embed=1&version=${ver}&dim_primary=${dimP}&dim_secondary=${dimS}&dim_tertiary=${dimT}&dim_quaternary=${dimQ}&period=${period}&cell_value=${encodeURIComponent(String(cellVal))}`, title: `Account Logic: ${contextMenu.rowLabel}` }); setContextMenu(null); }} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 12px", fontSize: 12, color: "var(--text-primary)", cursor: "pointer", background: "transparent" }} onMouseOver={e => (e.currentTarget.style.background = "var(--bg-hover)")} onMouseOut={e => (e.currentTarget.style.background = "transparent")}>
              <span>Maintain Account Logic</span>
            </div>
            {
              <div role="menuitem" tabIndex={0} onClick={() => { handleExploreFormula(contextMenu.accountCode || contextMenu.rowId, contextMenu.rowId, contextMenu.rowLabel, contextMenu.periodKey, contextMenu.periodLabel, contextMenu.value); setContextMenu(null); }} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 12px", fontSize: 12, color: "var(--text-primary)", cursor: "pointer", background: "transparent" }} onMouseOver={e => (e.currentTarget.style.background = "var(--bg-hover)")} onMouseOut={e => (e.currentTarget.style.background = "transparent")}>
                <span>Explore Formula</span><span style={{ fontSize: 10, color: "var(--text-muted)" }}>fx</span>
              </div>
            }
            <div style={{ height: 1, background: "var(--bg-card-border)", margin: "2px 0" }} role="separator" />
            <div role="menuitem" tabIndex={0} onClick={() => { setOverlayPage({ url: `/audit?account=${encodeURIComponent(contextMenu.rowId)}&period=${encodeURIComponent(contextMenu.periodKey)}&label=${encodeURIComponent(contextMenu.rowLabel)}&embed=1`, title: `Audit: ${contextMenu.rowLabel} — ${contextMenu.periodLabel}` }); setContextMenu(null); }} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 12px", fontSize: 12, color: "var(--text-primary)", cursor: "pointer", background: "transparent" }} onMouseOver={e => (e.currentTarget.style.background = "var(--bg-hover)")} onMouseOut={e => (e.currentTarget.style.background = "transparent")}>
              <span>View History</span><span style={{ fontSize: 10, color: "var(--text-muted)" }}>Ctrl+Shift+H</span>
            </div>
            <div role="menuitem" tabIndex={0} onClick={() => { const rect = document.elementFromPoint(contextMenu.x, contextMenu.y)?.getBoundingClientRect(); setCommentCell({ module: title || "planning", accountCode: contextMenu.accountCode || contextMenu.rowId, period: contextMenu.periodKey, versionId: parseInt(dimensionContext?.version || "3"), anchorX: rect?.right || contextMenu.x, anchorY: rect?.top || contextMenu.y }); setContextMenu(null); }} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 12px", fontSize: 12, color: "var(--text-primary)", cursor: "pointer", background: "transparent" }} onMouseOver={e => (e.currentTarget.style.background = "var(--bg-hover)")} onMouseOut={e => (e.currentTarget.style.background = "transparent")}>
              <span>Add Comment</span><span style={{ fontSize: 10, color: "var(--text-muted)" }}>💬</span>
            </div>
            {onDrillDown && (
              <>
                <div style={{ height: 1, background: "var(--bg-card-border)", margin: "2px 0" }} role="separator" />
                <div role="menuitem" tabIndex={0} onClick={() => { onDrillDown(contextMenu.rowId, contextMenu.rowLabel, contextMenu.periodKey, contextMenu.periodLabel, contextMenu.value); setContextMenu(null); }} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 12px", fontSize: 12, color: "var(--text-primary)", cursor: "pointer", background: "transparent" }} onMouseOver={e => (e.currentTarget.style.background = "var(--bg-hover)")} onMouseOut={e => (e.currentTarget.style.background = "transparent")}>
                  <span>Drill Down to Source</span>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* Cell Comment Popover */}
      {commentCell && (
        <CellCommentPopover
          module={commentCell.module}
          accountCode={commentCell.accountCode}
          period={commentCell.period}
          versionId={commentCell.versionId}
          anchorX={commentCell.anchorX}
          anchorY={commentCell.anchorY}
          onClose={() => setCommentCell(null)}
        />
      )}

      {/* Audit Trail Drawer */}
      {auditDrawerCell && (
        <AuditTrailDrawer
          module={auditDrawerCell.module}
          accountCode={auditDrawerCell.accountCode}
          period={auditDrawerCell.period}
          versionId={auditDrawerCell.versionId}
          currentValue={auditDrawerCell.currentValue}
          entries={(auditLog || [])
            .filter(e => e.rowId === auditDrawerCell.accountCode && e.periodKey === auditDrawerCell.period)
            .map(e => ({ id: e.id, action: (e.origin === "ai_cell" || e.origin === "ai_cluster" ? "AI_ACCEPT" : "CELL_EDIT") as "AI_ACCEPT" | "CELL_EDIT", previousValue: e.previousValue, newValue: e.newValue, delta: e.newValue - e.previousValue, currency, userName: "current_user", timestamp: e.timestamp, sessionId: "local" }))}
          onClose={() => setAuditDrawerCell(null)}
          onRestore={(_auditId, _value) => { setAuditDrawerCell(null); }}
        />
      )}

      {/* AI Triage Panel — opens when review mode is ON */}
      {aiReviewMode && (
        <AiTriagePanel
          recommendations={aiStats.cells}
          anomalyCount={anomalies.length}
          onAccept={(rowId, periodKey) => { onAcceptAi?.(rowId, periodKey); }}
          onDismiss={(rowId, periodKey) => { setDismissedAi(prev => { const next = new Set(prev); next.add(`${rowId}:${periodKey}`); return next; }); }}
          onAcceptAll={() => { aiStats.cells.forEach(c => onAcceptAi?.(c.rowId, c.periodKey)); setAiReviewMode(false); }}
          onDismissAll={() => { setDismissedAi(prev => { const next = new Set(prev); aiStats.cells.forEach(c => next.add(`${c.rowId}:${c.periodKey}`)); return next; }); setAiReviewMode(false); }}
          onClose={() => setAiReviewMode(false)}
          formatValue={formatValue}
        />
      )}

      {/* Anomaly popup — appears on click of ⚠ badge */}
      {anomalyPopup && (
        <>
          <div onClick={() => setAnomalyPopup(null)} style={{ position: "fixed", inset: 0, zIndex: 1000 }} />
          <div style={{ position: "fixed", left: anomalyPopup.x, top: anomalyPopup.y, zIndex: 1001, background: "var(--bg-card)", border: "1.5px solid var(--warning)", borderRadius: 8, padding: 14, minWidth: 260, maxWidth: 320, boxShadow: "0 8px 24px rgba(0,0,0,0.12)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
              <AlertTriangle size={12} style={{ color: "var(--warning)" }} />
              <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 6px", borderRadius: 3, background: "rgba(217,119,6,0.1)", color: "var(--warning)" }}>{anomalyPopup.anomaly.severity}</span>
              <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)" }}>Anomaly Detected</span>
            </div>
            <p style={{ fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.5, margin: "0 0 10px" }}>{anomalyPopup.anomaly.description}</p>
            {anomalyPopup.anomaly.suggestedValue !== undefined && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0", borderTop: "1px solid var(--bg-card-border)", marginBottom: 8 }}>
                <span style={{ fontSize: 10, color: "var(--text-muted)" }}>Current: {formatValue(anomalyPopup.currentValue)}</span>
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>→</span>
                <span style={{ fontSize: 11, fontWeight: 600, color: "var(--accent)" }}>Suggested: {formatValue(anomalyPopup.anomaly.suggestedValue)}</span>
              </div>
            )}
            <button onClick={() => { onAcceptAnomaly?.(anomalyPopup.anomaly.id, anomalyPopup.anomaly.rowId, anomalyPopup.anomaly.periodKey, anomalyPopup.anomaly.suggestedValue || anomalyPopup.currentValue); setAnomalyPopup(null); }} style={{ width: "100%", padding: "6px 12px", fontSize: 11, fontWeight: 600, border: "none", borderRadius: 4, background: "var(--warning)", color: "#fff", cursor: "pointer" }}>
              Accept as Override
            </button>
          </div>
        </>
      )}

      {/* Built-in Formula Explorer — rendered at grid level, not inside AI triage */}
      {formulaState && !onExploreFormula && (
        <FormulaExplorer
          isOpen={true}
          onClose={() => setFormulaState(null)}
          accountCode={formulaState.accountCode}
          accountLabel={formulaState.accountLabel}
          periodKey={formulaState.periodKey}
          periodLabel={formulaState.periodLabel}
          currentValue={formulaState.value}
          version={title || "planning"}
          module={title || "planning"}
          formulas={__formulas}
          currentValues={buildCurrentValues(rows, formulaState.periodKey)}
          currency={currency}
          method={formulaState.method}
          overrideRate={formulaState.overrideRate}
          priorValue={formulaState.priorValue}
          moduleFormula={formulaState.moduleFormula}
        />
      )}

      {/* Overlay page popup — lineage / audit in iframe */}
      {overlayPage && (
        <>
          <div onClick={() => setOverlayPage(null)} style={{ position: "fixed", inset: 0, zIndex: 1100, background: "rgba(0,0,0,0.4)", backdropFilter: "blur(2px)" }} />
          <div style={{ position: "fixed", top: "5%", left: "10%", width: "80%", height: "88%", zIndex: 1101, background: "var(--bg-card)", borderRadius: 10, overflow: "hidden", boxShadow: "0 12px 40px rgba(0,0,0,0.2)", display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 16px", borderBottom: "1px solid var(--bg-card-border)", background: "var(--bg-secondary)" }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>{overlayPage.title}</span>
              <button onClick={() => setOverlayPage(null)} style={{ width: 28, height: 28, border: "none", borderRadius: 4, background: "transparent", cursor: "pointer", fontSize: 16, color: "var(--text-muted)", display: "flex", alignItems: "center", justifyContent: "center" }} onMouseOver={e => (e.currentTarget.style.background = "var(--bg-hover)")} onMouseOut={e => (e.currentTarget.style.background = "transparent")}>✕</button>
            </div>
            <iframe src={overlayPage.url} style={{ flex: 1, border: "none", width: "100%", height: "100%" }} />
          </div>
        </>
      )}
    </div>
    </div>
  );
}
