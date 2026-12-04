"use client";
import { fmtMoney } from "@/lib/utils";
import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { useApp, canEditTab } from "@/lib/context";
import { usePlanning, BU_ENTITY_SHARES, PRODUCT_SHARES, CHANNEL_SPLITS } from "@/lib/planning-context";
import { DIM_1_LABEL, DIM_2_LABEL, DIM_3_LABEL, DIM_4_LABEL, DIM_5_LABEL } from "@/lib/planning-constants";
import { CONFIG } from "@/lib/industry-config-data";
import { DimensionSelectors } from "@/components/dimension-selectors";
import { PageHeader } from "@/components/page-header";
import { apiFetch, IS_PAGES } from "@/lib/api-fetch";
import { KpiCard } from "@/components/kpi-card";
import { CascadeGrid, CascadeNode } from "@/components/cascade-grid";
import { Sparkles, Lock, Unlock, RotateCcw, GripVertical, Pencil, Bot, AlertTriangle } from "lucide-react";
import { useCubeSlice } from "@/lib/use-cube-slice";
import { AgentPanel, AgentProposal } from "@/components/agent-panel";
import { GenerateNarrative } from "@/components/generate-narrative";

// ═══════════════════════════════════════════════════════════════
// Prudential plc — TOP-DOWN TARGETS PAGE
// Additions: (1) Company Total Banner, (2) DnD Cascade Config,
// (3) AI Achieve/Suggest columns, (4) NL Target Adjustment
// ═══════════════════════════════════════════════════════════════

// Targets derived from the IndustryConfig: current-year Budget = AOP, next-year Group target = scenarios.baseRevenue
const _F = CONFIG.financials;
const _BUS = CONFIG.dimensions.secondary.values;
const _ENTS = CONFIG.dimensions.primary.values;
const _BU_TOTAL = _BUS.reduce((s, b) => s + (_F.buRevenues[b] || 0), 0);
const _fc = (bu: string) => (_F.buRevenues[bu] || 0) * (_F.versionMultipliers["reforecast-q3"] + (_F.buGrowthDeltas[bu]?.["reforecast-q3"] || 0));
// Rounded percentages that sum to exactly 100 (largest remainder on the biggest member)
function toPct<T extends { share: number }>(items: T[]): (T & { pct: number })[] {
  const tot = items.reduce((s, i) => s + i.share, 0) || 1;
  const out = items.map(i => ({ ...i, pct: Math.round(i.share / tot * 1000) / 10 }));
  const diff = Math.round((100 - out.reduce((s, i) => s + i.pct, 0)) * 10) / 10;
  if (out.length) { const big = out.reduce((m, i) => (i.pct > m.pct ? i : m), out[0]); big.pct = Math.round((big.pct + diff) * 10) / 10; }
  return out;
}

const AOP_GROUP_TARGET = _F.targetRevenue;                               // current-year Budget
const DEFAULT_GROUP_TARGET = CONFIG.scenarios.baseRevenue;               // next-year Group target

// ═══ 4-Level Cascade Generator ═══
// Dimensions: DIM_2 → DIM_1 → DIM_3 → DIM_4 (labels from CONFIG)
const BRAND_ALLOC: { id: string; label: string; pct: number; py: number }[] = toPct(
  _BUS.map((bu, i) => ({ id: `bu-${i + 1}`, label: bu, share: _F.buRevenues[bu] || 0, py: Math.round(_fc(bu)) }))
).map(({ id, label, pct, py }) => ({ id, label, pct, py }));

const ENTITY_SHARES_TARGETS: Record<string, { label: string; pct: number }[]> = Object.fromEntries(
  _BUS.map(bu => [bu, toPct(_ENTS.map(e => ({ label: e, share: _F.buEntityShares[bu]?.[e] || 0 }))).map(({ label, pct }) => ({ label, pct }))])
);

const CATEGORY_ALLOC = toPct(CONFIG.dimensions.tertiary.values.map(v => ({ label: v, share: _F.productShares[v] || 0 }))).map(({ label, pct }) => ({ label, pct }));

const CHANNEL_ALLOC = toPct(CONFIG.dimensions.quaternary.values.map(v => ({ label: v, share: _F.regionShares[v] || 0 }))).map(({ label, pct }) => ({ label, pct }));

const ENTITY_ALLOC_FLAT = toPct(_ENTS.map(e => ({ label: e, share: _BUS.reduce((s, bu) => s + (_F.buRevenues[bu] || 0) * (_F.buEntityShares[bu]?.[e] || 0), 0) }))).map(({ label, pct }) => ({ label, pct }));

// Generic cascade builder — builds tree in the order specified by dimensions
function buildDynamicCascade(target: number, dimOrder: { id: string; label: string }[]): CascadeNode[] {
  const dimData: Record<string, { label: string; pct: number }[]> = {
    bu: BRAND_ALLOC.map(b => ({ label: b.label, pct: b.pct })),
    entity: ENTITY_ALLOC_FLAT,
    category: CATEGORY_ALLOC,
    channel: CHANNEL_ALLOC,
  };

  function buildLevel(parentAmount: number, parentPy: number, levels: { id: string; label: string }[], depth: number, idPrefix: string): CascadeNode[] {
    if (levels.length === 0) return [];
    const dim = levels[0];
    const members = (dimData[dim.id] || []).filter(m => m.label);
    const remaining = levels.slice(1);
    return members.map(m => {
      const amount = Math.round(parentAmount * m.pct / 100);
      const py = Math.round(parentPy * m.pct / 100);
      const nodeId = `${idPrefix}-${m.label.toLowerCase().replace(/[^a-z]/g, "")}`;
      return {
        id: nodeId, label: m.label, level: depth, allocationPct: m.pct,
        allocatedAmount: amount, priorYearAmount: py, lockedPct: false,
        children: remaining.length > 0 ? buildLevel(amount, py, remaining, depth + 1, nodeId) : undefined,
      };
    });
  }

  const pyTotal = Math.round(target * 0.94);
  return buildLevel(target, pyTotal, dimOrder, 0, "rev");
}

const BRAND_TARGETS: CascadeNode[] = buildDynamicCascade(DEFAULT_GROUP_TARGET, [
  { id: "bu", label: DIM_2_LABEL }, { id: "entity", label: DIM_1_LABEL },
  { id: "category", label: DIM_3_LABEL }, { id: "channel", label: DIM_4_LABEL },
]);

// ═══ COGS 4-Level Cascade: Cost Type → Entity → Category → Channel ═══
const COGS_GROUP_TARGET = Math.round(DEFAULT_GROUP_TARGET * CONFIG.cogs.totalPct);
const _COGS_FC = _BU_TOTAL * _F.versionMultipliers["reforecast-q3"] * CONFIG.cogs.totalPct;
const COGS_ALLOC = toPct(CONFIG.cogs.categories.map(c => ({ id: `cogs-${c.code}`, label: c.label, share: c.share, py: Math.round(_COGS_FC * c.share) }))).map(({ id, label, pct, py }) => ({ id, label, pct, py }));
const COGS_ENTITY = ENTITY_ALLOC_FLAT;

function buildCogsTargets(target: number): CascadeNode[] {
  return COGS_ALLOC.map(cost => {
    const costAmount = Math.round(target * cost.pct / 100);
    return {
      id: cost.id, label: cost.label, level: 0, allocationPct: cost.pct,
      allocatedAmount: costAmount, priorYearAmount: cost.py, lockedPct: false,
      children: COGS_ENTITY.filter(e => e.label).map(ent => {
        const entAmount = Math.round(costAmount * ent.pct / 100);
        const entId = `${cost.id}-${ent.label.toLowerCase().replace(/[^a-z]/g, "")}`;
        return {
          id: entId, label: ent.label, level: 1, allocationPct: ent.pct,
          allocatedAmount: entAmount, priorYearAmount: Math.round(cost.py * ent.pct / 100),
          children: CATEGORY_ALLOC.map(cat => {
            const catAmount = Math.round(entAmount * cat.pct / 100);
            const catId = `${entId}-${cat.label.toLowerCase().replace(/[^a-z]/g, "")}`;
            return {
              id: catId, label: cat.label, level: 2, allocationPct: cat.pct,
              allocatedAmount: catAmount, priorYearAmount: Math.round(catAmount * 0.95),
              children: CHANNEL_ALLOC.map(ch => ({
                id: `${catId}-${ch.label.toLowerCase().replace(/[^a-z]/g, "")}`, label: ch.label, level: 3,
                allocationPct: ch.pct, allocatedAmount: Math.round(catAmount * ch.pct / 100), priorYearAmount: Math.round(catAmount * ch.pct / 100 * 0.95),
              })),
            };
          }),
        };
      }),
    };
  });
}
const COGS_TARGETS: CascadeNode[] = buildCogsTargets(COGS_GROUP_TARGET);

// ═══ OPEX 4-Level Cascade: Expense Type → Entity → Category → Channel ═══
const OPEX_GROUP_TARGET = Math.round(DEFAULT_GROUP_TARGET * CONFIG.opex.totalPct);
const _ccCost = (cc: typeof CONFIG.opex.costCenters[number]) => [...cc.hcLines, ...cc.nonHcLines].reduce((t, l) => t + (l.baseCost || 0), 0);
const OPEX_ALLOC = toPct(CONFIG.opex.costCenters.map(cc => ({ id: `opex-${cc.code}`, label: cc.label, share: _ccCost(cc), py: Math.round(_ccCost(cc) * _F.versionMultipliers["reforecast-q3"]) }))).map(({ id, label, pct, py }) => ({ id, label, pct, py }));
const OPEX_ENTITY = ENTITY_ALLOC_FLAT;

// Top-down target proposals (Rule 26) — derived from CONFIG; Phase 4C may replace with customer storyline
const _NEXT_FY = `FY${CONFIG.fiscalYear.currentYear + 1}`;
const _CUR = CONFIG.currency.code;
const _bigBu = [...BRAND_ALLOC].sort((a, b) => b.pct - a.pct)[0];
const _smallBu = [...BRAND_ALLOC].sort((a, b) => a.pct - b.pct)[0];
const _topCat = [...CATEGORY_ALLOC].sort((a, b) => b.pct - a.pct)[0];
const _topCh = [...CHANNEL_ALLOC].sort((a, b) => b.pct - a.pct)[0];
const TARGET_PROPOSALS: AgentProposal[] = [
  _bigBu && { id: "tgt-p1", level: "cluster" as const, dimensions: { [DIM_2_LABEL]: _bigBu.label }, metric: `${_NEXT_FY} Target (${_CUR}M)`, current_value: Math.round(DEFAULT_GROUP_TARGET * _bigBu.pct / 100 / 1e5) / 10, proposed_value: Math.round(DEFAULT_GROUP_TARGET * (_bigBu.pct - 0.7) / 100 / 1e5) / 10, confidence: 0.81, rationale: `The ML volume forecast sees ${_bigBu.label} growing below the rate implied by the top-down target. The bottom-up landing is about 0.7pp of group revenue lower. Re-allocate that gap to ${_smallBu?.label ?? "smaller units"}, which is running ahead of plan.`, status: "pending" as const },
  _topCat && { id: "tgt-p2", level: "cluster" as const, dimensions: { [DIM_3_LABEL]: _topCat.label }, metric: `${DIM_3_LABEL} Share (%)`, current_value: _topCat.pct, proposed_value: Math.round((_topCat.pct + 0.8) * 10) / 10, confidence: 0.74, rationale: `${_topCat.label} is running ahead of its budget share year-to-date. Lift its target share by 0.8pp and take the same amount from the members trailing plan.`, status: "pending" as const },
  _smallBu && { id: "tgt-p3", level: "cluster" as const, dimensions: { [DIM_2_LABEL]: _smallBu.label }, metric: `${_NEXT_FY} Target (${_CUR}M)`, current_value: Math.round(DEFAULT_GROUP_TARGET * _smallBu.pct / 100 / 1e5) / 10, proposed_value: Math.round(DEFAULT_GROUP_TARGET * _smallBu.pct * 1.03 / 100 / 1e5) / 10, confidence: 0.7, rationale: `Year-to-date run-rate and pipeline support a 3% higher ${_NEXT_FY} target for ${_smallBu.label}, with no extra cost base.`, status: "pending" as const },
  _topCh && { id: "tgt-p4", level: "leaf" as const, dimensions: { [DIM_4_LABEL]: _topCh.label }, metric: "Price Realisation (%)", current_value: 3.0, proposed_value: 3.8, confidence: 0.68, rationale: `${_topCh.label} contracts renew early in ${_NEXT_FY}. Realised price increases trailed other segments this year; moving to 3.8% closes part of the gap to target.`, status: "pending" as const },
].filter(Boolean) as AgentProposal[];

function buildOpexTargets(target: number): CascadeNode[] {
  return OPEX_ALLOC.map(exp => {
    const expAmount = Math.round(target * exp.pct / 100);
    return {
      id: exp.id, label: exp.label, level: 0, allocationPct: exp.pct,
      allocatedAmount: expAmount, priorYearAmount: exp.py, lockedPct: false,
      children: OPEX_ENTITY.filter(e => e.label).map(ent => {
        const entAmount = Math.round(expAmount * ent.pct / 100);
        const entId = `${exp.id}-${ent.label.toLowerCase().replace(/[^a-z]/g, "")}`;
        return {
          id: entId, label: ent.label, level: 1, allocationPct: ent.pct,
          allocatedAmount: entAmount, priorYearAmount: Math.round(exp.py * ent.pct / 100),
          children: CATEGORY_ALLOC.map(cat => {
            const catAmount = Math.round(entAmount * cat.pct / 100);
            const catId = `${entId}-${cat.label.toLowerCase().replace(/[^a-z]/g, "")}`;
            return {
              id: catId, label: cat.label, level: 2, allocationPct: cat.pct,
              allocatedAmount: catAmount, priorYearAmount: Math.round(catAmount * 0.95),
              children: CHANNEL_ALLOC.map(ch => ({
                id: `${catId}-${ch.label.toLowerCase().replace(/[^a-z]/g, "")}`, label: ch.label, level: 3,
                allocationPct: ch.pct, allocatedAmount: Math.round(catAmount * ch.pct / 100), priorYearAmount: Math.round(catAmount * ch.pct / 100 * 0.95),
              })),
            };
          }),
        };
      }),
    };
  });
}
const OPEX_TARGETS: CascadeNode[] = buildOpexTargets(OPEX_GROUP_TARGET);

const CASCADE_DIMENSIONS = [
  { id: "bu", label: DIM_2_LABEL },
  { id: "entity", label: DIM_1_LABEL },
  { id: "category", label: DIM_3_LABEL },
  { id: "channel", label: DIM_4_LABEL },
];

export default function TargetsPage() {
  const { currentRole, currentPhase } = useApp();
  const [proposals, setProposals] = useState<AgentProposal[]>(TARGET_PROPOSALS);
  const handleAcceptProposal = (id: string) => setProposals(p => p.map(x => x.id === id ? { ...x, status: "accepted" as const } : x));
  const handleRejectProposal = (id: string, reason: string) => setProposals(p => p.map(x => x.id === id ? { ...x, status: "rejected" as const } : x));
  const canEdit = canEditTab(currentRole, currentPhase, "targets");
  const { selectedVersion, selectedEntities, selectedBusinessUnits, selectedProducts, selectedChannels } = usePlanning();
  const [nodes, setNodes] = useState<CascadeNode[]>(BRAND_TARGETS);
  const [groupTarget, setGroupTarget] = useState(DEFAULT_GROUP_TARGET);
  const [activeTargetTab, setActiveTargetTab] = useState<"revenue" | "cogs" | "opex">("revenue");
  const [cogsNodes, setCogsNodes] = useState<CascadeNode[]>(COGS_TARGETS);
  const [cogsGroupTarget, setCogsGroupTarget] = useState(COGS_GROUP_TARGET);
  const [opexNodes, setOpexNodes] = useState<CascadeNode[]>(OPEX_TARGETS);
  const [opexGroupTarget, setOpexGroupTarget] = useState(OPEX_GROUP_TARGET);

  // ─── Dimensional filtering for cascade display ─────────────
  const filteredNodes = useMemo(() => {
    let result = nodes;
    // BU filter: filter top-level brand nodes
    const activeBUs = selectedBusinessUnits.filter(b => b !== "ALL");
    if (activeBUs.length > 0) {
      result = result.filter(n => activeBUs.some(bu => n.label.toLowerCase().includes(bu.toLowerCase()) || bu.toLowerCase().includes(n.label.toLowerCase())));
    }
    // Entity filter: filter child nodes (regions) and re-proportion parent amounts
    const activeEntities = selectedEntities.filter(e => e !== "ALL");
    if (activeEntities.length > 0) {
      result = result.map(n => {
        if (!n.children) return n;
        // Map entity names to child labels
        const entityLabels = activeEntities.map(e => {
          return e.replace(/^(Zone |BA )/, "").split(" ")[0];
        });
        const filteredChildren = n.children.filter(c => entityLabels.some(el => c.label.includes(el)));
        const childPctSum = filteredChildren.reduce((s, c) => s + (c.allocationPct || 0), 0);
        const parentAmount = Math.round((n.allocatedAmount || 0) * childPctSum / 100);
        return { ...n, children: filteredChildren, allocatedAmount: parentAmount };
      });
    }
    // Product proportional share on amounts
    const activeProducts = selectedProducts.filter(p => p !== "ALL");
    if (activeProducts.length > 0) {
      const share = activeProducts.reduce((sum, p) => sum + (PRODUCT_SHARES[p] || 0.25), 0);
      result = result.map(n => ({
        ...n,
        allocatedAmount: Math.round((n.allocatedAmount || 0) * share),
        priorYearAmount: Math.round((n.priorYearAmount || 0) * share),
        children: n.children?.map(c => ({ ...c, allocatedAmount: Math.round((c.allocatedAmount || 0) * share), priorYearAmount: Math.round((c.priorYearAmount || 0) * share) })),
      }));
    }
    // Channel proportional share on amounts
    const activeChannels = selectedChannels.filter(c => c !== "ALL");
    if (activeChannels.length > 0) {
      const share = activeChannels.reduce((sum, ch) => sum + (CHANNEL_SPLITS[ch] || 0.25), 0);
      result = result.map(n => ({
        ...n,
        allocatedAmount: Math.round((n.allocatedAmount || 0) * share),
        priorYearAmount: Math.round((n.priorYearAmount || 0) * share),
        children: n.children?.map(c => ({ ...c, allocatedAmount: Math.round((c.allocatedAmount || 0) * share), priorYearAmount: Math.round((c.priorYearAmount || 0) * share) })),
      }));
    }
    return result;
  }, [nodes, selectedEntities, selectedBusinessUnits, selectedProducts, selectedChannels]);

  // Apply same dimensional filtering to COGS and OPEX cascades
  const applyDimFilter = (inputNodes: CascadeNode[]): CascadeNode[] => {
    let result = inputNodes;
    const activeEntities = selectedEntities.filter(e => e !== "ALL");
    if (activeEntities.length > 0) {
      result = result.map(n => {
        if (!n.children) return n;
        const entityLabels = activeEntities.map(e => {
          return e.replace(/^(Zone |BA )/, "").split(" ")[0];
        });
        const filteredChildren = n.children.filter(c => entityLabels.some(el => c.label.includes(el)));
        const childPctSum = filteredChildren.reduce((s, c) => s + (c.allocationPct || 0), 0);
        const parentAmount = Math.round((n.allocatedAmount || 0) * childPctSum / 100);
        return { ...n, children: filteredChildren, allocatedAmount: parentAmount };
      });
    }
    const activeProducts = selectedProducts.filter(p => p !== "ALL");
    if (activeProducts.length > 0) {
      const share = activeProducts.reduce((sum, p) => sum + (PRODUCT_SHARES[p] || 0.25), 0);
      result = result.map(n => ({
        ...n, allocatedAmount: Math.round((n.allocatedAmount || 0) * share), priorYearAmount: Math.round((n.priorYearAmount || 0) * share),
        children: n.children?.map(c => ({ ...c, allocatedAmount: Math.round((c.allocatedAmount || 0) * share), priorYearAmount: Math.round((c.priorYearAmount || 0) * share) })),
      }));
    }
    const activeChannels = selectedChannels.filter(c => c !== "ALL");
    if (activeChannels.length > 0) {
      const share = activeChannels.reduce((sum, ch) => sum + (CHANNEL_SPLITS[ch] || 0.25), 0);
      result = result.map(n => ({
        ...n, allocatedAmount: Math.round((n.allocatedAmount || 0) * share), priorYearAmount: Math.round((n.priorYearAmount || 0) * share),
        children: n.children?.map(c => ({ ...c, allocatedAmount: Math.round((c.allocatedAmount || 0) * share), priorYearAmount: Math.round((c.priorYearAmount || 0) * share) })),
      }));
    }
    return result;
  };

  const filteredCogsNodes = useMemo(() => applyDimFilter(cogsNodes), [cogsNodes, selectedEntities, selectedProducts, selectedChannels]);
  const filteredOpexNodes = useMemo(() => applyDimFilter(opexNodes), [opexNodes, selectedEntities, selectedProducts, selectedChannels]);
  const filteredCogsTarget = useMemo(() => filteredCogsNodes.reduce((s, n) => s + (n.allocatedAmount || 0), 0) || cogsGroupTarget, [filteredCogsNodes, cogsGroupTarget]);
  const filteredOpexTarget = useMemo(() => filteredOpexNodes.reduce((s, n) => s + (n.allocatedAmount || 0), 0) || opexGroupTarget, [filteredOpexNodes, opexGroupTarget]);

  // Filtered group target (proportional to dimensional filter)
  const filteredGroupTarget = useMemo(() => {
    return filteredNodes.reduce((s, n) => s + (n.allocatedAmount || 0), 0) || groupTarget;
  }, [filteredNodes, groupTarget]);

  // Snowflake persistence — write target changes as breakback across all periods
  const { breakback: sfBreakback } = useCubeSlice({
    version_id: selectedVersion, module: "revenue", account_code: "rev-gross",
    dim_primary: "ALL", dim_secondary: "ALL", dim_tertiary: "ALL", dim_quaternary: "ALL",
    group_by: "dim_secondary",
  });
  const [groupLocked, setGroupLocked] = useState(false);
  const [editingTotal, setEditingTotal] = useState(false);
  const [editTotalValue, setEditTotalValue] = useState("");
  const [achievability, setAchievability] = useState<{ score: number; label: string; reasoning: string } | null>(null);
  const [showAchieveTooltip, setShowAchieveTooltip] = useState(false);

  // Addition 2: Cascade order config
  const [cascadeOrder, setCascadeOrder] = useState(CASCADE_DIMENSIONS);
  const [showCascadeConfig, setShowCascadeConfig] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  // Rebuild cascade tree when dimension order changes
  useEffect(() => {
    setNodes(buildDynamicCascade(groupTarget, cascadeOrder));
    setCogsNodes(buildDynamicCascade(cogsGroupTarget, cascadeOrder));
    setOpexNodes(buildDynamicCascade(opexGroupTarget, cascadeOrder));
  }, [cascadeOrder]);

  // Addition 3: AI suggestions and achievability per node
  const [nodeAchievability, setNodeAchievability] = useState<Record<string, { score: number; label: string; reasoning: string }>>({});
  const [aiSuggestNode, setAiSuggestNode] = useState<string | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<{ suggested_amount: number; suggested_alloc_pct: number; reasoning: string } | null>(null);
  const [rebalanceBanner, setRebalanceBanner] = useState<{ node: string; message: string } | null>(null);

  // Addition 4: NL input
  const [nlInput, setNlInput] = useState("");
  const [nlError, setNlError] = useState<string | null>(null);
  const [nlSuccess, setNlSuccess] = useState<string | null>(null);

  // Computed KPIs
  const totalAllocated = nodes.reduce((s, n) => s + (n.allocatedAmount || 0), 0);
  const gap = groupTarget - totalAllocated;
  const totalPY = nodes.reduce((s, n) => s + (n.priorYearAmount || 0), 0);
  const vsAOP = ((groupTarget - AOP_GROUP_TARGET) / AOP_GROUP_TARGET * 100).toFixed(1);
  const vsPY = ((groupTarget - totalPY) / totalPY * 100).toFixed(1);
  const cascadeCompletion = Math.round((totalAllocated / groupTarget) * 100);

  // Load group achievability on mount
  useEffect(() => {
    apiFetch<any>(`/api/targets/achievability?level=GROUP&node=Group Total&amount=${groupTarget}`)
      .then(d => { if (d) setAchievability(d); });
  }, [groupTarget]);

  // Load per-node achievability
  useEffect(() => {
    nodes.forEach(n => {
      if (!nodeAchievability[n.label]) {
        apiFetch<any>(`/api/targets/achievability?node=${encodeURIComponent(n.label)}&amount=${n.allocatedAmount}`)
          .then(data => {
            if (data) setNodeAchievability(prev => ({ ...prev, [n.label]: data }));
          });
      }
    });
  }, [nodes]);

  // ─── ADDITION 1: Company Total handlers ────────────────────

  const startEditTotal = () => {
    if (groupLocked) return;
    setEditingTotal(true);
    setEditTotalValue(String(Math.round(groupTarget / 1e9 * 100) / 100));
  };

  const commitEditTotal = () => {
    const num = parseFloat(editTotalValue);
    if (!isNaN(num) && num > 0) {
      const newTarget = Math.round(num * 1e9);
      setGroupTarget(newTarget);
      // Recascade proportionally
      setNodes(prev => prev.map(n => ({
        ...n,
        allocatedAmount: Math.round(newTarget * (n.allocationPct || 0) / 100),
        children: n.children?.map(c => ({
          ...c,
          allocatedAmount: Math.round(newTarget * (n.allocationPct || 0) / 100 * (c.allocationPct || 0) / 100),
        })),
      })));
    }
    setEditingTotal(false);
  };

  const resetToAOP = () => {
    setGroupTarget(AOP_GROUP_TARGET);
    setNodes(prev => prev.map(n => ({
      ...n,
      allocatedAmount: Math.round(AOP_GROUP_TARGET * (n.allocationPct || 0) / 100),
    })));
  };

  // ─── ADDITION 2: Cascade DnD ───────────────────────────────

  const handleDragStart = (idx: number) => setDragIdx(idx);
  const handleDragOver = (e: React.DragEvent, idx: number) => {
    e.preventDefault();
    if (dragIdx === null || dragIdx === idx) return;
    const newOrder = [...cascadeOrder];
    const [moved] = newOrder.splice(dragIdx, 1);
    newOrder.splice(idx, 0, moved);
    setCascadeOrder(newOrder);
    setDragIdx(idx);
  };
  const handleDragEnd = () => setDragIdx(null);

  // ─── ADDITION 3: AI handlers ───────────────────────────────

  const handleAiSuggest = async (nodeLabel: string) => {
    setAiSuggestNode(nodeLabel);
    setAiSuggestion(null);
    try {
      if (IS_PAGES) return;
      const data = await apiFetch<any>("/api/targets/ai-suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ node: nodeLabel }),
      });
      setAiSuggestion(data || { suggested_amount: 0, suggested_alloc_pct: 0, reasoning: "AI unavailable — manual entry only" });
    } catch {
      setAiSuggestion({ suggested_amount: 0, suggested_alloc_pct: 0, reasoning: "AI unavailable — manual entry only" });
    }
  };

  const acceptAiSuggestion = () => {
    if (!aiSuggestion || !aiSuggestNode) return;
    setNodes(prev => prev.map(n => n.label === aiSuggestNode
      ? { ...n, allocatedAmount: aiSuggestion.suggested_amount, allocationPct: aiSuggestion.suggested_alloc_pct }
      : n
    ));
    setRebalanceBanner({ node: aiSuggestNode, message: `${aiSuggestNode} was adjusted to USD ${(aiSuggestion.suggested_amount / 1e9).toFixed(2)}B. Siblings may need rebalancing.` });
    setAiSuggestNode(null);
    setAiSuggestion(null);
  };

  const autoRebalanceSiblings = () => {
    const total = groupTarget;
    const locked = nodes.filter(n => n.lockedPct);
    const unlocked = nodes.filter(n => !n.lockedPct);
    const lockedTotal = locked.reduce((s, n) => s + (n.allocatedAmount || 0), 0);
    const remaining = total - lockedTotal;
    const unlockAlloc = unlocked.reduce((s, n) => s + (n.allocationPct || 0), 0);
    setNodes(prev => prev.map(n => {
      if (n.lockedPct) return n;
      const newPct = unlockAlloc > 0 ? (n.allocationPct || 0) / unlockAlloc * 100 : 100 / unlocked.length;
      return { ...n, allocatedAmount: Math.round(remaining * newPct / 100), allocationPct: Math.round(newPct * 10) / 10 };
    }));
    setRebalanceBanner(null);
  };

  // ─── ADDITION 4: NL input ──────────────────────────────────

  const handleNlSubmit = async () => {
    if (!nlInput.trim()) return;
    setNlError(null);
    setNlSuccess(null);
    try {
      if (IS_PAGES) return;
      const data = await apiFetch<any>("/api/targets/nl-adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction: nlInput, current_cascade: nodes.map(n => ({ label: n.label, pct: n.allocationPct, amount: n.allocatedAmount })) }),
      });
      if (data?.error) { setNlError(data.error); return; }
      if (data?.patch) {
        const { node, field, new_value } = data.patch;
        if (field === "allocationPct") {
          setNodes(prev => prev.map(n => n.label.toLowerCase().includes(node.toLowerCase())
            ? { ...n, allocationPct: new_value, allocatedAmount: Math.round(groupTarget * new_value / 100) }
            : n
          ));
        } else if (field === "amount") {
          setNodes(prev => prev.map(n => n.label.toLowerCase().includes(node.toLowerCase())
            ? { ...n, allocatedAmount: new_value, allocationPct: Math.round(new_value / groupTarget * 1000) / 10 }
            : n
          ));
        } else if (field === "growthVsPY") {
          setNodes(prev => prev.map(n => {
            if (!n.label.toLowerCase().includes(node.toLowerCase())) return n;
            const newAmt = Math.round((n.priorYearAmount || 0) * (1 + new_value / 100));
            return { ...n, allocatedAmount: newAmt, allocationPct: Math.round(newAmt / groupTarget * 1000) / 10 };
          }));
        } else if (field === "balance_even") {
          const pct = Math.round(1000 / nodes.length) / 10;
          setNodes(prev => prev.map(n => ({ ...n, allocationPct: pct, allocatedAmount: Math.round(groupTarget * pct / 100) })));
        }
        setNlSuccess(data.patch.rationale);
        setNlInput("");
      }
    } catch { setNlError("AI unavailable — manual entry only"); }
  };

  // ─── Standard handlers ─────────────────────────────────────

  const handleAllocationChange = (nodeId: string, pct: number) => {
    setNodes(prev => prev.map(n => n.id === nodeId ? { ...n, allocationPct: pct, allocatedAmount: Math.round(groupTarget * pct / 100) } : n));
  };

  const handleOverride = (nodeId: string, amount: number) => {
    setNodes(prev => prev.map(n => n.id === nodeId ? { ...n, overrideAmount: amount, allocatedAmount: amount, allocationPct: Math.round(amount / groupTarget * 1000) / 10 } : n));
    const node = nodes.find(n => n.id === nodeId);
    if (node) {
      setRebalanceBanner({ node: node.label, message: `${node.label} was manually adjusted. Siblings may need rebalancing.` });
      // Persist: breakback annual target across 12 months for this brand
      const brandCodes: Record<string, string> = Object.fromEntries(_BUS.map(bu => [bu, bu]));
      const code = brandCodes[node.label];
      if (code) {
        const monthlyTarget = Math.round(amount / 12);
        const now = new Date();
        const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        sfBreakback(code, period, monthlyTarget, "proportional_plan");
      }
    }
  };

  const handleLockToggle = (nodeId: string) => {
    setNodes(prev => prev.map(n => n.id === nodeId ? { ...n, lockedPct: !n.lockedPct } : n));
  };

  // NL suggestion chips
  const nlChips = useMemo(() => {
    const largest = [...nodes].sort((a, b) => (b.allocatedAmount || 0) - (a.allocatedAmount || 0))[0];
    const fastest = [...nodes].sort((a, b) => {
      const aGr = a.priorYearAmount ? ((a.allocatedAmount || 0) - a.priorYearAmount) / a.priorYearAmount : 0;
      const bGr = b.priorYearAmount ? ((b.allocatedAmount || 0) - b.priorYearAmount) / b.priorYearAmount : 0;
      return bGr - aGr;
    })[0];
    return [
      `Set ${largest?.label} to 25% of group target`,
      `Grow ${fastest?.label} by 8% vs prior year`,
      `Balance evenly across all ${DIM_2_LABEL.toLowerCase()}s`,
    ];
  }, [nodes]);

  const fmtB = (v: number) => fmtMoney(v);
  const achieveColor = (label: string) => label === "HIGH" ? "var(--success)" : label === "MEDIUM" ? "var(--warning)" : "var(--error)";

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 60px)", overflow: "hidden" }}>
      <div style={{ flexShrink: 0 }}>
        <PageHeader title="Top-Down Targets" subtitle={`Chief Financial Officer sets group target → AI-assisted cascade: ${cascadeOrder.map(d => d.label).join(" → ")}. Natural language adjustments supported.`} badge="Targets" />
        <div className="filter-bar" style={{ display: "flex", alignItems: "center", gap: 12 }}><DimensionSelectors /></div>

        {/* ═══ ADDITION 1: Company Total Banner ═══ */}
        <div style={{ background: "var(--bg-secondary)", borderLeft: "4px solid var(--accent)", padding: "16px 20px", marginBottom: 12, display: "flex", alignItems: "center", gap: 32, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>Group Total</span>
            {editingTotal ? (
              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <span style={{ fontSize: 24, fontWeight: 700, color: "var(--accent)" }}>{CONFIG.currency.code}</span>
                <input
                  autoFocus
                  value={editTotalValue}
                  onChange={e => setEditTotalValue(e.target.value)}
                  onBlur={commitEditTotal}
                  onKeyDown={e => { if (e.key === "Enter") commitEditTotal(); if (e.key === "Escape") setEditingTotal(false); }}
                  style={{ fontSize: 24, fontWeight: 700, color: "var(--accent)", background: "transparent", border: "none", borderBottom: "2px solid var(--accent)", outline: "none", width: 80, fontVariantNumeric: "tabular-nums", textAlign: "right" }}
                />
                <span style={{ fontSize: 24, fontWeight: 700, color: "var(--accent)" }}>B</span>
              </div>
            ) : (
              <span onClick={startEditTotal} style={{ fontSize: 24, fontWeight: 700, color: "var(--accent)", cursor: groupLocked ? "default" : "pointer", fontVariantNumeric: "tabular-nums", display: "flex", alignItems: "center", gap: 6 }}>
                {fmtB(groupTarget)}
                {!groupLocked && <Pencil size={14} style={{ opacity: 0.5 }} />}
              </span>
            )}
          </div>

          <div style={{ display: "flex", gap: 16, fontSize: 12 }}>
            <span style={{ color: "var(--text-secondary)" }}>vs AOP: <span style={{ fontWeight: 600, color: "var(--success)" }}>+{vsAOP}%</span></span>
            <span style={{ color: "var(--text-secondary)" }}>vs PY: <span style={{ fontWeight: 600, color: "var(--success)" }}>+{vsPY}%</span></span>
          </div>

          {/* Achievability badge */}
          {achievability && (
            <div style={{ position: "relative" }}>
              <button onClick={() => setShowAchieveTooltip(!showAchieveTooltip)} style={{ display: "flex", alignItems: "center", gap: 6, background: "transparent", border: "1px solid var(--bg-card-border)", borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontSize: 11 }}>
                <span style={{ color: "var(--text-muted)" }}>AI Achievability:</span>
                <div style={{ width: 60, height: 6, borderRadius: 3, background: "var(--bg-card-border)", overflow: "hidden" }}>
                  <div style={{ width: `${achievability.score}%`, height: "100%", background: achieveColor(achievability.label), borderRadius: 3 }} />
                </div>
                <span style={{ fontWeight: 700, color: achieveColor(achievability.label) }}>{achievability.score}%</span>
                <span style={{ fontSize: 9, fontWeight: 600, color: achieveColor(achievability.label) }}>{achievability.label}</span>
              </button>
              {showAchieveTooltip && (
                <div style={{ position: "absolute", top: "100%", left: 0, marginTop: 4, background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: "10px 14px", width: 300, zIndex: 20, fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                  {achievability.reasoning}
                </div>
              )}
            </div>
          )}

          <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
            <button onClick={() => setGroupLocked(!groupLocked)} style={{ display: "flex", alignItems: "center", gap: 4, background: groupLocked ? "var(--accent)" : "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 6, padding: "5px 12px", fontSize: 11, fontWeight: 500, cursor: "pointer", color: groupLocked ? "#fff" : "var(--text-secondary)" }}>
              {groupLocked ? <Lock size={12} /> : <Unlock size={12} />}
              {groupLocked ? "Locked" : "Lock Total"}
            </button>
            <button onClick={resetToAOP} style={{ display: "flex", alignItems: "center", gap: 4, background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 6, padding: "5px 12px", fontSize: 11, fontWeight: 500, cursor: "pointer", color: "var(--text-secondary)" }}>
              <RotateCcw size={12} /> Reset to AOP
            </button>
          </div>
        </div>

        {/* ═══ ADDITION 4: NL Target Adjustment ═══ */}
        <div style={{ marginBottom: 12 }}>
          <div style={{ display: "flex", gap: 8 }}>
            <div style={{ flex: 1, position: "relative" }}>
              <input
                value={nlInput}
                onChange={e => { setNlInput(e.target.value); setNlError(null); setNlSuccess(null); }}
                onKeyDown={e => { if (e.key === "Enter") handleNlSubmit(); }}
                placeholder={`Try: "Set ${CONFIG.dimensions.primary.values[0]} to 35% of ${CONFIG.dimensions.secondary.values[0]}" or "Grow ${CONFIG.dimensions.primary.values[1] ?? CONFIG.dimensions.primary.values[0]} 12% vs PY"`}
                style={{ width: "100%", background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 6, padding: "8px 12px 8px 32px", fontSize: 13, color: "var(--text-primary)", outline: "none" }}
              />
              <Bot size={14} style={{ position: "absolute", left: 10, top: 10, color: "var(--text-muted)" }} />
            </div>
          </div>
          {nlError && <p style={{ fontSize: 11, color: "var(--error)", marginTop: 4 }}>{nlError}</p>}
          {nlSuccess && <p style={{ fontSize: 11, color: "var(--success)", marginTop: 4 }}>{nlSuccess}</p>}
          <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
            {nlChips.map((chip, i) => (
              <button key={i} onClick={() => { setNlInput(chip); setNlError(null); setNlSuccess(null); }} style={{ fontSize: 10, padding: "3px 8px", background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 4, color: "var(--text-muted)", cursor: "pointer" }}>
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* ═══ Module Tab Switcher ═══ */}
        <div style={{ display: "flex", gap: 2, marginBottom: 12, background: "var(--bg-secondary)", borderRadius: 6, padding: 3, width: "fit-content" }}>
          {([["revenue", "Revenue"], ["cogs", "COGS"], ["opex", "OPEX"]] as const).map(([key, label]) => (
            <button key={key} onClick={() => setActiveTargetTab(key)} style={{ padding: "6px 16px", fontSize: 12, fontWeight: activeTargetTab === key ? 700 : 400, color: activeTargetTab === key ? "#fff" : "var(--text-secondary)", background: activeTargetTab === key ? "var(--accent)" : "transparent", border: "none", borderRadius: 4, cursor: "pointer", transition: "all 0.15s" }}>
              {label}
            </button>
          ))}
        </div>

        {/* KPI cards */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-5)", marginBottom: "var(--space-5)" }}>
          <KpiCard label="Group Target" value={fmtB(groupTarget)} delta={parseFloat(vsAOP)} deltaLabel="vs AOP" sparkData={[0.90, 0.93, 0.95, 0.97, 0.99, 1].map(m => Math.round(groupTarget * m / 1e7) / 100)} status="positive" progress={100} />
          <KpiCard label="Gap to Close" value={`USD ${(Math.abs(gap) / 1e6).toFixed(1)}M`} delta={gap >= 0 ? -Math.round(gap / groupTarget * 100) : 0} deltaLabel="from target" sparkData={[3, 2.5, 2, 1.5, 1.2, 1].map(m => Math.round(Math.abs(gap) * m / 1e5) / 10)} status={Math.abs(gap) < groupTarget * 0.005 ? "positive" : "neutral"} progress={cascadeCompletion} />
          <KpiCard label="Cascade Completion" value={`${cascadeCompletion}%`} delta={8} deltaLabel="this week" sparkData={[52, 58, 62, 66, 70, cascadeCompletion]} status={cascadeCompletion > 95 ? "positive" : "neutral"} progress={cascadeCompletion} />
          <KpiCard label="AI Confidence" value={achievability ? `${achievability.score}%` : "—"} delta={3} deltaLabel="model confidence" sparkData={[80, 82, 84, 85, 87, achievability?.score || 88]} status="positive" progress={achievability?.score || 88} />
        </div>

        {/* ═══ ADDITION 2: Cascade Order Configurator ═══ */}
        <div style={{ marginBottom: 12, background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 6, padding: "8px 14px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>
              Cascade Order: <strong>{cascadeOrder.map(d => d.label).join(" → ")}</strong>
            </span>
            <button onClick={() => setShowCascadeConfig(!showCascadeConfig)} style={{ fontSize: 10, color: "var(--accent)", background: "transparent", border: "none", cursor: "pointer", fontWeight: 600 }}>
              {showCascadeConfig ? "Close" : "Edit ▾"}
            </button>
          </div>
          {showCascadeConfig && (
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--bg-card-border)" }}>
              <p style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 8 }}>Drag to reorder cascade dimensions:</p>
              <div style={{ display: "flex", gap: 8 }}>
                {cascadeOrder.map((dim, idx) => (
                  <div
                    key={dim.id}
                    draggable
                    onDragStart={() => handleDragStart(idx)}
                    onDragOver={e => handleDragOver(e, idx)}
                    onDragEnd={handleDragEnd}
                    style={{
                      background: dragIdx === idx ? "var(--bg-hover)" : "var(--bg-card)",
                      border: dragIdx === idx ? "1px solid var(--accent)" : "1px solid var(--bg-card-border)",
                      borderRadius: 6, padding: "6px 12px", cursor: "grab",
                      display: "inline-flex", alignItems: "center", gap: 8,
                      fontSize: 12, fontWeight: 500, color: "var(--text-primary)",
                    }}
                  >
                    <GripVertical size={12} style={{ color: "var(--text-muted)" }} />
                    {dim.label}
                  </div>
                ))}
              </div>
              <p style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 8 }}>
                Preview: Group Total → {cascadeOrder.map(d => d.label).join(" → ")}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ═══ Main scrollable area ═══ */}
      <div style={{ flex: 1, overflowY: "auto", paddingBottom: 40 }}>
        {/* ADDITION 3: Auto-Rebalance Banner */}
        {rebalanceBanner && (
          <div style={{ background: "#EAF1FB", borderLeft: "3px solid var(--accent)", padding: "10px 16px", fontSize: 13, display: "flex", alignItems: "center", gap: 12, marginBottom: 12, borderRadius: 4 }}>
            <AlertTriangle size={14} style={{ color: "var(--accent)", flexShrink: 0 }} />
            <span style={{ flex: 1, color: "var(--text-secondary)" }}>{rebalanceBanner.message}</span>
            <button onClick={autoRebalanceSiblings} style={{ fontSize: 11, fontWeight: 600, color: "var(--accent)", background: "transparent", border: "1px solid var(--accent)", borderRadius: 4, padding: "4px 10px", cursor: "pointer" }}>Auto-Rebalance Siblings</button>
            <button onClick={() => setRebalanceBanner(null)} style={{ fontSize: 11, color: "var(--text-muted)", background: "transparent", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "4px 10px", cursor: "pointer" }}>Keep as Is</button>
          </div>
        )}

        {/* AI Suggestion Popover */}
        {aiSuggestNode && (
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--accent)", borderRadius: 8, padding: "12px 16px", marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>AI Suggestion for {aiSuggestNode}</span>
              <button onClick={() => setAiSuggestNode(null)} style={{ fontSize: 10, color: "var(--text-muted)", background: "transparent", border: "none", cursor: "pointer" }}>Dismiss</button>
            </div>
            {aiSuggestion ? (
              <>
                <p style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 8 }}>
                  Suggested: <strong style={{ color: "var(--accent)" }}>{fmtB(aiSuggestion.suggested_amount)}</strong> ({aiSuggestion.suggested_alloc_pct}%)
                </p>
                <p style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 8, lineHeight: 1.4 }}>{aiSuggestion.reasoning}</p>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={acceptAiSuggestion} style={{ fontSize: 11, fontWeight: 600, background: "var(--accent)", color: "#fff", border: "none", borderRadius: 4, padding: "5px 12px", cursor: "pointer" }}>Accept</button>
                  <button onClick={() => setAiSuggestNode(null)} style={{ fontSize: 11, color: "var(--text-muted)", background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "5px 12px", cursor: "pointer" }}>Dismiss</button>
                </div>
              </>
            ) : (
              <p style={{ fontSize: 11, color: "var(--text-muted)" }}>Loading AI suggestion...</p>
            )}
          </div>
        )}

        {/* ADDITION 3: AI Suggest buttons per brand (above the cascade grid) */}
        <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
          {nodes.map(n => {
            const achieve = nodeAchievability[n.label];
            return (
              <div key={n.id} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                {achieve && (
                  <span title={achieve.reasoning} style={{ fontSize: 9, fontWeight: 600, color: achieveColor(achieve.label), cursor: "help" }}>
                    {achieve.label === "HIGH" ? "●" : achieve.label === "MEDIUM" ? "●" : "●"}
                  </span>
                )}
                <button onClick={() => handleAiSuggest(n.label)} style={{ fontSize: 10, color: "var(--accent)", background: "transparent", border: "none", cursor: "pointer", fontWeight: 500 }}>
                  {n.label} — Suggest ✦
                </button>
              </div>
            );
          })}
        </div>

        {/* CascadeGrid — tab-conditional */}
        {activeTargetTab === "revenue" && (
          <CascadeGrid
            title={`Revenue Target Cascade — ${cascadeOrder.map(d => d.label).join(" → ")}`}
            target={filteredGroupTarget}
            targetLabel="FY27 Revenue Target"
            nodes={filteredNodes}
            currency="USD "
            onAllocationChange={handleAllocationChange}
            onOverride={handleOverride}
            onLockToggle={handleLockToggle}
            expandCollapseAll
          />
        )}
        {activeTargetTab === "cogs" && (
          <CascadeGrid
            title={`COGS Target Cascade — ${cascadeOrder.map(d => d.label).join(" → ")}`}
            target={filteredCogsTarget}
            targetLabel="FY27 COGS Target"
            nodes={filteredCogsNodes}
            currency="USD "
            onAllocationChange={(nodeId, pct) => setCogsNodes(prev => prev.map(n => n.id === nodeId ? { ...n, allocationPct: pct, allocatedAmount: Math.round(cogsGroupTarget * pct / 100) } : n))}
            onOverride={(nodeId, amount) => setCogsNodes(prev => prev.map(n => n.id === nodeId ? { ...n, overrideAmount: amount, allocatedAmount: amount, allocationPct: Math.round(amount / cogsGroupTarget * 1000) / 10 } : n))}
            onLockToggle={(nodeId) => setCogsNodes(prev => prev.map(n => n.id === nodeId ? { ...n, lockedPct: !n.lockedPct } : n))}
            expandCollapseAll
          />
        )}
        {activeTargetTab === "opex" && (
          <CascadeGrid
            title={`OPEX Target Cascade — ${cascadeOrder.map(d => d.label).join(" → ")}`}
            target={filteredOpexTarget}
            targetLabel="FY27 OPEX Target"
            nodes={filteredOpexNodes}
            currency="USD "
            onAllocationChange={(nodeId, pct) => setOpexNodes(prev => prev.map(n => n.id === nodeId ? { ...n, allocationPct: pct, allocatedAmount: Math.round(opexGroupTarget * pct / 100) } : n))}
            onOverride={(nodeId, amount) => setOpexNodes(prev => prev.map(n => n.id === nodeId ? { ...n, overrideAmount: amount, allocatedAmount: amount, allocationPct: Math.round(amount / opexGroupTarget * 1000) / 10 } : n))}
            onLockToggle={(nodeId) => setOpexNodes(prev => prev.map(n => n.id === nodeId ? { ...n, lockedPct: !n.lockedPct } : n))}
            expandCollapseAll
          />
        )}
      </div>
    </div>
  );
}
