# SDP v2.0 | Tier: 2A | Source: NEW

> SaaS Integrity Tests — Validation test suite for the SaaS / Software industry template.
> Covers COA structure, dimension rendering, module rendering, BS balance,
> ARR waterfall formula, NRR calculation, and Rule of 40.

---

## Test Registry

| # | Test ID | Category | Description | Priority |
|---|---|---|---|---|
| 1 | `TEST-COA-001` | COA Structure | COA matches skeleton — ARR structure present | CRITICAL |
| 2 | `TEST-COA-002` | COA Structure | All GL accounts in range and correctly typed | HIGH |
| 3 | `TEST-DIM-001` | Dimensions | 5 dimensions render correctly | CRITICAL |
| 4 | `TEST-DIM-002` | Dimensions | Dimension members match spec | HIGH |
| 5 | `TEST-MOD-001` | Modules | All 5 SaaS modules render | CRITICAL |
| 6 | `TEST-MOD-002` | Modules | Module KPI cards compute correctly | HIGH |
| 7 | `TEST-BS-001` | Balance Sheet | BS balance: Assets = Liabilities + Equity | CRITICAL |
| 8 | `TEST-BS-002` | Balance Sheet | Deferred revenue correctly split current/non-current | HIGH |
| 9 | `TEST-ARR-001` | ARR Waterfall | ARR waterfall formula resolves | CRITICAL |
| 10 | `TEST-ARR-002` | ARR Waterfall | MRR = Ending ARR / 12 | HIGH |
| 11 | `TEST-NRR-001` | NRR Calculation | NRR formula correct | CRITICAL |
| 12 | `TEST-NRR-002` | NRR Calculation | NRR within valid range (0.85-1.45) | HIGH |
| 13 | `TEST-R40-001` | Rule of 40 | Rule of 40 calculation resolves | HIGH |
| 14 | `TEST-PNL-001` | P&L Chain | P&L chain sums correctly from Revenue to Net Income | CRITICAL |
| 15 | `TEST-CF-001` | Cash Flow | Cash reconciliation: Opening + CFO + CFI + CFF = Closing | HIGH |
| 16 | `TEST-ALLOC-001` | Allocation | Pre-allocated = Post-allocated (zero-sum) | HIGH |
| 17 | `TEST-CAC-001` | Unit Economics | CAC preserved (4100+4200+4300 not reallocated) | HIGH |

---

## Test Definitions

### TEST-COA-001 — COA Matches Skeleton (ARR Structure)

```
DESCRIPTION: Verify that the Chart of Accounts includes the full ARR waterfall
             structure: 1000 (Subscription Revenue) with sub-accounts 1100-1700,
             and that 1300 (Contraction) and 1400 (Churn) are flagged as contra.

PRECONDITION: COA loaded from coa-skeleton.md

ASSERTIONS:
  - Account 1000 exists with type = AGG
  - Account 1100 exists with label containing "New Logo"
  - Account 1200 exists with label containing "Expansion"
  - Account 1300 exists with label containing "Contraction" and sign = contra
  - Account 1400 exists with label containing "Churn" and sign = contra
  - Account 1500 exists with label containing "Professional Services"
  - Account 1600 exists with label containing "Usage" or "Consumption"
  - Account 1700 exists with label containing "License"
  - Formula: [1000] = [1100] + [1200] - [1300] - [1400] + [1500] + [1600] + [1700]

EXPECTED: ALL assertions pass
```

### TEST-COA-002 — GL Account Range and Types

```
DESCRIPTION: Verify all GL accounts are within valid ranges and correctly typed.

ASSERTIONS:
  - Revenue accounts: 1000-1700 (all present)
  - COGS accounts: 2000-2500 (all present)
  - Gross Profit: 3000 (type = FORMULA)
  - OpEx accounts: 4000-4700 (all present)
  - EBITDA: 5000 (type = FORMULA)
  - D&A accounts: 6000-6300 (all present)
  - EBIT: 7000 (type = FORMULA)
  - Financial Items: 8000-8300 (all present)
  - EBT: 9000 (type = FORMULA)
  - Net Income: 9200 (type = FORMULA)
  - STAT accounts: S001-S010 (all present)
  - No duplicate account codes
  - Every INPUT account has a driver or seed value defined

EXPECTED: ALL assertions pass
```

### TEST-DIM-001 — Five Dimensions Render

```
DESCRIPTION: Verify that exactly 5 dimensions are configured and render in the
             filter bar in the correct order.

ASSERTIONS:
  - dimension_count = 5
  - Dimension 1: name = "Legal Entity", config_key = CONFIG.DIM_PRIMARY
  - Dimension 2: name = "Segment", config_key = CONFIG.DIM_TERTIARY
  - Dimension 3: name = "Product Line", config_key = CONFIG.DIM_SECONDARY
  - Dimension 4: name = "Channel", config_key = CONFIG.DIM_CHANNEL
  - Dimension 5: name = "Customer Cohort", config_key = CONFIG.DIM_5
  - Dimension 6: null (unused)
  - Filter bar renders 5 dropdowns in correct position order
  - Each dropdown defaults to "ALL"

EXPECTED: ALL assertions pass
```

### TEST-DIM-002 — Dimension Members Match Spec

```
DESCRIPTION: Verify that dimension members match the spec in dimension-arrays.md.

ASSERTIONS:
  - DIM_PRIMARY members: ["ALL", "NA Inc.", "EMEA Ltd.", "APAC Pte Ltd", "LATAM S.A."]
  - DIM_SECONDARY members: ["ALL", "Platform", "Analytics", "Security", "Premium Support"]
  - DIM_TERTIARY members: ["ALL", "Enterprise", "Mid-Market", "SMB", "Self-Serve"]
  - DIM_CHANNEL members: ["ALL", "Direct Sales", "Partner/Reseller", "PLG/Self-Serve", "Marketplace"]
  - DIM_5 members: ["ALL", "FY2022", "FY2023", "FY2024", "FY2025", "FY2026"]
  - PRODUCT_SHARES sum = 1.00
  - CHANNEL_SPLITS sum = 1.00
  - COST_CENTER_SHARES sum = 1.00
  - Each BU_ENTITY_SHARES row sums to 1.00

EXPECTED: ALL assertions pass
```

### TEST-MOD-001 — All 5 SaaS Modules Render

```
DESCRIPTION: Verify that all 5 SaaS-specific modules render without errors.

ASSERTIONS:
  - Module "arr-waterfall" renders at /arr-waterfall
    - KPI strip: 8 cards visible (Beginning ARR through NRR%)
    - Waterfall chart renders with 6 bars
    - Cohort grid renders with editable cells
  - Module "cohort-retention" renders at /cohort-retention
    - KPI strip: 6 cards visible
    - Retention curve chart renders with cohort lines
    - Cohort matrix grid renders
  - Module "bookings-revenue" renders at /revenue
    - KPI strip: 8 cards visible
    - Funnel chart renders with 5 stages
    - Deal-level grid renders
  - Module "deferred-revenue" renders at /deferred-revenue
    - KPI strip: 8 cards visible
    - DR waterfall chart renders
    - Contract-level grid renders
  - Module "saas-metrics" renders at /unit-economics
    - KPI strip: 8 cards visible
    - Magic number trend chart renders
    - Segment-level grid renders

EXPECTED: ALL modules render, all KPI cards show values, all charts display data
```

### TEST-MOD-002 — Module KPI Cards Compute

```
DESCRIPTION: Verify that KPI card formulas compute correctly with test data.

TEST DATA:
  Beginning ARR = $100M
  New Logo ARR = $20M
  Expansion ARR = $15M
  Contraction = $5M
  Churn = $8M
  S&M Spend = $35M (4100+4200+4300)
  New Logos = 50

ASSERTIONS:
  - Ending ARR = $100M + $20M + $15M - $5M - $8M = $122M
  - Net New ARR = $20M + $15M - $5M - $8M = $22M
  - NRR = ($100M + $15M - $5M - $8M) / $100M = 102%
  - MRR = $122M / 12 = $10.17M
  - Gross Churn = ($5M + $8M) / $100M = 13%
  - CAC = $35M / 50 = $700K
  - Quick Ratio = ($20M + $15M) / ($5M + $8M) = 2.69x

EXPECTED: ALL computed values match expected within +/-0.01
```

### TEST-BS-001 — Balance Sheet Balance

```
DESCRIPTION: Verify that Total Assets = Total Liabilities + Total Equity.

ASSERTIONS:
  - TOTAL_ASSETS = CA + NCA
  - TOTAL_LIABILITIES = CL + NCL
  - TOTAL_EQUITY = EQ
  - TOTAL_ASSETS = TOTAL_LIABILITIES + TOTAL_EQUITY (tolerance: +/-$1)
  - CA-1200 (Inventory) = 0 always (SaaS has no inventory)
  - CL-3100 (Deferred Revenue Current) > 0 for active SaaS company

EXPECTED: BS balances within $1 tolerance; Inventory = 0; DR > 0
```

### TEST-BS-002 — Deferred Revenue Split

```
DESCRIPTION: Verify deferred revenue is correctly split between current and non-current.

ASSERTIONS:
  - CL-3100 (Current DR) = portion to be recognized within 12 months
  - NCL-4100 (Non-Current DR) = portion to be recognized beyond 12 months
  - CL-3100 + NCL-4100 = Total Deferred Revenue
  - CL-3100 >= 0
  - NCL-4100 >= 0
  - For annual-only billing: NCL-4100 = 0 (no multi-year contracts)

EXPECTED: ALL assertions pass
```

### TEST-ARR-001 — ARR Waterfall Formula Resolves

```
DESCRIPTION: Verify the core ARR waterfall formula produces correct results.

FORMULA: ENDING_ARR = BEGINNING_ARR + NEW_LOGO_ARR + EXPANSION_ARR - CONTRACTION - CHURN

ASSERTIONS:
  - For every period: ENDING_ARR(t) = BEGINNING_ARR(t) + movements(t)
  - BEGINNING_ARR(t) = ENDING_ARR(t-1) for all periods after first
  - All movement amounts are non-negative (stored as positive values)
  - ENDING_ARR >= 0 (ARR cannot be negative)
  - NET_NEW_ARR = NEW_LOGO + EXPANSION - CONTRACTION - CHURN

EXPECTED: Formula resolves correctly for all test periods
```

### TEST-ARR-002 — MRR Equals Ending ARR Divided by 12

```
DESCRIPTION: Verify MRR calculation.

FORMULA: MRR = ENDING_ARR / 12

ASSERTIONS:
  - MRR = ENDING_ARR / 12 (tolerance: +/-$1)
  - MRR > 0 for active company
  - MRR x 12 = ENDING_ARR

EXPECTED: MRR calculation correct within $1
```

### TEST-NRR-001 — NRR Formula Correct

```
DESCRIPTION: Verify Net Revenue Retention calculation.

FORMULA: NRR = (BEGINNING_ARR + EXPANSION_ARR - CONTRACTION - CHURN) / BEGINNING_ARR

ASSERTIONS:
  - NRR excludes New Logo ARR (NRR measures existing base only)
  - NRR = 1.0 when expansion exactly offsets contraction + churn
  - NRR > 1.0 when expansion exceeds contraction + churn
  - NRR < 1.0 when contraction + churn exceeds expansion
  - NRR is undefined (NULL) when BEGINNING_ARR = 0

EXPECTED: NRR formula matches definition
```

### TEST-NRR-002 — NRR Within Valid Range

```
DESCRIPTION: Verify NRR stays within plausible range for SaaS.

ASSERTIONS:
  - NRR >= 0.85 (below 85% indicates severe business distress)
  - NRR <= 1.45 (above 145% is exceptional, flag for review)
  - Warn if NRR < 1.00 (installed base shrinking)
  - Warn if NRR > 1.30 (verify data quality)

EXPECTED: NRR within 0.85-1.45 for all seed/demo data
```

### TEST-R40-001 — Rule of 40 Calculation

```
DESCRIPTION: Verify Rule of 40 calculation.

FORMULA: RULE_OF_40 = REVENUE_GROWTH_PCT + FCF_MARGIN_PCT

ASSERTIONS:
  - REVENUE_GROWTH_PCT = (Revenue_Current - Revenue_Prior) / Revenue_Prior x 100
  - FCF_MARGIN_PCT = FCF / Revenue_Current x 100
  - RULE_OF_40 = REVENUE_GROWTH_PCT + FCF_MARGIN_PCT
  - Example: 30% growth + 15% margin = 45 (PASS)
  - Example: 20% growth + 5% margin = 25 (FAIL - below 40)
  - RAG: G > 40, Y 30-40, R < 30

EXPECTED: Calculation resolves; RAG thresholds applied correctly
```

### TEST-PNL-001 — P&L Chain Sums Correctly

```
DESCRIPTION: Verify the full P&L chain from Revenue to Net Income.

ASSERTIONS:
  - [1000] = [1100] + [1200] - [1300] - [1400] + [1500] + [1600] + [1700]
  - [2000] = [2100] + [2200] + [2300] + [2400] + [2500]
  - [3000] = [1000] - [2000]
  - [4000] = [4100] + [4200] + [4300] + [4400] + [4500] + [4600] + [4700]
  - [5000] = [3000] - [4000]
  - [6000] = [6100] + [6200] + [6300]
  - [7000] = [5000] - [6000]
  - [8000] = [8100] - [8200] + [8300]
  - [9000] = [7000] + [8000]
  - [9200] = [9000] - [9100]
  - No account is double-counted
  - Gross Margin % = [3000] / [1000] (target: 68-85%)

EXPECTED: ALL chain formulas resolve correctly
```

### TEST-CF-001 — Cash Reconciliation

```
DESCRIPTION: Verify cash flow reconciliation.

ASSERTIONS:
  - CA-1000(t) = CA-1000(t-1) + CFO + CFI + CFF (tolerance: +/-$1)
  - FCF = CFO - CapEx
  - CFO includes Deferred Revenue change (critical for SaaS)
  - CFI is dominated by capitalized software (minimal physical CapEx)

EXPECTED: Cash balance reconciles within $1
```

### TEST-ALLOC-001 — Allocation Zero-Sum

```
DESCRIPTION: Verify G&A/engineering allocation is zero-sum.

ASSERTIONS:
  - SUM(Pre_Allocated[source_cc]) = SUM(Post_Allocated[all_targets])
  - Variance = Pre - Post = $0 (+/-$1)
  - Allocation drivers sum to 1.0 (revenue 0.45 + FTE 0.35 + ARR 0.20)
  - Each allocation rule target set covers all expected targets

EXPECTED: Zero-sum verified within $1
```

### TEST-CAC-001 — CAC Preserved

```
DESCRIPTION: Verify that CAC accounts (4100+4200+4300) are not reallocated
             away from Sales & Marketing in the allocation engine.

ASSERTIONS:
  - Accounts 4100, 4200, 4300 are excluded from allocation source
  - CAC = [4100] + [4200] + [4300] after allocation = before allocation
  - Only G&A (4600, 4700) and R&D (4400, 4500) are allocated
  - S&M cost centers remain as direct cost

EXPECTED: CAC preserved; S&M not diluted by allocation
```

---

## Test Execution Summary Template

```
╔════════════════════════════════════════════════════════════════╗
║  SaaS Industry Template — Test Execution Report               ║
╠════════════════════════════════════════════════════════════════╣
║  Template:    SAAS                                            ║
║  Tier:        2A (Tier A — Full)                              ║
║  SDP Version: 2.0                                             ║
║  Run Date:    ____________                                    ║
║  Run By:      ____________                                    ║
╠════════════════════════════════════════════════════════════════╣
║  RESULTS                                                       ║
║  ────────────────────────────────────────────────────────────  ║
║  TEST-COA-001  [ PASS / FAIL ]  COA ARR Structure             ║
║  TEST-COA-002  [ PASS / FAIL ]  GL Account Range & Types      ║
║  TEST-DIM-001  [ PASS / FAIL ]  5 Dimensions Render           ║
║  TEST-DIM-002  [ PASS / FAIL ]  Dimension Members Match       ║
║  TEST-MOD-001  [ PASS / FAIL ]  All 5 Modules Render          ║
║  TEST-MOD-002  [ PASS / FAIL ]  KPI Cards Compute             ║
║  TEST-BS-001   [ PASS / FAIL ]  BS Balance                    ║
║  TEST-BS-002   [ PASS / FAIL ]  Deferred Revenue Split        ║
║  TEST-ARR-001  [ PASS / FAIL ]  ARR Waterfall Formula         ║
║  TEST-ARR-002  [ PASS / FAIL ]  MRR = ARR / 12               ║
║  TEST-NRR-001  [ PASS / FAIL ]  NRR Formula                   ║
║  TEST-NRR-002  [ PASS / FAIL ]  NRR Valid Range               ║
║  TEST-R40-001  [ PASS / FAIL ]  Rule of 40                    ║
║  TEST-PNL-001  [ PASS / FAIL ]  P&L Chain                     ║
║  TEST-CF-001   [ PASS / FAIL ]  Cash Reconciliation           ║
║  TEST-ALLOC-001[ PASS / FAIL ]  Allocation Zero-Sum           ║
║  TEST-CAC-001  [ PASS / FAIL ]  CAC Preserved                 ║
║  ────────────────────────────────────────────────────────────  ║
║  Total: 17 tests | Passed: ___ | Failed: ___ | Skipped: ___  ║
╚════════════════════════════════════════════════════════════════╝
```
