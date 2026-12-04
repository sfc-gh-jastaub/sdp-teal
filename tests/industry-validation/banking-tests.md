# SDP v2.0 | Tier: 2A | Source: NEW

# Banking Integrity Tests

> Test suite for the Banking (Retail & Commercial) industry template.
> Validates COA structure, dimension rendering, module availability,
> balance sheet integrity, formula resolution, and R3+R4 report compatibility.

---

## Test Index

| Test ID | Category | Test Name | Priority |
|---|---|---|---|
| BNK-COA-001 | COA | NII structure matches coa-skeleton.md | P0 |
| BNK-COA-002 | COA | 8xxx OpEx block complete | P0 |
| BNK-COA-003 | COA | STAT accounts S001–S010 present | P0 |
| BNK-COA-004 | COA | Balance sheet accounts present | P0 |
| BNK-COA-005 | COA | Regulatory capital memo complete | P0 |
| BNK-DIM-001 | Dimensions | 6 dimensions render correctly | P0 |
| BNK-DIM-002 | Dimensions | All dimension members load | P1 |
| BNK-DIM-003 | Dimensions | Share tables sum to 1.00 | P0 |
| BNK-MOD-001 | Modules | Capital Planning renders (HTTP 200) | P0 |
| BNK-MOD-002 | Modules | Liquidity Management renders (HTTP 200) | P0 |
| BNK-MOD-003 | Modules | ALM & Interest Rate Risk renders (HTTP 200) | P0 |
| BNK-MOD-004 | Modules | Stress Testing renders (HTTP 200) | P0 |
| BNK-MOD-005 | Modules | Credit Risk & Provisioning renders (HTTP 200) | P0 |
| BNK-BS-001 | Balance Sheet | Total Assets == Total L&E | P0 |
| BNK-BS-002 | Balance Sheet | Regulatory capital memo reconciles | P0 |
| BNK-CALC-001 | Formulas | CIR formula resolves | P0 |
| BNK-CALC-002 | Formulas | NIM formula resolves | P0 |
| BNK-CALC-003 | Formulas | NII decomposition reconciles | P0 |
| BNK-CALC-004 | Formulas | Provision formula resolves | P1 |
| BNK-CALC-005 | Formulas | OpEx sum matches [8500] | P0 |
| BNK-RPT-001 | Reports | R3+R4 compliance — all reports compatible | P0 |
| BNK-RPT-002 | Reports | 10 base reports render | P1 |
| BNK-ANOM-001 | Anomalies | Anomaly templates load | P1 |
| BNK-DDL-001 | Database | Banking DDL extensions deploy | P1 |

---

## COA Tests

### BNK-COA-001 — NII Structure Matches coa-skeleton.md

```
DESCRIPTION:
  Verify the full NII structure is present: Interest Income (1000) through
  Net Interest Income (3000), with all sub-accounts matching coa-skeleton.md.

STEPS:
  1. Query DIM_ACCOUNT for account_codes 1000, 1100–1170, 2000, 2100–2160, 3000
  2. Verify each account exists with correct description
  3. Verify [3000] calc_type = AGG, expression = "[1000] - [2000]"

EXPECTED:
  - 18 accounts present (8 interest income + 7 interest expense + 3 aggregation)
  - [3000] correctly defined as NII aggregation

ASSERTION:
  COUNT(account_code IN ('1000','1100','1110','1120','1130','1140','1150','1160','1170',
    '2000','2100','2110','2120','2130','2140','2150','2160','3000')) == 18
```

### BNK-COA-002 — 8xxx OpEx Block Complete

```
DESCRIPTION:
  Verify all 11 cost centers in the 8xxx GL block are present with correct
  account codes: 8100, 8110, 8120, 8130, 8140, 8200, 8210, 8220, 8230, 8240, 8250, 8260.

STEPS:
  1. Query DIM_ACCOUNT for account_codes 8100–8260
  2. Verify 12 sub-accounts + 8000 parent + 8500 total = 14 accounts
  3. Verify [8500] calc_type = AGG, expression = "SUM([8100]..[8260])"

EXPECTED:
  - 14 OpEx accounts present
  - [8500] correctly aggregates all sub-accounts

ASSERTION:
  COUNT(account_code LIKE '8%') >= 14
  [8500].expression CONTAINS 'SUM'
```

### BNK-COA-003 — STAT Accounts S001–S010

```
DESCRIPTION:
  Verify all 10 statistical accounts are defined with correct formulas.

STEPS:
  1. Query DIM_ACCOUNT for stat_codes S001–S010
  2. Verify each has calc_type = FORMULA and non-empty expression

EXPECTED:
  - 10 STAT accounts present
  - Each has a valid formula expression

ASSERTION:
  COUNT(account_code LIKE 'S0%') == 10
  ALL(calc_type == 'FORMULA' WHERE account_code LIKE 'S0%')
```

### BNK-COA-004 — Balance Sheet Accounts Present

```
DESCRIPTION:
  Verify all balance sheet sections are present: Earning Assets (EA-*),
  Other Assets (OA-*), Funding Liabilities (FL-*), Other Liabilities (OL-*),
  Equity (EQ-*).

STEPS:
  1. Query DIM_ACCOUNT for BS account codes
  2. Verify minimum expected counts per section

EXPECTED:
  - EA: >= 10 accounts
  - OA: >= 4 accounts
  - FL: >= 10 accounts
  - OL: >= 3 accounts
  - EQ: >= 5 accounts

ASSERTION:
  COUNT(account_code LIKE 'EA-%') >= 10
  COUNT(account_code LIKE 'FL-%') >= 10
  COUNT(account_code LIKE 'EQ-%') >= 5
```

### BNK-COA-005 — Regulatory Capital Memo

```
DESCRIPTION:
  Verify regulatory capital memo section is complete with CET1, AT1,
  Tier 1, Tier 2, Total Capital, and RWA.

STEPS:
  1. Query DIM_ACCOUNT for RC-* codes
  2. Verify RC-4000 through RC-4500 present

EXPECTED:
  - 6 regulatory capital accounts (RC-4000 through RC-4500)

ASSERTION:
  COUNT(account_code IN ('RC-4000','RC-4100','RC-4200','RC-4300','RC-4400','RC-4500')) == 6
```

---

## Dimension Tests

### BNK-DIM-001 — 6 Dimensions Render Correctly

```
DESCRIPTION:
  Verify that planning-context.tsx contains 6 dimension arrays and the
  DimensionSelectors component renders 6 dropdowns.

STEPS:
  1. Parse planning-context.tsx for DIMENSION_ARRAYS object
  2. Count dimension array keys
  3. Render DimensionSelectors component
  4. Count rendered dropdown elements

EXPECTED:
  - 6 dimension arrays: entities, primary, secondary, tertiary, currency, counterparty
  - 6 dropdown selectors in filter bar

ASSERTION:
  Object.keys(DIMENSION_ARRAYS).length == 6
  document.querySelectorAll('[data-testid="dimension-selector"]').length == 6
```

### BNK-DIM-002 — All Dimension Members Load

```
DESCRIPTION:
  Verify each dimension array contains the expected members.

STEPS:
  1. Check LEGAL_ENTITIES: 5 members (ALL + 4 entities)
  2. Check BUSINESS_UNITS: 5 members (ALL + 4 BUs)
  3. Check PRODUCTS: 13+ members (ALL + 12 products)
  4. Check SEGMENTS: 7 members (ALL + 6 segments)
  5. Check CURRENCIES: 7 members (ALL + 6 currencies)
  6. Check COUNTERPARTY_SEGS: 7 members (ALL + 6 segments)

EXPECTED:
  - All arrays contain "ALL" as first member
  - Member counts match dimension-arrays.md

ASSERTION:
  LEGAL_ENTITIES[0] == "ALL" && LEGAL_ENTITIES.length >= 5
  BUSINESS_UNITS[0] == "ALL" && BUSINESS_UNITS.length >= 5
  PRODUCTS.length >= 13
  SEGMENTS.length >= 7
  CURRENCIES.length >= 7
  COUNTERPARTY_SEGS.length >= 7
```

### BNK-DIM-003 — Share Tables Sum to 1.00

```
DESCRIPTION:
  Verify all share/split tables sum to exactly 1.00.

STEPS:
  1. Sum PRODUCT_SHARES values
  2. Sum CHANNEL_SPLITS values
  3. Sum SEGMENT_SHARES values
  4. Sum each row of BU_ENTITY_SHARES
  5. Sum COST_CENTER_SHARES values
  6. Sum COUNTERPARTY_SHARES values

EXPECTED:
  - All sums == 1.00 (±0.001 tolerance)

ASSERTION:
  ABS(SUM(PRODUCT_SHARES) - 1.00) < 0.001
  ABS(SUM(CHANNEL_SPLITS) - 1.00) < 0.001
  ABS(SUM(SEGMENT_SHARES) - 1.00) < 0.001
  ALL(ABS(SUM(row) - 1.00) < 0.001 FOR row IN BU_ENTITY_SHARES)
  ABS(SUM(COST_CENTER_SHARES) - 1.00) < 0.001
  ABS(SUM(COUNTERPARTY_SHARES) - 1.00) < 0.001
```

---

## Module Tests

### BNK-MOD-001 through BNK-MOD-005 — Module Page Rendering

```
DESCRIPTION:
  Verify each of the 5 banking-specific module pages renders successfully.

STEPS:
  For each module page:
    1. Navigate to page route
    2. Wait for page load
    3. Check HTTP response status
    4. Verify key components render (KPI strip, chart, grid)

PAGES:
  BNK-MOD-001: /capital           (Capital Planning & RWA)
  BNK-MOD-002: /liquidity         (Liquidity Management)
  BNK-MOD-003: /nii-sensitivity   (ALM & Interest Rate Risk)
  BNK-MOD-004: /stress            (Stress Testing)
  BNK-MOD-005: /loan-quality      (Credit Risk & Provisioning)

EXPECTED:
  - HTTP 200 for each page
  - KPI strip renders with banking-specific KPIs
  - Primary chart renders
  - Data grid renders

ASSERTION:
  response.status == 200
  document.querySelector('[data-testid="kpi-strip"]') != null
  document.querySelector('[data-testid="primary-chart"]') != null
  document.querySelector('[data-testid="data-grid"]') != null
```

---

## Balance Sheet Tests

### BNK-BS-001 — Total Assets == Total Liabilities & Equity

```
DESCRIPTION:
  Verify the fundamental balance sheet identity holds for all entities and periods.

STEPS:
  1. Query FACT_PLAN for Total Assets (sum of EA-* and OA-*)
  2. Query FACT_PLAN for Total Liabilities (sum of FL-* and OL-*)
  3. Query FACT_PLAN for Total Equity (sum of EQ-*)
  4. Compare: Total Assets == Total Liabilities + Total Equity

EXPECTED:
  - Balance holds within ±€1K for all entity/period combinations
  - No unbalanced periods

ASSERTION:
  FOR ALL (entity, period):
    ABS(Total_Assets - (Total_Liabilities + Total_Equity)) < 1000

SQL:
  SELECT entity, period,
    SUM(CASE WHEN account_code LIKE 'EA-%' OR account_code LIKE 'OA-%' THEN value END) AS total_assets,
    SUM(CASE WHEN account_code LIKE 'FL-%' OR account_code LIKE 'OL-%' THEN value END) AS total_liabilities,
    SUM(CASE WHEN account_code LIKE 'EQ-%' THEN value END) AS total_equity,
    ABS(SUM(CASE WHEN account_code LIKE 'EA-%' OR account_code LIKE 'OA-%' THEN value END)
      - SUM(CASE WHEN account_code LIKE 'FL-%' OR account_code LIKE 'OL-%' THEN value END)
      - SUM(CASE WHEN account_code LIKE 'EQ-%' THEN value END)) AS imbalance
  FROM FACT_PLAN
  WHERE account_code LIKE 'EA-%' OR account_code LIKE 'OA-%'
    OR account_code LIKE 'FL-%' OR account_code LIKE 'OL-%'
    OR account_code LIKE 'EQ-%'
  GROUP BY entity, period
  HAVING imbalance > 1000;
  -- EXPECTED: 0 rows returned
```

### BNK-BS-002 — Regulatory Capital Memo Reconciles

```
DESCRIPTION:
  Verify regulatory capital memo accounts reconcile:
  RC-4200 (Tier 1) = RC-4000 (CET1) + RC-4100 (AT1)
  RC-4400 (Total) = RC-4200 (Tier 1) + RC-4300 (Tier 2)

STEPS:
  1. Query FACT_PLAN for RC-* accounts
  2. Check Tier 1 = CET1 + AT1
  3. Check Total Capital = Tier 1 + Tier 2

EXPECTED:
  - Both identities hold within ±€1K

ASSERTION:
  ABS(RC_4200 - (RC_4000 + RC_4100)) < 1000
  ABS(RC_4400 - (RC_4200 + RC_4300)) < 1000
```

---

## Formula Tests

### BNK-CALC-001 — CIR Formula Resolves

```
DESCRIPTION:
  Verify CIR = [8500] / [7000] computes correctly for all entities/periods.

STEPS:
  1. Query [8500] (Total OpEx)
  2. Query [7000] (Total Operating Income)
  3. Compute CIR = [8500] / [7000] × 100
  4. Compare with [S006]
  5. Verify CIR in range 40–65% (banking benchmark)

EXPECTED:
  - Computed CIR matches [S006] within ±0.01%
  - CIR in plausible range

ASSERTION:
  ABS(computed_CIR - S006) < 0.01
  CIR BETWEEN 35 AND 70  -- with buffer for edge cases
```

### BNK-CALC-002 — NIM Formula Resolves

```
DESCRIPTION:
  Verify NIM = [3000] / [S001] computes correctly.

STEPS:
  1. Query [3000] (NII)
  2. Query [S001] (Avg Earning Assets)
  3. Compute NIM = [3000] / [S001] × 100
  4. Compare with [S005]
  5. Verify NIM in range 0.8–3.5% (banking benchmark)

EXPECTED:
  - Computed NIM matches [S005] within ±0.01%
  - NIM in plausible range

ASSERTION:
  ABS(computed_NIM - S005) < 0.01
  NIM BETWEEN 0.5 AND 4.0  -- with buffer
```

### BNK-CALC-003 — NII Decomposition Reconciles

```
DESCRIPTION:
  Verify (Avg EA × Yield) − (Avg Funding × CoF) ≈ NII (±1%).

STEPS:
  1. Compute: Implied_NII = S001 × S003 / 100 − S002 × S004 / 100
  2. Compare with [3000]
  3. Compute reconciliation difference

EXPECTED:
  - |Implied_NII − [3000]| / [3000] < 1%

ASSERTION:
  ABS((S001 * S003 / 100 - S002 * S004 / 100) - [3000]) / ABS([3000]) < 0.01
```

### BNK-CALC-004 — Provision Formula Resolves

```
DESCRIPTION:
  Verify [7500] = [7510] + [7520] + [7530] − [7540] + [7550].

STEPS:
  1. Query provision sub-accounts
  2. Compute expected total
  3. Compare with [7500]

EXPECTED:
  - Provision total matches sum of components within ±€1K

ASSERTION:
  ABS([7500] - ([7510] + [7520] + [7530] - [7540] + [7550])) < 1000
```

### BNK-CALC-005 — OpEx Sum Matches [8500]

```
DESCRIPTION:
  Verify [8500] = Σ([8100]..[8260]).

STEPS:
  1. Sum all 8xxx sub-accounts
  2. Compare with [8500]

EXPECTED:
  - Perfect match (within ±€1 rounding)

ASSERTION:
  ABS([8500] - SUM([8100],[8110],[8120],[8130],[8140],[8200],[8210],[8220],[8230],[8240],[8250],[8260])) < 1
```

---

## Report Tests

### BNK-RPT-001 — R3+R4 Compliance

```
DESCRIPTION:
  Verify all 10 base reports and any additional banking reports are
  compatible with the R3 (data model) and R4 (rendering) report standards.

STEPS:
  For each report (1–10 + banking additions):
    1. Validate report definition against R3 schema
    2. Check data source references resolve to valid COA accounts
    3. Check chart series reference valid data fields
    4. Render report in test mode
    5. Verify no rendering errors

REPORTS TO TEST:
  R1: Banking P&L Variance
  R2: Banking Income Bridge
  R3: Banking Metrics Dashboard
  R4: CIR & Cost Analytics
  R5: Banking CFO Review
  R6: Loan Book & Funding
  R7: Capital Generation
  R8: NII Rate × Volume Bridge
  R9: NII & Fee Forecast
  R10: Workforce & CIR

EXPECTED:
  - All reports pass R3 schema validation
  - All reports render without errors
  - All data sources resolve

ASSERTION:
  ALL(report.r3_valid == true)
  ALL(report.r4_render_ok == true)
  ALL(report.data_sources_resolved == true)
```

### BNK-RPT-002 — Base Reports Render

```
DESCRIPTION:
  Verify all 10 base reports render as HTTP 200 with data.

STEPS:
  1. Navigate to each report route
  2. Wait for data load
  3. Verify chart and table components render

EXPECTED:
  - HTTP 200 for all 10 report routes
  - No empty data states (when seed data loaded)
```

---

## Anomaly Tests

### BNK-ANOM-001 — Anomaly Templates Load

```
DESCRIPTION:
  Verify all banking anomaly templates are loaded into the anomaly engine.

STEPS:
  1. Query ANOMALY_TEMPLATE table for industry = 'banking'
  2. Verify expected template IDs exist
  3. Verify each template has valid severity, description pattern, and trigger condition

EXPECTED:
  - 12 anomaly templates loaded (anom-rev-1 through anom-liq-1)
  - All have severity in (CRITICAL, HIGH, MEDIUM, LOW)
  - All have non-empty description patterns

ASSERTION:
  COUNT(template_id WHERE industry = 'banking') >= 12
  ALL(severity IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW'))
```

---

## Database Tests

### BNK-DDL-001 — Banking DDL Extensions Deploy

```
DESCRIPTION:
  Verify all banking-specific DDL objects can be created successfully.

STEPS:
  1. Execute FACT_RWA_CALCULATION DDL
  2. Execute FACT_LIQUIDITY_POSITION DDL
  3. Execute FACT_NII_SENSITIVITY DDL
  4. Execute V_CAPITAL_ADEQUACY view creation
  5. Execute V_LIQUIDITY_COVERAGE view creation
  6. Verify all objects exist

EXPECTED:
  - All 3 tables created successfully
  - All 2 views created successfully
  - All indexes created

ASSERTION:
  SHOW TABLES LIKE 'FACT_RWA_CALCULATION' returns 1 row
  SHOW TABLES LIKE 'FACT_LIQUIDITY_POSITION' returns 1 row
  SHOW TABLES LIKE 'FACT_NII_SENSITIVITY' returns 1 row
  SHOW VIEWS LIKE 'V_CAPITAL_ADEQUACY' returns 1 row
  SHOW VIEWS LIKE 'V_LIQUIDITY_COVERAGE' returns 1 row
```

---

## Test Execution Order

```
Phase 1 — Schema (run first):
  BNK-DDL-001

Phase 2 — COA (depends on schema):
  BNK-COA-001, BNK-COA-002, BNK-COA-003, BNK-COA-004, BNK-COA-005

Phase 3 — Dimensions (depends on COA):
  BNK-DIM-001, BNK-DIM-002, BNK-DIM-003

Phase 4 — Formulas (depends on data):
  BNK-CALC-001, BNK-CALC-002, BNK-CALC-003, BNK-CALC-004, BNK-CALC-005

Phase 5 — Balance Sheet (depends on formulas):
  BNK-BS-001, BNK-BS-002

Phase 6 — Modules (depends on app build):
  BNK-MOD-001, BNK-MOD-002, BNK-MOD-003, BNK-MOD-004, BNK-MOD-005

Phase 7 — Reports (depends on modules):
  BNK-RPT-001, BNK-RPT-002

Phase 8 — Anomalies (independent):
  BNK-ANOM-001
```

---

## Pass Criteria

| Category | Pass Threshold | Notes |
|---|---|---|
| P0 Tests | 100% pass | Blocks deployment |
| P1 Tests | 90% pass | Warning only |
| Overall | All P0 + 90% P1 | Green for production |
