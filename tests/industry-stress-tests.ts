// ═══════════════════════════════════════════════════════════════
// W8.3 — Industry-Specific Stress Test Definitions
// Validates each Tier A IndustryConfig against structural integrity
// rules: COA sums, dimension consistency, KPI ranges, v5 config.
// ═══════════════════════════════════════════════════════════════

import type { IndustryConfig } from "../src/lib/industry-config";

// ─── Test result types ────────────────────────────────────────

interface TestResult {
  industry: string;
  test: string;
  passed: boolean;
  message: string;
}

// ─── Structural validation functions ─────────────────────────

function validateDimensions(config: IndustryConfig): TestResult[] {
  const results: TestResult[] = [];
  const id = config.industry.id;

  // Primary + secondary + tertiary + quaternary must exist
  for (const dim of ["primary", "secondary", "tertiary", "quaternary"] as const) {
    const d = config.dimensions[dim];
    results.push({
      industry: id,
      test: `dim_${dim}_exists`,
      passed: !!d && d.values.length > 0,
      message: d ? `${dim}: ${d.values.length} members` : `${dim}: MISSING`,
    });
  }

  // Tier A must have quinary or senary
  if (config.industry.tier === "A") {
    const hasExtra = !!config.dimensions.quinary || !!config.dimensions.senary;
    results.push({
      industry: id,
      test: "tier_a_extra_dims",
      passed: hasExtra,
      message: hasExtra ? "Tier A has 5+ dimensions" : "Tier A missing quinary/senary dimension",
    });
  }

  return results;
}

function validateCOA(config: IndustryConfig): TestResult[] {
  const results: TestResult[] = [];
  const id = config.industry.id;

  // IS must have revenue, COGS, gross profit and net income lines
  const isIdSet = new Set(config.coa.is.map(a => a.id));
  for (const [t, code] of [["revenue", "rev"], ["cogs", "cogs"], ["gp", "gp"], ["net", "ni"]] as const) {
    results.push({
      industry: id,
      test: `coa_is_has_${t}`,
      passed: isIdSet.has(code),
      message: isIdSet.has(code) ? `IS has ${code}` : `IS missing ${code}`,
    });
  }

  // BS must have assets, liabilities, equity
  const bsIds = new Set(config.coa.bs.map(a => a.id));
  for (const code of ["bs-assets", "bs-cl", "bs-equity"]) {
    results.push({
      industry: id,
      test: `coa_bs_has_${code.slice(3)}`,
      passed: bsIds.has(code),
      message: bsIds.has(code) ? `BS has ${code}` : `BS missing ${code}`,
    });
  }

  // CF must have operating, investing, financing sections
  const cfIds = new Set(config.coa.cf.map(a => a.id));
  for (const code of ["cfo", "cfi", "cff"]) {
    results.push({
      industry: id,
      test: `coa_cf_has_${code}`,
      passed: cfIds.has(code),
      message: cfIds.has(code) ? `CF has ${code}` : `CF missing ${code}`,
    });
  }

  // No duplicate GL codes
  const isIds = config.coa.is.map(a => a.id);
  const hasDups = isIds.length !== new Set(isIds).size;
  results.push({
    industry: id,
    test: "coa_no_duplicate_gl",
    passed: !hasDups,
    message: hasDups ? "IS has duplicate GL codes" : `IS: ${isIds.length} unique GL codes`,
  });

  return results;
}

function validateFinancials(config: IndustryConfig): TestResult[] {
  const results: TestResult[] = [];
  const id = config.industry.id;
  const f = config.financials;

  // BU revenues should approximate total
  const buTotal = Object.values(f.buRevenues).reduce((s, v) => s + v, 0);
  const revDiff = Math.abs(buTotal - f.targetRevenue) / f.targetRevenue;
  results.push({
    industry: id,
    test: "fin_bu_revenue_sums",
    passed: revDiff < 0.05,
    message: `BU revenue sum: ${(buTotal / 1e6).toFixed(0)}M vs target ${(f.targetRevenue / 1e6).toFixed(0)}M (${(revDiff * 100).toFixed(1)}% diff)`,
  });

  // Product shares should sum to ~1.0
  const prodTotal = Object.values(f.productShares).reduce((s, v) => s + v, 0);
  results.push({
    industry: id,
    test: "fin_product_shares_sum",
    passed: Math.abs(prodTotal - 1.0) < 0.02,
    message: `Product shares sum: ${prodTotal.toFixed(3)} (should be ~1.0)`,
  });

  // Channel splits should sum to ~1.0
  const chanTotal = Object.values(f.channelSplits).reduce((s, v) => s + v, 0);
  results.push({
    industry: id,
    test: "fin_channel_splits_sum",
    passed: Math.abs(chanTotal - 1.0) < 0.02,
    message: `Channel splits sum: ${chanTotal.toFixed(3)} (should be ~1.0)`,
  });

  // Region shares should sum to ~1.0
  const regTotal = Object.values(f.regionShares).reduce((s, v) => s + v, 0);
  results.push({
    industry: id,
    test: "fin_region_shares_sum",
    passed: Math.abs(regTotal - 1.0) < 0.02,
    message: `Region shares sum: ${regTotal.toFixed(3)} (should be ~1.0)`,
  });

  // Seasonality should sum to ~1.0
  const seasTotal = config.seasonality.revenue.reduce((s, v) => s + v, 0);
  results.push({
    industry: id,
    test: "fin_seasonality_sum",
    passed: Math.abs(seasTotal - 1.0) < 0.02,
    message: `Seasonality sum: ${seasTotal.toFixed(3)} (should be ~1.0)`,
  });

  return results;
}

function validateV5Config(config: IndustryConfig): TestResult[] {
  const results: TestResult[] = [];
  const id = config.industry.id;

  // CurrencyConfig present
  const hasCurr = !!config.currencyConfig;
  results.push({
    industry: id,
    test: "v5_currency_config",
    passed: hasCurr,
    message: hasCurr
      ? `CurrencyConfig: functional=${config.currencyConfig!.functionalCurrency}, reporting=[${config.currencyConfig!.reportingCurrencies.join(",")}]`
      : "CurrencyConfig MISSING",
  });

  // If CurrencyConfig present, entityCurrencyMap should cover all entities
  if (hasCurr) {
    const entities = config.dimensions.primary.values;
    const mapped = Object.keys(config.currencyConfig!.entityCurrencyMap);
    const missing = entities.filter(e => !mapped.some(m => e.includes(m) || m.includes(e)));
    results.push({
      industry: id,
      test: "v5_entity_currency_coverage",
      passed: missing.length === 0,
      message: missing.length === 0
        ? `All entities mapped to currencies`
        : `Entities missing currency map: ${missing.join(", ")}`,
    });
  }

  // SecurityConfig present
  const hasSec = !!config.securityConfig;
  results.push({
    industry: id,
    test: "v5_security_config",
    passed: hasSec,
    message: hasSec
      ? `SecurityConfig: RLS=${config.securityConfig!.enableRLS}, SOX=${config.securityConfig!.soxComplianceMode}`
      : "SecurityConfig MISSING",
  });

  // Segregation rules present when dual approval is on
  if (hasSec && config.securityConfig!.enableDualApproval) {
    const hasRules = config.securityConfig!.segregationRules.length > 0;
    results.push({
      industry: id,
      test: "v5_segregation_rules",
      passed: hasRules,
      message: hasRules
        ? `${config.securityConfig!.segregationRules.length} segregation rule(s)`
        : "Dual approval enabled but no segregation rules",
    });
  }

  return results;
}

function validateKPIs(config: IndustryConfig): TestResult[] {
  const results: TestResult[] = [];
  const id = config.industry.id;

  results.push({
    industry: id,
    test: "kpi_primary_count",
    passed: config.kpis.primary.length >= 3,
    message: `${config.kpis.primary.length} primary KPIs (min 3)`,
  });

  results.push({
    industry: id,
    test: "kpi_secondary_count",
    passed: config.kpis.secondary.length >= 2,
    message: `${config.kpis.secondary.length} secondary KPIs (min 2)`,
  });

  // Each KPI should have label, field, format
  const missingFields = config.kpis.primary.filter(k => !k.label || !k.field || !k.format);
  results.push({
    industry: id,
    test: "kpi_field_completeness",
    passed: missingFields.length === 0,
    message: missingFields.length === 0
      ? "All KPIs have label, field, format"
      : `${missingFields.length} KPIs missing required fields`,
  });

  return results;
}

// ─── Master runner ───────────────────────────────────────────

export function runIndustryStressTests(configs: Record<string, IndustryConfig>): {
  total: number;
  passed: number;
  failed: number;
  results: TestResult[];
} {
  const allResults: TestResult[] = [];

  for (const [name, config] of Object.entries(configs)) {
    allResults.push(...validateDimensions(config));
    allResults.push(...validateCOA(config));
    allResults.push(...validateFinancials(config));
    allResults.push(...validateV5Config(config));
    allResults.push(...validateKPIs(config));
  }

  const passed = allResults.filter(r => r.passed).length;
  const failed = allResults.filter(r => !r.passed).length;

  return { total: allResults.length, passed, failed, results: allResults };
}

// ─── Self-test: import all 7 Tier A configs and run ──────────

async function main() {
  const configs: Record<string, IndustryConfig> = {};

  // Dynamic imports for all Tier A configs
  const modules = {
    airlines: await import("../src/lib/industry-config-airlines"),
    banking: await import("../src/lib/industry-config-banking"),
    finserv: await import("../src/lib/industry-config-finserv"),
    insurance: await import("../src/lib/industry-config-insurance"),
    pharma: await import("../src/lib/industry-config-pharma"),
    pe: await import("../src/lib/industry-config-pe"),
    saas: await import("../src/lib/industry-config-saas"),
  };

  for (const [name, mod] of Object.entries(modules)) {
    configs[name] = mod.CONFIG;
  }

  const { total, passed, failed, results } = runIndustryStressTests(configs);

  console.log(`\n${"═".repeat(60)}`);
  console.log(`W8.3 INDUSTRY STRESS TESTS — ${total} tests, ${passed} passed, ${failed} failed`);
  console.log(`${"═".repeat(60)}\n`);

  // Group by industry
  const byIndustry = new Map<string, TestResult[]>();
  for (const r of results) {
    if (!byIndustry.has(r.industry)) byIndustry.set(r.industry, []);
    byIndustry.get(r.industry)!.push(r);
  }

  for (const [industry, tests] of byIndustry) {
    const p = tests.filter(t => t.passed).length;
    const f = tests.filter(t => !t.passed).length;
    const status = f === 0 ? "✓ PASS" : `✗ ${f} FAIL`;
    console.log(`[${status}] ${industry} (${p}/${tests.length})`);
    for (const t of tests.filter(t => !t.passed)) {
      console.log(`  ✗ ${t.test}: ${t.message}`);
    }
  }

  console.log(`\n${"─".repeat(60)}`);
  console.log(`TOTAL: ${passed}/${total} passed${failed > 0 ? ` — ${failed} FAILURES` : " — ALL PASS"}`);
  console.log(`${"─".repeat(60)}\n`);

  process.exit(failed > 0 ? 1 : 0);
}

main().catch(console.error);
