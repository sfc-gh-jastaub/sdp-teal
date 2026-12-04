# SDP v2.0 | Tier: 2A | Source: NEW

# Financial Services (Asset/Wealth Management) — Validation Tests

> Test suite for validating the AM/WM planning model.
> Tests cover GL reconciliation, AUM dynamics, fee calculations, attribution,
> and regulatory capital.

---

## Test Categories

| Category | Test Count | Priority |
|---|---|---|
| GL Reconciliation | 6 | Critical |
| AUM Bridge | 5 | Critical |
| Fee Calculations | 7 | Critical |
| Fund Attribution | 4 | High |
| Regulatory Capital | 5 | High |
| Dimension Integrity | 4 | Medium |
| Cross-Module | 3 | Medium |

---

## GL Reconciliation Tests

### TEST-GL-001: Revenue Roll-Up

```sql
-- Total Revenue must equal sum of fee components
SELECT
    PERIOD_KEY,
    SUM(MGMT_FEE_AMOUNT) + SUM(PERF_FEE_AMOUNT) + SUM(ADVISORY_FEE_AMOUNT)
      AS COMPUTED_TOTAL,
    SUM(TOTAL_FEE_AMOUNT) AS STATED_TOTAL,
    ABS(SUM(MGMT_FEE_AMOUNT) + SUM(PERF_FEE_AMOUNT) + SUM(ADVISORY_FEE_AMOUNT)
      - SUM(TOTAL_FEE_AMOUNT)) AS DIFF
FROM SDP_FINSERV_AM.FACT_FEE_CALCULATION
GROUP BY PERIOD_KEY
HAVING DIFF > 0.01;
-- EXPECTED: 0 rows returned
-- TOLERANCE: €0.01M
```

### TEST-GL-002: OpEx Roll-Up

```
ASSERTION: [2000] = [2100] + [2200] + [2300] + [2400] + [2500]
TOLERANCE: ±€0.01M
FREQUENCY: Monthly
```

### TEST-GL-003: CIR Calculation

```
ASSERTION: CIR = [2000] / [1000]
RANGE: 0.45 ≤ CIR ≤ 0.85 (sanity check — outside this range signals data error)
TOLERANCE: ±0.1%
```

### TEST-GL-004: Compensation Ratio

```
ASSERTION: Comp_Ratio = [2100] / [1000]
RANGE: 0.25 ≤ Comp_Ratio ≤ 0.65
TOLERANCE: ±0.1%
```

### TEST-GL-005: Gross Margin

```
ASSERTION: Gross_Margin = ([1000] - [2000D]) / [1000]
RANGE: 0.55 ≤ Gross_Margin ≤ 0.95
TOLERANCE: ±0.1%
```

### TEST-GL-006: Net Income Waterfall

```
ASSERTION: [9200] = [1000] - [2000D] - [2000] - [6000] + [8000] - [9100]
TOLERANCE: ±€0.01M
```

---

## AUM Bridge Tests

### TEST-AUM-001: AUM Balance Equation

```sql
-- AUM_End must equal AUM_Begin + all movements
SELECT
    AUM_MOVEMENT_ID,
    AUM_END,
    AUM_BEGIN + MARKET_RETURN_AMOUNT + GROSS_INFLOW_AMOUNT
      - REDEMPTION_AMOUNT + FX_EFFECT_AMOUNT + ADJUSTMENT_AMOUNT
      AS COMPUTED_END,
    ABS(AUM_END - (AUM_BEGIN + MARKET_RETURN_AMOUNT + GROSS_INFLOW_AMOUNT
      - REDEMPTION_AMOUNT + FX_EFFECT_AMOUNT + ADJUSTMENT_AMOUNT)) AS DIFF
FROM SDP_FINSERV_AM.FACT_AUM_MOVEMENT
WHERE DIFF > 0.01;
-- EXPECTED: 0 rows returned
```

### TEST-AUM-002: Monthly Chain Continuity

```sql
-- AUM_End of month M must equal AUM_Begin of month M+1
SELECT
    a.PERIOD_KEY AS MONTH_END,
    b.PERIOD_KEY AS NEXT_MONTH,
    a.ENTITY_CODE, a.FUND_CODE, a.CLIENT_SEGMENT_CODE,
    a.AUM_END, b.AUM_BEGIN,
    ABS(a.AUM_END - b.AUM_BEGIN) AS DIFF
FROM SDP_FINSERV_AM.FACT_AUM_MOVEMENT a
JOIN SDP_FINSERV_AM.FACT_AUM_MOVEMENT b
  ON a.ENTITY_CODE = b.ENTITY_CODE
  AND a.FUND_CODE = b.FUND_CODE
  AND a.CLIENT_SEGMENT_CODE = b.CLIENT_SEGMENT_CODE
  AND a.CURRENCY_CODE = b.CURRENCY_CODE
  AND b.PERIOD_KEY = DATEADD(MONTH, 1, a.PERIOD_KEY)
WHERE DIFF > 0.01;
-- EXPECTED: 0 rows returned
```

### TEST-AUM-003: Entity Consolidation

```sql
-- Sum of entity AUM must equal group total
SELECT PERIOD_KEY,
    SUM(AUM_END) AS ENTITY_SUM
FROM SDP_FINSERV_AM.FACT_AUM_MOVEMENT
WHERE ENTITY_CODE != 'AWM Group Holdings'
GROUP BY PERIOD_KEY;
-- Cross-check against group-level AUM
```

### TEST-AUM-004: Net Flow Computation

```
ASSERTION: NET_FLOW_AMOUNT = GROSS_INFLOW_AMOUNT - REDEMPTION_AMOUNT
TOLERANCE: ±€0.01M (per row)
```

### TEST-AUM-005: Non-Negative AUM

```
ASSERTION: AUM_BEGIN >= 0 AND AUM_END >= 0
EXCEPTION: Adjustment records during fund mergers may temporarily show negative on source fund
```

---

## Fee Calculation Tests

### TEST-FEE-001: Management Fee = Avg AUM × Rate

```sql
SELECT
    FEE_CALC_ID,
    MGMT_FEE_AMOUNT,
    AVG_AUM * EFFECTIVE_FEE_RATE_BPS / 10000 / 12 AS COMPUTED_MONTHLY_FEE,
    ABS(MGMT_FEE_AMOUNT - (AVG_AUM * EFFECTIVE_FEE_RATE_BPS / 10000 / 12)) AS DIFF
FROM SDP_FINSERV_AM.FACT_FEE_CALCULATION
WHERE MGMT_FEE_AMOUNT > 0
  AND DIFF > 0.01;
-- EXPECTED: 0 rows returned
```

### TEST-FEE-002: Effective Rate = Base × Discount

```
ASSERTION: EFFECTIVE_FEE_RATE_BPS = BASE_FEE_RATE_BPS × CLIENT_DISCOUNT_FACTOR
TOLERANCE: ±0.01 bps
```

### TEST-FEE-003: Performance Fee HWM Gate

```
ASSERTION: If HWM_ELIGIBLE_FLAG = FALSE then PERF_FEE_AMOUNT = 0
EXCEPTION: None — hard constraint
```

### TEST-FEE-004: Performance Fee Positive Only

```
ASSERTION: PERF_FEE_AMOUNT >= 0
REASON: max(0, Return - Hurdle) ensures no negative performance fees
```

### TEST-FEE-005: Blended Fee Rate Sanity

```
ASSERTION: Σ MGMT_FEE_AMOUNT / Σ AVG_AUM × 10000 BETWEEN 20 AND 120 bps
REASON: Blended rate outside this range signals data error in AM
```

### TEST-FEE-006: Advisory Fee = Mandates × Avg Fee

```
ASSERTION: ADVISORY_FEE_AMOUNT = MANDATE_COUNT × AVG_FEE_PER_MANDATE (÷12 for monthly)
TOLERANCE: ±€0.01M
```

### TEST-FEE-007: Total Fee Cross-Check

```
ASSERTION: TOTAL_FEE_AMOUNT = MGMT_FEE_AMOUNT + PERF_FEE_AMOUNT + ADVISORY_FEE_AMOUNT
TOLERANCE: ±€0.01M
```

---

## Fund Attribution Tests

### TEST-ATTR-001: Attribution Decomposition

```
ASSERTION: ACTIVE_RETURN_PCT = ALLOCATION_EFFECT_PCT + SELECTION_EFFECT_PCT + INTERACTION_EFFECT_PCT
TOLERANCE: ±0.01%
```

### TEST-ATTR-002: Active Return = Portfolio - Benchmark

```
ASSERTION: ACTIVE_RETURN_PCT = PORTFOLIO_RETURN_PCT - BENCHMARK_RETURN_PCT (at fund level)
TOLERANCE: ±0.01%
NOTE: At asset-class level, attribution components may not sum exactly due to rounding
```

### TEST-ATTR-003: Weight Sanity

```
ASSERTION: Σ PORTFOLIO_WEIGHT = 1.00 per fund per period
ASSERTION: Σ BENCHMARK_WEIGHT = 1.00 per fund per period
TOLERANCE: ±0.001
```

### TEST-ATTR-004: Information Ratio Consistency

```
ASSERTION: If TRACKING_ERROR > 0 then INFO_RATIO = ANNUALISED_ACTIVE_RETURN / TRACKING_ERROR
TOLERANCE: ±0.01
```

---

## Regulatory Capital Tests

### TEST-CAP-001: OFR = max(PMC, FOR, K-Factor)

```sql
SELECT REG_CAP_ID,
    OWN_FUNDS_REQUIREMENT,
    GREATEST(PERMANENT_MIN_CAPITAL, FIXED_OVERHEAD_REQ, K_FACTOR_TOTAL) AS COMPUTED_OFR,
    ABS(OWN_FUNDS_REQUIREMENT
      - GREATEST(PERMANENT_MIN_CAPITAL, FIXED_OVERHEAD_REQ, K_FACTOR_TOTAL)) AS DIFF
FROM SDP_FINSERV_AM.FACT_REGULATORY_CAPITAL
WHERE DIFF > 0.01;
-- EXPECTED: 0 rows returned
```

### TEST-CAP-002: K-Factor Total

```
ASSERTION: K_FACTOR_TOTAL = K_AUM_AMOUNT + K_CMH_AMOUNT + K_ASA_AMOUNT + K_CON_AMOUNT
TOLERANCE: ±€0.01M
```

### TEST-CAP-003: Capital Adequacy Ratio

```
ASSERTION: CAPITAL_ADEQUACY_RATIO = TOTAL_OWN_FUNDS / OWN_FUNDS_REQUIREMENT
TOLERANCE: ±0.001
CONSTRAINT: OWN_FUNDS_REQUIREMENT > 0
```

### TEST-CAP-004: Own Funds Surplus

```
ASSERTION: OWN_FUNDS_SURPLUS = TOTAL_OWN_FUNDS - OWN_FUNDS_REQUIREMENT
TOLERANCE: ±€0.01M
```

### TEST-CAP-005: K-AUM Calculation

```
ASSERTION: K_AUM_AMOUNT = AUM_ROLLING_15M_AVG × 0.0002
TOLERANCE: ±€0.1M (due to rolling average window)
SOURCE: AUM from FACT_AUM_MOVEMENT (15-month rolling average)
```

---

## Dimension Integrity Tests

### TEST-DIM-001: Entity Completeness

```
ASSERTION: All ENTITY_CODE values in fact tables exist in dimension-arrays.md LEGAL_ENTITIES
EXCEPTION: 'ALL' is the roll-up token, not stored in fact tables
```

### TEST-DIM-002: Fund Completeness

```
ASSERTION: All FUND_CODE values in fact tables exist in dimension-arrays.md FUND_STRATEGIES
```

### TEST-DIM-003: Share Sums

```
ASSERTION: Σ ENTITY_AUM_SHARES = 1.00
ASSERTION: Σ FUND_AUM_SHARES = 1.00
ASSERTION: Σ CLIENT_AUM_SHARES = 1.00
ASSERTION: Σ CURRENCY_AUM_SHARES = 1.00
TOLERANCE: ±0.001
```

### TEST-DIM-004: Cross-Dimension Matrix Row Sums

```
ASSERTION: Each row in Fund × Client matrix sums to 1.00
ASSERTION: Each row in Entity × Fund matrix sums to 1.00
TOLERANCE: ±0.001
```

---

## Cross-Module Tests

### TEST-XMOD-001: AUM → Fee Linkage

```
ASSERTION: AVG_AUM in FACT_FEE_CALCULATION matches
           (AUM_BEGIN + AUM_END) / 2 from FACT_AUM_MOVEMENT
           for the same entity × fund × client × period
TOLERANCE: ±€0.1M (rounding from daily vs month-end calc)
```

### TEST-XMOD-002: Fee → P&L Linkage

```
ASSERTION: Σ TOTAL_FEE_AMOUNT from FACT_FEE_CALCULATION = [1000] Total Revenue in GL
TOLERANCE: ±€0.1M
```

### TEST-XMOD-003: AUM → Capital Linkage

```
ASSERTION: AUM used for K_AUM calculation aligns with
           15-month rolling average of AUM_END from FACT_AUM_MOVEMENT
TOLERANCE: ±€0.5B (due to rolling window and reporting lag)
```
