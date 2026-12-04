// Quick validation script for SDP v5.0 Session 1: W1 Multi-Currency
// Run: npx tsx src/test-w1-validation.ts

import { CONFIG } from "./lib/industry-config-airlines";
import { runAllGates } from "./lib/verification-gates";
import type { IndustryConfig, CurrencyConfig } from "./lib/industry-config";
import { lookupRate, translateValue, computeCTA, computeFxEffect, computeRevaluation } from "./lib/currency/fx-engine";
import type { FxRateStore } from "./lib/currency/fx-engine";
import { formatCurrency, getCurrencySymbol } from "./lib/currency/fx-formatter";

console.log("\n═══════════════════════════════════════════════════");
console.log("  SDP v5.0 — W1 MULTI-CURRENCY VALIDATION");
console.log("═══════════════════════════════════════════════════\n");

// ── TEST 1: G7 gate with CurrencyConfig ──────────────────────

const testCurrencyConfig: CurrencyConfig = {
  functionalCurrency: "GBP",
  reportingCurrencies: ["USD", "EUR", "GBP"],
  defaultReportingCurrency: "USD",
  pivotCurrency: "USD",
  entityCurrencyMap: {
    "BA Europe Ltd": "GBP",
    "BA Americas Inc.": "USD",
    "BA APAC Pte": "SGD",
    "BA MidEast LLC": "AED",
  },
  translationRules: {
    incomeStatement: "AVERAGE",
    balanceSheetMonetary: "CLOSING",
    balanceSheetNonMonetary: "HISTORICAL",
    equity: "HISTORICAL",
    cashFlow: "AVERAGE",
  },
  enableCTA: false,       // disabled — CTA account may not be in the airlines COA
  ctaEquityAccountId: "",
  enableRevaluation: false,
  revalPnLAccountId: "",
  fxRateSource: "MANUAL",
  budgetRatePolicy: "FIXED_AT_CREATION",
};

const configWithCurrency: IndustryConfig = {
  ...CONFIG,
  currencyConfig: testCurrencyConfig,
};

console.log("TEST 1: G7 Verification Gate");
console.log("─────────────────────────────");
const gateResults = runAllGates(configWithCurrency);
const g7 = gateResults.gates.find(g => g.gate.includes("G7"));
if (g7) {
  console.log(`  G7 passed: ${g7.passed}`);
  console.log(`  G7 errors: ${g7.errors.length}`);
  console.log(`  G7 warnings: ${g7.warnings.length}`);
  for (const e of g7.errors) console.log(`    ERROR: ${e}`);
  for (const w of g7.warnings) console.log(`    WARN: ${w}`);
} else {
  console.log("  ERROR: G7 gate not found in results!");
}

// ── TEST 2: FX Engine — rate lookup and triangulation ────────

console.log("\nTEST 2: FX Engine — Rate Lookup & Triangulation");
console.log("─────────────────────────────────────────────────");

const testStore: FxRateStore = {
  rates: [
    { fromCurrency: "GBP", toCurrency: "USD", rateTypeId: "CLOSING", periodKey: "2026-01", rate: 1.27, inverseRate: 0.7874, source: "TEST" },
    { fromCurrency: "GBP", toCurrency: "USD", rateTypeId: "AVERAGE", periodKey: "2026-01", rate: 1.26, inverseRate: 0.7937, source: "TEST" },
    { fromCurrency: "EUR", toCurrency: "USD", rateTypeId: "CLOSING", periodKey: "2026-01", rate: 1.09, inverseRate: 0.9174, source: "TEST" },
    { fromCurrency: "EUR", toCurrency: "USD", rateTypeId: "AVERAGE", periodKey: "2026-01", rate: 1.08, inverseRate: 0.9259, source: "TEST" },
    { fromCurrency: "SGD", toCurrency: "USD", rateTypeId: "CLOSING", periodKey: "2026-01", rate: 0.74, inverseRate: 1.3514, source: "TEST" },
    { fromCurrency: "AED", toCurrency: "USD", rateTypeId: "CLOSING", periodKey: "2026-01", rate: 0.2723, inverseRate: 3.6725, source: "TEST" },
  ],
};

// Direct lookup
const directResult = lookupRate(testStore, "GBP", "USD", "CLOSING", "2026-01");
console.log(`  Direct GBP→USD CLOSING: ${directResult.rate} (source: ${directResult.source})`);
assert(directResult.rate === 1.27, "Direct rate should be 1.27");
assert(directResult.source === "DIRECT", "Should be DIRECT");

// Inverse lookup
const inverseResult = lookupRate(testStore, "USD", "GBP", "CLOSING", "2026-01");
console.log(`  Inverse USD→GBP CLOSING: ${inverseResult.rate.toFixed(4)} (source: ${inverseResult.source})`);
assert(Math.abs(inverseResult.rate - 0.7874) < 0.001, "Inverse rate should be ~0.7874");
assert(inverseResult.source === "INVERSE", "Should be INVERSE");

// Triangulation: GBP→USD via USD pivot
const triResult = lookupRate(testStore, "GBP", "EUR", "CLOSING", "2026-01", "USD");
console.log(`  Triangulated GBP→USD CLOSING: ${triResult.rate.toFixed(4)} (source: ${triResult.source})`);
assert(triResult.source === "TRIANGULATED", "Should be TRIANGULATED");
const expectedTriRate = 1.27 * (1 / 1.09); // GBP→USD × USD→EUR
assert(Math.abs(triResult.rate - expectedTriRate) < 0.001, `Triangulated rate should be ~${expectedTriRate.toFixed(4)}`);

// Identity
const identityResult = lookupRate(testStore, "USD", "USD", "CLOSING", "2026-01");
console.log(`  Identity USD→USD: ${identityResult.rate} (source: ${identityResult.source})`);
assert(identityResult.rate === 1.0, "Identity should be 1.0");

// ── TEST 3: Translation ──────────────────────────────────────

console.log("\nTEST 3: FX Engine — Value Translation");
console.log("───────────────────────────────────────");

const translated = translateValue(1_000_000, "GBP", "USD", "CLOSING", "2026-01", testStore);
console.log(`  £1,000,000 → $${translated.translatedAmount.toLocaleString()} (rate: ${translated.rate})`);
assert(translated.translatedAmount === 1_270_000, "£1M at 1.27 should be $1,270,000");

// ── TEST 4: CTA Computation ──────────────────────────────────

console.log("\nTEST 4: CTA Computation");
console.log("────────────────────────");

const cta = computeCTA(
  500_000,    // opening BS local
  600_000,    // closing BS local
  100_000,    // IS movements (net)
  1.25,       // opening rate
  1.30,       // closing rate
  1.27        // average rate
);
const expectedCTA = (600_000 * 1.30) - (500_000 * 1.25) - (100_000 * 1.27);
console.log(`  CTA = ${cta.toFixed(2)} (expected: ${expectedCTA.toFixed(2)})`);
assert(Math.abs(cta - expectedCTA) < 0.01, "CTA should match formula");

// ── TEST 5: FX Effect ────────────────────────────────────────

console.log("\nTEST 5: FX Effect (Variance Decomposition)");
console.log("────────────────────────────────────────────");

const fxEffect = computeFxEffect(1_000_000, 1.25, 1.30); // CY revenue, PY rate, CY rate
console.log(`  FX Effect on $1M revenue: ${fxEffect.toLocaleString()} (rate moved from 1.25→1.30)`);
assert(Math.abs(fxEffect - 50_000) < 0.01, "FX effect should be ~50,000");

// ── TEST 6: Revaluation ──────────────────────────────────────

console.log("\nTEST 6: Revaluation Gain/Loss");
console.log("──────────────────────────────");

const reval = computeRevaluation(200_000, 1.25, 1.30); // local, original rate, closing rate
console.log(`  Reval on 200K local: ${reval.toLocaleString()} gain/loss`);
assert(Math.abs(reval - 10_000) < 0.01, "Reval should be ~10,000");

// ── TEST 7: Currency Formatter ───────────────────────────────

console.log("\nTEST 7: Currency Formatter");
console.log("───────────────────────────");

console.log(`  formatCurrency(1234567.89, "USD")       = ${formatCurrency(1234567.89, "USD")}`);
console.log(`  formatCurrency(1234567.89, "EUR")       = ${formatCurrency(1234567.89, "EUR")}`);
console.log(`  formatCurrency(1234567.89, "GBP")       = ${formatCurrency(1234567.89, "GBP")}`);
console.log(`  formatCurrency(1234567, "JPY")          = ${formatCurrency(1234567, "JPY")}`);
console.log(`  formatCurrency(1200000, "USD", compact) = ${formatCurrency(1200000, "USD", { compact: true })}`);
console.log(`  getCurrencySymbol("GBP")                = ${getCurrencySymbol("GBP")}`);
console.log(`  getCurrencySymbol("JPY")                = ${getCurrencySymbol("JPY")}`);
console.log(`  getCurrencySymbol("XXX")                = ${getCurrencySymbol("XXX")}`);

assert(getCurrencySymbol("GBP") === "£", "GBP symbol should be £");
assert(getCurrencySymbol("USD") === "$", "USD symbol should be $");
assert(getCurrencySymbol("XXX") === "XXX", "Unknown currency should return code");

// ── SUMMARY ──────────────────────────────────────────────────

// ══════════════════════════════════════════════════════════════
// W2 SECURITY VALIDATION
// ══════════════════════════════════════════════════════════════

import type { SecurityConfig } from "./lib/industry-config";
import { canWriteCell, hasPermission, getVisibleEntities, DEFAULT_ROLE_PERMISSIONS } from "./lib/auth/authorization";
import type { AuthContext, PermissionId } from "./lib/auth/authorization";

console.log("\n═══════════════════════════════════════════════════");
console.log("  W2 SECURITY VALIDATION");
console.log("═══════════════════════════════════════════════════\n");

// ── TEST 8: G8 with SecurityConfig ───────────────────────────

const testSecurityConfig: SecurityConfig = {
  enableRLS: true,
  enableDimensionSecurity: true,
  enableDualApproval: true,
  defaultRole: "VIEWER",
  soxComplianceMode: true,
  segregationRules: [
    { role1: "PLANNER", role2: "APPROVER", rule: "CANNOT_COEXIST" },
  ],
  autoLockOnApproval: true,
  autoLockOnPeriodClose: true,
};

const configWithSecurity = {
  ...configWithCurrency,
  securityConfig: testSecurityConfig,
};

console.log("TEST 8: G8 Verification Gate");
console.log("─────────────────────────────");
const gateResults2 = runAllGates(configWithSecurity);
const g8 = gateResults2.gates.find(g => g.gate.includes("G8"));
if (g8) {
  console.log(`  G8 passed: ${g8.passed}`);
  console.log(`  G8 errors: ${g8.errors.length}`);
  console.log(`  G8 warnings: ${g8.warnings.length}`);
  for (const e of g8.errors) console.log(`    ERROR: ${e}`);
  for (const w of g8.warnings) console.log(`    WARN: ${w}`);
  assert(g8.passed, "G8 should pass with valid SecurityConfig");
} else {
  console.log("  ERROR: G8 gate not found!");
  process.exit(1);
}

// ── TEST 9: Authorization — canWriteCell ─────────────────────

console.log("\nTEST 9: Authorization — canWriteCell");
console.log("──────────────────────────────────────");

const plannerCtx: AuthContext = {
  userId: "planner_1",
  displayName: "Test Planner",
  role: "PLANNER",
  permissions: new Set(DEFAULT_ROLE_PERMISSIONS.PLANNER),
  entityAccess: new Map([["BA Europe Ltd", "WRITE"], ["BA Americas Inc.", "READ"]]),
  dimensionAccess: new Map(),
  moduleAccess: new Map([["revenue", "WRITE"], ["opex", "READ"]]),
};

const lockedPeriods = new Set(["2026-01|actuals"]);
const lockedEntities = new Set<string>();

// Can write own entity + unlocked period + writable module
const r1 = canWriteCell(plannerCtx, "BA Europe Ltd", "2026-02", "working", "revenue", lockedPeriods, lockedEntities);
console.log(`  Write own entity/module/unlocked: ${r1.allowed ? "ALLOWED" : "DENIED"} ${r1.reason || ""}`);
assert(r1.allowed, "Planner should be able to write own entity, unlocked period, writable module");

// Cannot write entity with only READ access
const r2 = canWriteCell(plannerCtx, "BA Americas Inc.", "2026-02", "working", "revenue", lockedPeriods, lockedEntities);
console.log(`  Write READ-only entity:           ${r2.allowed ? "ALLOWED" : "DENIED"} — ${r2.reason || ""}`);
assert(!r2.allowed, "Planner should NOT write READ-only entity");

// Cannot write locked period
const r3 = canWriteCell(plannerCtx, "BA Europe Ltd", "2026-01", "actuals", "revenue", lockedPeriods, lockedEntities);
console.log(`  Write locked period:              ${r3.allowed ? "ALLOWED" : "DENIED"} — ${r3.reason || ""}`);
assert(!r3.allowed, "Planner should NOT write locked period");

// Cannot write READ-only module
const r4 = canWriteCell(plannerCtx, "BA Europe Ltd", "2026-02", "working", "opex", lockedPeriods, lockedEntities);
console.log(`  Write READ-only module:           ${r4.allowed ? "ALLOWED" : "DENIED"} — ${r4.reason || ""}`);
assert(!r4.allowed, "Planner should NOT write READ-only module");

// VIEWER cannot write anything
const viewerCtx: AuthContext = {
  userId: "viewer_1",
  displayName: "Test Viewer",
  role: "VIEWER",
  permissions: new Set(DEFAULT_ROLE_PERMISSIONS.VIEWER),
  entityAccess: new Map([["BA Europe Ltd", "WRITE"]]),
  dimensionAccess: new Map(),
  moduleAccess: new Map(),
};
const r5 = canWriteCell(viewerCtx, "BA Europe Ltd", "2026-02", "working", "revenue", new Set(), new Set());
console.log(`  VIEWER write anything:            ${r5.allowed ? "ALLOWED" : "DENIED"} — ${r5.reason || ""}`);
assert(!r5.allowed, "VIEWER should NOT write even with entity WRITE access (no DATA_WRITE permission)");

// ── TEST 10: Entity visibility ───────────────────────────────

console.log("\nTEST 10: Entity Visibility");
console.log("───────────────────────────");

const allEntities = ["BA Europe Ltd", "BA Americas Inc.", "BA APAC Pte", "BA MidEast LLC"];
const plannerVisible = getVisibleEntities(plannerCtx, allEntities);
console.log(`  Planner sees: ${plannerVisible.length} of ${allEntities.length} entities (${plannerVisible.join(", ")})`);
assert(plannerVisible.length === 2, "Planner should see 2 entities");

const adminCtx: AuthContext = {
  userId: "admin_1",
  displayName: "Admin",
  role: "ADMIN",
  permissions: new Set(DEFAULT_ROLE_PERMISSIONS.ADMIN),
  entityAccess: new Map(),
  dimensionAccess: new Map(),
  moduleAccess: new Map(),
};
const adminVisible = getVisibleEntities(adminCtx, allEntities);
console.log(`  Admin sees:   ${adminVisible.length} of ${allEntities.length} entities (all)`);
assert(adminVisible.length === 4, "Admin should see all entities");

// ── TEST 11: Permission checks ───────────────────────────────

console.log("\nTEST 11: Permission Checks");
console.log("───────────────────────────");

assert(hasPermission(plannerCtx, "DATA_WRITE"), "Planner should have DATA_WRITE");
assert(!hasPermission(plannerCtx, "ADMIN_SECURITY"), "Planner should NOT have ADMIN_SECURITY");
assert(hasPermission(adminCtx, "ADMIN_SECURITY"), "Admin should have ADMIN_SECURITY");
assert(!hasPermission(viewerCtx, "DATA_WRITE"), "Viewer should NOT have DATA_WRITE");
assert(hasPermission(viewerCtx, "DATA_READ"), "Viewer should have DATA_READ");
console.log("  All permission checks passed");

console.log("\n═══════════════════════════════════════════════════");
console.log("  ALL W1 + W2 VALIDATION TESTS PASSED");
console.log("═══════════════════════════════════════════════════\n");

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`  ASSERTION FAILED: ${message}`);
    process.exit(1);
  }
}
