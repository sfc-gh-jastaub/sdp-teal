// ═══════════════════════════════════════════════════════════════
// W9.5 — Master Validation: Run G1-G14 across all 7 Tier A configs
// Usage: npx tsx tests/master-validation.ts
// ═══════════════════════════════════════════════════════════════

import { runAllGates } from "../src/lib/verification-gates";
import type { IndustryConfig } from "../src/lib/industry-config";

// Import all Tier A configs
import { CONFIG as AIRLINES } from "../src/lib/industry-config-airlines";
import { CONFIG as BANKING } from "../src/lib/industry-config-banking";
import { CONFIG as FINSERV } from "../src/lib/industry-config-finserv";
import { CONFIG as INSURANCE } from "../src/lib/industry-config-insurance";
import { CONFIG as PHARMA } from "../src/lib/industry-config-pharma";
import { CONFIG as PE } from "../src/lib/industry-config-pe";
import { CONFIG as SAAS } from "../src/lib/industry-config-saas";

// Also import industry stress tests
import { runIndustryStressTests } from "./industry-stress-tests";

const configs: Record<string, IndustryConfig> = {
  airlines: AIRLINES,
  banking: BANKING,
  finserv: FINSERV,
  insurance: INSURANCE,
  pharma: PHARMA,
  pe: PE,
  saas: SAAS,
};

async function main() {
  console.log("\n" + "═".repeat(70));
  console.log("  SDP v5.0 — MASTER VALIDATION");
  console.log("  Running G1-G14 gates across all 7 Tier A reference configs");
  console.log("═".repeat(70) + "\n");

  let totalErrors = 0;
  let totalWarnings = 0;
  let totalGates = 0;
  let failedIndustries: string[] = [];

  // ─── Phase 1: Verification Gates (G1-G14) per config ──────

  console.log("PHASE 1: Verification Gates (G1-G14)\n");

  for (const [name, config] of Object.entries(configs)) {
    console.log(`─── ${name.toUpperCase()} ───`);

    // Temporarily suppress console.log from runAllGates
    const origLog = console.log;
    let gateOutput = "";
    console.log = (...args: unknown[]) => {
      gateOutput += args.join(" ") + "\n";
    };

    const result = runAllGates(config);

    console.log = origLog;

    const status = result.passed ? "PASS" : "FAIL";
    console.log(`  [${status}] ${name}: ${result.totalErrors} errors, ${result.totalWarnings} warnings (${result.gates.length} gates)`);

    // Show failed gates
    for (const gate of result.gates) {
      if (!gate.passed) {
        console.log(`    FAIL: ${gate.gate}`);
        for (const err of gate.errors) {
          console.log(`      - ${err}`);
        }
      }
    }

    totalErrors += result.totalErrors;
    totalWarnings += result.totalWarnings;
    totalGates += result.gates.length;
    if (!result.passed) failedIndustries.push(name);
  }

  // ─── Phase 2: Industry Stress Tests ───────────────────────

  console.log("\n\nPHASE 2: Industry Stress Tests\n");

  const stressResults = runIndustryStressTests(configs);
  console.log(`  Stress tests: ${stressResults.passed}/${stressResults.total} passed, ${stressResults.failed} failed`);

  if (stressResults.failed > 0) {
    for (const r of stressResults.results.filter(r => !r.passed)) {
      console.log(`    FAIL [${r.industry}] ${r.test}: ${r.message}`);
    }
  }

  // ─── Phase 3: Cross-Industry Consistency ──────────────────

  console.log("\n\nPHASE 3: Cross-Industry Consistency\n");

  // Check all configs have the same version types
  const versionTypeSets = Object.entries(configs).map(([name, config]) => ({
    name,
    types: config.versions.map(v => v.type).sort().join(","),
  }));
  const uniqueVersionSets = new Set(versionTypeSets.map(v => v.types));
  if (uniqueVersionSets.size === 1) {
    console.log("  [PASS] All configs have consistent version types");
  } else {
    console.log("  [WARN] Version types differ across configs:");
    for (const v of versionTypeSets) {
      console.log(`    ${v.name}: ${v.types}`);
    }
    totalWarnings++;
  }

  // Check all configs have currencyConfig (Tier A requirement)
  const missingCurrency = Object.entries(configs)
    .filter(([, c]) => !c.currencyConfig)
    .map(([n]) => n);
  if (missingCurrency.length === 0) {
    console.log("  [PASS] All Tier A configs have CurrencyConfig");
  } else {
    console.log(`  [FAIL] Missing CurrencyConfig: ${missingCurrency.join(", ")}`);
    totalErrors++;
  }

  // Check all configs have securityConfig (Tier A requirement)
  const missingSecurity = Object.entries(configs)
    .filter(([, c]) => !c.securityConfig)
    .map(([n]) => n);
  if (missingSecurity.length === 0) {
    console.log("  [PASS] All Tier A configs have SecurityConfig");
  } else {
    console.log(`  [FAIL] Missing SecurityConfig: ${missingSecurity.join(", ")}`);
    totalErrors++;
  }

  // Check all configs have at least 3 primary KPIs
  const lowKpiConfigs = Object.entries(configs)
    .filter(([, c]) => c.kpis.primary.length < 3)
    .map(([n, c]) => `${n} (${c.kpis.primary.length})`);
  if (lowKpiConfigs.length === 0) {
    console.log("  [PASS] All configs have 3+ primary KPIs");
  } else {
    console.log(`  [WARN] Low KPI count: ${lowKpiConfigs.join(", ")}`);
    totalWarnings++;
  }

  // ─── Summary ──────────────────────────────────────────────

  console.log("\n" + "═".repeat(70));
  console.log("  MASTER VALIDATION SUMMARY");
  console.log("═".repeat(70));
  console.log(`
  Configs validated:     ${Object.keys(configs).length}
  Total gates run:       ${totalGates}
  Total errors:          ${totalErrors}
  Total warnings:        ${totalWarnings}
  Stress tests:          ${stressResults.passed}/${stressResults.total}
  Failed industries:     ${failedIndustries.length === 0 ? "NONE" : failedIndustries.join(", ")}

  Result: ${totalErrors === 0 && stressResults.failed === 0 ? "ALL VALIDATIONS PASSED" : "ISSUES FOUND — SEE ABOVE"}
`);
  console.log("═".repeat(70) + "\n");

  process.exit(totalErrors > 0 || stressResults.failed > 0 ? 1 : 0);
}

main().catch(console.error);
