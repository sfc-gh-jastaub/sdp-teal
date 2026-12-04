# SDP v5.0 — Partner Onboarding Guide

> How to take SDP v5 from reference config to live customer deployment.
> For Snowflake Partners, SIs, and consulting teams.

---

## Overview

The Snowflake Decision Platform (SDP) v5 ships with **27 industry templates** and **7 Tier A reference configs** ready for deployment. A partner engagement follows this path:

```
1. Industry Selection  →  Pick the closest template
2. Config Customization →  Fork + calibrate to customer data
3. DB Provisioning      →  Run SQL scripts in customer account
4. Verification Gates   →  G1-G14 must pass
5. App Deployment       →  snow app deploy
6. Feature Activation   →  Enable v5 modules per customer needs
7. Go-Live Checklist    →  Final sign-off
```

---

## Step 1: Industry Selection

### Available Templates

| Tier | Industries | Config Depth | Typical Engagement |
|---|---|---|---|
| **A (Full)** | Airlines, Banking, FinServ, Insurance, Pharma, PE, SaaS | Complete IndustryConfig with v5 CurrencyConfig + SecurityConfig, full COA, KPIs, scenarios, narratives | 7 reference .ts configs ready to fork |
| **B (Medium)** | Automotive, CPG, Energy, Government, Hospitality, iGaming, IT Services, Manufacturing, Media, Real Estate, Retail, Telecom | Industry skill files with revenue model, KPIs, cost structure, seasonality | Fork a Tier A config and adapt using the skill file data |
| **C (Light)** | Agriculture, Construction, Education, Generic, Logistics, Mining, Specialty Chemicals, Utilities | Industry skill files with core structure | Start from Generic config, overlay industry-specific elements |

### Selection Criteria

| Question | Maps To |
|---|---|
| What drives revenue? | Revenue model (PxQ formula) |
| What are the 3-4 executive KPIs? | KPI definitions |
| How many legal entities? | Multi-currency complexity |
| Is this a regulated industry? | SOX mode, dual approval, segregation rules |
| What ERP exports actuals? | Connector selection |

---

## Step 2: Config Customization

### 2.1 — Fork the Reference Config

```bash
# Copy the closest Tier A config
cp src/lib/industry-config-banking.ts src/lib/industry-config-customer.ts
```

### 2.2 — Customization Checklist

| Section | What to Change | Source of Truth |
|---|---|---|
| `company` | Name, HQ, CFO name, title | Customer org chart |
| `currency` | Functional currency, symbol, FX pair | Customer's reporting currency |
| `fiscalYear` | Year labels, reforecast cadence | Customer's planning calendar |
| `dimensions` | Entity names, BU names, product lines | Customer's org hierarchy |
| `coa.is` / `coa.bs` / `coa.cf` | GL codes and labels | Customer's chart of accounts |
| `cogs.categories` | Cost categories and % splits | Customer's cost structure |
| `opex.costCenters` | Cost center names and splits | Customer's CC hierarchy |
| `financials` | Revenue, margins, BU splits | Customer's latest actuals or AOP |
| `seasonality` | Monthly revenue weights | Customer's historical seasonality |
| `scenarios` | Slider labels, ranges, presets | Industry-specific risk factors |
| `kpis` | KPI definitions and RAG thresholds | CFO's target card |
| `agents` | Agent names and suggested questions | Customer's planning vocabulary |
| `currencyConfig` | Entity→currency map, translation rules | Customer's multi-entity structure |
| `securityConfig` | RLS, SOX mode, segregation rules | Customer's compliance requirements |

### 2.3 — Key Rules

1. **All shares/splits must sum to 1.0** — `productShares`, `channelSplits`, `regionShares`, `buEntityShares` per BU
2. **Seasonality must sum to ~1.0** — 12 monthly weights
3. **BU revenues should approximate target revenue** — within 5%
4. **COA must have IS/BS/CF** — with REVENUE, COGS, OPEX, SUBTOTAL, NET types on IS
5. **Tier A configs require CurrencyConfig + SecurityConfig** — G14 gate enforces this

---

## Step 3: DB Provisioning

See [DEPLOYMENT-RUNBOOK.md](./DEPLOYMENT-RUNBOOK.md) Phase 2 for full script execution order.

**Quick start:**
```sql
-- Run all v5 DB scripts
-- Scripts are idempotent (CREATE OR REPLACE)
-- Order matters: 20→21→22→23→24→25→26→27→28→29→30
```

---

## Step 4: Verification Gates

```bash
npx tsx src/test-w1-validation.ts
```

### Gate Summary

| Gate | Checks | Common Failures |
|---|---|---|
| G1 | Schema validation (required fields) | Missing `company.cfo`, empty dimension values |
| G2 | Cross-industry residue detection | Copy-paste from wrong industry template |
| G3 | Dimensional consistency | Dimension values in config don't match COA references |
| G4 | Financial reconciliation | BU revenues don't sum to target, margin > 100% |
| G5 | COA integrity | Duplicate GL codes, missing BS EQUITY section |
| G6 | Narrative completeness | Missing demo script sections |
| G7 | Multi-currency validation | Entity without currency mapping |
| G8 | Security model validation | SOX mode on but no segregation rules |
| G9 | Scale/DCE validation | Circular formula references |
| G10 | Extensibility validation | Deferred to runtime |
| G11 | Integration validation | Deferred to runtime |
| G12 | Workflow validation | Deferred to runtime |
| G13 | AI provenance validation | Deferred to runtime |
| G14 | Industry validation | Tier A missing v5 configs, shares not summing |

---

## Step 5: App Deployment

```bash
# Build and deploy
npm run build
snow app deploy
snow app run
```

Post-deploy: verify the app loads, filter bar shows correct dimensions, and executive dashboard renders KPIs.

---

## Step 6: Feature Activation

### v5 Feature Decision Matrix

| Feature | When to Enable | Config Field |
|---|---|---|
| **Multi-Currency** | Customer has 2+ legal entities in different currencies | `currencyConfig` |
| **Row-Level Security** | Different planners see different entities | `securityConfig.enableRLS` |
| **SOX Compliance** | Publicly traded or regulated; needs immutable audit | `securityConfig.soxComplianceMode` |
| **Dual Approval** | Material entries require two sign-offs | `securityConfig.enableDualApproval` |
| **Dimension Security** | Some users restricted by product/region, not just entity | `securityConfig.enableDimensionSecurity` |
| **Workflow Chains** | Multi-step approval (planner → manager → CFO) | DB: `DIM_APPROVAL_CHAIN` |
| **Period Locks** | Closed periods should be immutable | DB: `FACT_PERIOD_LOCK` |
| **ERP Mapping** | Actuals loaded from SAP/Oracle/NetSuite/etc. via OpenFlow | DB: `mapping_*.sql` |
| **Webhooks** | Downstream notifications on plan approval/submission | DB: `DIM_WEBHOOK` |
| **AI Provenance** | AI-generated values need audit trail and human review | Always on in v5 |

---

## Step 7: Go-Live Checklist

### Pre-Go-Live

- [ ] IndustryConfig customized and committed
- [ ] All G1-G14 gates pass
- [ ] DB scripts executed in customer account
- [ ] FX rates loaded (if multi-currency)
- [ ] Users provisioned with roles and entity access
- [ ] Approval chains configured (if workflow enabled)
- [ ] Period locks set for historical periods
- [ ] ERP connector tested with sample actuals load
- [ ] Seed data loaded (or customer's opening balances)
- [ ] App deployed and accessible via Snowflake App Runtime

### Go-Live Day

- [ ] Customer admin can log in and see executive dashboard
- [ ] Filter bar shows correct dimensions (entities, BUs, products)
- [ ] KPI cards display realistic values with correct RAG colors
- [ ] At least one planner can enter a value and see the calc engine propagate
- [ ] Currency switcher works (if multi-currency)
- [ ] Approval workflow triggers correctly (if enabled)
- [ ] CFO demo script rehearsed and ready

### Post-Go-Live

- [ ] Schedule recurring FX rate loads
- [ ] Configure actuals import cadence
- [ ] Set up webhook notifications for downstream consumers
- [ ] Train customer admins on config versioning and formula editor
- [ ] Document any customer-specific customizations in a deployment README

---

## Appendix: Engagement Sizing

| Deployment Type | Typical Effort | Config Complexity |
|---|---|---|
| **Demo / POC** | Use reference config as-is | Zero customization |
| **Single-Entity** | Fork config, customize company + COA + financials | Low — no multi-currency, basic security |
| **Multi-Entity** | Full config customization + CurrencyConfig + SecurityConfig | Medium — entity mapping, translation rules |
| **Enterprise** | Full config + workflow chains + ERP connectors + SOX mode | High — all v5 features enabled |
