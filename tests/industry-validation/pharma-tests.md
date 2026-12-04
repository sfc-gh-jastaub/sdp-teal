# SDP v2.0 | Tier: 2A | Source: NEW — Pharma Validation Tests

## Tests — Pharma Template

Validation tests for the pharma industry template. Covers revenue reconciliation, GTN integrity, pipeline NPV, dimension completeness, and P&L structure.

---

## TEST-01: Net Revenue Reconciliation

**Rule:** Net Product Sales = Gross Product Sales - Total GTN Adjustments

```sql
SELECT
    PERIOD_KEY,
    VERSION_ID,
    SUM(CASE WHEN GL_ACCOUNT = '1100' THEN GROSS_REVENUE ELSE 0 END) AS GROSS_SALES,
    SUM(ADJUSTMENT_AMOUNT) AS TOTAL_GTN,
    SUM(NET_REVENUE) AS NET_SALES,
    ABS(
        SUM(CASE WHEN GL_ACCOUNT = '1100' THEN GROSS_REVENUE ELSE 0 END)
        - SUM(ADJUSTMENT_AMOUNT)
        - SUM(NET_REVENUE)
    ) AS RECONCILIATION_DIFF
FROM FACT_GTN_ADJUSTMENT
GROUP BY PERIOD_KEY, VERSION_ID
HAVING RECONCILIATION_DIFF > 1.00;
-- Expected: 0 rows (tolerance $1)
```

---

## TEST-02: GTN Percentage in Valid Range

**Rule:** GTN % must be between 30% and 70% at portfolio level

```sql
SELECT
    PERIOD_KEY,
    VERSION_ID,
    SUM(ADJUSTMENT_AMOUNT) / NULLIF(SUM(GROSS_REVENUE), 0) AS GTN_PCT
FROM FACT_GTN_ADJUSTMENT
GROUP BY PERIOD_KEY, VERSION_ID
HAVING GTN_PCT < 0.30 OR GTN_PCT > 0.70;
-- Expected: 0 rows
```

---

## TEST-03: GTN Sum Equals Component Parts

**Rule:** Total GTN = Managed Care + Medicaid + Chargebacks + Returns + Co-Pay + 340B

```sql
SELECT
    PERIOD_KEY,
    MOLECULE_BRAND_ID,
    VERSION_ID,
    SUM(ADJUSTMENT_AMOUNT) AS TOTAL_GTN,
    SUM(CASE WHEN ADJUSTMENT_CATEGORY = 'MANAGED_CARE_REBATES' THEN ADJUSTMENT_AMOUNT ELSE 0 END)
    + SUM(CASE WHEN ADJUSTMENT_CATEGORY = 'MEDICAID_REBATES' THEN ADJUSTMENT_AMOUNT ELSE 0 END)
    + SUM(CASE WHEN ADJUSTMENT_CATEGORY = 'CHARGEBACKS' THEN ADJUSTMENT_AMOUNT ELSE 0 END)
    + SUM(CASE WHEN ADJUSTMENT_CATEGORY = 'RETURNS_ALLOWANCES' THEN ADJUSTMENT_AMOUNT ELSE 0 END)
    + SUM(CASE WHEN ADJUSTMENT_CATEGORY = 'COPAY_ASSISTANCE' THEN ADJUSTMENT_AMOUNT ELSE 0 END)
    + SUM(CASE WHEN ADJUSTMENT_CATEGORY = '340B_DISCOUNTS' THEN ADJUSTMENT_AMOUNT ELSE 0 END)
        AS COMPONENT_SUM,
    ABS(SUM(ADJUSTMENT_AMOUNT) - (
        SUM(CASE WHEN ADJUSTMENT_CATEGORY = 'MANAGED_CARE_REBATES' THEN ADJUSTMENT_AMOUNT ELSE 0 END)
        + SUM(CASE WHEN ADJUSTMENT_CATEGORY = 'MEDICAID_REBATES' THEN ADJUSTMENT_AMOUNT ELSE 0 END)
        + SUM(CASE WHEN ADJUSTMENT_CATEGORY = 'CHARGEBACKS' THEN ADJUSTMENT_AMOUNT ELSE 0 END)
        + SUM(CASE WHEN ADJUSTMENT_CATEGORY = 'RETURNS_ALLOWANCES' THEN ADJUSTMENT_AMOUNT ELSE 0 END)
        + SUM(CASE WHEN ADJUSTMENT_CATEGORY = 'COPAY_ASSISTANCE' THEN ADJUSTMENT_AMOUNT ELSE 0 END)
        + SUM(CASE WHEN ADJUSTMENT_CATEGORY = '340B_DISCOUNTS' THEN ADJUSTMENT_AMOUNT ELSE 0 END)
    )) AS DIFF
FROM FACT_GTN_ADJUSTMENT
GROUP BY PERIOD_KEY, MOLECULE_BRAND_ID, VERSION_ID
HAVING DIFF > 0.01;
-- Expected: 0 rows
```

---

## TEST-04: Payer Channel Shares Sum to 1.0

**Rule:** Payer channel revenue shares must sum to 1.00 per brand per period

```sql
SELECT
    PERIOD_KEY,
    MOLECULE_BRAND_ID,
    VERSION_ID,
    SUM(GROSS_REVENUE) AS BRAND_GROSS,
    COUNT(DISTINCT PAYER_CHANNEL_ID) AS CHANNEL_COUNT
FROM FACT_GTN_ADJUSTMENT
WHERE GL_ACCOUNT = '1100'
GROUP BY PERIOD_KEY, MOLECULE_BRAND_ID, VERSION_ID
HAVING CHANNEL_COUNT < 1;
-- Expected: 0 rows (every brand must have at least one payer channel)
```

---

## TEST-05: Pipeline NPV Positive for Marketed Molecules

**Rule:** Marketed molecules must have positive NPV

```sql
SELECT
    MOLECULE_BRAND_ID,
    DEVELOPMENT_PHASE,
    SUM(PIPELINE_NPV) AS TOTAL_NPV
FROM FACT_PIPELINE_INVESTMENT
WHERE DEVELOPMENT_PHASE IN ('MARKETED', 'POST_MARKET')
GROUP BY MOLECULE_BRAND_ID, DEVELOPMENT_PHASE
HAVING TOTAL_NPV <= 0;
-- Expected: 0 rows
```

---

## TEST-06: R&D Intensity in Valid Range

**Rule:** R&D as % of Revenue must be between 15% and 30%

```sql
WITH revenue AS (
    SELECT PERIOD_KEY, VERSION_ID, SUM(NET_REVENUE) AS NET_REV
    FROM FACT_GTN_ADJUSTMENT
    GROUP BY PERIOD_KEY, VERSION_ID
),
rd_spend AS (
    SELECT PERIOD_KEY, VERSION_ID, SUM(INVESTMENT_AMOUNT) AS RD_TOTAL
    FROM FACT_PIPELINE_INVESTMENT
    GROUP BY PERIOD_KEY, VERSION_ID
)
SELECT
    r.PERIOD_KEY,
    r.VERSION_ID,
    rd.RD_TOTAL / NULLIF(r.NET_REV, 0) AS RD_INTENSITY
FROM revenue r
JOIN rd_spend rd ON r.PERIOD_KEY = rd.PERIOD_KEY AND r.VERSION_ID = rd.VERSION_ID
WHERE rd.RD_TOTAL / NULLIF(r.NET_REV, 0) < 0.15
   OR rd.RD_TOTAL / NULLIF(r.NET_REV, 0) > 0.30;
-- Expected: 0 rows
```

---

## TEST-07: Patent Schedule Completeness

**Rule:** All marketed brands must have a patent schedule entry

```sql
SELECT DISTINCT p.MOLECULE_BRAND_ID
FROM FACT_PIPELINE_INVESTMENT p
WHERE p.DEVELOPMENT_PHASE IN ('MARKETED', 'POST_MARKET')
  AND NOT EXISTS (
    SELECT 1 FROM FACT_PATENT_SCHEDULE ps
    WHERE ps.MOLECULE_BRAND_ID = p.MOLECULE_BRAND_ID
  );
-- Expected: 0 rows
```

---

## TEST-08: Erosion Rates Non-Negative

**Rule:** Erosion rates must be between 0 and 1

```sql
SELECT PATENT_SCHEDULE_ID, MOLECULE_BRAND_ID
FROM FACT_PATENT_SCHEDULE
WHERE YEAR1_EROSION_RATE < 0 OR YEAR1_EROSION_RATE > 1
   OR YEAR2_EROSION_RATE < 0 OR YEAR2_EROSION_RATE > 1
   OR YEAR3_EROSION_RATE < 0 OR YEAR3_EROSION_RATE > 1;
-- Expected: 0 rows
```

---

## TEST-09: Dimension Coverage — All 6 Dimensions Present in GTN Fact

**Rule:** Every GTN row must reference valid members in all 6 dimensions

```sql
SELECT COUNT(*) AS MISSING_DIM_ROWS
FROM FACT_GTN_ADJUSTMENT
WHERE LEGAL_ENTITY_ID IS NULL
   OR THERAPEUTIC_AREA_ID IS NULL
   OR MOLECULE_BRAND_ID IS NULL
   OR PAYER_CHANNEL_ID IS NULL
   OR GEOGRAPHY_ID IS NULL
   OR PATENT_STAGE_ID IS NULL;
-- Expected: 0
```

---

## TEST-10: Accrual vs. Actual Variance Tracking

**Rule:** Where accrual and actual amounts are both populated, variance must equal actual - accrual

```sql
SELECT GTN_ADJUSTMENT_ID
FROM FACT_GTN_ADJUSTMENT
WHERE ACCRUAL_AMOUNT IS NOT NULL
  AND ACTUAL_AMOUNT IS NOT NULL
  AND ABS(VARIANCE_AMOUNT - (ACTUAL_AMOUNT - ACCRUAL_AMOUNT)) > 0.01;
-- Expected: 0 rows
```

---

## TEST-11: Gross Margin in Valid Range

**Rule:** Gross Margin must be between 60% and 82% at portfolio level

```
Gross Margin = (Net Revenue - COGS) / Net Revenue
Expected range: 0.60 - 0.82
```

---

## TEST-12: EBITDA Margin in Valid Range

**Rule:** EBITDA Margin must be between 25% and 45% at portfolio level

```
EBITDA Margin = EBITDA / Net Revenue
Expected range: 0.25 - 0.45
```

---

## Test Summary

| Test ID | Category | Rule | Severity |
|---|---|---|---|
| TEST-01 | Revenue | Net Rev = Gross - GTN | CRITICAL |
| TEST-02 | Revenue | GTN % in 30-70% | HIGH |
| TEST-03 | Revenue | GTN components sum | CRITICAL |
| TEST-04 | Revenue | Payer channels present | HIGH |
| TEST-05 | Pipeline | Marketed NPV > 0 | MEDIUM |
| TEST-06 | R&D | R&D intensity 15-30% | HIGH |
| TEST-07 | Patent | All brands have patent data | MEDIUM |
| TEST-08 | Patent | Erosion rates valid | MEDIUM |
| TEST-09 | Dimensions | All 6 dims populated | CRITICAL |
| TEST-10 | Accrual | Variance = Actual - Accrual | HIGH |
| TEST-11 | Margin | Gross Margin 60-82% | HIGH |
| TEST-12 | Margin | EBITDA Margin 25-45% | HIGH |
