#!/usr/bin/env node
// ═══════════════════════════════════════════════════════════════
// SDP v5.0 — New Deployment Scaffolder
// Usage: npx tsx scripts/scaffold-deployment.ts --industry banking --company "Deutsche Bank AG"
// ═══════════════════════════════════════════════════════════════

import * as fs from "fs";
import * as path from "path";

// ─── CLI argument parsing ────────────────────────────────────

const args = process.argv.slice(2);
const flags: Record<string, string> = {};
for (let i = 0; i < args.length; i += 2) {
  if (args[i].startsWith("--")) {
    flags[args[i].slice(2)] = args[i + 1] || "";
  }
}

const AVAILABLE_INDUSTRIES = [
  "airlines", "banking", "finserv", "insurance", "pharma", "pe", "saas",
];

const TIER_B_INDUSTRIES = [
  "automotive", "cpg", "energy", "government", "hospitality", "igaming",
  "it-services", "manufacturing", "media", "real-estate", "retail", "telecom",
];

const TIER_C_INDUSTRIES = [
  "agriculture", "construction", "education", "generic", "logistics",
  "mining", "specialty-chemicals", "utilities",
];

function printUsage() {
  console.log(`
SDP v5.0 — Deployment Scaffolder

Usage:
  npx tsx scripts/scaffold-deployment.ts --industry <id> --company "<name>" [options]

Required:
  --industry    Industry ID (${AVAILABLE_INDUSTRIES.join(", ")})
  --company     Company name (e.g., "Deutsche Bank AG")

Options:
  --short       Short company name (e.g., "DB")
  --currency    Functional currency ISO code (default: USD)
  --output      Output directory (default: ./deployments/<company-slug>)
  --skip-db     Skip generating DB provisioning script
  --no-currency Disable multi-currency (no CurrencyConfig)
  --no-security Disable security (no SecurityConfig)

Tier B/C Industries:
  For Tier B (${TIER_B_INDUSTRIES.join(", ")}) or
  Tier C (${TIER_C_INDUSTRIES.join(", ")}),
  the scaffolder creates a config stub from the Generic template.
  You must manually fill in the industry-specific fields.

Examples:
  npx tsx scripts/scaffold-deployment.ts --industry banking --company "Commerzbank AG" --currency EUR
  npx tsx scripts/scaffold-deployment.ts --industry saas --company "Datadog Inc" --short "DDOG" --currency USD
  `);
}

// ─── Validation ──────────────────────────────────────────────

if (!flags.industry || !flags.company) {
  printUsage();
  process.exit(1);
}

const industry = flags.industry.toLowerCase();
const allIndustries = [...AVAILABLE_INDUSTRIES, ...TIER_B_INDUSTRIES, ...TIER_C_INDUSTRIES];
if (!allIndustries.includes(industry)) {
  console.error(`Unknown industry: ${industry}`);
  console.error(`Available: ${allIndustries.join(", ")}`);
  process.exit(1);
}

const company = flags.company;
const shortName = flags.short || company.split(" ")[0];
const currency = flags.currency || "USD";
const slug = company.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-+$/, "");
const outputDir = flags.output || path.join("deployments", slug);

// ─── Scaffold ────────────────────────────────────────────────

console.log(`\n${"═".repeat(60)}`);
console.log(`  SDP v5.0 Deployment Scaffolder`);
console.log(`${"═".repeat(60)}`);
console.log(`  Industry:  ${industry}`);
console.log(`  Company:   ${company} (${shortName})`);
console.log(`  Currency:  ${currency}`);
console.log(`  Output:    ${outputDir}`);
console.log(`${"═".repeat(60)}\n`);

// Create output directory
fs.mkdirSync(outputDir, { recursive: true });
fs.mkdirSync(path.join(outputDir, "db"), { recursive: true });
fs.mkdirSync(path.join(outputDir, "config"), { recursive: true });

// ─── 1. Generate deployment README ──────────────────────────

const readme = `# SDP v5.0 Deployment — ${company}

| Field | Value |
|---|---|
| Company | ${company} |
| Short Name | ${shortName} |
| Industry | ${industry} |
| Functional Currency | ${currency} |
| Created | ${new Date().toISOString().split("T")[0]} |

## Setup

1. Copy \`config/industry-config-${slug}.ts\` to \`src/lib/\` in the SDP v5 project
2. Update \`src/lib/industry-config-data.ts\` to export from the new config
3. Run \`db/provision.sql\` in the target Snowflake account
4. Run verification gates: \`npx tsx src/test-w1-validation.ts\`
5. Deploy: \`snow app deploy\`

## Customization Needed

- [ ] Customize dimension values (entities, BUs, products) to match customer org
- [ ] Align GL codes with customer's chart of accounts
- [ ] Calibrate financials (revenue, margins, seasonality) to actual data
- [ ] Configure FX rates if multi-currency
- [ ] Set up user roles and entity access if security enabled
`;

fs.writeFileSync(path.join(outputDir, "README.md"), readme);
console.log("  [+] README.md");

// ─── 2. Generate config stub ────────────────────────────────

const isTierA = AVAILABLE_INDUSTRIES.includes(industry);
const sourceConfig = isTierA ? industry : "saas"; // Tier B/C start from generic-ish base

const configContent = `// ═══════════════════════════════════════════════════════════════
// ${company.toUpperCase()} — SDP v5 Deployment Config
// Industry: ${industry}
// Generated: ${new Date().toISOString().split("T")[0]}
//
// ${isTierA ? `Forked from: industry-config-${sourceConfig}.ts (Tier A reference)` : `Stub generated — customize from INDUSTRY_${industry.toUpperCase().replace(/-/g, "_")}.md skill file`}
// ═══════════════════════════════════════════════════════════════

import type { IndustryConfig } from "./industry-config";

// TODO: Fork the reference config and customize for ${company}
// Source: src/lib/industry-config-${sourceConfig}.ts
//
// Key customizations needed:
//   1. company.full = "${company}"
//   2. company.short = "${shortName}"
//   3. currency.code = "${currency}"
//   4. dimensions — match customer org structure
//   5. coa — align to customer GL codes
//   6. financials — calibrate to customer actuals
${!isTierA ? `//\n// NOTE: This is a Tier ${TIER_B_INDUSTRIES.includes(industry) ? "B" : "C"} industry.\n// Refer to skill/industries/INDUSTRY_${industry.toUpperCase().replace(/-/g, "_")}.md for\n// industry-specific revenue model, KPIs, cost structure, and seasonality.` : ""}

// Placeholder: import and re-export the closest reference config
// Replace this with a full IndustryConfig when customization is complete.
export { CONFIG } from "./industry-config-${sourceConfig}";
`;

const configFilename = `industry-config-${slug}.ts`;
fs.writeFileSync(path.join(outputDir, "config", configFilename), configContent);
console.log(`  [+] config/${configFilename}`);

// ─── 3. Generate DB provisioning script ─────────────────────

if (!flags["skip-db"]) {
  const dbScript = `-- ═══════════════════════════════════════════════════════════
-- SDP v5.0 DB Provisioning — ${company}
-- Generated: ${new Date().toISOString().split("T")[0]}
-- ═══════════════════════════════════════════════════════════

-- Phase 1: Database & Schema
CREATE DATABASE IF NOT EXISTS FDF_MERIDIAN;
CREATE SCHEMA IF NOT EXISTS FDF_MERIDIAN.FACTS;
CREATE SCHEMA IF NOT EXISTS FDF_MERIDIAN.STAGING;

-- Phase 2: Warehouse
CREATE WAREHOUSE IF NOT EXISTS SDP_WH
  WAREHOUSE_SIZE = 'SMALL'
  AUTO_SUSPEND = 120
  AUTO_RESUME = TRUE;

-- Phase 3: Deploy Role
CREATE ROLE IF NOT EXISTS SDP_DEPLOY_ROLE;
GRANT USAGE ON DATABASE FDF_MERIDIAN TO ROLE SDP_DEPLOY_ROLE;
GRANT ALL ON SCHEMA FDF_MERIDIAN.FACTS TO ROLE SDP_DEPLOY_ROLE;
GRANT ALL ON SCHEMA FDF_MERIDIAN.STAGING TO ROLE SDP_DEPLOY_ROLE;
GRANT USAGE ON WAREHOUSE SDP_WH TO ROLE SDP_DEPLOY_ROLE;

-- Phase 4: v5 Extension Tables
-- Run these scripts from the sdp-configurator-v5/db/ directory:
--   20_fx_tables.sql
--   21_fx_engine.sql
--   22_security_tables.sql
--   23_rls_policies.sql
--   24_dce_v4.sql
--   25_webhook_tables.sql
--   26_notifications.sql
--   27_workflow_v2.sql
--   28_ai_audit.sql
--   29_extensibility.sql
--   30_integration.sql

-- Phase 5: Verify
SELECT 'Tables created: ' || COUNT(*) AS status
FROM FDF_MERIDIAN.INFORMATION_SCHEMA.TABLES
WHERE TABLE_SCHEMA = 'FACTS';
`;

  fs.writeFileSync(path.join(outputDir, "db", "provision.sql"), dbScript);
  console.log("  [+] db/provision.sql");
}

// ─── 4. Generate .env template ──────────────────────────────

const envTemplate = `# SDP v5.0 Environment — ${company}
# Copy to .env.local in the project root

SNOWFLAKE_ACCOUNT=<your-account>
SNOWFLAKE_USER=<your-user>
SNOWFLAKE_ROLE=SDP_DEPLOY_ROLE
SNOWFLAKE_WAREHOUSE=SDP_WH
SNOWFLAKE_DATABASE=FDF_MERIDIAN
SNOWFLAKE_SCHEMA=FACTS

# Industry config (must match the re-export in industry-config-data.ts)
SDP_INDUSTRY=${industry}
SDP_COMPANY=${shortName}
SDP_CURRENCY=${currency}
`;

fs.writeFileSync(path.join(outputDir, "config", ".env.template"), envTemplate);
console.log("  [+] config/.env.template");

// ─── Done ────────────────────────────────────────────────────

console.log(`\n${"─".repeat(60)}`);
console.log(`  Deployment scaffolded at: ${outputDir}`);
console.log(`${"─".repeat(60)}`);
console.log(`
Next steps:
  1. cd ${outputDir}
  2. Customize config/${configFilename}
  3. Run db/provision.sql in the target Snowflake account
  4. Copy config to src/lib/ and update industry-config-data.ts
  5. Run verification gates
  6. Deploy with 'snow app deploy'
`);
