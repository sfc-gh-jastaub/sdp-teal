import type { StatementAccount } from "./statement-cube";

// Lazy-initialized to break circular dependency:
// statement-cube.ts imports computeDerivedAccounts from here,
// and this file imports IS/BS/CF_ACCOUNTS from statement-cube.ts.
let _allAccounts: StatementAccount[] | null = null;
let _accountMap: Map<string, StatementAccount> | null = null;

function getAllAccounts(): StatementAccount[] {
  if (!_allAccounts) {
    const { IS_ACCOUNTS, BS_ACCOUNTS, CF_ACCOUNTS } = require("./statement-cube");
    _allAccounts = [...IS_ACCOUNTS, ...BS_ACCOUNTS, ...CF_ACCOUNTS];
  }
  return _allAccounts;
}

function getAccountMap(): Map<string, StatementAccount> {
  if (!_accountMap) {
    _accountMap = new Map(getAllAccounts().map(a => [a.id, a]));
  }
  return _accountMap;
}

/**
 * Given leaf-level sums, compute ALL derived (group) accounts
 * by walking the hierarchy. Replaces recalculateDerivedAccounts()
 * and the inline derived logic in queryStatements().
 */
export function computeDerivedAccounts(
  leafSums: Record<string, number>
): Record<string, number> {
  const ALL_ACCOUNTS = getAllAccounts();
  const ACCOUNT_MAP = getAccountMap();
  const values = { ...leafSums };

  function resolve(accountId: string): number {
    if (values[accountId] !== undefined) return values[accountId];

    const account = ACCOUNT_MAP.get(accountId);
    if (!account || !account.children || account.children.length === 0) {
      return values[accountId] ?? 0;
    }

    const total = account.children.reduce(
      (sum, childId) => sum + resolve(childId), 0
    );
    values[accountId] = total;

    return values[accountId];
  }

  for (const account of ALL_ACCOUNTS) {
    if (account.isGroup) {
      resolve(account.id);
    }
  }

  const rev = values["rev"] ?? 0;
  for (const account of ALL_ACCOUNTS) {
    if (account.isPct && rev !== 0) {
      const baseId = account.id.replace("-pct", "");
      const baseVal = values[baseId] ?? 0;
      values[account.id] = Math.round((baseVal / rev) * 1000) / 10;
    }
  }

  return values;
}

/**
 * Returns the dependency tree for any account — used by Formula Explorer
 * to show the full decomposition path.
 */
export function getAccountDependencyTree(
  accountId: string
): { id: string; label: string; children: string[]; level: number }[] {
  const ACCOUNT_MAP = getAccountMap();
  const tree: { id: string; label: string; children: string[]; level: number }[] = [];

  function walk(id: string, level: number) {
    const account = ACCOUNT_MAP.get(id);
    if (!account) return;
    tree.push({
      id: account.id,
      label: account.label,
      children: account.children ?? [],
      level,
    });
    for (const childId of account.children ?? []) {
      walk(childId, level + 1);
    }
  }

  walk(accountId, 0);
  return tree;
}

export { getAccountMap as ACCOUNT_MAP_GETTER };
export const ALL_ACCOUNTS_GETTER = getAllAccounts;
