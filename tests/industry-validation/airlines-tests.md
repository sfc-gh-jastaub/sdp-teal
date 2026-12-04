# SDP v2.0 | Tier: 2A | Source: NEW

## Test Suite — Airlines

### Overview

Validation tests for the Airlines industry template. Covers GL seed integrity, dimension array consistency, calc pack reconciliation, COA structure, and KPI boundary checks.

---

### TEST-01: GL Seed Revenue Totals

```
Test:     Total Revenue [1000] = SUM([1100]..[1900])
Expected: 12,000,000,000
Tolerance: +-0
Status:   REQUIRED

Verify:
  [1100] + [1110] + [1120] + [1130] = 8,880,000,000  (passenger)
  [1200] + [1300] + [1400] + [1500] = 900,000,000     (ancillary)
  [1600] = 960,000,000                                 (cargo)
  [1700] = 780,000,000                                 (loyalty)
  [1800] + [1900] = 480,000,000                        (other)
  SUM = 12,000,000,000
```

---

### TEST-02: GL Seed COGS Totals

```
Test:     Total COGS [2000] = SUM([2100]..[2800])
Expected: 9,480,000,000
Tolerance: +-0
Status:   REQUIRED

Verify:
  Fuel net: 3,420M + (-180M) = 3,240,000,000
  Airport: 1,080M
  Crew: 720M + 540M + 120M = 1,380,000,000
  MRO: 360M + 480M + 240M + 180M = 1,260,000,000
  Ground: 600M
  Fleet dep/lease: 480M + 720M + 240M = 1,440,000,000
  Catering: 360M
  Compensation: 120M
  SUM = 9,480,000,000
```

---

### TEST-03: P&L Chain Integrity

```
Test:     P&L flows correctly from Revenue to Net Income
Expected: Each subtotal = its formula
Tolerance: +-0
Status:   REQUIRED

Verify:
  [3000] = [1000] - [2000] = 12,000M - 9,480M = 2,520M
  [4000] = SUM([4100]..[4600]) = 1,200M
  [5000] = [3000] - [4000] = 2,520M - 1,200M = 1,320M
  [6000] = [6100] + [6200] + [6300] = 120M
  [7000] = [5000] - [6000] = 1,320M - 120M = 1,200M
  [8000] = 60M + (-180M) + (-24M) = -144M
  [9000] = [7000] - [8000] = 1,200M - (-144M) = 1,056M  (note: 7000 + 8000 net)
  [9200] = [9000] - [9100] = 1,056M - 264M = 792M
```

---

### TEST-04: Balance Sheet Balances

```
Test:     Total Assets = Total Liabilities + Equity
Expected: 22,380M = 22,380M
Tolerance: +-0
Status:   REQUIRED

Verify:
  Total Current Assets:      4,020M
  Total Non-Current Assets: 18,360M
  TOTAL ASSETS:             22,380M

  Total Current Liabilities:      7,980M
  Total Non-Current Liabilities: 15,600M
  Total Equity:                  (1,200M)
  TOTAL L&E:                     22,380M
```

---

### TEST-05: Cash Flow Reconciliation

```
Test:     Net Change in Cash = CFO + CFI + CFF
Expected: CFO 2,712M + CFI (-2,040M) + CFF (-960M) = -288M
Tolerance: +-1M (rounding)
Status:   REQUIRED
```

---

### TEST-06: RASK x ASK Ties to Revenue

```
Test:     RASK × ASK ≈ Total Revenue
Expected: RASK(6.67c) × ASK(180,000M) ≈ 12,000M
Tolerance: +-1%
Status:   REQUIRED
Calc:     0.0667 × 180,000 = 12,006M (within tolerance)
```

---

### TEST-07: Load Factor Boundary

```
Test:     Load Factor = RPK / ASK, range 0-100%
Expected: 151,200M / 180,000M = 84.0%
Tolerance: value must be 0-100%
Status:   REQUIRED
```

---

### TEST-08: Dimension Array Shares Sum to 1.0

```
Test:     Each dimension's shares sum to 1.00
Status:   REQUIRED

Verify:
  Route/Network:     0.10 + 0.25 + 0.30 + 0.22 + 0.13 = 1.00  PASS
  Fleet ASK share:   0.35 + 0.55 + 0.05 + 0.05 = 1.00          PASS
  Fleet count share: 0.50 + 0.30 + 0.12 + 0.08 = 1.00          PASS
  Hub ASK share:     0.22 + 0.15 + 0.12 + 0.10 + 0.18 + 0.10 + 0.13 = 1.00  PASS
  Hub dep share:     0.18 + 0.14 + 0.12 + 0.11 + 0.15 + 0.12 + 0.18 = 1.00  PASS
  Cost center share: 0.22 + 0.15 + 0.20 + 0.12 + 0.10 + 0.11 + 0.10 = 1.00  PASS
  Channel splits:    0.38 + 0.22 + 0.25 + 0.15 = 1.00          PASS
  Allocation drivers: 0.30 + 0.25 + 0.25 + 0.20 = 1.00         PASS
```

---

### TEST-09: Network x Entity Cross-Shares

```
Test:     Each network row in cross-share matrix sums to 1.00
Status:   REQUIRED

Verify:
  Transatlantic:       0.45 + 0.40 + 0.05 + 0.10 = 1.00  PASS
  European Short-Haul: 0.80 + 0.05 + 0.05 + 0.10 = 1.00  PASS
  Asia-Pacific:        0.15 + 0.10 + 0.60 + 0.15 = 1.00  PASS
  Middle East:         0.15 + 0.05 + 0.15 + 0.65 = 1.00  PASS
  Domestic:            0.50 + 0.30 + 0.15 + 0.05 = 1.00  PASS
```

---

### TEST-10: HC/Non-HC Split Integrity

```
Test:     Each cost center hc + non_hc = 1.00
Status:   REQUIRED

Verify:
  Distribution:           0.30 + 0.70 = 1.00  PASS
  Sales & Marketing:      0.35 + 0.65 = 1.00  PASS
  Station & Ground Ops:   0.55 + 0.45 = 1.00  PASS
  In-Flight Services:     0.25 + 0.75 = 1.00  PASS
  Insurance & Regulatory: 0.15 + 0.85 = 1.00  PASS
  IT & Digital:           0.60 + 0.40 = 1.00  PASS
  G&A — Corporate:        0.65 + 0.35 = 1.00  PASS
```

---

### TEST-11: KPI Range Validation

```
Test:     All KPIs within airline industry norms
Status:   WARNING (flag if outside range, not hard fail)

Verify:
  RASK:          6.67c  — range 4-12c           PASS
  CASK:          5.93c  — range 3.5-10c         PASS
  CASK-ex-Fuel:  4.13c  — range 2.5-7c          PASS
  Yield:         5.87c  — range 4-10c           PASS
  Load Factor:   84.0%  — range 70-95%          PASS
  EBITDAR Margin: 17.0% — range 10-35%          PASS
  Fuel % OpEx:   30.3%  — range 25-48%          PASS
  DSO:           18 days — range 10-30 days     PASS
  CapEx %:       15.0%  — range 8-18%           PASS
```

---

### TEST-12: Anomaly Template Coverage

```
Test:     6 anomaly templates covering key risk categories
Status:   REQUIRED

Verify:
  anom-fuel-spike:        COGS     — fuel price risk          PRESENT
  anom-load-factor-drop:  Revenue  — demand risk              PRESENT
  anom-yield-compression: Revenue  — pricing risk             PRESENT
  anom-cask-inflation:    OpEx     — cost escalation risk     PRESENT
  anom-fleet-utilization: CapEx    — fleet disruption risk    PRESENT
  anom-ancillary-shortfall: Revenue — ancillary underperform  PRESENT
  Coverage: COGS(1), Revenue(3), OpEx(1), CapEx(1) = 6 total  PASS
```

---

### TEST-13: Module Completeness

```
Test:     5 module files present with required sections
Status:   REQUIRED

Verify:
  modules/route-profitability.md  — Metadata, P&L structure, classification, KPIs  PRESENT
  modules/rask-cask.md            — RASK decomposition, CASK decomposition, spread  PRESENT
  modules/fleet-planning.md       — Inventory, lease-vs-buy, IFRS 16, KPIs         PRESENT
  modules/fuel-hedge.md           — Portfolio model, P&L integration, IFRS 9        PRESENT
  modules/yield-mgmt.md           — Fare classes, yield decomp, LF targeting        PRESENT
```

---

### TEST-14: Seasonality Pattern

```
Test:     Monthly seasonality weights sum to 100%
Expected: 5+5+7+8+9+10+12+12+9+8+6+9 = 100
Tolerance: +-0
Status:   REQUIRED
Result:   100  PASS
```

---

### TEST-15: DDL Object Completeness

```
Test:     All required database objects defined
Status:   REQUIRED

Verify:
  FACT_FLIGHT_ECONOMICS  — fact table with all measures + dims   PRESENT
  FACT_FLEET_PLAN        — fleet inventory fact                  PRESENT
  FACT_FUEL_HEDGE        — hedge portfolio fact                  PRESENT
  V_ROUTE_PROFITABILITY  — route P&L view with classification   PRESENT
  V_RASK_CASK            — unit metric view with decomposition  PRESENT
  Search optimization    — on key filter columns                PRESENT
```
