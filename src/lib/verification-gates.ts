// ═══════════════════════════════════════════════════════════════
// VERIFICATION GATES — Phase 4F IndustryConfig validation
//
// Run AFTER Phase 4C-0 generates the config and BEFORE Phase 4C-1+
// modifies any source files. This catches:
//   1. Missing or incomplete config fields
//   2. Cross-industry content residue
//   3. Dimensional consistency (config ↔ generated files)
//   4. Financial reconciliation errors
//   5. Unreplaced template tokens
//
// Usage (from Phase 4F):
//   import { runAllGates } from "./verification-gates";
//   import { CONFIG } from "./industry-config-data";
//   const result = runAllGates(CONFIG);
//   if (!result.passed) { /* BLOCK DEPLOYMENT */ }
// ═══════════════════════════════════════════════════════════════

import type { IndustryConfig, ValidationResult } from "./industry-config";
import { validateIndustryConfig } from "./industry-config";

export interface GateResult {
  gate: string;
  passed: boolean;
  errors: string[];
  warnings: string[];
}

export interface AllGatesResult {
  passed: boolean;
  gates: GateResult[];
  totalErrors: number;
  totalWarnings: number;
}

// ─── GATE 1: Schema validation ───────────────────────────────
// Runs the IndustryConfig schema validator.

function gate1SchemaValidation(config: IndustryConfig): GateResult {
  const result = validateIndustryConfig(config);
  return {
    gate: "G1: Schema Validation",
    passed: result.valid,
    errors: result.errors,
    warnings: result.warnings,
  };
}

// ─── GATE 2: Cross-industry residue scan ─────────────────────
// Deep scan of ALL string fields for terms from other industries.
// More aggressive than the schema validator's check — scans
// nested objects, arrays, and narrative content.

const INDUSTRY_RESIDUE_PATTERNS: Record<string, RegExp[]> = {
  chemicals: [
    /\bchemical\b/i, /\breactor\b/i, /\bfeedstock\b/i, /\bmonomer\b/i,
    /\bpolyamide\b/i, /\bPVDF\b/i, /\bfluoropolymer\b/i, /\bacetic acid\b/i,
    /\bmethanol\b/i, /\bmolecule\b/i, /\bBostik\b/i, /\bArkema\b/i,
    /\bLacq\b/i, /\bSerquigny\b/i, /\bChangshu\b/i, /\bCary\b/i,
    /per tonne\b/i, /\bEHS\b/i, /\bsite operations\b/i,
    /\braw materials & feedstock\b/i, /\benergy & conversion\b/i,
    /\bfixed manufacturing overhead\b/i, /\bplants & reactors\b/i,
    /\breactor batch/i, /\bnew molecule/i, /\bspread margin/i,
  ],
  airlines: [
    /\bASK[s]?\s*(000|million|per)/i, /\bRPK\b/, /\bRASK\b/, /\bCASK\b/,
    /\bload factor\b/i, /\byield[^"]{0,30}per[^"]{0,10}\bASK\b/i,  // stay within one JSON string value /\bfuel burn\b/i,
    /\bMRO\b/, /\bblock hour/i, /\bcodeshare\b/i,
    /\bfleet acquisition/i, /\baircraft\b/i, /\bcabin class/i,
  ],
  saas: [
    /\bARR waterfall\b/i, /\bARR\s*growth/i, /\bMRR\b/, /\bNRR\b/, /\bchurn rate\b/i,
    /\bseat.*license/i, /\bARPU\b/, /\bCAC payback\b/i,
    /\bcloud hosting\b/i, /\bsubscription revenue\b/i,
  ],
  retail: [
    /\bcomp sales\b/i, /\bsame.store\b/i, /\bmarkdown\b/i,
    /\bshrink\b/i, /\bfootfall\b/i, /\bopen.to.buy\b/i,
    /\bstore.level\b/i, /\bselling area\b/i,
  ],
  banking: [
    /\bNIM\b/, /\bNII\b/, /\bRWA optimization\b/i, /\bcapital adequacy\b/i,
    /\bprovision for.*loss/i, /\bloan book\b/i, /\bdeposit base\b/i,
  ],
  insurance: [
    /\bloss ratio\b/i, /\bcombined ratio\b/i, /\bIFRS.?17\b/i,
    /\bCSM\b/, /\breinsurance\b/i, /\bpremium written\b/i,
  ],
};

function gate2ResidueDetection(config: IndustryConfig): GateResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const targetIndustry = config.industry.id.toLowerCase();

  // Serialize the entire config to scan all string fields
  const configStr = JSON.stringify(config);

  for (const [industry, patterns] of Object.entries(INDUSTRY_RESIDUE_PATTERNS)) {
    if (industry === targetIndustry) continue;

    for (const pattern of patterns) {
      // ARPU is a native KPI for telecom and media, not SaaS residue
      if (pattern.source === "\\bARPU\\b" && ["telecom", "media-streaming"].includes(targetIndustry)) continue;
      const matches = configStr.match(new RegExp(pattern.source, "gi"));
      if (matches && matches.length > 0) {
        errors.push(
          `RESIDUE [${industry}]: Found "${matches[0]}" (${matches.length}x) in config for ${targetIndustry} industry`
        );
      }
    }
  }

  return {
    gate: "G2: Cross-Industry Residue Detection",
    passed: errors.length === 0,
    errors,
    warnings,
  };
}

// ─── GATE 3: Dimensional consistency ─────────────────────────
// Every dimension value referenced in one config section must
// exist in the dimension definition.

function gate3DimensionalConsistency(config: IndustryConfig): GateResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const entities = new Set(config.dimensions.primary.values);
  const bus = new Set(config.dimensions.secondary.values);
  const products = new Set(config.dimensions.tertiary.values);

  // buRevenues keys must be BU names
  for (const key of Object.keys(config.financials.buRevenues)) {
    if (!bus.has(key)) {
      errors.push(`financials.buRevenues key "${key}" not found in dimensions.secondary.values`);
    }
  }

  // buEntityShares outer keys must be BUs, inner keys must be entities
  for (const [bu, shares] of Object.entries(config.financials.buEntityShares)) {
    if (!bus.has(bu)) {
      errors.push(`financials.buEntityShares key "${bu}" not found in dimensions.secondary.values`);
    }
    for (const entity of Object.keys(shares)) {
      if (!entities.has(entity)) {
        errors.push(`financials.buEntityShares["${bu}"] has entity "${entity}" not found in dimensions.primary.values`);
      }
    }
    // Shares should sum to ~1.0
    const sum = Object.values(shares).reduce((s, v) => s + v, 0);
    if (Math.abs(sum - 1.0) > 0.02) {
      errors.push(`financials.buEntityShares["${bu}"] sums to ${sum.toFixed(3)}, expected ~1.0`);
    }
  }

  // buProducts keys must be BUs, values must be products
  for (const [bu, prods] of Object.entries(config.buProducts)) {
    if (!bus.has(bu)) {
      errors.push(`buProducts key "${bu}" not found in dimensions.secondary.values`);
    }
    for (const p of prods) {
      if (!products.has(p)) {
        errors.push(`buProducts["${bu}"] contains product "${p}" not found in dimensions.tertiary.values`);
      }
    }
  }

  // pxqData keys must be BUs
  for (const key of Object.keys(config.pxqData)) {
    if (!bus.has(key)) {
      errors.push(`pxqData key "${key}" not found in dimensions.secondary.values`);
    }
  }

  // buEntity values must be entities
  for (const [bu, entity] of Object.entries(config.buEntity)) {
    if (!bus.has(bu)) {
      errors.push(`buEntity key "${bu}" not found in dimensions.secondary.values`);
    }
    if (!entities.has(entity)) {
      errors.push(`buEntity["${bu}"] maps to entity "${entity}" not found in dimensions.primary.values`);
    }
  }

  // entityMetadata keys must be entities
  for (const key of Object.keys(config.entityMetadata)) {
    if (!entities.has(key)) {
      errors.push(`entityMetadata key "${key}" not found in dimensions.primary.values`);
    }
  }

  // Every BU should appear in pxqData
  for (const bu of bus) {
    if (!config.pxqData[bu]) {
      errors.push(`BU "${bu}" has no pxqData entry — revenue generation will produce zero`);
    }
  }

  // Every entity should appear in entityMetadata
  for (const entity of entities) {
    if (!config.entityMetadata[entity]) {
      warnings.push(`Entity "${entity}" has no entityMetadata entry`);
    }
  }

  return {
    gate: "G3: Dimensional Consistency",
    passed: errors.length === 0,
    errors,
    warnings,
  };
}

// ─── GATE 4: Financial reconciliation ────────────────────────
// Numbers must be internally consistent.

function gate4FinancialReconciliation(config: IndustryConfig): GateResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // BU revenues should sum to ~baseRevenue
  const buRevSum = Object.values(config.financials.buRevenues).reduce((s, v) => s + v, 0);
  const revVariance = Math.abs(buRevSum - config.financials.baseRevenue) / config.financials.baseRevenue;
  if (revVariance > 0.10) {
    errors.push(
      `BU revenues sum to ${buRevSum.toLocaleString()} but baseRevenue is ${config.financials.baseRevenue.toLocaleString()} ` +
      `(${(revVariance * 100).toFixed(1)}% variance, max 10%)`
    );
  } else if (revVariance > 0.03) {
    warnings.push(`BU revenues ${(revVariance * 100).toFixed(1)}% off from baseRevenue — check calibration`);
  }

  // Cost ratios should not exceed 100%
  const totalCostPct = config.financials.aopCogsPct + config.financials.aopOpexPct;
  if (totalCostPct >= 1.0) {
    errors.push(`COGS (${config.financials.aopCogsPct}) + OpEx (${config.financials.aopOpexPct}) = ${totalCostPct} — exceeds 100%`);
  }

  // Gross margin should be consistent with COGS
  const impliedGM = 1.0 - config.financials.aopCogsPct;
  if (Math.abs(impliedGM - config.financials.aopGrossMarginPct) > 0.05) {
    errors.push(
      `Gross margin ${config.financials.aopGrossMarginPct} inconsistent with COGS% ${config.financials.aopCogsPct} ` +
      `(implied GM = ${impliedGM.toFixed(3)})`
    );
  }

  // CapEx opening gross should be reasonable relative to revenue
  if (config.capex.openingGross > 0) {
    const ppeToRev = config.capex.openingGross / config.financials.baseRevenue;
    if (ppeToRev > 5.0) {
      warnings.push(`CapEx opening gross is ${ppeToRev.toFixed(1)}x revenue — unusually high`);
    }
  }

  // Headcount cost should be reasonable
  const totalHcCost = config.headcount.baseHc * config.headcount.avgCostPerFte;
  const hcAsRevPct = totalHcCost / config.financials.baseRevenue;
  if (hcAsRevPct > 0.80) {
    warnings.push(`Headcount cost is ${(hcAsRevPct * 100).toFixed(0)}% of revenue — very labor-intensive`);
  }

  // Seasonality should average close to 1.0
  if (config.seasonality.revenue.length === 12) {
    const avg = config.seasonality.revenue.reduce((s, v) => s + v, 0) / 12;
    if (Math.abs(avg - 1.0) > 0.05) {
      errors.push(`Seasonality revenue average is ${avg.toFixed(3)}, should be ~1.0`);
    }
  }

  return {
    gate: "G4: Financial Reconciliation",
    passed: errors.length === 0,
    errors,
    warnings,
  };
}

// ─── GATE 5: COA integrity ───────────────────────────────────
// Group accounts must reference valid children.
// No duplicate IDs. Calc formulas must be present for group accounts.

function gate5CoaIntegrity(config: IndustryConfig): GateResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const [stmtName, accounts] of Object.entries({
    IS: config.coa.is,
    BS: config.coa.bs,
    CF: config.coa.cf,
  })) {
    const ids = new Set<string>();
    for (const acct of accounts) {
      if (ids.has(acct.id)) {
        errors.push(`${stmtName}: Duplicate account ID "${acct.id}"`);
      }
      ids.add(acct.id);

      if (acct.isGroup && (!acct.children || acct.children.length === 0)) {
        errors.push(`${stmtName}: Group account "${acct.id}" (${acct.label}) has no children`);
      }
      if (acct.isGroup && !acct.formula) {
        warnings.push(`${stmtName}: Group account "${acct.id}" has no formula description`);
      }
      if (!acct.label || acct.label.includes("{{")) {
        errors.push(`${stmtName}: Account "${acct.id}" has missing/tokenized label: "${acct.label}"`);
      }
    }

    // Verify all children references point to existing IDs
    for (const acct of accounts) {
      if (acct.children) {
        for (const childId of acct.children) {
          if (!ids.has(childId)) {
            errors.push(`${stmtName}: Account "${acct.id}" references child "${childId}" which doesn't exist`);
          }
        }
      }
    }
  }

  return {
    gate: "G5: COA Integrity",
    passed: errors.length === 0,
    errors,
    warnings,
  };
}

// ─── GATE 6: Narrative completeness ──────────────────────────
// All narrative sections must be populated and industry-relevant.

function gate6NarrativeCompleteness(config: IndustryConfig): GateResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const scriptSections = Object.entries(config.narrative.demoScript);
  for (const [section, text] of scriptSections) {
    if (!text || text.length < 20) {
      errors.push(`narrative.demoScript.${section} is empty or too short (${text?.length || 0} chars)`);
    }
    if (text?.includes("{{")) {
      errors.push(`narrative.demoScript.${section} contains unreplaced tokens`);
    }
  }

  if (config.narrative.cfoAdvisorSignals.length < 3) {
    errors.push(`narrative.cfoAdvisorSignals should have at least 3 signals (got ${config.narrative.cfoAdvisorSignals.length})`);
  }

  return {
    gate: "G6: Narrative Completeness",
    passed: errors.length === 0,
    errors,
    warnings,
  };
}

// ─── GATE 7: Multi-Currency Validation (v5.0) ─────────────────
// Validates CurrencyConfig when present. Config-time checks only;
// runtime rate coverage and round-trip tests run at deployment.

const ISO_4217_CODES = new Set([
  "AED","AFN","ALL","AMD","ANG","AOA","ARS","AUD","AWG","AZN","BAM","BBD","BDT","BGN","BHD","BIF",
  "BMD","BND","BOB","BRL","BSD","BTN","BWP","BYN","BZD","CAD","CDF","CHF","CLP","CNY","COP","CRC",
  "CUP","CVE","CZK","DJF","DKK","DOP","DZD","EGP","ERN","ETB","EUR","FJD","FKP","GBP","GEL","GHS",
  "GIP","GMD","GNF","GTQ","GYD","HKD","HNL","HRK","HTG","HUF","IDR","ILS","INR","IQD","IRR","ISK",
  "JMD","JOD","JPY","KES","KGS","KHR","KMF","KPW","KRW","KWD","KYD","KZT","LAK","LBP","LKR","LRD",
  "LSL","LYD","MAD","MDL","MGA","MKD","MMK","MNT","MOP","MRU","MUR","MVR","MWK","MXN","MYR","MZN",
  "NAD","NGN","NIO","NOK","NPR","NZD","OMR","PAB","PEN","PGK","PHP","PKR","PLN","PYG","QAR","RON",
  "RSD","RUB","RWF","SAR","SBD","SCR","SDG","SEK","SGD","SHP","SLE","SOS","SRD","SSP","STN","SVC",
  "SYP","SZL","THB","TJS","TMT","TND","TOP","TRY","TTD","TWD","TZS","UAH","UGX","USD","UYU","UZS",
  "VES","VND","VUV","WST","XAF","XCD","XOF","XPF","YER","ZAR","ZMW","ZWL",
]);

function gate7CurrencyValidation(config: IndustryConfig): GateResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!config.currencyConfig) {
    warnings.push("No currencyConfig defined — multi-currency features disabled (single-currency mode)");
    return { gate: "G7: Multi-Currency Validation", passed: true, errors, warnings };
  }

  const cc = config.currencyConfig;

  // G7.1: Valid ISO 4217 currencies
  if (!ISO_4217_CODES.has(cc.functionalCurrency)) {
    errors.push(`G7.1: functionalCurrency "${cc.functionalCurrency}" is not a valid ISO 4217 code`);
  }
  if (!ISO_4217_CODES.has(cc.pivotCurrency)) {
    errors.push(`G7.1: pivotCurrency "${cc.pivotCurrency}" is not a valid ISO 4217 code`);
  }
  for (const rc of cc.reportingCurrencies) {
    if (!ISO_4217_CODES.has(rc)) {
      errors.push(`G7.1: reportingCurrency "${rc}" is not a valid ISO 4217 code`);
    }
  }
  for (const [entity, cur] of Object.entries(cc.entityCurrencyMap)) {
    if (!ISO_4217_CODES.has(cur)) {
      errors.push(`G7.1: entityCurrencyMap["${entity}"] = "${cur}" is not a valid ISO 4217 code`);
    }
  }

  // G7.2: Rate coverage — deferred to runtime (requires FACT_FX_RATE data)
  warnings.push("G7.2: FX rate coverage check deferred to deployment (requires rate data)");

  // G7.3: CTA equity account exists in COA
  if (cc.enableCTA) {
    if (!cc.ctaEquityAccountId) {
      errors.push("G7.3: CTA is enabled but ctaEquityAccountId is empty");
    } else {
      const ctaAccount = config.coa.bs.find(a => a.id === cc.ctaEquityAccountId);
      if (!ctaAccount) {
        errors.push(`G7.3: CTA equity account "${cc.ctaEquityAccountId}" not found in COA BS`);
      } else if (!ctaAccount.label.toLowerCase().includes("equity") &&
                 !ctaAccount.label.toLowerCase().includes("cta") &&
                 !ctaAccount.label.toLowerCase().includes("translation")) {
        warnings.push(`G7.3: CTA account "${cc.ctaEquityAccountId}" (${ctaAccount.label}) — verify it's classified as equity`);
      }
    }
  }

  // G7.4: Revaluation P&L account exists in COA
  if (cc.enableRevaluation) {
    if (!cc.revalPnLAccountId) {
      errors.push("G7.4: Revaluation is enabled but revalPnLAccountId is empty");
    } else {
      const revalAccount = config.coa.is.find(a => a.id === cc.revalPnLAccountId);
      if (!revalAccount) {
        errors.push(`G7.4: Revaluation P&L account "${cc.revalPnLAccountId}" not found in COA IS`);
      }
    }
  }

  // G7.5: Translation rules consistency
  if (cc.translationRules.incomeStatement === "HISTORICAL") {
    errors.push("G7.5: translationRules.incomeStatement cannot be HISTORICAL (use AVERAGE or CLOSING)");
  }
  if (cc.translationRules.balanceSheetMonetary !== "CLOSING") {
    errors.push("G7.5: translationRules.balanceSheetMonetary must be CLOSING (per IAS 21)");
  }
  if (cc.translationRules.equity !== "HISTORICAL") {
    errors.push("G7.5: translationRules.equity must be HISTORICAL (per IAS 21)");
  }

  // G7.6: Triangulation coverage — deferred to runtime
  warnings.push("G7.6: Triangulation coverage check deferred to deployment (requires rate data)");

  // G7.7: Round-trip test — deferred to runtime
  warnings.push("G7.7: Round-trip test deferred to deployment (requires rate data)");

  // Cross-check: entityCurrencyMap should cover all entities in primary dimension
  const entities = new Set(config.dimensions.primary.values);
  for (const entity of entities) {
    if (!cc.entityCurrencyMap[entity]) {
      warnings.push(`entityCurrencyMap missing entry for entity "${entity}" — will use functionalCurrency as default`);
    }
  }

  // Default reporting currency must be in reporting currencies
  if (!cc.reportingCurrencies.includes(cc.defaultReportingCurrency)) {
    errors.push(`defaultReportingCurrency "${cc.defaultReportingCurrency}" is not in reportingCurrencies`);
  }

  return {
    gate: "G7: Multi-Currency Validation",
    passed: errors.length === 0,
    errors,
    warnings,
  };
}

// ─── GATE 8: Security Model Validation (v5.0) ─────────────────
// Validates SecurityConfig when present.

function gate8SecurityValidation(config: IndustryConfig): GateResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!config.securityConfig) {
    warnings.push("No securityConfig defined — security features disabled (open access mode)");
    return { gate: "G8: Security Model Validation", passed: true, errors, warnings };
  }

  const sc = config.securityConfig;
  const validRoles = ["ADMIN", "PLANNER", "APPROVER", "VIEWER", "AUDITOR"];

  // G8.1: At least one ADMIN user must exist — deferred to runtime
  warnings.push("G8.1: ADMIN user existence check deferred to deployment (requires DIM_USER data)");

  // G8.2: Every entity must have at least one WRITE user — deferred to runtime
  warnings.push("G8.2: Entity write access check deferred to deployment (requires access data)");

  // G8.3: SOX segregation rules have no violations
  if (sc.soxComplianceMode) {
    if (sc.segregationRules.length === 0) {
      errors.push("G8.3: SOX compliance mode enabled but no segregation rules defined");
    }
    for (const rule of sc.segregationRules) {
      if (!validRoles.includes(rule.role1) || !validRoles.includes(rule.role2)) {
        errors.push(`G8.3: Segregation rule references unknown role: ${rule.role1} / ${rule.role2}`);
      }
      if (rule.role1 === rule.role2) {
        errors.push(`G8.3: Segregation rule has same role on both sides: ${rule.role1}`);
      }
    }
  }

  // G8.4: RLS policy coverage — deferred to deployment
  if (sc.enableRLS) {
    warnings.push("G8.4: RLS policy application check deferred to deployment (requires deployed tables)");
  }

  // G8.5: Default role permission mapping consistency
  if (!validRoles.includes(sc.defaultRole)) {
    errors.push(`G8.5: defaultRole "${sc.defaultRole}" is not a valid system role`);
  }

  // G8.6: Delegation circular chain check — deferred to runtime
  warnings.push("G8.6: Delegation circular chain check deferred to deployment (requires delegation data)");

  // Cross-check: if SOX mode, auto-lock should be enabled
  if (sc.soxComplianceMode && !sc.autoLockOnApproval) {
    warnings.push("SOX compliance mode enabled but autoLockOnApproval is false — consider enabling for audit trail integrity");
  }

  return {
    gate: "G8: Security Model Validation",
    passed: errors.length === 0,
    errors,
    warnings,
  };
}

// ─── GATE 9: Scale / DCE v4 Validation (v5.0) ─────────────────
// Validates formula DAG integrity and calc engine config-time checks.
// Benchmark results and LAG/incremental parity are runtime checks.

function gate9ScaleValidation(config: IndustryConfig): GateResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // G9.1: Benchmark targets — deferred to deployment
  warnings.push("G9.1: Benchmark targets deferred to deployment (requires PROC_CALCULATE_PLAN_V4 execution)");

  // G9.2: Server-side LAG parity — deferred to deployment
  warnings.push("G9.2: Server/client LAG parity deferred to deployment");

  // G9.3: Incremental vs full recalc parity — deferred to deployment
  warnings.push("G9.3: Incremental recalc parity deferred to deployment");

  // G9.4: No circular dependencies in COA formulas
  // This can be validated at config time if COA has formula expressions
  const allAccounts = [
    ...(config.coa.is || []),
    ...(config.coa.bs || []),
    ...(config.coa.cf || []),
  ];
  const formulaAccounts = allAccounts.filter(a => a.source === "calc" && a.formula);
  if (formulaAccounts.length > 0) {
    // Build a simple dependency check from formula strings
    const refPattern = /\[([^\]]+)\]/g;
    const deps = new Map<string, string[]>();
    for (const a of formulaAccounts) {
      const refs: string[] = [];
      let match;
      while ((match = refPattern.exec(a.formula)) !== null) {
        refs.push(match[1]);
      }
      refPattern.lastIndex = 0;
      deps.set(a.id, refs);
    }

    // Simple cycle detection via DFS
    const visited = new Set<string>();
    const inStack = new Set<string>();
    let hasCycle = false;

    function dfs(node: string): void {
      if (inStack.has(node)) { hasCycle = true; return; }
      if (visited.has(node)) return;
      visited.add(node);
      inStack.add(node);
      for (const dep of deps.get(node) || []) {
        if (deps.has(dep)) dfs(dep);
      }
      inStack.delete(node);
    }

    for (const id of deps.keys()) dfs(id);

    if (hasCycle) {
      errors.push("G9.4: Circular dependency detected in COA formula definitions");
    }
  }

  // G9.5: Partitioned calc parity — deferred to deployment
  warnings.push("G9.5: Partitioned calc parity deferred to deployment");

  // G9.6: Variance decomposition zero residual — deferred to deployment
  warnings.push("G9.6: Variance decomposition residual check deferred to deployment");

  return {
    gate: "G9: Scale / DCE v4 Validation",
    passed: errors.length === 0,
    errors,
    warnings,
  };
}

// ─── GATE 10: Extensibility Validation (v5.0) ─────────────────
// Config-time checks for extensibility features.

function gate10ExtensibilityValidation(config: IndustryConfig): GateResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // G10.1: Dimension member creation correctness — deferred to deployment
  warnings.push("G10.1: Dimension member FACT_PLAN_ENTRY row creation deferred to deployment");

  // G10.2: Soft-delete preserves data — deferred to deployment
  warnings.push("G10.2: Dimension soft-delete data preservation deferred to deployment");

  // G10.3: Formula syntax validation — check all COA formula expressions
  const allAccounts = [
    ...(config.coa.is || []),
    ...(config.coa.bs || []),
    ...(config.coa.cf || []),
    ...(config.coa.statistical || []),
  ];
  const formulaAccounts = allAccounts.filter(a => a.source === "calc" && a.formula);
  const knownIds = new Set(allAccounts.map(a => a.id));

  for (const acct of formulaAccounts) {
    // Check for bracket-reference syntax: [ref] must reference a known account
    const refPattern = /\[([^\]]+)\]/g;
    let match;
    while ((match = refPattern.exec(acct.formula)) !== null) {
      // Don't error on formula descriptions like "Revenue - COGS"
      // Only validate if it looks like an actual formula expression with brackets
      if (!knownIds.has(match[1]) && !match[1].includes(" ")) {
        warnings.push(`G10.3: COA formula for "${acct.id}" references unknown ID "[${match[1]}]"`);
      }
    }
  }

  // G10.4: Custom module Precision Glass compliance — deferred to deployment
  warnings.push("G10.4: Custom module design token compliance deferred to deployment");

  // G10.5: Plugin sandboxing — deferred to deployment
  warnings.push("G10.5: Plugin sandboxing enforcement deferred to deployment");

  // G10.6: Config rollback validity — deferred to deployment
  warnings.push("G10.6: Config rollback integrity deferred to deployment");

  return {
    gate: "G10: Extensibility Validation",
    passed: errors.length === 0,
    errors,
    warnings,
  };
}

// ─── GATE 11: Integration Framework Validation (v5.0) ──────────
// Config-time checks for integration features.

function gate11IntegrationValidation(_config: IndustryConfig): GateResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // G11.1: OpenAPI spec validation — deferred (requires YAML parser)
  warnings.push("G11.1: OpenAPI spec validation deferred (requires yaml parser at runtime)");

  // G11.2: Endpoint documentation coverage — deferred
  warnings.push("G11.2: Endpoint doc coverage deferred to deployment");

  // G11.3: Webhook HMAC verification — deferred to deployment
  warnings.push("G11.3: Webhook HMAC verification deferred to deployment");

  // G11.4: Mapping template validity — each mapping produces valid STG_GL_IMPORT from sample data
  warnings.push("G11.4: Mapping template validity deferred to deployment (requires source data in Snowflake)");

  // G11.5: Reverse ETL round-trip — deferred to deployment
  warnings.push("G11.5: Reverse ETL round-trip deferred to deployment");

  // G11.6: Stream+Task pipeline performance — deferred to deployment
  warnings.push("G11.6: Stream+Task pipeline: 100K rows < 60s deferred to deployment");

  // G11.7: Diagnostic queries run without error (empty + populated)
  warnings.push("G11.7: Mapping diagnostic procedures deferred to deployment");

  // G11.8: Multi-currency mapping correct (transaction vs functional)
  warnings.push("G11.8: Multi-currency mapping validation deferred to deployment");

  return {
    gate: "G11: Integration Framework Validation (Mapping Layer)",
    passed: errors.length === 0,
    errors,
    warnings,
  };
}

// ─── GATE 12: Workflow & Governance Validation (v5.0) ───────────
function gate12WorkflowValidation(_config: IndustryConfig): GateResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // G12.1-G12.7: All workflow checks are runtime (require DB data)
  warnings.push("G12.1: Multi-step chain progression deferred to deployment");
  warnings.push("G12.2: Rejection routing deferred to deployment");
  warnings.push("G12.3: Delegation routing deferred to deployment");
  warnings.push("G12.4: Dual-approval threshold enforcement deferred to deployment");
  warnings.push("G12.5: Version diff accuracy deferred to deployment");
  warnings.push("G12.6: Planning calendar auto-lock deferred to deployment");
  warnings.push("G12.7: Notification trigger latency deferred to deployment");

  return { gate: "G12: Workflow & Governance Validation", passed: errors.length === 0, errors, warnings };
}

// ─── GATE 13: AI Provenance & Audit Validation (v5.0) ───────────
function gate13AiProvenanceValidation(_config: IndustryConfig): GateResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // G13.1-G13.5: All AI provenance checks are runtime
  warnings.push("G13.1: AI audit row completeness deferred to deployment");
  warnings.push("G13.2: Confidence score range/correlation deferred to deployment");
  warnings.push("G13.3: Feature importance sum-to-1.0 validated in confidence-scorer.ts at runtime");
  warnings.push("G13.4: Expired suggestion auto-flag deferred to deployment (TSK_EXPIRE_AI_SUGGESTIONS)");
  warnings.push("G13.5: Batch review individual logging deferred to deployment");

  return { gate: "G13: AI Provenance & Audit Validation", passed: errors.length === 0, errors, warnings };
}

// ─── GATE 14: Industry Validation (v5.0 W8) ─────────────────────
// Validates industry-specific structural integrity:
//   - Tier A configs must have CurrencyConfig + SecurityConfig
//   - KPI definitions must have RAG thresholds for primary KPIs
//   - Entity metadata must cover all primary dimension members
//   - BU-Entity shares must sum to 1.0 per BU
//   - Scenario presets must cover conservative/base/aggressive

function gate14IndustryValidation(config: IndustryConfig): GateResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // G14.1: Tier A must have v5 configs
  if (config.industry.tier === "A") {
    if (!config.currencyConfig) {
      errors.push("G14.1: Tier A industry missing CurrencyConfig");
    }
    if (!config.securityConfig) {
      errors.push("G14.1: Tier A industry missing SecurityConfig");
    }
  }

  // G14.2: Primary KPIs should have RAG thresholds
  for (const kpi of config.kpis.primary) {
    if (!kpi.ragThresholds) {
      warnings.push(`G14.2: Primary KPI '${kpi.field}' missing RAG thresholds`);
    }
  }

  // G14.3: Entity metadata coverage
  if (config.entityMetadata) {
    const entities = config.dimensions.primary.values;
    const metaKeys = Object.keys(config.entityMetadata);
    for (const entity of entities) {
      const found = metaKeys.some(k => entity.includes(k) || k.includes(entity));
      if (!found) {
        warnings.push(`G14.3: Entity '${entity}' has no entityMetadata entry`);
      }
    }
  }

  // G14.4: BU-Entity shares sum to ~1.0 per BU
  if (config.financials.buEntityShares) {
    for (const [bu, shares] of Object.entries(config.financials.buEntityShares)) {
      const total = Object.values(shares).reduce((s, v) => s + v, 0);
      if (Math.abs(total - 1.0) > 0.02) {
        errors.push(`G14.4: BU '${bu}' entity shares sum to ${total.toFixed(3)} (should be ~1.0)`);
      }
    }
  }

  // G14.5: Scenario presets coverage
  const presetLabels = config.scenarios.presets.map(p => p.name.toLowerCase());
  const hasConservative = presetLabels.some(l => l.includes("conservative") || l.includes("downturn") || l.includes("bear"));
  const hasBase = presetLabels.some(l => l.includes("base"));
  const hasAggressive = presetLabels.some(l => l.includes("aggressive") || l.includes("bull") || l.includes("exit") || l.includes("hard") || l.includes("launch"));
  if (!hasConservative || !hasBase || !hasAggressive) {
    warnings.push("G14.5: Scenario presets should include conservative, base, and aggressive variants");
  }

  // G14.6: At least 3 scenario sliders
  if (config.scenarios.sliders.length < 3) {
    errors.push(`G14.6: Only ${config.scenarios.sliders.length} scenario sliders (minimum 3)`);
  }

  // G14.7: Versions must include AOP and ACTUALS
  const versionTypes = config.versions.map(v => v.type);
  // ForecastVersionDef has no "AOP" type — AOP is a TARGET version (or labelled AOP)
  const hasAop = config.versions.some(v => v.type === "TARGET" || /\bAOP\b/i.test(v.label));
  if (!hasAop) errors.push("G14.7: Missing AOP version");
  if (!versionTypes.includes("ACTUALS")) errors.push("G14.7: Missing ACTUALS version");

  return {
    gate: "G14: Industry Validation (W8)",
    passed: errors.length === 0,
    errors,
    warnings,
  };
}

// ═══════════════════════════════════════════════════════════════
// RUN ALL GATES
// ═══════════════════════════════════════════════════════════════

export function runAllGates(config: IndustryConfig): AllGatesResult {
  const gates = [
    gate1SchemaValidation(config),
    gate2ResidueDetection(config),
    gate3DimensionalConsistency(config),
    gate4FinancialReconciliation(config),
    gate5CoaIntegrity(config),
    gate6NarrativeCompleteness(config),
    gate7CurrencyValidation(config),
    gate8SecurityValidation(config),
    gate9ScaleValidation(config),
    gate10ExtensibilityValidation(config),
    gate11IntegrationValidation(config),
    gate12WorkflowValidation(config),
    gate13AiProvenanceValidation(config),
    gate14IndustryValidation(config),
  ];

  const totalErrors = gates.reduce((s, g) => s + g.errors.length, 0);
  const totalWarnings = gates.reduce((s, g) => s + g.warnings.length, 0);

  // Print summary
  console.log("\n═══════════════════════════════════════════════════");
  console.log("  INDUSTRY CONFIG VERIFICATION GATES");
  console.log("═══════════════════════════════════════════════════\n");

  for (const gate of gates) {
    const icon = gate.passed ? "PASS" : "FAIL";
    console.log(`  [${icon}] ${gate.gate}`);
    for (const err of gate.errors) console.log(`         ERROR: ${err}`);
    for (const warn of gate.warnings) console.log(`         WARN:  ${warn}`);
  }

  console.log(`\n  Total: ${totalErrors} errors, ${totalWarnings} warnings`);
  console.log(`  Result: ${totalErrors === 0 ? "ALL GATES PASSED" : "DEPLOYMENT BLOCKED"}\n`);

  return {
    passed: totalErrors === 0,
    gates,
    totalErrors,
    totalWarnings,
  };
}
