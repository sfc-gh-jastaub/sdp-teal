"use client";
import { useState, useMemo, useCallback } from "react";
import { Lock } from "lucide-react";

// Top-down target cascade: entity → department → product line
// EPM-style proportional allocation with lock/override per node
// Visual: tree indentation, allocation %, allocated amount, variance pill

export interface CascadeNode {
  id: string;
  label: string;
  level: number;
  parentId?: string;
  children?: CascadeNode[];
  allocationPct?: number; // 0-100 — editable (optional for compat)
  lockedPct?: boolean;
  allocatedAmount?: number; // computed from parent target × pct
  priorYearAmount?: number;
  overrideAmount?: number;
  baseline?: number; // backward compat — used as allocatedAmount if present
}

interface CascadeGridProps {
  title?: string;
  target?: number;
  targetLabel?: string;
  nodes?: CascadeNode[];
  currency: string;
  onAllocationChange?: (nodeId: string, pct: number) => void;
  onOverride?: (nodeId: string, amount: number) => void;
  onLockToggle?: (nodeId: string) => void;
  onNodeSelect?: (nodeId: string, label: string) => void;
  selectedNodeId?: string;
  expandCollapseAll?: boolean;
  // Backward compat props
  data?: CascadeNode[];
  metric?: string;
  baselineLabel?: string;
}

export function CascadeGrid({ title, target, targetLabel, nodes, currency, onAllocationChange, onOverride, onLockToggle, onNodeSelect, selectedNodeId, expandCollapseAll, data, metric, baselineLabel }: CascadeGridProps) {
  // Backward compat: accept old props
  const effectiveNodes = nodes || data || [];
  const effectiveTitle = title || metric || "Target Allocation";
  const effectiveTarget = target || effectiveNodes.reduce((s, n) => s + ((n.allocatedAmount || n.baseline || 0) || n.baseline || 0), 0);
  const effectiveTargetLabel = targetLabel || baselineLabel || "";
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [editingNode, setEditingNode] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [editMode, setEditMode] = useState<"pct" | "amount">("pct");
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);

  // Column aggregation: click header to show sum/avg/min/max
  const [selectedCol, setSelectedCol] = useState<number | null>(null);

  const flatNodes = useMemo(() => {
    const result: CascadeNode[] = [];
    const flatten = (items: CascadeNode[]) => {
      for (const node of items) {
        result.push(node);
        if (node.children && expanded.has(node.id)) flatten(node.children);
      }
    };
    flatten(effectiveNodes);
    return result;
  }, [effectiveNodes, expanded]);

  const colAgg = useMemo(() => {
    if (selectedCol === null) return null;
    const vals: number[] = [];
    for (const node of flatNodes) {
      let v: number | undefined;
      if (selectedCol === 0) v = node.allocationPct;
      else if (selectedCol === 1) v = node.allocatedAmount || node.baseline;
      else if (selectedCol === 2) v = node.priorYearAmount;
      if (v !== undefined && v !== null) vals.push(v);
    }
    if (vals.length < 1) return null;
    const sum = vals.reduce((a, b) => a + b, 0);
    return { count: vals.length, sum, avg: sum / vals.length, min: Math.min(...vals), max: Math.max(...vals) };
  }, [selectedCol, flatNodes]);

  const totalAllocated = effectiveNodes.reduce((s, n) => s + (n.allocatedAmount || n.baseline || 0), 0);
  const residual = effectiveTarget - totalAllocated;

  const formatAmount = useCallback((v: number) => {
    const abs = Math.abs(v);
    if (abs >= 1e9) return `${currency}${(v / 1e9).toFixed(2)}B`;
    if (abs >= 1e6) return `${currency}${(v / 1e6).toFixed(1)}M`;
    if (abs >= 1e3) return `${currency}${(v / 1e3).toFixed(0)}K`;
    return `${currency}${v.toLocaleString()}`;
  }, [currency]);

  const startEdit = (nodeId: string, mode: "pct" | "amount", currentValue: number) => {
    setEditingNode(nodeId);
    setEditMode(mode);
    setEditValue(String(currentValue || ""));
  };

  const commitEdit = (nodeId: string) => {
    let expr = editValue.replace(/,/g, "").trim();
    expr = expr.replace(/(\d+\.?\d*)\s*[bB]/g, (_, n) => String(parseFloat(n) * 1e9));
    expr = expr.replace(/(\d+\.?\d*)\s*[mM]/g, (_, n) => String(parseFloat(n) * 1e6));
    expr = expr.replace(/(\d+\.?\d*)\s*[kK]/g, (_, n) => String(parseFloat(n) * 1e3));
    const num = parseFloat(expr);
    if (!isNaN(num)) {
      if (editMode === "pct" && onAllocationChange) onAllocationChange(nodeId, num);
      if (editMode === "amount" && onOverride) onOverride(nodeId, num);
    }
    setEditingNode(null);
  };

  return (
    <div style={{ border: "1px solid var(--bg-card-border)", borderRadius: 6, overflow: "hidden", background: "var(--bg-card)", marginTop: 12 }}>
      {/* Header with target display */}
      <div style={{ padding: "8px 12px", borderBottom: "1px solid var(--bg-card-border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>{title}</span>
          <span style={{ fontSize: 10, color: "var(--text-muted)" }}>→</span>
          <span style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)", fontFeatureSettings: '"tnum"' }}>{formatAmount(effectiveTarget)}</span>
          <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{effectiveTargetLabel}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {expandCollapseAll && (
            <div style={{ display: "flex", gap: 4 }}>
              <button onClick={() => { const allIds = new Set<string>(); const collect = (items: CascadeNode[]) => { for (const n of items) { if (n.children) { allIds.add(n.id); collect(n.children); } } }; collect(effectiveNodes); setExpanded(allIds); }} style={{ fontSize: 9, fontWeight: 500, color: "var(--text-muted)", background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "3px 8px", cursor: "pointer" }}>
                Expand All
              </button>
              <button onClick={() => setExpanded(new Set())} style={{ fontSize: 9, fontWeight: 500, color: "var(--text-muted)", background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "3px 8px", cursor: "pointer" }}>
                Collapse All
              </button>
            </div>
          )}
          {/* Residual indicator */}
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 10, color: "var(--text-muted)" }}>Unallocated:</span>
            <span style={{ fontSize: 11, fontWeight: 600, color: Math.abs(residual) < 1 ? "var(--success)" : "var(--warning)", fontFeatureSettings: '"tnum"' }}>
              {formatAmount(residual)}
            </span>
            {Math.abs(residual) < 1 && <span style={{ fontSize: 9, color: "var(--success)" }}>✓</span>}
          </div>
        </div>
      </div>

      {/* Allocation bar — visual proportional representation */}
      <div style={{ display: "flex", height: 3, background: "var(--bg-secondary)" }}>
        {effectiveNodes.map((n, i) => (
          <div key={n.id} style={{ width: `${(n.allocationPct || 0)}%`, background: `hsl(${210 + i * 30}, 55%, ${50 + i * 5}%)`, transition: "width 0.3s" }} />
        ))}
        {residual > 0 && <div style={{ flex: 1, background: "var(--bg-secondary)" }} />}
      </div>

      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, fontFeatureSettings: '"tnum"', lineHeight: 1.2 }}>
          <thead>
            <tr>
              <th style={{ position: "sticky", left: 0, zIndex: 3, background: "var(--bg-card)", padding: "5px 12px", textAlign: "left", fontWeight: 600, color: "var(--text-muted)", fontSize: 9, letterSpacing: "0.3px", minWidth: 200, borderBottom: "1px solid var(--bg-card-border)", borderRight: "1px solid var(--bg-card-border)" }}>
                NODE
              </th>
              <th style={{ padding: "5px 8px", textAlign: "center", fontWeight: 500, color: "var(--text-muted)", fontSize: 9, minWidth: 50, borderBottom: "1px solid var(--bg-card-border)" }}>LOCK</th>
              <th onClick={() => setSelectedCol(selectedCol === 0 ? null : 0)} style={{ padding: "5px 8px", textAlign: "right", fontWeight: 500, color: selectedCol === 0 ? "var(--accent)" : "var(--text-muted)", fontSize: 9, minWidth: 60, borderBottom: selectedCol === 0 ? "2px solid var(--accent)" : "1px solid var(--bg-card-border)", cursor: "pointer" }}>ALLOC %</th>
              <th onClick={() => setSelectedCol(selectedCol === 1 ? null : 1)} style={{ padding: "5px 8px", textAlign: "right", fontWeight: 600, color: selectedCol === 1 ? "var(--accent)" : "var(--text-muted)", fontSize: 9, minWidth: 90, borderBottom: selectedCol === 1 ? "2px solid var(--accent)" : "1px solid var(--bg-card-border)", cursor: "pointer" }}>AMOUNT</th>
              <th onClick={() => setSelectedCol(selectedCol === 2 ? null : 2)} style={{ padding: "5px 8px", textAlign: "right", fontWeight: 500, color: selectedCol === 2 ? "var(--accent)" : "var(--text-muted)", fontSize: 9, minWidth: 70, borderBottom: selectedCol === 2 ? "2px solid var(--accent)" : "1px solid var(--bg-card-border)", cursor: "pointer", borderLeft: "1px solid var(--bg-card-border)" }}>PY</th>
              <th style={{ padding: "5px 8px", textAlign: "right", fontWeight: 500, color: "var(--text-muted)", fontSize: 9, minWidth: 60, borderBottom: "1px solid var(--bg-card-border)" }}>Δ%</th>
            </tr>
          </thead>
          <tbody>
            {flatNodes.map((node, rowIdx) => {
              const isHovered = hoveredNode === node.id;
              const hasChildren = node.children && node.children.length > 0;
              const isExpanded = expanded.has(node.id);
              const isOverridden = node.overrideAmount !== undefined;
              const pyDelta = node.priorYearAmount ? (((node.allocatedAmount || node.baseline || 0) - node.priorYearAmount) / node.priorYearAmount * 100) : undefined;

              return (
                <tr key={node.id} onMouseEnter={() => setHoveredNode(node.id)} onMouseLeave={() => setHoveredNode(null)} style={{
                  borderBottom: "1px solid rgba(230,232,236,0.4)",
                  background: isHovered ? "var(--bg-hover)" : "transparent",
                }}>
                  {/* Node label */}
                  <td onClick={() => onNodeSelect?.(node.id, node.label)} style={{ position: "sticky", left: 0, zIndex: 2, padding: "5px 12px", paddingLeft: `${12 + node.level * 16}px`, background: selectedNodeId === node.id ? "rgba(30,95,160,0.08)" : (isHovered ? "var(--bg-hover)" : "var(--bg-card)"), fontWeight: node.level === 0 ? 600 : 400, color: "var(--text-primary)", borderRight: "1px solid var(--bg-card-border)", borderLeft: selectedNodeId === node.id ? "3px solid var(--accent)" : "none", boxShadow: "2px 0 4px rgba(0,0,0,0.02)", cursor: onNodeSelect ? "pointer" : "default" }}>
                    {hasChildren && (
                      <span onClick={(e) => { e.stopPropagation(); const next = new Set(expanded); isExpanded ? next.delete(node.id) : next.add(node.id); setExpanded(next); }} style={{ cursor: "pointer", marginRight: 5, fontSize: 9, fontWeight: 700, color: "var(--text-muted)", display: "inline-flex", alignItems: "center", justifyContent: "center", width: 14, height: 14, border: "1px solid var(--bg-card-border)", borderRadius: 2, background: "var(--bg-secondary)", lineHeight: 1, userSelect: "none" }}>{isExpanded ? "−" : "+"}</span>
                    )}
                    {node.label}
                  </td>

                  {/* Lock toggle */}
                  <td style={{ padding: "4px 8px", textAlign: "center" }}>
                    <button onClick={() => onLockToggle?.(node.id)} style={{ border: "none", background: "transparent", cursor: "pointer", fontSize: 10, color: node.lockedPct ? "var(--accent)" : "var(--text-muted)" }}>
                      {node.lockedPct ? <Lock size={10} /> : "·"}
                    </button>
                  </td>

                  {/* Allocation % — editable */}
                  <td onDoubleClick={() => !node.lockedPct && startEdit(node.id, "pct", (node.allocationPct || 0))} style={{ padding: "4px 8px", textAlign: "right", cursor: node.lockedPct ? "default" : "cell", color: "var(--text-secondary)", fontWeight: 500, background: selectedCol === 0 ? "rgba(30,95,160,0.05)" : undefined }}>
                    {editingNode === node.id && editMode === "pct" ? (
                      <input autoFocus value={editValue} onChange={e => setEditValue(e.target.value)} onBlur={() => commitEdit(node.id)} onKeyDown={e => { if (e.key === "Enter") commitEdit(node.id); if (e.key === "Escape") setEditingNode(null); }} style={{ width: 40, textAlign: "right", fontSize: 11, padding: "1px 3px", border: "1.5px solid var(--accent)", borderRadius: 2, outline: "none", background: "#fff" }} />
                    ) : (
                      <>{(node.allocationPct || 0).toFixed(1)}%</>
                    )}
                  </td>

                  {/* Amount — editable for override */}
                  <td onDoubleClick={() => startEdit(node.id, "amount", (node.allocatedAmount || node.baseline || 0))} style={{
                    padding: "4px 8px", textAlign: "right", fontWeight: 600,
                    color: isOverridden ? "var(--warning)" : "var(--text-primary)",
                    borderLeft: isOverridden ? "2px solid var(--warning)" : "none",
                    cursor: "cell",
                    background: selectedCol === 1 ? "rgba(30,95,160,0.05)" : undefined,
                  }}>
                    {editingNode === node.id && editMode === "amount" ? (
                      <input autoFocus value={editValue} onChange={e => setEditValue(e.target.value)} onBlur={() => commitEdit(node.id)} onKeyDown={e => { if (e.key === "Enter") commitEdit(node.id); if (e.key === "Escape") setEditingNode(null); }} style={{ width: 64, textAlign: "right", fontSize: 11, padding: "1px 3px", border: "1.5px solid var(--accent)", borderRadius: 2, outline: "none", background: "#fff" }} />
                    ) : (
                      <>{formatAmount((node.allocatedAmount || node.baseline || 0))}</>
                    )}
                  </td>

                  {/* PY */}
                  <td style={{ padding: "4px 8px", textAlign: "right", color: "var(--text-muted)", borderLeft: "1px solid var(--bg-card-border)", background: selectedCol === 2 ? "rgba(30,95,160,0.05)" : undefined }}>
                    {node.priorYearAmount ? formatAmount(node.priorYearAmount) : "—"}
                  </td>

                  {/* Variance */}
                  <td style={{ padding: "4px 8px", textAlign: "right", fontWeight: 600, fontSize: 10, color: pyDelta !== undefined ? (pyDelta >= 0 ? "var(--success)" : "var(--error)") : "var(--text-muted)" }}>
                    {pyDelta !== undefined ? `${pyDelta >= 0 ? "+" : ""}${pyDelta.toFixed(1)}%` : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer */}
      <div style={{ display: "flex", justifyContent: "space-between", padding: "5px 12px", borderTop: "1px solid var(--bg-card-border)", fontSize: 10, color: "var(--text-muted)" }}>
        <span>Double-click to edit · Locked nodes won't redistribute</span>
        {colAgg ? (
          <span style={{ display: "flex", gap: 12, fontFeatureSettings: '"tnum"', fontSize: 10, color: "var(--text-primary)", fontWeight: 500 }}>
            <span>Count: <b>{colAgg.count}</b></span>
            <span>Sum: <b>{colAgg.sum >= 1e6 ? `USD ${(colAgg.sum / 1e6).toFixed(1)}M` : colAgg.sum.toLocaleString("en", { maximumFractionDigits: 1 })}</b></span>
            <span>Avg: <b>{colAgg.avg >= 1e6 ? `USD ${(colAgg.avg / 1e6).toFixed(1)}M` : colAgg.avg.toLocaleString("en", { maximumFractionDigits: 1 })}</b></span>
            <span>Min: <b>{colAgg.min >= 1e6 ? `USD ${(colAgg.min / 1e6).toFixed(1)}M` : colAgg.min.toLocaleString("en", { maximumFractionDigits: 1 })}</b></span>
            <span>Max: <b>{colAgg.max >= 1e6 ? `USD ${(colAgg.max / 1e6).toFixed(1)}M` : colAgg.max.toLocaleString("en", { maximumFractionDigits: 1 })}</b></span>
          </span>
        ) : (
          <span>{flatNodes.length} nodes</span>
        )}
      </div>
    </div>
  );
}
