// Spread-back allocator — distributes aggregate edits to base members proportionally
// This is the SDP equivalent of Anaplan's proportional spread-back.
// Runs client-side for instant interactive response.

export type SpreadMethod = "proportional" | "equal" | "delta_proportional";

interface BaseMember {
  memberCode: string;
  currentValue: number;
}

interface AllocatedMember {
  memberCode: string;
  newValue: number;
  delta: number;
}

// Spread a new aggregate value across base members
export function spreadToBase(
  newAggregateValue: number,
  baseMembers: BaseMember[],
  method: SpreadMethod = "proportional"
): AllocatedMember[] {
  if (baseMembers.length === 0) return [];

  const currentTotal = baseMembers.reduce((sum, m) => sum + m.currentValue, 0);
  const delta = newAggregateValue - currentTotal;

  if (Math.abs(delta) < 0.01) {
    return baseMembers.map((m) => ({ memberCode: m.memberCode, newValue: m.currentValue, delta: 0 }));
  }

  switch (method) {
    case "proportional": {
      // Allocate proportionally based on current weights
      if (currentTotal === 0) {
        // All zeros — fall back to equal
        const perMember = newAggregateValue / baseMembers.length;
        return baseMembers.map((m) => ({
          memberCode: m.memberCode,
          newValue: Math.round(perMember * 100) / 100,
          delta: perMember - m.currentValue,
        }));
      }
      return baseMembers.map((m) => {
        const weight = m.currentValue / currentTotal;
        const newVal = newAggregateValue * weight;
        return {
          memberCode: m.memberCode,
          newValue: Math.round(newVal * 100) / 100,
          delta: Math.round((newVal - m.currentValue) * 100) / 100,
        };
      });
    }

    case "equal": {
      const perMember = newAggregateValue / baseMembers.length;
      return baseMembers.map((m) => ({
        memberCode: m.memberCode,
        newValue: Math.round(perMember * 100) / 100,
        delta: Math.round((perMember - m.currentValue) * 100) / 100,
      }));
    }

    case "delta_proportional": {
      // Spread only the delta proportionally (keep base structure, add/subtract proportionally)
      if (currentTotal === 0) {
        const perMember = delta / baseMembers.length;
        return baseMembers.map((m) => ({
          memberCode: m.memberCode,
          newValue: m.currentValue + perMember,
          delta: perMember,
        }));
      }
      return baseMembers.map((m) => {
        const weight = m.currentValue / currentTotal;
        const memberDelta = delta * weight;
        return {
          memberCode: m.memberCode,
          newValue: Math.round((m.currentValue + memberDelta) * 100) / 100,
          delta: Math.round(memberDelta * 100) / 100,
        };
      });
    }
  }
}

// Recalculate derived IS accounts from leaf values
export interface AccountValues {
  [accountCode: string]: number;
}

// v3.0: Derived account computation moved to account-hierarchy.ts (single source of truth).
// Re-export for backward compatibility with any external callers.
export { computeDerivedAccounts as recalculateDerivedAccounts } from "./account-hierarchy";

// Generate a deterministic entry_id for a cell
export function generateEntryId(
  versionId: number,
  module: string,
  accountCode: string,
  dimPrimary: string,
  dimSecondary: string,
  dimTertiary: string,
  period: string
): string {
  const key = `${versionId}-${module}-${accountCode}-${dimPrimary}-${dimSecondary}-${dimTertiary}-${period}`;
  // Simple hash for deterministic ID
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    const char = key.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return `pe-${Math.abs(hash).toString(36)}`;
}

// ─── UNIVERSAL BREAKBACK ─────────────────────────────────────

export interface AffectedCell {
  key: string;       // row identifier (brand code, entity code, etc.)
  period: string;    // period key
  oldValue: number;
  newValue: number;
  source: "direct" | "breakback";
}

export interface BreakbackResult {
  directEdits: AffectedCell[];
  breakbackCells: AffectedCell[];
  totalAffected: number;
}

// Hierarchy definition: which rows are parents of which children
export interface HierarchyNode {
  id: string;
  children: string[];
}

// Compute breakback: given an edit on an aggregate row, calculate all affected base cells
export function computeBreakback(
  editedRow: string,
  editedPeriod: string,
  newValue: number,
  currentData: Record<string, Record<string, number>>,
  hierarchy: HierarchyNode[]
): BreakbackResult {
  const directEdits: AffectedCell[] = [];
  const breakbackCells: AffectedCell[] = [];

  const oldValue = currentData[editedRow]?.[editedPeriod] || 0;
  directEdits.push({ key: editedRow, period: editedPeriod, oldValue, newValue, source: "direct" });

  // Find if this row is a parent in the hierarchy
  const parentNode = hierarchy.find((h) => h.id === editedRow);

  if (parentNode && parentNode.children.length > 0) {
    // This is an aggregate row — spread the new value to children proportionally
    const childValues = parentNode.children.map((childId) => ({
      childId,
      currentValue: currentData[childId]?.[editedPeriod] || 0,
    }));

    const currentChildTotal = childValues.reduce((sum, c) => sum + c.currentValue, 0);

    for (const child of childValues) {
      let childNewValue: number;
      if (currentChildTotal === 0) {
        // Equal distribution if no existing proportions
        childNewValue = newValue / parentNode.children.length;
      } else {
        // Proportional distribution
        const weight = child.currentValue / currentChildTotal;
        childNewValue = Math.round(newValue * weight * 100) / 100;
      }

      if (Math.abs(childNewValue - child.currentValue) > 0.01) {
        breakbackCells.push({
          key: child.childId,
          period: editedPeriod,
          oldValue: child.currentValue,
          newValue: childNewValue,
          source: "breakback",
        });
      }
    }
  }

  return {
    directEdits,
    breakbackCells,
    totalAffected: directEdits.length + breakbackCells.length,
  };
}

// Compute breakback for targets: when group target changes, all nodes are affected
export function computeTargetsBreakback(
  nodes: { id: string; label: string; allocatedAmount: number; allocationPct: number }[],
  newGroupTarget: number,
  oldGroupTarget: number
): BreakbackResult {
  const directEdits: AffectedCell[] = [{
    key: "GROUP_TOTAL",
    period: "FY26",
    oldValue: oldGroupTarget,
    newValue: newGroupTarget,
    source: "direct",
  }];

  const breakbackCells: AffectedCell[] = nodes.map((node) => {
    const newAmount = Math.round(newGroupTarget * node.allocationPct / 100);
    return {
      key: node.id,
      period: "FY26",
      oldValue: node.allocatedAmount,
      newValue: newAmount,
      source: "breakback" as const,
    };
  }).filter((cell) => Math.abs(cell.newValue - cell.oldValue) > 0.01);

  return {
    directEdits,
    breakbackCells,
    totalAffected: directEdits.length + breakbackCells.length,
  };
}
