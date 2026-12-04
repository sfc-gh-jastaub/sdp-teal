# SDP v5.0 — Feature Matrix & Competitive Positioning

> Enterprise-Grade FP&A on Snowflake.
> Closes every competitive planning gap against Anaplan, OneStream, and SAP SAC.

---

## v5 Feature Matrix

### Core Planning (v4 → v5 carry-forward)

| Feature | v4 | v5 | Notes |
|---|---|---|---|
| IndustryConfig (SSOT) | Y | Y | Single interface drives all industry-varying data |
| Three-tier architecture | Y | Y | CORE → INDUSTRY TEMPLATE → DEPLOYMENT |
| Data-cube pattern | Y | Y | All planning pages consume shared data-cube.ts |
| Statement-cube (IS/BS/CF) | Y | Y | Three-statement integrity enforced |
| DCE v3 (Declarative Calc Engine) | Y | Y | Tokenizer → parser → DAG → evaluator |
| Precision Glass design system | Y | Y | #F7F8FA background, white cards, Inter font |
| Scenario sliders + presets | Y | Y | Industry-specific what-if analysis |
| PxQ revenue decomposition | Y | Y | Price × Quantity by product/segment |
| Headcount waterfall | Y | Y | FTE movement with cost allocation |
| 10 report templates | Y | Y | IS Variance, P&L Bridge, KPI Dashboard, etc. |
| Verification gates | G1-G6 | G1-G14 | 14 config-time gates (8 new in v5) |

### v5 New Capabilities

| # | Feature | Workstream | Key Files | Competitive Gap Closed |
|---|---|---|---|---|
| 1 | **Multi-Currency Engine** | W1 | fx-engine.ts, fx-formatter.ts, CurrencyProvider | Anaplan multi-currency, OneStream currency translation |
| 2 | **FX Triangulation** | W1 | PROC_GET_FX_RATE (pivot-based) | competitor cross-rate engine |
| 3 | **CTA Computation** | W1 | computeCTA(), FACT_CTA_ENTRY | OneStream CTA journals |
| 4 | **FX Revaluation** | W1 | computeRevaluation(), FACT_REVALUATION_ENTRY | SAP SAC FX revaluation |
| 5 | **Row-Level Security (RLS)** | W2 | plan_entry_entity_rls policy | Anaplan selective access |
| 6 | **RBAC (5 roles × 17 permissions)** | W2 | authorization.ts, DIM_ROLE/DIM_PERMISSION | OneStream access control |
| 7 | **Dimension-Level Security** | W2 | FACT_USER_DIMENSION_ACCESS | SAP SAC dimension security |
| 8 | **SOX Compliance Mode** | W2 | Segregation of duties, immutable audit | OneStream SOX, SAP audit trail |
| 9 | **Period & Entity Locks** | W2 | FACT_PERIOD_LOCK, FACT_ENTITY_LOCK | Anaplan/OneStream period close |
| 10 | **DCE v4 (Incremental Calc)** | W3 | dce-v4.ts, dirty propagation | Anaplan calc engine |
| 11 | **Server-Side LAG Ring Buffer** | W3 | PROC_CALCULATE_PLAN_V4 | OneStream time-series calc |
| 12 | **N-Factor Variance Decomposition** | W3 | variance-decomposition.ts (12 models) | Anaplan variance analysis |
| 13 | **Scale Benchmarking** | W3 | calc-engine-benchmark.ts (4 tiers) | Anaplan hyperblock scale |
| 14 | **Runtime Dimension Management** | W4 | DIM_DIMENSION_MEMBER, API | Anaplan dimension management |
| 15 | **Formula Editor** | W4 | formula-editor/page.tsx | competitor formula builder |
| 16 | **Module Builder** | W4 | module-builder/page.tsx (12-col grid) | Anaplan UX Builder |
| 17 | **Plugin Registry** | W4 | plugin-registry.ts, SDPPlugin interface | Extensibility framework |
| 18 | **Config Versioning + Rollback** | W4 | FACT_CONFIG_VERSION, rollback API | OneStream config management |
| 19 | **OpenAPI 3.1 Spec** | W5 | sdp-api.yaml (554 lines) | API-first integration |
| 20 | **Webhook Dispatch** | W5 | webhook-dispatcher.ts, PROC_DISPATCH_WEBHOOK | Event-driven integration |
| 21 | **7 ERP Connectors** | W5 | SAP, Oracle, NetSuite, D365, Sage, Workday, SF | OneStream data integration |
| 22 | **Reverse ETL (Plan Export)** | W5 | PROC_EXPORT_APPROVED_PLAN | Anaplan export, SAP writeback |
| 23 | **Multi-Step Approval Chains** | W6 | DIM_APPROVAL_CHAIN/STEP, PROC_ADVANCE_WORKFLOW | OneStream workflow |
| 24 | **Dynamic Approver Routing** | W6 | PROC_RESOLVE_APPROVER (delegation) | Anaplan workflow |
| 25 | **Version Compare (Cell Diff)** | W6 | version-compare/page.tsx | competitor version comparison |
| 26 | **Planning Calendar (Gantt)** | W6 | planning-calendar/page.tsx | SAP SAC planning calendar |
| 27 | **Notification Service** | W6 | NotificationBell.tsx, notification-service.ts | In-app alerts |
| 28 | **AI Confidence Scoring** | W7 | confidence-scorer.ts (4 methods) | Unique — no competitor has this |
| 29 | **AI Explainability** | W7 | explainability.ts (rationale + features) | Unique — Cortex-native |
| 30 | **AI Batch Review** | W7 | ai/review/page.tsx (bulk accept/reject) | Unique — human-in-the-loop |
| 31 | **AI Impact Analytics** | W7 | ai/analytics/page.tsx (KPIs, drift) | Unique — AI observability |
| 32 | **AI Audit Trail** | W7 | FACT_AI_AUDIT (40+ columns) | Unique — provenance |
| 33 | **27 Industry Templates** | W8 | skill/industries/INDUSTRY_*.md | Broadest coverage |
| 34 | **7 Tier A Reference Configs** | W8 | industry-config-*.ts (with v5 fields) | Ready-to-deploy |
| 35 | **14 Verification Gates** | W8 | verification-gates.ts (G1-G14) | Config-time quality assurance |

---

## Competitive Positioning

### vs Anaplan

| Area | Anaplan | SDP v5 | Winner |
|---|---|---|---|
| Deployment | Months of model building | IndustryConfig → deploy in hours | SDP |
| Industry depth | Generic models, custom-built | 27 pre-built industry templates | SDP |
| Calc engine | HyperBlock (proprietary) | DCE v4 with incremental + dirty propagation | Parity |
| Multi-currency | Yes (complex setup) | Yes (built-in, triangulation, CTA) | Parity |
| Security | Selective access, no native RLS | RLS + RBAC + SOX + dimension security | SDP |
| AI | Limited (Anaplan Intelligence) | Cortex-native with confidence, explainability, audit | SDP |
| Data platform | Siloed (Anaplan cloud) | Snowflake-native (data never leaves) | SDP |
| Cost | $100K-$1M+ license | Snowflake compute only | SDP |

### vs planning-cube tools

| Area | planning-cube tools | SDP v5 | Winner |
|---|---|---|---|
| UX | Modern, collaborative | Precision Glass design system | Parity |
| Formula engine | Visual formula builder | DCE v4 + formula editor | Parity |
| Version comparison | Yes | Yes (cell-level diff with delta) | Parity |
| Multi-currency | Basic | Full (triangulation, CTA, revaluation) | SDP |
| Security | Role-based | RLS + RBAC + SOX + dimension + segregation | SDP |
| Industry templates | Few | 27 industries across 3 tiers | SDP |
| AI provenance | None | Full audit trail with confidence scoring | SDP |

### vs OneStream

| Area | OneStream | SDP v5 | Winner |
|---|---|---|---|
| Consolidation | Enterprise-grade (full GAAP) | Multi-entity with CTA + IC elimination | OneStream |
| Workflow | Multi-step with routing | Multi-step with dynamic routing + delegation | Parity |
| Security | SOX-grade with audit trail | SOX mode + immutable audit + segregation | Parity |
| Deployment speed | Months (on-prem or cloud) | Hours (Snowflake-native) | SDP |
| Industry coverage | Financial services focus | 27 industries | SDP |
| AI | Limited | Cortex-native AI with provenance | SDP |
| Modern UX | Legacy feel | Precision Glass (modern web) | SDP |

### vs SAP SAC (SAP Analytics Cloud)

| Area | SAP SAC | SDP v5 | Winner |
|---|---|---|---|
| SAP integration | Native | Connector (staging tables) | SAP |
| Planning calendar | Yes | Yes (Gantt-style) | Parity |
| Multi-currency | Yes (SAP FX) | Yes (independent FX engine) | Parity |
| Non-SAP customers | Complex | Snowflake-native, ERP-agnostic | SDP |
| Time-to-value | Months (BTP stack) | Hours (IndustryConfig → deploy) | SDP |
| AI | SAP Business AI (limited FP&A) | Cortex AI with full provenance chain | SDP |
| Cost | BTP licensing + SAC | Snowflake compute only | SDP |

---

## Unique Differentiators (No Competitor Has These)

1. **IndustryConfig as SSOT** — One TypeScript interface configures the entire app. No other platform has a single declarative config that drives revenue model, KPIs, COA, scenarios, agents, and deployment.

2. **27 Industry Templates** — Pre-built, validated industry configurations spanning Airlines to Utilities. Competitors require months of model building per industry.

3. **AI Provenance Chain** — Confidence scoring (4 methods), explainability (rationale + feature importance), batch human review, and 40+ column audit trail. No planning platform tracks AI contributions at this level.

4. **Snowflake-Native** — Data never leaves Snowflake. FX engine, RLS, calc engine, and workflow all run on Snowflake compute. No data extraction, no ETL tax, no separate platform.

5. **14 Verification Gates** — Config-time quality assurance catches errors before deployment. No competitor validates configuration integrity at this depth.

6. **Declarative Calc Engine v4** — Industry-specific formulas defined in IndustryConfig, parsed and executed via DAG topological sort. Supports SUM, LAG, CUMULATE, RATIO, IIF with dirty-only incremental recalculation.

---

## v5 by the Numbers

| Metric | Count |
|---|---|
| Workstreams | 9 (W1-W9) |
| New TypeScript files | ~70 |
| New SQL files | 18 (11 core + 7 connectors) |
| Industry templates | 27 (7 Tier A + 12 Tier B + 8 Tier C) |
| Reference configs | 7 (Tier A, all with CurrencyConfig + SecurityConfig) |
| Verification gates | 14 (G1-G14) |
| API endpoints | 25+ (REST + webhook) |
| Admin pages | 12 new |
| Report templates | 10 (carried from v4) |
| ERP connectors | 7 (SAP, Oracle, NetSuite, D365, Sage, Workday, SuccessFactors) |
| Currencies supported | 22 (fx-formatter.ts) |
| KPI definitions per industry | 7-10 (primary + secondary) |
| Scenario sliders per industry | 4 |
| Approval workflow steps | Unlimited (multi-step chains) |
| AI audit columns | 40+ per entry |
