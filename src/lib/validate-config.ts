// ═══════════════════════════════════════════════════════════════
// Standalone validation script for IndustryConfig
// Run with: npx tsx src/lib/validate-config.ts
// ═══════════════════════════════════════════════════════════════

import { CONFIG } from "./industry-config-data";
import { validateIndustryConfig } from "./industry-config";
import { runAllGates } from "./verification-gates";

console.log("═══════════════════════════════════════════════════");
console.log("  IndustryConfig Validation — Active Config");
console.log("═══════════════════════════════════════════════════\n");

// Step 1: Basic schema validation
console.log("Step 1: Schema validation...");
const schemaResult = validateIndustryConfig(CONFIG);
console.log(`  Valid: ${schemaResult.valid}`);
console.log(`  Errors: ${schemaResult.errors.length}`);
console.log(`  Warnings: ${schemaResult.warnings.length}`);
if (schemaResult.errors.length > 0) {
  for (const err of schemaResult.errors) console.log(`  ERROR: ${err}`);
}
if (schemaResult.warnings.length > 0) {
  for (const warn of schemaResult.warnings) console.log(`  WARN: ${warn}`);
}

// Step 2: Full gate suite
console.log("\nStep 2: Running all 6 verification gates...");
const gateResult = runAllGates(CONFIG);

// Step 3: Summary stats
console.log("\n═══════════════════════════════════════════════════");
console.log("  CONFIG STATS");
console.log("═══════════════════════════════════════════════════\n");
console.log(`  Industry: ${CONFIG.industry.id} (Tier ${CONFIG.industry.tier})`);
console.log(`  Dimensions: ${Object.keys(CONFIG.dimensions).filter(k => CONFIG.dimensions[k as keyof typeof CONFIG.dimensions]).length}`);
console.log(`  Entities: ${CONFIG.dimensions.primary.values.length}`);
console.log(`  BUs: ${CONFIG.dimensions.secondary.values.length}`);
console.log(`  Products: ${CONFIG.dimensions.tertiary.values.length}`);
console.log(`  IS accounts: ${CONFIG.coa.is.length}`);
console.log(`  BS accounts: ${CONFIG.coa.bs.length}`);
console.log(`  CF accounts: ${CONFIG.coa.cf.length}`);
console.log(`  COGS categories: ${CONFIG.cogs.categories.length}`);
console.log(`  OpEx cost centers: ${CONFIG.opex.costCenters.length}`);
console.log(`  CapEx categories: ${CONFIG.capex.categories.length}`);
console.log(`  Scenario sliders: ${CONFIG.scenarios.sliders.length}`);
console.log(`  Agents: ${Object.keys(CONFIG.agents).length}`);
console.log(`  Versions: ${CONFIG.versions.length}`);
console.log(`  HC roles: ${CONFIG.headcount.roles.length}`);
console.log(`  IC flows: ${CONFIG.intercompany?.flows.length ?? 0}`);
console.log(`  PxQ BUs with data: ${Object.keys(CONFIG.pxqData).length}`);
console.log(`  Base revenue: ${(CONFIG.financials.baseRevenue / 1e9).toFixed(1)}B`);
console.log(`  Total FTE: ${CONFIG.headcount.baseHc.toLocaleString()}`);

// Exit code
process.exit(gateResult.passed ? 0 : 1);
