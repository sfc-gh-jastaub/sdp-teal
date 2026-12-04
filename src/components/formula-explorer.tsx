"use client";
import { useState, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { X, ChevronRight, ArrowUpRight, ArrowDownRight, Clock } from "lucide-react";
import {
  parseExpression, extractRefs, buildDependencyGraph, topoSort,
  evaluateAll, FormulaRow, classifyAllCertainty, CertaintyType, ConfidenceInterval, propagateCI,
} from "@/lib/calc-engine";
import { apiFetch } from "@/lib/api-fetch";

// ─── INTERFACES ──────────────────────────────────────────────

interface ModuleFormula {
  expression: string;
  inputs: { label: string; value: number }[];
  result: number;
  op?: string;
}

interface FormulaExplorerProps {
  isOpen: boolean;
  onClose: () => void;
  accountCode: string;
  accountLabel: string;
  periodKey: string;
  periodLabel: string;
  currentValue: number;
  version: string;
  entity?: string;
  bu?: string;
  module: string;
  formulas: FormulaRow[];
  currentValues: Map<string, number>;
  currency: string;
  method?: string;
  overrideRate?: number;
  priorValue?: number;
  moduleFormula?: ModuleFormula;
}

interface AuditLogEntry {
  LOG_ID: string;
  RUN_ID: string;
  TIMESTAMP: string;
  EVENT_TYPE: string;
  ACCOUNT_CODE: string;
  ENTITY: string | null;
  BU: string | null;
  PERIOD: string | null;
  VERSION: string | null;
  PREVIOUS_VALUE: number | null;
  NEW_VALUE: number;
  FORMULA_USED: string | null;
  INPUT_VALUES: Record<string, number> | null;
  TRIGGERED_BY: string | null;
  USER_ID: string | null;
  MODULE: string | null;
  CONFIDENCE: number | null;
  RATIONALE: string | null;
  SIGNAL_SOURCE: string | null;
  SEVERITY: string | null;
  PROPOSAL_ID: string | null;
}

type TabId = "formula" | "dependencies" | "history";

// ─── HELPERS ─────────────────────────────────────────────────

const compactFmt = new Intl.NumberFormat("en-GB", {
  notation: "compact",
  compactDisplay: "short",
  maximumFractionDigits: 1,
});

function fmtVal(v: number, currency: string): string {
  const sym = currency === "GBP" ? "\u00a3" : currency === "USD" ? "$" : currency === "EUR" ? "\u20ac" : currency;
  const sep = sym.length > 1 ? " " : "";
  return `${sym}${sep}${compactFmt.format(v)}`;
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffH = (now.getTime() - d.getTime()) / 3_600_000;
  if (diffH < 1) return `${Math.round(diffH * 60)}m ago`;
  if (diffH < 24) return `${Math.round(diffH)}h ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// ─── COMPONENT ───────────────────────────────────────────────

export default function FormulaExplorer({
  isOpen,
  onClose,
  accountCode,
  accountLabel,
  periodKey,
  periodLabel,
  currentValue,
  version,
  entity,
  bu,
  module,
  formulas,
  currentValues,
  currency,
  method,
  overrideRate,
  priorValue,
  moduleFormula,
}: FormulaExplorerProps) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>("formula");
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [exploredCode, setExploredCode] = useState(accountCode);
  const [exploredLabel, setExploredLabel] = useState(accountLabel);
  const [breadcrumbs, setBreadcrumbs] = useState<{ code: string; label: string }[]>([]);

  // Animate in
  useEffect(() => {
    if (isOpen) requestAnimationFrame(() => setOpen(true));
  }, [isOpen]);

  // Reset when account changes externally
  useEffect(() => {
    setExploredCode(accountCode);
    setExploredLabel(accountLabel);
    setBreadcrumbs([]);
    setActiveTab("formula");
  }, [accountCode, accountLabel]);

  // Close on Escape
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") handleClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Load audit history lazily
  useEffect(() => {
    if (activeTab !== "history") return;
    setAuditLoading(true);
    const qs = new URLSearchParams({ account_code: exploredCode, version });
    if (periodKey) qs.set("period", periodKey);
    apiFetch<{ data: AuditLogEntry[] }>(`/api/audit/lineage?${qs.toString()}`)
      .then(res => setAuditLog(res?.data ?? []))
      .catch(() => setAuditLog([]))
      .finally(() => setAuditLoading(false));
  }, [activeTab, exploredCode, version, periodKey]);

  function handleClose() {
    setOpen(false);
    setTimeout(onClose, 300);
  }

  // ─── Formula analysis ────────────────────────────────────────
  const formula = useMemo(
    () => formulas.find(f => f.accountCode === exploredCode && f.isActive),
    [formulas, exploredCode]
  );

  const parsed = useMemo(() => {
    if (!formula?.expression) return null;
    return parseExpression(formula.expression);
  }, [formula]);

  const refs = useMemo(() => (parsed?.ast ? extractRefs(parsed.ast) : []), [parsed]);

  // ─── Resolved values: evaluate all formulas from grid inputs ─
  const resolvedValues = useMemo(() => {
    try {
      return evaluateAll(formulas, currentValues);
    } catch {
      return currentValues;
    }
  }, [formulas, currentValues]);

  const refValues = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of refs) map[r] = resolvedValues.get(r) ?? 0;
    return map;
  }, [refs, resolvedValues]);

  // ─── Dependency graph ────────────────────────────────────────
  const { upstream, downstream, tierMap } = useMemo(() => {
    const graph = buildDependencyGraph(formulas);
    const { tiers } = topoSort(graph);
    const tm = new Map<string, number>();
    tiers.forEach((tier, i) => tier.forEach(c => tm.set(c, i)));

    // Upstream = what this account depends on
    const up = graph.get(exploredCode) ?? [];
    // Downstream = what depends on this account
    const down: string[] = [];
    for (const [code, deps] of graph.entries()) {
      if (deps.includes(exploredCode)) down.push(code);
    }
    return { upstream: up, downstream: down, tierMap: tm };
  }, [formulas, exploredCode]);

  const certaintyMap = useMemo(() => {
    const graph = buildDependencyGraph(formulas);
    return classifyAllCertainty(formulas, graph);
  }, [formulas]);

  const exploredCertainty = certaintyMap.get(exploredCode) ?? "deterministic";
  const exploredCI = useMemo(() => {
    const row = formulas.find(f => f.accountCode === exploredCode && f.isActive);
    if (!row) return null;
    if (row.confidenceInterval) return row.confidenceInterval;
    if (exploredCertainty === "deterministic") return null;
    const val = resolvedValues.get(exploredCode) ?? currentValue;
    const conf = row.aiConfidence ?? 0.85;
    const spread = val * (1 - conf) * 1.2;
    return { level: 0.90, low: val - spread, mid: val, high: val + spread } as ConfidenceInterval;
  }, [exploredCode, exploredCertainty, formulas, resolvedValues, currentValue]);

  // Navigate into a dependency
  function drillInto(code: string) {
    const f = formulas.find(f => f.accountCode === code);
    setBreadcrumbs(prev => [...prev, { code: exploredCode, label: exploredLabel }]);
    setExploredCode(code);
    setExploredLabel(f?.accountCode ?? code);
    setActiveTab("formula");
  }

  function navigateBack(idx: number) {
    const target = breadcrumbs[idx];
    setBreadcrumbs(prev => prev.slice(0, idx));
    setExploredCode(target.code);
    setExploredLabel(target.label);
  }

  if (!isOpen) return null;

  const currentTier = tierMap.get(exploredCode) ?? 0;
  const exploredValue = resolvedValues.get(exploredCode) ?? currentValue;

  const panel = (
    <div style={S.wrapper}>
      <div style={{ ...S.backdrop, opacity: open ? 1 : 0 }} onClick={handleClose} />
      <div style={{ ...S.panel, transform: open ? "translateX(0)" : "translateX(100%)" }} role="dialog" aria-label="Formula Explorer">

        {/* Header */}
        <div style={S.header}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={S.title}>Formula Explorer</div>
            <div style={S.subtitle}>{exploredCode} &middot; {periodLabel} &middot; {version}</div>
          </div>
          <button style={S.closeBtn} onClick={handleClose} aria-label="Close"><X size={18} /></button>
        </div>

        {/* Breadcrumbs */}
        {breadcrumbs.length > 0 && (
          <div style={S.breadcrumbs}>
            {breadcrumbs.map((b, i) => (
              <span key={i}>
                <button style={S.breadcrumbBtn} onClick={() => navigateBack(i)}>{b.code}</button>
                <ChevronRight size={10} style={{ color: "var(--text-muted)", margin: "0 2px" }} />
              </span>
            ))}
            <span style={{ fontSize: 11, fontWeight: 600, color: "var(--accent)" }}>{exploredCode}</span>
          </div>
        )}

        {/* Current value banner */}
        <div style={S.valueBanner}>
          <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Current Value</span>
          <span style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)", fontFeatureSettings: '"tnum"' }}>
            {fmtVal(exploredValue, currency)}
          </span>
          <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
            {formula && (
              <span style={{
                fontSize: 9, fontWeight: 600, padding: "2px 6px", borderRadius: 3,
                background: formula.formulaSource === "AI_CONFIRMED" ? "var(--ai-tint)" : formula.formulaSource === "AI_SUGGESTED" ? "var(--ai-tint)" : "var(--bg-secondary)",
                color: formula.formulaSource.startsWith("AI") ? "var(--accent)" : "var(--text-muted)",
              }}>
                {formula.calcType} &middot; Tier {currentTier}
                {formula.formulaSource.startsWith("AI") && " \u2726 AI"}
              </span>
            )}
            <CertaintyBadge type={exploredCertainty} />
          </div>
        </div>

        {/* Confidence interval bar */}
        {exploredCI && exploredCertainty !== "deterministic" && (
          <div style={{ padding: "8px 20px", background: "var(--bg-secondary)", borderBottom: "1px solid var(--bg-card-border)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
              <span style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", fontFeatureSettings: '"tnum"' }}>{fmtVal(exploredCI.low, currency)}</span>
              <span style={{ fontSize: 9, color: "var(--text-muted)" }}>{Math.round(exploredCI.level * 100)}% confidence interval</span>
              <span style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", fontFeatureSettings: '"tnum"' }}>{fmtVal(exploredCI.high, currency)}</span>
            </div>
            <CIBar ci={exploredCI} certainty={exploredCertainty} />
          </div>
        )}

        {/* Tab bar */}
        <div style={S.tabBar}>
          {(["formula", "dependencies", "history"] as TabId[]).map(tab => (
            <button key={tab} style={{ ...S.tab, ...(activeTab === tab ? S.tabActive : {}) }}
              onClick={() => setActiveTab(tab)}>
              {tab === "formula" ? "Formula" : tab === "dependencies" ? "Dependencies" : "Audit History"}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div style={S.body}>

          {/* ── FORMULA TAB ──────────────────────────────────── */}
          {activeTab === "formula" && (
            <div>
              {/* Module-level formula (e.g. Revenue = Units × ASP in PxQ grids) */}
              {moduleFormula && (
                <div style={{ marginBottom: 20 }}>
                  <div style={S.sectionLabel}>Module Formula</div>
                  <div style={S.expressionBox}>
                    <code style={{ fontSize: 12, color: "var(--accent)", wordBreak: "break-all" }}>
                      {moduleFormula.expression}
                    </code>
                  </div>
                  <div style={S.sectionLabel}>Inputs ({moduleFormula.inputs.length})</div>
                  {moduleFormula.inputs.map((inp, i) => (
                    <div key={i} style={S.inputRow}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 11, fontWeight: 500, color: "var(--text-primary)" }}>{inp.label}</div>
                        <div style={{ fontSize: 10, color: "var(--text-muted)" }}>Driver input</div>
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 600, fontFeatureSettings: '"tnum"' }}>{fmtVal(inp.value, currency)}</div>
                    </div>
                  ))}
                  <div style={{ ...S.sectionLabel, marginTop: 16 }}>Result</div>
                  <div style={S.resultRow}>
                    <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                      {moduleFormula.inputs.map(i => fmtVal(i.value, currency)).join(moduleFormula.op ?? " × ")}
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "var(--success)", fontFeatureSettings: '"tnum"' }}>
                      = {fmtVal(moduleFormula.result, currency)}
                    </span>
                  </div>
                </div>
              )}

              {/* P&L chain: show downstream formulas that reference this account */}
              {moduleFormula && downstream.length > 0 && (
                <div style={{ marginBottom: 20 }}>
                  <div style={S.sectionLabel}>P&L Calculation Chain</div>
                  {downstream.map(code => {
                    const df = formulas.find(f => f.accountCode === code && f.isActive);
                    return (
                      <div key={code} style={S.inputRow} onClick={() => drillInto(code)}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 11, fontWeight: 500, color: "var(--text-primary)" }}>[{code}]</div>
                          <div style={{ fontSize: 10, color: "var(--text-muted)" }}>
                            {df?.expression || df?.calcType || "FORMULA"}
                          </div>
                        </div>
                        <div style={{ fontSize: 12, fontWeight: 600, fontFeatureSettings: '"tnum"' }}>
                          {fmtVal(resolvedValues.get(code) ?? 0, currency)}
                        </div>
                        <ChevronRight size={14} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
                      </div>
                    );
                  })}
                </div>
              )}

              {!formula?.expression ? (
                <div>
                  {method ? (
                    <div>
                      <div style={S.sectionLabel}>Forecast Method</div>
                      <div style={S.expressionBox}>
                        <code style={{ fontSize: 12, color: "var(--accent)" }}>
                          {method === "YoY" ? "Year-over-Year Growth" : method === "MoM" ? "Month-over-Month" : method === "SMA" ? "Simple Moving Average (3m)" : method === "RunRate" ? "Annualised Run Rate" : method === "MLForecast" ? "ML Forecast (Snowflake Cortex)" : method === "Manual" ? "Manual / Direct Input" : method}
                          {overrideRate != null && ` @ ${overrideRate.toFixed(1)}%`}
                        </code>
                      </div>

                      {priorValue != null && (
                        <>
                          <div style={S.sectionLabel}>Driver Calculation</div>
                          <div style={S.inputRow}>
                            <div style={{ flex: 1 }}>
                              <div style={{ fontSize: 11, fontWeight: 500, color: "var(--text-primary)" }}>Prior Period Value</div>
                              <div style={{ fontSize: 10, color: "var(--text-muted)" }}>Base input for {method} method</div>
                            </div>
                            <div style={{ fontSize: 12, fontWeight: 600, fontFeatureSettings: '"tnum"' }}>{fmtVal(priorValue, currency)}</div>
                          </div>
                          {overrideRate != null && (
                            <div style={S.inputRow}>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontSize: 11, fontWeight: 500, color: "var(--text-primary)" }}>Growth Rate</div>
                                <div style={{ fontSize: 10, color: "var(--text-muted)" }}>Applied multiplier</div>
                              </div>
                              <div style={{ fontSize: 12, fontWeight: 600, color: overrideRate >= 0 ? "var(--success)" : "var(--error)", fontFeatureSettings: '"tnum"' }}>{overrideRate >= 0 ? "+" : ""}{overrideRate.toFixed(1)}%</div>
                            </div>
                          )}
                          <div style={{ ...S.sectionLabel, marginTop: 16 }}>Result</div>
                          <div style={S.resultRow}>
                            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                              {fmtVal(priorValue, currency)} × {overrideRate != null ? `(1 + ${overrideRate.toFixed(1)}%)` : method}
                            </span>
                            <span style={{ fontSize: 14, fontWeight: 700, color: "var(--success)", fontFeatureSettings: '"tnum"' }}>
                              = {fmtVal(currentValue, currency)}
                            </span>
                          </div>
                        </>
                      )}

                      {!priorValue && (
                        <div style={S.emptyState}>
                          {method === "Manual" ? "Values entered directly by the planner." : `Computed using ${method} method from historical data.`}
                        </div>
                      )}
                    </div>
                  ) : (
                    moduleFormula ? null : <div style={S.emptyState}>
                      {formula?.calcType === "INPUT" ? "This is an INPUT account \u2014 values are entered manually or imported."
                        : formula?.calcType === "AGG" ? "This is an AGG account \u2014 value is the sum of its children."
                        : "No formula defined for this account. Right-click \u2192 Maintain Account Logic to configure."}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {/* Expression */}
                  <div style={S.sectionLabel}>Expression</div>
                  <div style={S.expressionBox}>
                    <code style={{ fontSize: 12, color: "var(--accent)", wordBreak: "break-all" }}>
                      {formula.expression}
                    </code>
                  </div>

                  {/* Inputs */}
                  <div style={S.sectionLabel}>Inputs ({refs.length})</div>
                  {refs.map(ref => {
                    const refFormula = formulas.find(f => f.accountCode === ref && f.isActive);
                    const refCertainty = certaintyMap.get(ref) ?? "deterministic";
                    return (
                      <div key={ref} style={S.inputRow} onClick={() => drillInto(ref)}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                            <CertaintyDot type={refCertainty} />
                            <span style={{ fontSize: 11, fontWeight: 500, color: "var(--text-primary)" }}>[{ref}]</span>
                          </div>
                          <div style={{ fontSize: 10, color: "var(--text-muted)", marginLeft: 14 }}>
                            {refFormula?.calcType ?? "INPUT"} &middot; Tier {tierMap.get(ref) ?? 0}
                          </div>
                        </div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", fontFeatureSettings: '"tnum"' }}>
                          {fmtVal(refValues[ref] ?? 0, currency)}
                        </div>
                        <ChevronRight size={14} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
                      </div>
                    );
                  })}

                  {/* Result */}
                  <div style={{ ...S.sectionLabel, marginTop: 16 }}>Result</div>
                  <div style={S.resultRow}>
                    <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{formula.expression}</span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "var(--success)", fontFeatureSettings: '"tnum"' }}>
                      = {fmtVal(exploredValue, currency)}
                    </span>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ── DEPENDENCIES TAB ─────────────────────────────── */}
          {activeTab === "dependencies" && (
            <div>
              <div style={S.sectionLabel}>
                <ArrowUpRight size={12} style={{ color: "var(--accent)" }} /> Upstream ({upstream.length})
              </div>
              {upstream.length === 0 ? (
                <div style={S.emptyState}>No upstream dependencies \u2014 this is a leaf/INPUT account.</div>
              ) : upstream.map(code => (
                <div key={code} style={S.depRow} onClick={() => drillInto(code)}>
                  <span style={{ fontSize: 11, fontWeight: 500, color: "var(--text-primary)" }}>[{code}]</span>
                  <span style={{ fontSize: 10, color: "var(--text-muted)" }}>Tier {tierMap.get(code) ?? 0}</span>
                  <span style={{ fontSize: 11, fontWeight: 600, fontFeatureSettings: '"tnum"' }}>{fmtVal(resolvedValues.get(code) ?? 0, currency)}</span>
                  <ChevronRight size={14} style={{ color: "var(--text-muted)" }} />
                </div>
              ))}

              <div style={{ ...S.sectionLabel, marginTop: 20 }}>
                <ArrowDownRight size={12} style={{ color: "var(--warning)" }} /> Downstream ({downstream.length})
              </div>
              {downstream.length === 0 ? (
                <div style={S.emptyState}>No downstream dependents \u2014 nothing derives from this account.</div>
              ) : (
                <>
                  {downstream.length > 3 && (
                    <div style={{ fontSize: 10, color: "var(--warning)", marginBottom: 8, padding: "4px 8px", background: "rgba(217,119,6,0.06)", borderRadius: 4 }}>
                      Editing this account will cascade to {downstream.length} dependent accounts.
                    </div>
                  )}
                  {downstream.map(code => (
                    <div key={code} style={S.depRow} onClick={() => drillInto(code)}>
                      <span style={{ fontSize: 11, fontWeight: 500, color: "var(--text-primary)" }}>[{code}]</span>
                      <span style={{ fontSize: 10, color: "var(--text-muted)" }}>Tier {tierMap.get(code) ?? 0}</span>
                      <span style={{ fontSize: 11, fontWeight: 600, fontFeatureSettings: '"tnum"' }}>{fmtVal(resolvedValues.get(code) ?? 0, currency)}</span>
                      <ChevronRight size={14} style={{ color: "var(--text-muted)" }} />
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          {/* ── AUDIT HISTORY TAB ────────────────────────────── */}
          {activeTab === "history" && (
            <div>
              {auditLoading ? (
                <div style={S.emptyState}>Loading audit history...</div>
              ) : auditLog.length === 0 ? (
                <div style={S.emptyState}>No audit history found for this account.</div>
              ) : (
                auditLog.map(entry => (
                  <div key={entry.LOG_ID || Math.random()} style={S.auditEntry}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                      <EventDot type={entry.EVENT_TYPE} />
                      <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)" }}>
                        {entry.EVENT_TYPE.replace(/_/g, " ")}
                      </span>
                      <span style={{ fontSize: 10, color: "var(--text-muted)", marginLeft: "auto" }}>
                        <Clock size={9} style={{ marginRight: 2 }} />
                        {entry.TIMESTAMP ? fmtTime(entry.TIMESTAMP) : ""}
                      </span>
                    </div>
                    {entry.PREVIOUS_VALUE != null && (
                      <div style={{ fontSize: 11, color: "var(--text-secondary)", fontFeatureSettings: '"tnum"' }}>
                        {fmtVal(entry.PREVIOUS_VALUE, currency)} <span style={{ color: "var(--text-muted)" }}>&rarr;</span> {fmtVal(entry.NEW_VALUE, currency)}
                        <span style={{ marginLeft: 6, fontSize: 10, color: entry.NEW_VALUE > entry.PREVIOUS_VALUE ? "var(--success)" : "var(--error)" }}>
                          ({entry.NEW_VALUE >= entry.PREVIOUS_VALUE ? "+" : ""}{fmtVal(entry.NEW_VALUE - entry.PREVIOUS_VALUE, currency)})
                        </span>
                      </div>
                    )}
                    {entry.FORMULA_USED && (
                      <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                        Formula: <code style={{ color: "var(--accent)" }}>{entry.FORMULA_USED}</code>
                      </div>
                    )}
                    {entry.INPUT_VALUES && Object.keys(entry.INPUT_VALUES).length > 0 && (
                      <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                        Inputs: {Object.entries(entry.INPUT_VALUES).map(([k, v]) => `[${k}]=${fmtVal(v, currency)}`).join(", ")}
                      </div>
                    )}
                    {entry.TRIGGERED_BY && (
                      <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                        Triggered by: <span style={{ color: "var(--accent)" }}>[{entry.TRIGGERED_BY}]</span>
                      </div>
                    )}
                    {entry.USER_ID && (
                      <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 1 }}>
                        User: {entry.USER_ID}
                      </div>
                    )}
                    {entry.CONFIDENCE != null && (
                      <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 1 }}>
                        Confidence: <span style={{ color: entry.CONFIDENCE > 0.8 ? "var(--success)" : "var(--warning)" }}>{(entry.CONFIDENCE * 100).toFixed(0)}%</span>
                      </div>
                    )}
                    {entry.RATIONALE && (
                      <div style={{ fontSize: 10, color: "var(--text-secondary)", marginTop: 2, lineHeight: 1.4 }}>
                        {entry.RATIONALE}
                      </div>
                    )}
                    {entry.SEVERITY && (
                      <div style={{ fontSize: 10, marginTop: 1 }}>
                        <span style={{ padding: "1px 4px", borderRadius: 2, fontSize: 9, fontWeight: 600, background: entry.SEVERITY === "HIGH" ? "rgba(239,68,68,0.1)" : "rgba(245,158,11,0.1)", color: entry.SEVERITY === "HIGH" ? "var(--error)" : "var(--warning)" }}>{entry.SEVERITY}</span>
                      </div>
                    )}
                    {entry.SIGNAL_SOURCE && (
                      <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 1 }}>
                        Source: {entry.SIGNAL_SOURCE}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  // Use portal to render at document.body — escapes any parent overflow/transform
  if (typeof document === "undefined") return panel;
  return createPortal(panel, document.body);
}

// ─── CERTAINTY INDICATORS ─────────────────────────────────────

const CERTAINTY_STYLES: Record<CertaintyType, { symbol: string; color: string; bg: string; label: string }> = {
  deterministic: { symbol: "\u25CF", color: "var(--success)", bg: "rgba(31,157,99,0.08)", label: "Deterministic" },
  probabilistic: { symbol: "\u25CE", color: "var(--chart-3, #8B5CF6)", bg: "rgba(139,92,246,0.08)", label: "Probabilistic" },
  hybrid: { symbol: "\u25E7", color: "var(--warning, #F59E0B)", bg: "rgba(245,158,11,0.08)", label: "Hybrid" },
};

function CertaintyBadge({ type }: { type: CertaintyType }) {
  const s = CERTAINTY_STYLES[type];
  return (
    <span style={{ fontSize: 9, fontWeight: 600, padding: "2px 6px", borderRadius: 3, background: s.bg, color: s.color }}>
      {s.symbol} {s.label}
    </span>
  );
}

function CertaintyDot({ type }: { type: CertaintyType }) {
  const s = CERTAINTY_STYLES[type];
  return <span style={{ fontSize: 8, color: s.color, flexShrink: 0 }} title={s.label}>{s.symbol}</span>;
}

function CIBar({ ci, certainty }: { ci: { low: number; mid: number; high: number }; certainty: CertaintyType }) {
  const range = ci.high - ci.low;
  if (range <= 0) return null;
  const midPct = ((ci.mid - ci.low) / range) * 100;
  const barColor = certainty === "probabilistic" ? "var(--chart-3, #8B5CF6)" : "var(--warning, #F59E0B)";
  return (
    <div style={{ position: "relative", height: 8, borderRadius: 4, background: "var(--bg-card-border)", overflow: "hidden" }}>
      <div style={{
        position: "absolute", inset: "0 10% 0 10%", borderRadius: 4,
        background: `linear-gradient(90deg, transparent 0%, ${barColor}33 30%, ${barColor}66 50%, ${barColor}33 70%, transparent 100%)`,
      }} />
      <div style={{
        position: "absolute", left: `${midPct}%`, top: 0, bottom: 0, width: 2,
        background: barColor, borderRadius: 1, transform: "translateX(-1px)",
      }} />
    </div>
  );
}

// ─── EVENT DOT ───────────────────────────────────────────────

function EventDot({ type }: { type: string }) {
  const base: React.CSSProperties = {
    width: 16, height: 16, borderRadius: "50%", display: "flex",
    alignItems: "center", justifyContent: "center", fontSize: 8, fontWeight: 700, flexShrink: 0,
  };
  switch (type) {
    case "HUMAN_MANUAL":
    case "MANUAL_EDIT":
      return <span style={{ ...base, background: "#F59E0B", color: "#fff" }}>M</span>;
    case "HUMAN_BREAKBACK":
    case "BREAKBACK":
      return <span style={{ ...base, background: "#06B6D4", color: "#fff" }}>&darr;</span>;
    case "AI_CELL":
      return <span style={{ ...base, background: "#3B82F6", color: "#fff" }}>c</span>;
    case "AI_CLUSTER":
      return <span style={{ ...base, background: "#1E5FA0", color: "#fff" }}>C</span>;
    case "AI_SUGGESTION":
      return <span style={{ ...base, background: "var(--ai-spark)", color: "#fff" }}>&starf;</span>;
    case "ANOMALY":
      return <span style={{ ...base, background: "#EA580C", color: "#fff" }}>!</span>;
    case "FORMULA_CALC":
      return <span style={{ ...base, background: "var(--success)", color: "#fff" }}>f</span>;
    case "ALLOCATION":
      return <span style={{ ...base, background: "var(--warning)", color: "#fff" }}>A</span>;
    case "SCENARIO_BLEND":
      return <span style={{ ...base, background: "var(--chart-5)", color: "#fff" }}>S</span>;
    case "IMPORT":
      return <span style={{ ...base, background: "var(--text-muted)", color: "#fff" }}>&darr;</span>;
    default:
      return <span style={{ ...base, background: "var(--bg-secondary)", color: "var(--text-muted)" }}>?</span>;
  }
}

// ─── STYLES ──────────────────────────────────────────────────

const S: Record<string, React.CSSProperties> = {
  wrapper: {
    position: "fixed", inset: 0, zIndex: 1000, pointerEvents: "auto",
  },
  backdrop: {
    position: "absolute", inset: 0, background: "rgba(0,0,0,0.08)",
    transition: "opacity 300ms var(--ease-out)",
  },
  panel: {
    position: "absolute", top: 0, right: 0, bottom: 0, width: 480,
    background: "var(--bg-card)", borderLeft: "1px solid var(--bg-card-border)",
    boxShadow: "var(--shadow-xl)", display: "flex", flexDirection: "column",
    transition: "transform 300ms var(--ease-out)", overflow: "hidden",
  },
  header: {
    display: "flex", alignItems: "flex-start", justifyContent: "space-between",
    padding: "20px 20px 12px", borderBottom: "1px solid var(--bg-card-border)",
  },
  title: {
    fontSize: 16, fontWeight: 700, color: "var(--text-primary)", letterSpacing: "-0.01em",
  },
  subtitle: {
    fontSize: 12, color: "var(--text-muted)", marginTop: 2,
  },
  closeBtn: {
    background: "none", border: "none", cursor: "pointer", padding: 6,
    borderRadius: "var(--radius-sm)", color: "var(--text-muted)",
    display: "flex", alignItems: "center", justifyContent: "center",
    transition: "background var(--transition-fast)",
  },
  breadcrumbs: {
    display: "flex", alignItems: "center", gap: 0, padding: "6px 20px",
    borderBottom: "1px solid var(--bg-card-border)", fontSize: 11, flexWrap: "wrap",
  },
  breadcrumbBtn: {
    background: "none", border: "none", cursor: "pointer", fontSize: 11,
    color: "var(--text-muted)", padding: 0, textDecoration: "underline",
  },
  valueBanner: {
    display: "flex", alignItems: "center", justifyContent: "space-between",
    padding: "10px 20px", background: "var(--bg-secondary)", gap: 8,
  },
  tabBar: {
    display: "flex", borderBottom: "1px solid var(--bg-card-border)",
  },
  tab: {
    flex: 1, padding: "8px 0", fontSize: 11, fontWeight: 500,
    color: "var(--text-muted)", background: "none", border: "none",
    borderBottom: "2px solid transparent", cursor: "pointer",
    transition: "color var(--transition-fast), border-color var(--transition-fast)",
    textAlign: "center" as const,
  },
  tabActive: {
    color: "var(--accent)", borderBottomColor: "var(--accent)", fontWeight: 600,
  },
  body: {
    flex: 1, overflow: "auto", padding: "16px 20px",
  },
  sectionLabel: {
    fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" as const,
    letterSpacing: "0.05em", marginBottom: 8, display: "flex", alignItems: "center", gap: 4,
  },
  expressionBox: {
    padding: "10px 12px", background: "var(--bg-secondary)", borderRadius: "var(--radius-sm)",
    marginBottom: 16, border: "1px solid var(--bg-card-border)",
  },
  inputRow: {
    display: "flex", alignItems: "center", gap: 8, padding: "8px 10px",
    borderRadius: "var(--radius-sm)", cursor: "pointer", marginBottom: 4,
    border: "1px solid var(--bg-card-border)", background: "var(--bg-card)",
    transition: "background var(--transition-fast)",
  },
  resultRow: {
    display: "flex", alignItems: "center", justifyContent: "space-between",
    padding: "10px 12px", background: "rgba(31,157,99,0.06)", borderRadius: "var(--radius-sm)",
    border: "1px solid rgba(31,157,99,0.15)",
  },
  depRow: {
    display: "flex", alignItems: "center", gap: 8, padding: "7px 10px",
    borderRadius: "var(--radius-sm)", cursor: "pointer", marginBottom: 3,
    border: "1px solid var(--bg-card-border)",
    transition: "background var(--transition-fast)",
  },
  auditEntry: {
    padding: "10px 12px", borderRadius: "var(--radius-sm)",
    border: "1px solid var(--bg-card-border)", marginBottom: 6,
    background: "var(--bg-card)",
  },
  emptyState: {
    fontSize: 12, color: "var(--text-muted)", textAlign: "center" as const,
    padding: "24px 16px", lineHeight: 1.6,
  },
};
