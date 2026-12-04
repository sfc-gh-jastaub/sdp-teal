# SDP v5.0 "Enterprise-Grade" — Full Architecture Reference

> Snowflake Decision Platform Configurator v5
> 9 workstreams | ~85 v5 files | 14 verification gates | 27 industries
> Target: Close every competitive gap vs Anaplan, OneStream, SAP SAC

---

## 1. Architecture Overview

### Three-Tier Architecture (Sacred — Never Violated)

```
┌─────────────────────────────────────────────────────────────┐
│  TIER 3: DEPLOYMENT                                          │
│  Customer-specific calibration (financials, entities, users)  │
│  Files: industry-config-<customer>.ts                         │
├─────────────────────────────────────────────────────────────┤
│  TIER 2: INDUSTRY TEMPLATE                                    │
│  27 industry templates (skill/industries/INDUSTRY_*.md)       │
│  7 Tier A reference configs (industry-config-*.ts)            │
├─────────────────────────────────────────────────────────────┤
│  TIER 1: CORE ENGINE                                          │
│  IndustryConfig interface, data-cube, statement-cube,         │
│  DCE v4, verification gates, Precision Glass design system    │
└─────────────────────────────────────────────────────────────┘
```

### 10 Architectural Commandments

1. **IndustryConfig is SSOT** — single TypeScript interface drives all industry-varying data
2. **Three-tier sacred** — CORE → INDUSTRY TEMPLATE → DEPLOYMENT
3. **Data-cube mandatory** — all planning pages consume shared `data-cube.ts`
4. **Statement-cube integrity** — IS/BS/CF three-statement model enforced
5. **DCE v4 patterns** — tokenizer → parser → DAG → Kahn's topo sort → evaluator
6. **Precision Glass law** — #F7F8FA background, white cards, #1E5FA0 accent, Inter font
7. **Human-in-the-loop** — AI suggestions never auto-applied; always require human approval
8. **Verification gates** — G1-G14 config-time checks must pass before deployment
9. **SQL-first Snowflake-native** — `FDF_MERIDIAN.FACTS.*`, clustering keys (no CREATE INDEX)
10. **Append-only audit** — every change logged, no destructive updates

### Key Patterns

| Pattern | Implementation |
|---|---|
| API routes | `executeQuery()` from `@/lib/snowflake` with inline SQL |
| API responses | `ok()`, `err()`, `serverErr()` from `@/lib/api-envelope` |
| SQL namespace | `FDF_MERIDIAN.FACTS.*` for all tables |
| JS stored procs | `LANGUAGE JAVASCRIPT EXECUTE AS CALLER` |
| Deployment | `snow app deploy` (App Runtime, NOT Docker/SPCS) |
| Row-level security | `CREATE OR REPLACE ROW ACCESS POLICY ... AS (col) RETURNS BOOLEAN ->` |
| Clustering | `ALTER TABLE ... CLUSTER BY (...)` (Snowflake has no CREATE INDEX) |

---

## 2. v5 Workstream Summary

| W# | Name | Session | Files | Key Deliverables |
|---|---|---|---|---|
| W1 | Multi-Currency | 1 | 17 | FX engine, triangulation, CTA, revaluation, 22 currencies |
| W2 | Security | 2 | 14 | RBAC (5×17), RLS, SOX mode, period/entity locks, dimension security |
| W3 | Scale / DCE v4 | 3 | 8 | Incremental calc, dirty propagation, N-factor variance decomposition |
| W4 | Extensibility | 4 | 14 | Formula editor, module builder, plugin registry, config versioning |
| W5 | Integration | 5 | 16 | OpenAPI 3.1, webhooks, 7 ERP connectors, reverse ETL |
| W6 | Workflow | 6 | 14 | Approval chains, dynamic routing, version compare, notifications |
| W7 | AI Provenance | 7 | 9 | Confidence scoring (4 methods), explainability, batch review, audit |
| W8 | Industry Validation | 8 | 27+7 | 27 industry templates, 7 Tier A configs, stress tests, G14 |
| W9 | Partner Enablement | 9 | 5 | Runbook, partner guide, CLI scaffolder, feature matrix, master validation |

---

## 3. Database Layer (SQL)

### Core v4 Tables (pre-existing)

```
db/01-12: Calc definitions, GL layer, COA seeds, DCE schema, module formulas
```

### v5 Extension Tables (18 scripts)

| Script | Objects Created | Workstream |
|---|---|---|
| `20_fx_tables.sql` (87 lines) | DIM_FX_RATE_TYPE, FACT_FX_RATE, FACT_CTA_ENTRY, FACT_REVALUATION_ENTRY | W1 |
| `21_fx_engine.sql` (310 lines) | PROC_GET_FX_RATE (triangulation), PROC_TRANSLATE_CURRENCY | W1 |
| `22_security_tables.sql` (216 lines) | 13 tables: DIM_ROLE, DIM_PERMISSION, FACT_ROLE_PERMISSION (seed: 5×17), DIM_USER, FACT_USER_ENTITY_ACCESS, FACT_USER_DIMENSION_ACCESS, FACT_USER_MODULE_ACCESS, FACT_PERIOD_LOCK, FACT_ENTITY_LOCK, FACT_APPROVAL_DELEGATION, DIM_APPROVAL_THRESHOLD, SECURITY_AUDIT_LOG | W2 |
| `23_rls_policies.sql` (73 lines) | Row access policy `plan_entry_entity_rls`, V_LOCKED_CELLS view | W2 |
| `24_dce_v4.sql` (514 lines) | PROC_CALCULATE_PLAN_V4 (server-side LAG ring buffer, dirty-only, topo sort), PROC_CALCULATE_PLAN_BATCH, PROC_MARK_DIRTY, PROC_VARIANCE_DECOMPOSE, FACT_VARIANCE_DECOMPOSITION, FACT_BENCHMARK_RESULTS | W3 |
| `25_webhook_tables.sql` (125 lines) | DIM_WEBHOOK, FACT_WEBHOOK_DELIVERY, PROC_DISPATCH_WEBHOOK | W5 |
| `26_notifications.sql` (39 lines) | FACT_NOTIFICATION, DIM_PLANNING_CALENDAR | W6 |
| `27_workflow_v2.sql` (194 lines) | DIM_APPROVAL_CHAIN, DIM_APPROVAL_STEP, FACT_APPROVAL_INSTANCE, FACT_APPROVAL_ACTION, PROC_RESOLVE_APPROVER, PROC_ADVANCE_WORKFLOW | W6 |
| `28_ai_audit.sql` (63 lines) | FACT_AI_AUDIT (40+ columns) | W7 |
| `29_extensibility.sql` (68 lines) | DIM_DIMENSION_MEMBER, DIM_CUSTOM_MODULE, FACT_CONFIG_VERSION, DIM_PLUGIN | W4 |
| `30_integration.sql` (155 lines) | DIM_API_KEY, FACT_SYNC_HISTORY, PROC_EXPORT_APPROVED_PLAN | W5 |

### ERP/HCM Mapping Templates (7 scripts)

Data arrives in Snowflake via OpenFlow/Snowpipe/Fivetran. SDP owns only the mapping layer:

| Source | Script | Creates |
|---|---|---|
| SAP | `mapping_sap_gl.sql` (223 lines) | Mapping view + COA mapping + balance/completeness/diagnostic |
| Oracle | `mapping_oracle_gl.sql` (116 lines) | Mapping view + COA mapping + diagnostic |
| NetSuite | `mapping_netsuite_gl.sql` (87 lines) | Mapping view + COA mapping + diagnostic |
| Dynamics 365 | `mapping_dynamics_gl.sql` (93 lines) | Mapping view + COA mapping + diagnostic |
| Sage Intacct | `mapping_sage_gl.sql` (82 lines) | Mapping view + COA mapping + diagnostic |
| Workday HCM | `mapping_workday_hcm.sql` (122 lines) | HCM staging + org mapping + HC summary + diagnostic |
| SuccessFactors | `mapping_successfactors_hcm.sql` (84 lines) | HCM mapping + org mapping + diagnostic |

### OpenFlow Templates (5 flows)

| Flow | README | Source → Snowflake |
|---|---|---|
| `openflow_sap_gl.json` | `openflow_sap_gl_README.md` | SAP S/4HANA via OData (incremental) |
| `openflow_oracle_gl.json` | `openflow_oracle_gl_README.md` | Oracle EBS/Fusion via JDBC |
| `openflow_netsuite_gl.json` | `openflow_netsuite_gl_README.md` | NetSuite via SuiteAnalytics ODBC |
| `openflow_workday_hcm.json` | `openflow_workday_hcm_README.md` | Workday via RaaS REST (full refresh) |
| `openflow_generic_jdbc.json` | `openflow_generic_jdbc_README.md` | Any RDBMS via JDBC |

---

## 4. Core Engine (src/lib/)

### IndustryConfig — Single Source of Truth

**File:** `src/lib/industry-config.ts` (737 lines)

```typescript
export interface IndustryConfig {
  company:        { full, short, hq, cfo, cfoTitle }
  industry:       { id, tier, description, revenueModel, cogsModel }
  currency:       { code, symbol, fxPair, fxRate }
  fiscalYear:     { currentYear, actualsLabel, aopLabel, reforecastLabel, priorYearLabel }
  dimensions:     { primary, secondary, tertiary, quaternary, quinary?, senary? }
  pxq:            PxqModelDef
  coa:            { is[], bs[], cf[], statistical?[] }
  cogs:           { categories[], totalPct }
  opex:           { costCenters[], totalPct }
  capex:          { categories[], openingGross, openingAccumDepr }
  financials:     { baseRevenue, targetRevenue, buRevenues, buCogsPct, buOpexPct, ... }
  bsRatios:       { dso, dio, dpo, ppeToRevenue, capexToRevenue, ... }
  kpis:           { primary[], secondary[] }
  seasonality:    { revenue[], byBu?, byEntity? }
  scenarios:      { baseRevenue, sliders[], presets[] }
  agents:         { commandCenter, revenue, cost, workforce, scenario }
  versions:       ForecastVersionDef[]
  headcount:      { baseHc, avgCostPerFte, roles[] }
  intercompany?:  { flows[] }
  pxqData:        Record<string, { monthlyVolume, unitPrice, seasonality[] }>
  entityMetadata: Record<string, { currency, region, legalSuffix }>
  buEntity:       Record<string, string>
  buProducts:     Record<string, string[]>

  // v5.0 extensions (optional — backward compatible with v4)
  currencyConfig?:  CurrencyConfig    // W1: Multi-currency engine
  securityConfig?:  SecurityConfig    // W2: RBAC, RLS, SOX
}
```

### CurrencyConfig (W1)

```typescript
export interface CurrencyConfig {
  functionalCurrency: string;          // ISO 4217 (e.g., "GBP")
  reportingCurrencies: string[];       // ["GBP", "USD", "EUR"]
  defaultReportingCurrency: string;
  pivotCurrency: string;               // For triangulation (default: "USD")
  entityCurrencyMap: Record<string, string>;
  translationRules: TranslationRules;  // IS: AVERAGE, BS: CLOSING, Equity: HISTORICAL
  enableCTA: boolean;
  ctaEquityAccountId: string;
  enableRevaluation: boolean;
  revalPnLAccountId: string;
  fxRateSource: FxRateSource;
  budgetRatePolicy: BudgetRatePolicy;
}
```

### SecurityConfig (W2)

```typescript
export interface SecurityConfig {
  enableRLS: boolean;
  enableDimensionSecurity: boolean;
  enableDualApproval: boolean;
  defaultRole: "VIEWER" | "PLANNER";
  soxComplianceMode: boolean;
  segregationRules: SegregationRule[];  // { role1, role2, rule: "CANNOT_COEXIST" }
  autoLockOnApproval: boolean;
  autoLockOnPeriodClose: boolean;
}
```

### Data Engine Files

| File | Lines | Purpose |
|---|---|---|
| `data-cube.ts` | 448 | Shared data cube — all planning pages consume this |
| `statement-cube.ts` | 300 | IS/BS/CF three-statement integrity |
| `calc-engine.ts` | 572 | DCE v3 core (tokenizer, parser, DAG, evaluator) |
| `calc/dce-v4.ts` | 195 | DCE v4: `propagateDirty()`, `evaluateIncremental()`, `handleCellChangeIncremental()` |
| `calc/variance-decomposition.ts` | 122 | N-factor Laspeyres decomposition (12 industry models) |
| `breakback.ts` | 216 | Target breakback allocation engine |
| `spread-back.ts` | 226 | Spread-back (monthly allocation from annual) |
| `consolidation-engine.ts` | 95 | Multi-entity consolidation with IC elimination |
| `scenario-engine.ts` | 92 | Scenario simulation engine |

### v5 Module Files

| Module | Files | Purpose |
|---|---|---|
| **Currency (W1)** | `currency/fx-engine.ts` (169), `currency/fx-formatter.ts` (101), `currency-context.tsx` (72) | FX triangulation, translation, CTA, revaluation, 22-currency formatter |
| **Auth (W2)** | `auth/authorization.ts` (148), `auth/session.ts` (117) | AuthContext, canWriteCell(), requirePermission(), loadAuthContext() |
| **AI (W7)** | `ai/confidence-scorer.ts` (83), `ai/explainability.ts` (76) | 4 scoring methods, rationale generation, feature importance |
| **Plugins (W4)** | `plugins/plugin-registry.ts` (122) | SDPPlugin interface, register/activate/deactivate lifecycle |
| **Webhooks (W5)** | `webhooks/webhook-dispatcher.ts` (35) | dispatchWebhookEvent() |
| **Notifications (W6)** | `notifications/notification-service.ts` (40) | Notification dispatch and management |
| **Verification** | `verification-gates.ts` (854) | 14 gates (G1-G14) — config-time quality assurance |

---

## 5. Tier A Reference Configs (7)

| Config | Lines | Company | Industry | Functional Ccy | Entities |
|---|---|---|---|---|---|
| `industry-config-airlines.ts` | 520 | British Airways (IAG) | Airlines | GBP | 4 (Europe, Americas, APAC, MidEast) |
| `industry-config-banking.ts` | 466 | European Universal Bank AG | Banking | EUR | 4 (Germany, France, Benelux, Poland) |
| `industry-config-finserv.ts` | 302 | Meridian Asset Management | FinServ/AM | GBP | 4 (UK, US, Asia, EMEA) |
| `industry-config-insurance.ts` | 302 | Northern Assurance Group | Insurance | CHF | 4 (Zurich, Germany, UK, Nordics) |
| `industry-config-pharma.ts` | 309 | Helix Therapeutics | Pharma | CHF | 4 (US, EU, Japan, China) |
| `industry-config-pe.ts` | 303 | Apex Capital Partners | Private Equity | GBP | 3 (UK, DACH, Nordics) |
| `industry-config-saas.ts` | 400 | CloudCo (reference) | SaaS | USD | 4 (NA, EMEA, APAC, LATAM) |

All include `currencyConfig` + `securityConfig` (v5 requirement for Tier A).

---

## 6. Industry Templates (27)

### Tier A — Full (7 industries)

| Industry | Skill File | Lines | Revenue Model |
|---|---|---|---|
| Airlines | `INDUSTRY_AIRLINES.md` | 1,212 | ASK × Load Factor × Yield + Cargo + Ancillary |
| Banking | `INDUSTRY_BANKING.md` | 1,878 | NII (Rate × Book) + Fee Income − Provisions |
| FinServ (AM) | `INDUSTRY_FINSERV.md` | 607 | AUM × Fee Rate + Performance Fee |
| Insurance | `INDUSTRY_INSURANCE.md` | 674 | GWP → NWP → NEP + Investment Income |
| Pharma | `INDUSTRY_PHARMA.md` | 674 | Gross-to-Net (TRx × WAC − GTN Adjustments) |
| Private Equity | `INDUSTRY_PE.md` | 729 | Mgmt Fees + Carried Interest + Transaction Fees |
| SaaS | `INDUSTRY_SAAS.md` | 696 | ARR Waterfall (New Logo + Expansion − Contraction − Churn) |

### Tier B — Medium (12 industries)

Automotive, CPG, Energy, Government, Hospitality, iGaming, IT Services, Manufacturing, Media, Real Estate, Retail, Telecom

### Tier C — Light (8 industries)

Agriculture, Construction, Education, Generic, Logistics, Mining, Specialty Chemicals, Utilities

---

## 7. Verification Gates (G1-G14)

| Gate | Name | Checks | Workstream |
|---|---|---|---|
| G1 | Schema Validation | Required fields, types, ranges | Core |
| G2 | Residue Detection | Cross-industry content scan | Core |
| G3 | Dimensional Consistency | Dimension values ↔ COA ↔ financials | Core |
| G4 | Financial Reconciliation | BU sums, margin bounds, seasonality | Core |
| G5 | COA Integrity | GL codes, IS/BS/CF completeness | Core |
| G6 | Narrative Completeness | Demo script, advisor signals | Core |
| G7 | Currency Validation | Entity mapping, triangulation, CTA | W1 |
| G8 | Security Validation | Role matrix, RLS prerequisites, SOX rules | W2 |
| G9 | Scale Validation | Circular dependency detection (DFS) | W3 |
| G10 | Extensibility Validation | Plugin schema, config version integrity | W4 |
| G11 | Integration Validation | Webhook + connector prerequisites (runtime) | W5 |
| G12 | Workflow Validation | Approval chain + calendar prerequisites (runtime) | W6 |
| G13 | AI Provenance Validation | Audit schema + confidence scorer (runtime) | W7 |
| G14 | Industry Validation | Tier A v5 config required, KPI RAG, shares sum, versions | W8 |

---

## 8. Application Pages

### Planning Pages (Core)

| Route | Page | Lines | Purpose |
|---|---|---|---|
| `/` | Executive Dashboard | 146 | KPI cards, command center |
| `/revenue` | Revenue Planning | 1,071 | PxQ decomposition, by-BU, by-product |
| `/cogs` | COGS & Margin | 388 | Cost categories, driver-based |
| `/opex` | OpEx Planning | 689 | Cost center × account, HC/non-HC |
| `/headcount` | Headcount | 278 | FTE waterfall, role-based allocation |
| `/capex` | CapEx | 271 | Category-based, depreciation schedule |
| `/financial-statements` | IS / BS / CF | 301 | Three-statement model |
| `/scenarios` | Scenario Analysis | 535 | Sliders, presets, blending |
| `/consolidation` | Consolidation | 191 | Multi-entity, IC elimination |
| `/workflow` | Workflow | 676 | Approval status, submit, approve |
| `/targets` | Target Setting | 790 | Top-down targets, breakback |

### Report Pages (10)

| Route | Report | Lines |
|---|---|---|
| `/reports/pnl-summary` | IS Variance Report | 176 |
| `/reports/gm-bridge` | IBCS P&L Bridge | 233 |
| `/reports/kpi-scorecard` | KPI Dashboard | 66 |
| `/reports/expense-report` | OpEx Analytics | 93 |
| `/reports/revenue-analysis` | Revenue Bridge | 117 |
| `/reports/forecast-bridge` | Forecast Bridge | 72 |
| `/reports/headcount` | Headcount Analytics | 102 |
| `/reports/period-trend` | Period Trend | 92 |
| `/reports/scenario-comparison` | Scenario Compare | 115 |
| `/reports/top-n` | Top-N Analysis | 82 |
| `/reports/version-compare` | Version Diff (W6) | 135 |

### Admin Pages (15)

| Route | Page | Lines | Workstream |
|---|---|---|---|
| `/admin` | Admin Hub | 97 | Core |
| `/admin/dimensions` | Dimension Manager | 345 | Core |
| `/admin/chart-of-accounts` | COA Manager | 839 | Core |
| `/admin/fx-rates` | FX Rate Management | 143 | W1 |
| `/admin/users` | User Management | 179 | W2 |
| `/admin/entity-security` | Entity Access | 136 | W2 |
| `/admin/dimension-security` | Dimension Access | 97 | W2 |
| `/admin/period-locks` | Period Locks | 163 | W2 |
| `/admin/formulas` | Formula Explorer | 221 | W3 |
| `/admin/formula-editor` | Formula Editor | 206 | W4 |
| `/admin/module-builder` | Module Builder | 168 | W4 |
| `/admin/plugins` | Plugin Manager | 74 | W4 |
| `/admin/config-versions` | Config Versions | 100 | W4 |
| `/admin/integrations` | Integration Hub | 182 | W5 |
| `/admin/planning-calendar` | Planning Calendar | 94 | W6 |

### AI Pages (W7)

| Route | Page | Lines |
|---|---|---|
| `/ai/review` | Batch AI Review | 168 |
| `/ai/analytics` | AI Impact Analytics | 117 |

---

## 9. API Routes (25+ v5 endpoints)

### W1 — Currency

| Method | Route | Purpose |
|---|---|---|
| GET/POST | `/api/fx/rates` | FX rate CRUD |
| POST | `/api/fx/translate` | Trigger currency translation |
| POST | `/api/fx/triangulate` | Get triangulated rate |

### W2 — Security

| Method | Route | Purpose |
|---|---|---|
| GET/POST | `/api/security/users` | User CRUD |
| GET/PUT | `/api/security/entity-access` | Entity-level access |
| GET/POST | `/api/security/period-locks` | Period lock management |
| GET | `/api/security/check` | Authorization check |

### W4 — Extensibility

| Method | Route | Purpose |
|---|---|---|
| GET/POST | `/api/dimensions/members` | Runtime dimension management |
| GET/POST | `/api/modules/custom` | Custom module CRUD |
| GET/POST | `/api/plugins` | Plugin management |
| GET | `/api/config/versions` | Config version history |
| POST | `/api/config/rollback` | Config rollback |

### W5 — Integration

| Method | Route | Purpose |
|---|---|---|
| GET/POST/PUT/DELETE | `/api/webhooks` | Webhook management |
| POST | `/api/integration/export` | Export approved plan to ERP |

### W6 — Workflow

| Method | Route | Purpose |
|---|---|---|
| GET/POST | `/api/workflow/chains` | Approval chain management |
| GET/PUT | `/api/notifications` | Notification management |
| GET | `/api/calendar` | Planning calendar |
| GET | `/api/versions/compare` | Version diff |

### W7 — AI

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/ai/audit` | AI audit trail |
| POST | `/api/ai/batch-review` | Bulk accept/reject AI suggestions |
| GET | `/api/ai/analytics` | AI impact analytics |

### W3 — Scale

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/calc/run-incremental` | Trigger incremental calc |

---

## 10. Components (Key v5 additions)

| Component | Lines | Purpose | Workstream |
|---|---|---|---|
| `CurrencySwitcher.tsx` | 37 | Currency dropdown in global filter bar | W1 |
| `FxRateGrid.tsx` | 218 | FX rate management with inline editing | W1 |
| `NotificationBell.tsx` | 90 | Bell icon with badge, dropdown, 30s auto-refresh | W6 |
| `agent-chat-panel.tsx` | 481 | AI agent chat interface | Core |
| `formula-explorer.tsx` | 771 | Formula dependency graph viewer | W3 |
| `time-planning-grid.tsx` | 1,029 | Main planning grid with cell editing | Core |
| `DrillDownPanel.tsx` | 519 | Invoice/client drill-down panel | Core |

---

## 11. Testing & Validation

| File | Lines | Purpose |
|---|---|---|
| `src/test-w1-validation.ts` | — | Comprehensive test: runs G1-G14 + FX + auth (11 tests) |
| `tests/industry-stress-tests.ts` | 320 | Structural validation: dims, COA, financials, v5 config, KPIs |
| `tests/master-validation.ts` | 165 | Master runner: G1-G14 × 7 configs + stress + cross-industry |
| `tests/industry-validation/*.md` | 7 files | Per-industry test suites (GL sums, P&L chain, BS balance) |

---

## 12. Documentation & Partner Enablement (W9)

| File | Lines | Purpose |
|---|---|---|
| `docs/DEPLOYMENT-RUNBOOK.md` | 327 | 5-phase deployment guide |
| `docs/PARTNER-ONBOARDING.md` | 198 | Partner engagement guide with go-live checklist |
| `docs/FEATURE-MATRIX.md` | 155 | 35 features + competitive positioning vs 4 vendors |
| `docs/openapi/sdp-api.yaml` | 553 | OpenAPI 3.1 specification |
| `scripts/scaffold-deployment.ts` | 254 | CLI: `--industry X --company "Y"` → config + DB + env |

---

## 13. File Count Summary

| Category | Files | Total Lines |
|---|---|---|
| DB scripts (v5) | 18 | ~2,500 |
| Core lib (src/lib/) | 74 | ~9,500 |
| Pages (src/app/) | ~50 | ~15,000 |
| API routes (src/app/api/) | ~80 | ~6,500 |
| Components | ~90 | ~12,000 |
| Industry configs (.ts) | 8 | ~3,100 |
| Industry templates (.md) | 27 | ~22,000 |
| Skill/template docs | 15 | ~6,900 |
| Tests | 9 | ~2,600 |
| Docs + scripts | 5 | ~1,500 |
| **Total project** | **~440** | **~80,000+** |
