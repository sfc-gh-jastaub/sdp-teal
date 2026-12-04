# SDP v5.0 — Deployment Runbook

> Step-by-step guide for deploying a Snowflake Decision Platform v5 instance.
> Target audience: Snowflake SEs, SIs, and partner consultants.

---

## Prerequisites

| Requirement | Detail |
|---|---|
| **Snowflake Account** | Enterprise Edition or higher (for Row Access Policies) |
| **Snow CLI** | v3.20+ (`snow --version`) |
| **Node.js** | v20.x LTS |
| **Role** | ACCOUNTADMIN (for initial setup) or custom deploy role with CREATE DATABASE, CREATE WAREHOUSE, CREATE APPLICATION |
| **Warehouse** | XS or S for deployment; M+ recommended for production |

---

## Phase 1: Environment Setup

### 1.1 — Create the SDP Database & Schema

```sql
-- Run as ACCOUNTADMIN or SYSADMIN
CREATE DATABASE IF NOT EXISTS FDF_MERIDIAN;
CREATE SCHEMA IF NOT EXISTS FDF_MERIDIAN.FACTS;
CREATE SCHEMA IF NOT EXISTS FDF_MERIDIAN.STAGING;

-- Dedicated warehouse for SDP
CREATE WAREHOUSE IF NOT EXISTS SDP_WH
  WAREHOUSE_SIZE = 'SMALL'
  AUTO_SUSPEND = 120
  AUTO_RESUME = TRUE;
```

### 1.2 — Create the SDP Deploy Role

```sql
CREATE ROLE IF NOT EXISTS SDP_DEPLOY_ROLE;
GRANT USAGE ON DATABASE FDF_MERIDIAN TO ROLE SDP_DEPLOY_ROLE;
GRANT ALL ON SCHEMA FDF_MERIDIAN.FACTS TO ROLE SDP_DEPLOY_ROLE;
GRANT ALL ON SCHEMA FDF_MERIDIAN.STAGING TO ROLE SDP_DEPLOY_ROLE;
GRANT USAGE ON WAREHOUSE SDP_WH TO ROLE SDP_DEPLOY_ROLE;
GRANT CREATE TABLE ON SCHEMA FDF_MERIDIAN.FACTS TO ROLE SDP_DEPLOY_ROLE;
GRANT CREATE PROCEDURE ON SCHEMA FDF_MERIDIAN.FACTS TO ROLE SDP_DEPLOY_ROLE;
GRANT CREATE VIEW ON SCHEMA FDF_MERIDIAN.FACTS TO ROLE SDP_DEPLOY_ROLE;
GRANT ROLE SDP_DEPLOY_ROLE TO USER <your_user>;
```

---

## Phase 2: Database Objects

Run SQL scripts in order. Each script is idempotent (CREATE OR REPLACE).

### 2.1 — Core Tables (from v4)

The core tables are created by the app's existing migration scripts. Verify they exist:

```sql
USE SCHEMA FDF_MERIDIAN.FACTS;
SHOW TABLES LIKE 'DIM_%';
SHOW TABLES LIKE 'FACT_%';
```

### 2.2 — v5 Extension Tables

Run in this order (dependencies flow downward):

| # | Script | Creates | Workstream |
|---|---|---|---|
| 1 | `db/20_fx_tables.sql` | DIM_FX_RATE_TYPE, FACT_FX_RATE, FACT_CTA_ENTRY, FACT_REVALUATION_ENTRY | W1 Currency |
| 2 | `db/21_fx_engine.sql` | PROC_GET_FX_RATE, PROC_TRANSLATE_CURRENCY | W1 Currency |
| 3 | `db/22_security_tables.sql` | 13 security tables + seed data (5 roles × 17 permissions) | W2 Security |
| 4 | `db/23_rls_policies.sql` | Row access policy, V_LOCKED_CELLS view | W2 Security |
| 5 | `db/24_dce_v4.sql` | PROC_CALCULATE_PLAN_V4, PROC_MARK_DIRTY, PROC_VARIANCE_DECOMPOSE + tables | W3 Scale |
| 6 | `db/25_webhook_tables.sql` | DIM_WEBHOOK, FACT_WEBHOOK_DELIVERY, PROC_DISPATCH_WEBHOOK | W5 Integration |
| 7 | `db/26_notifications.sql` | FACT_NOTIFICATION, DIM_PLANNING_CALENDAR | W6 Workflow |
| 8 | `db/27_workflow_v2.sql` | Approval chain tables + PROC_RESOLVE_APPROVER, PROC_ADVANCE_WORKFLOW | W6 Workflow |
| 9 | `db/28_ai_audit.sql` | FACT_AI_AUDIT | W7 AI |
| 10 | `db/29_extensibility.sql` | DIM_DIMENSION_MEMBER, DIM_CUSTOM_MODULE, FACT_CONFIG_VERSION, DIM_PLUGIN | W4 Extensibility |
| 11 | `db/30_integration.sql` | DIM_API_KEY, FACT_SYNC_HISTORY, PROC_EXPORT_APPROVED_PLAN | W5 Integration |

### 2.3 — ERP/HCM Mapping Templates (optional)

Deploy the mapping views for the customer's ERP/HCM system. These map raw ERP data (already in Snowflake via OpenFlow/Fivetran) to SDP staging format:

| Source | Mapping Script | Creates |
|---|---|---|
| SAP | `db/mappings/mapping_sap_gl.sql` | Mapping view + COA mapping table + diagnostic proc |
| Oracle | `db/mappings/mapping_oracle_gl.sql` | Mapping view + COA mapping table + diagnostic proc |
| NetSuite | `db/mappings/mapping_netsuite_gl.sql` | Mapping view + COA mapping table + diagnostic proc |
| Dynamics 365 | `db/mappings/mapping_dynamics_gl.sql` | Mapping view + COA mapping table + diagnostic proc |
| Sage Intacct | `db/mappings/mapping_sage_gl.sql` | Mapping view + COA mapping table + diagnostic proc |
| Workday HCM | `db/mappings/mapping_workday_hcm.sql` | HCM staging table + org mapping + diagnostic proc |
| SuccessFactors | `db/mappings/mapping_successfactors_hcm.sql` | HCM staging table + org mapping + diagnostic proc |

**Note:** These are VIEW-based mapping templates, not connectors. Data ingestion into Snowflake is handled by OpenFlow, Snowpipe, or the customer's existing integration tooling.

---

## Phase 3: Industry Configuration

### 3.1 — Select Industry Config

Edit `src/lib/industry-config-data.ts` to point to the target industry:

```typescript
// Available configs:
// ./industry-config-airlines   (Tier A — Airlines / Aviation)
// ./industry-config-banking    (Tier A — Retail & Commercial Banking)
// ./industry-config-finserv    (Tier A — Asset & Wealth Management)
// ./industry-config-insurance  (Tier A — Multi-line Insurance)
// ./industry-config-pharma     (Tier A — Healthcare / Pharma)
// ./industry-config-pe         (Tier A — Private Equity)
// ./industry-config-saas       (Tier A — SaaS / Software)

export { CONFIG } from "./industry-config-banking";  // ← change this line
```

### 3.2 — Customize the Config

For a customer deployment, fork the reference config and modify:

1. **Company metadata** — `company.full`, `company.short`, `company.hq`, `company.cfo`
2. **Dimensions** — Match the customer's org structure (entities, BUs, products)
3. **COA** — Align GL codes with the customer's chart of accounts
4. **Financials** — Calibrate revenue, cost splits, and seasonality to actual data
5. **Currency** — Set `currencyConfig.functionalCurrency` and `entityCurrencyMap`
6. **Security** — Enable/disable RLS, SOX mode, segregation rules per customer policy

### 3.3 — Run Verification Gates

```bash
# From the project root
npx tsx src/test-w1-validation.ts
```

All G1-G14 gates must pass. Fix any errors before proceeding.

---

## Phase 4: Application Deployment

### 4.1 — Local Development

```bash
npm install
npm run dev
# App runs at http://localhost:3000
```

### 4.2 — Deploy to Snowflake App Runtime

```bash
# Ensure snow CLI is configured
snow connection test

# Deploy the app
snow app deploy
snow app run
```

### 4.3 — Post-Deployment Verification

```sql
-- Verify tables exist
SELECT TABLE_NAME FROM FDF_MERIDIAN.INFORMATION_SCHEMA.TABLES
WHERE TABLE_SCHEMA = 'FACTS' ORDER BY TABLE_NAME;

-- Verify procedures
SHOW PROCEDURES IN SCHEMA FDF_MERIDIAN.FACTS;

-- Verify RLS policies (if security enabled)
SHOW ROW ACCESS POLICIES IN SCHEMA FDF_MERIDIAN.FACTS;
```

---

## Phase 5: v5 Feature Activation

### 5.1 — Multi-Currency (W1)

| Step | Action |
|---|---|
| 1 | Populate `FACT_FX_RATE` with exchange rates (manual or API import) |
| 2 | Set `currencyConfig` in IndustryConfig (functional, reporting, entity map) |
| 3 | Verify FX triangulation: `CALL PROC_GET_FX_RATE('EUR', 'GBP', '2026-01-01', 'CLOSING')` |
| 4 | Run translation: `CALL PROC_TRANSLATE_CURRENCY('2026-01', 'USD', 'CLOSING')` |

### 5.2 — Security (W2)

| Step | Action |
|---|---|
| 1 | Insert users into `DIM_USER` with their Snowflake login names |
| 2 | Assign roles via `FACT_ROLE_PERMISSION` (5 built-in: VIEWER, PLANNER, APPROVER, ADMIN, AUDITOR) |
| 3 | Configure entity access per user in `FACT_USER_ENTITY_ACCESS` |
| 4 | Apply RLS: `ALTER TABLE FACT_PLAN_ENTRY ADD ROW ACCESS POLICY plan_entry_entity_rls ON (entity_id)` |

### 5.3 — Workflow (W6)

| Step | Action |
|---|---|
| 1 | Create approval chains in `DIM_APPROVAL_CHAIN` / `DIM_APPROVAL_STEP` |
| 2 | Set period locks for closed periods in `FACT_PERIOD_LOCK` |
| 3 | Configure planning calendar milestones in `DIM_PLANNING_CALENDAR` |

### 5.4 — Integration (W5)

| Step | Action |
|---|---|
| 1 | Register webhooks in `DIM_WEBHOOK` for downstream notifications |
| 2 | Load actuals via the appropriate ERP connector staging table |
| 3 | Generate API keys in `DIM_API_KEY` for external integrations |

---

## Troubleshooting

| Issue | Resolution |
|---|---|
| `Table does not exist` | Run DB scripts in order (Phase 2). Check schema is `FDF_MERIDIAN.FACTS`. |
| FX triangulation fails | Ensure pivot currency rate exists. Check both direct and inverse paths. |
| RLS blocks all data | Verify user exists in `DIM_USER` and has entity access in `FACT_USER_ENTITY_ACCESS`. |
| Verification gate fails | Read the specific gate error message. Most common: missing COA lines, dimension value mismatches, or share/split arrays not summing to 1.0. |
| `snow app deploy` fails | Check `snowflake.yml` exists. Ensure the `snow` CLI version is 3.20+. |

---

## Appendix: File Manifest

### Database Scripts (11 + 7 connectors = 18 files)

```
db/
├── 20_fx_tables.sql
├── 21_fx_engine.sql
├── 22_security_tables.sql
├── 23_rls_policies.sql
├── 24_dce_v4.sql
├── 25_webhook_tables.sql
├── 26_notifications.sql
├── 27_workflow_v2.sql
├── 28_ai_audit.sql
├── 29_extensibility.sql
├── 30_integration.sql
└── mappings/
    ├── mapping_sap_gl.sql
    ├── mapping_oracle_gl.sql
    ├── mapping_netsuite_gl.sql
    ├── mapping_dynamics_gl.sql
    ├── mapping_sage_gl.sql
    ├── mapping_workday_hcm.sql
    └── mapping_successfactors_hcm.sql
```

### v5 Source Files (~70 files)

```
src/lib/
├── industry-config.ts          # IndustryConfig interface (SSOT)
├── industry-config-data.ts     # Active config re-export
├── industry-config-*.ts        # 7 Tier A reference configs
├── currency/                   # W1: FX engine, formatter
├── auth/                       # W2: Authorization, session
├── calc/                       # W3: DCE v4, variance decomposition
├── plugins/                    # W4: Plugin registry
├── webhooks/                   # W5: Webhook dispatcher
├── notifications/              # W6: Notification service
├── ai/                         # W7: Confidence scorer, explainability
├── verification-gates.ts       # G1-G14 validation gates
├── data-cube.ts                # Shared data cube (all pages)
└── statement-cube.ts           # IS/BS/CF integrity

src/app/admin/
├── fx-rates/                   # W1: FX rate management
├── users/                      # W2: User management
├── entity-security/            # W2: Entity-level access
├── dimension-security/         # W2: Dimension-level access
├── period-locks/               # W2: Period lock management
├── formulas/                   # W3: Formula explorer
├── formula-editor/             # W4: Formula editor
├── module-builder/             # W4: Module builder
├── plugins/                    # W4: Plugin management
├── config-versions/            # W4: Config version history
├── integrations/               # W5: Integration management
└── planning-calendar/          # W6: Planning calendar

src/app/reports/
└── version-compare/            # W6: Version diff

src/app/ai/
├── review/                     # W7: AI batch review
└── analytics/                  # W7: AI impact analytics
```

### Industry Templates (27 industries)

```
skill/industries/
├── INDUSTRY_AIRLINES.md        # Tier A
├── INDUSTRY_BANKING.md         # Tier A
├── INDUSTRY_FINSERV.md         # Tier A
├── INDUSTRY_INSURANCE.md       # Tier A
├── INDUSTRY_PHARMA.md          # Tier A
├── INDUSTRY_PE.md              # Tier A
├── INDUSTRY_SAAS.md            # Tier A
├── INDUSTRY_AUTOMOTIVE.md      # Tier B
├── INDUSTRY_CPG.md             # Tier B
├── INDUSTRY_ENERGY.md          # Tier B
├── INDUSTRY_GOVERNMENT.md      # Tier B
├── INDUSTRY_HOSPITALITY.md     # Tier B
├── INDUSTRY_IGAMING.md         # Tier B
├── INDUSTRY_IT_SERVICES.md     # Tier B
├── INDUSTRY_MANUFACTURING.md   # Tier B
├── INDUSTRY_MEDIA.md           # Tier B
├── INDUSTRY_REAL_ESTATE.md     # Tier B
├── INDUSTRY_RETAIL.md          # Tier B
├── INDUSTRY_TELECOM.md         # Tier B
├── INDUSTRY_AGRICULTURE.md     # Tier C
├── INDUSTRY_CONSTRUCTION.md    # Tier C
├── INDUSTRY_EDUCATION.md       # Tier C
├── INDUSTRY_GENERIC.md         # Tier C
├── INDUSTRY_LOGISTICS.md       # Tier C
├── INDUSTRY_MINING.md          # Tier C
├── INDUSTRY_SPECIALTY_CHEMICALS.md  # Tier C
└── INDUSTRY_UTILITIES.md       # Tier C
```
