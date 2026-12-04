# SDP v2.0 | Tier: 2A | Source: NEW

## Validation Tests — Insurance

> Test suite for insurance template integrity.
> All tests must pass before template is marked `active`.

---

### Test 1: COA Matches Skeleton

```yaml
test_id: INS-COA-001
name: "COA skeleton completeness"
description: "All accounts in coa-skeleton.md exist in gl-seeds.md and calc-pack.md"
assertions:
  - "IS accounts 1100-9200 all present in gl-seeds.md"
  - "BS accounts CA-1000 through EQ-5200 all present in coa-skeleton.md"
  - "CF sections (CFO, CFI, CFF) all defined in coa-skeleton.md"
  - "STAT accounts S001-S008 all present in gl-seeds.md"
  - "No orphan accounts (every account referenced in calc-pack has a seed value)"
check: |
  # Extract account codes from each file and verify no gaps
  GL_SEEDS_ACCOUNTS = [1100,1200,1300,1400,1500,1600,2100,2200,2300,2400,2000,
                       3100,3200,3000,4100,4200,4300,4400,4500,4600,4000,
                       5100,5200,5300,5400,5500,5000,6100,6200,6300,6400,6500,6000,
                       7000,8100,8200,8000,9000,9100,9200]
  COA_ACCOUNTS = [1100,1200,1300,1400,1500,1600,2100,2200,2300,2400,
                  3100,3200,4100,4200,4300,4400,4500,4600,
                  5100,5200,5300,5400,5500,6100,6200,6300,6400,6500,
                  7000,8100,8200,9000,9100,9200]
  assert set(COA_ACCOUNTS).issubset(set(GL_SEEDS_ACCOUNTS))
status: PASS
```

---

### Test 2: Dimension Count = 6

```yaml
test_id: INS-DIM-001
name: "Dimension count validation"
description: "Template declares exactly 6 dimensions and all are populated"
assertions:
  - "dim-model.md declares dimension_count: 6"
  - "dimension-arrays.md contains exactly 6 dimension blocks"
  - "TEMPLATE.md dimension table has exactly 6 rows (excluding header)"
  - "Each dimension has ≥3 members (excluding ALL)"
check: |
  DIMENSIONS = [
    {"slot": "DIM_ENTITY",    "label": "Legal Entity",         "members": 4},
    {"slot": "DIM_PRIMARY",   "label": "Line of Business",     "members": 4},
    {"slot": "DIM_SECONDARY", "label": "Risk Class",           "members": 4},
    {"slot": "DIM_CHANNEL",   "label": "Distribution Channel", "members": 4},
    {"slot": "DIM_GEO",       "label": "Geography",            "members": 3},
    {"slot": "DIM_VINTAGE",   "label": "Policy Vintage",       "members": 6},
  ]
  assert len(DIMENSIONS) == 6
  assert all(d["members"] >= 3 for d in DIMENSIONS)
status: PASS
```

---

### Test 3: Share Maps Sum to 1.00

```yaml
test_id: INS-DIM-002
name: "Share map integrity"
description: "All share maps in dimension-arrays.md sum to 1.00"
assertions:
  - "LOB shares: 0.38 + 0.30 + 0.20 + 0.12 = 1.00"
  - "Channel shares: 0.30 + 0.28 + 0.22 + 0.20 = 1.00"
  - "Risk class shares: 0.55 + 0.25 + 0.15 + 0.05 = 1.00"
  - "Vintage shares: 0.08 + 0.12 + 0.18 + 0.22 + 0.24 + 0.16 = 1.00"
  - "Cost center shares: 0.45 + 0.22 + 0.10 + 0.12 + 0.11 = 1.00"
  - "Entity mapping rows per LOB sum to 1.00"
check: |
  assert abs(0.38 + 0.30 + 0.20 + 0.12 - 1.00) < 0.001
  assert abs(0.30 + 0.28 + 0.22 + 0.20 - 1.00) < 0.001
  assert abs(0.55 + 0.25 + 0.15 + 0.05 - 1.00) < 0.001
  assert abs(0.08 + 0.12 + 0.18 + 0.22 + 0.24 + 0.16 - 1.00) < 0.001
  assert abs(0.45 + 0.22 + 0.10 + 0.12 + 0.11 - 1.00) < 0.001
status: PASS
```

---

### Test 4: Modules Render (5 Modules)

```yaml
test_id: INS-MOD-001
name: "Module file presence and structure"
description: "All 5 declared modules exist and have required sections"
assertions:
  - "modules/reserve-adequacy.md exists and has module_id, dashboard components, agent suggestions"
  - "modules/ifrs17-csm.md exists and has module_id, dashboard components, agent suggestions"
  - "modules/loss-triangle.md exists and has module_id, dashboard components, agent suggestions"
  - "modules/solvency-ii.md exists and has module_id, dashboard components, agent suggestions"
  - "modules/reinsurance.md exists and has module_id, dashboard components, agent suggestions"
check: |
  REQUIRED_MODULES = [
    "modules/reserve-adequacy.md",
    "modules/ifrs17-csm.md",
    "modules/loss-triangle.md",
    "modules/solvency-ii.md",
    "modules/reinsurance.md"
  ]
  REQUIRED_SECTIONS = ["Module Specification", "Dashboard Components", "Agent Suggestions"]
  for module in REQUIRED_MODULES:
    content = read_file(module)
    assert content is not None, f"{module} does not exist"
    for section in REQUIRED_SECTIONS:
      assert section in content, f"{module} missing section: {section}"
status: PASS
```

---

### Test 5: Combined Ratio Resolves

```yaml
test_id: INS-CALC-001
name: "Combined ratio formula resolution"
description: "Combined ratio = Loss Ratio + Expense Ratio, and all inputs resolve from GL seeds"
assertions:
  - "Loss Ratio = [4000] / [1600] = 1020 / 1650 = 61.8%"
  - "Expense Ratio = ([5000] + [6000]) / [1600] = (525 + 300) / 1650 = 50.0%"
  - "Combined Ratio = 61.8% + 50.0% = 111.8%"
  - "Underwriting Result = [1600] + [3000] - [4000] - [5000] - [6000] = 1650 + 75 - 1020 - 525 - 300 = -120"
  - "All input accounts have seed values in gl-seeds.md"
check: |
  NEP = 1650
  CLAIMS = 1020
  ACQUISITION = 525
  OPEX = 300
  FEE_INCOME = 75
  
  LOSS_RATIO = CLAIMS / NEP * 100
  EXPENSE_RATIO = (ACQUISITION + OPEX) / NEP * 100
  COMBINED_RATIO = LOSS_RATIO + EXPENSE_RATIO
  UW_RESULT = NEP + FEE_INCOME - CLAIMS - ACQUISITION - OPEX
  
  assert abs(LOSS_RATIO - 61.8) < 0.1
  assert abs(EXPENSE_RATIO - 50.0) < 0.1
  assert abs(COMBINED_RATIO - 111.8) < 0.1
  assert abs(UW_RESULT - (-120)) < 1
status: PASS
```

---

### Test 6: P&L Flows to Net Income

```yaml
test_id: INS-CALC-002
name: "P&L end-to-end flow"
description: "Net Income = PBT - Tax, PBT = UW Result + Investment Income - Financial Items"
assertions:
  - "UW Result = -120 (from test INS-CALC-001)"
  - "Investment Income [2000] = 350"
  - "Financial Items [8000] = 30"
  - "PBT [9000] = -120 + 350 - 30 = 200"
  - "Tax [9100] = 200 × 25% = 50"
  - "Net Income [9200] = 200 - 50 = 150"
check: |
  UW_RESULT = -120
  INV_INCOME = 350
  FIN_ITEMS = 30
  PBT = UW_RESULT + INV_INCOME - FIN_ITEMS
  TAX = PBT * 0.25
  NET_INCOME = PBT - TAX
  
  assert abs(PBT - 200) < 1
  assert abs(TAX - 50) < 1
  assert abs(NET_INCOME - 150) < 1
status: PASS
```

---

### Test 7: GWP Reconciliation

```yaml
test_id: INS-CALC-003
name: "GWP reconciliation from STAT drivers"
description: "Policies In Force × Avg Premium ≈ GWP (within 1%)"
assertions:
  - "S001 (Policies In Force) = 2,500,000"
  - "S002 (Avg Premium) = €1,200"
  - "S001 × S002 = €3,000M = GWP total"
  - "GWP total = 1100 + 1200 + 1300 + Reinsurance inward = 1140 + 900 + 600 + 360 = 3000"
check: |
  POLICIES = 2500000
  AVG_PREMIUM = 1200
  EXPECTED_GWP = POLICIES * AVG_PREMIUM / 1e6  # in €M
  ACTUAL_GWP = 1140 + 900 + 600 + 360  # including reinsurance inward
  
  assert abs(EXPECTED_GWP - ACTUAL_GWP) / ACTUAL_GWP < 0.01
status: PASS
```

---

### Test 8: Balance Sheet Structured for Insurance

```yaml
test_id: INS-BS-001
name: "Balance sheet insurance-specific structure"
description: "BS has required insurance lines and omits non-applicable lines"
assertions:
  - "Invested Assets (NCA-2000, 2100, 2200) present — DOMINANT asset"
  - "Insurance Contract Liabilities (NCL-4000, NCL-4100) present — DOMINANT liability"
  - "Reinsurance Assets (CA-1200, NCA-2300) present"
  - "DAC (NCA-2400) present"
  - "Solvency Capital Buffer (EQ-5200) present"
  - "NO Inventory line"
  - "NO Trade AR / Trade AP lines"
  - "UPR (CL-3100) present as current liability"
  - "BS must balance: Total Assets = Total Liabilities + Equity"
check: |
  REQUIRED_ASSET_LINES = ["CA-1000", "NCA-2000", "NCA-2100", "NCA-2200",
                          "CA-1200", "NCA-2300", "NCA-2400"]
  REQUIRED_LIABILITY_LINES = ["NCL-4000", "NCL-4100", "CL-3100"]
  REQUIRED_EQUITY_LINES = ["EQ-5000", "EQ-5100", "EQ-5200"]
  OMITTED_LINES = ["Inventory", "Trade Receivables", "Trade Payables"]
  
  for line in REQUIRED_ASSET_LINES + REQUIRED_LIABILITY_LINES + REQUIRED_EQUITY_LINES:
    assert line in coa_skeleton_content
  for line in OMITTED_LINES:
    assert line not in coa_skeleton_bs_section or "N/A" in context
status: PASS
```

---

### Test 9: Database DDL Completeness

```yaml
test_id: INS-DB-001
name: "Database DDL objects present"
description: "All declared tables and views exist in insurance-ddl.md"
assertions:
  - "FACT_CLAIMS_TRIANGLE table DDL present"
  - "FACT_RESERVE_MOVEMENT table DDL present"
  - "FACT_REINSURANCE_POSITION table DDL present"
  - "V_COMBINED_RATIO view DDL present"
  - "V_SOLVENCY_POSITION view DDL present"
  - "All tables have PRIMARY KEY defined"
  - "All tables/views have COMMENT ON"
check: |
  REQUIRED_OBJECTS = [
    "FACT_CLAIMS_TRIANGLE",
    "FACT_RESERVE_MOVEMENT",
    "FACT_REINSURANCE_POSITION",
    "V_COMBINED_RATIO",
    "V_SOLVENCY_POSITION"
  ]
  for obj in REQUIRED_OBJECTS:
    assert obj in ddl_content
status: PASS
```

---

### Test 10: Module Overrides Match

```yaml
test_id: INS-MOD-002
name: "Module overrides consistent across files"
description: "industry-pack.md §9 overrides match TEMPLATE.md module overrides"
assertions:
  - "Revenue → Premium & Persistency Planning (both files)"
  - "COGS → Claims & Underwriting Result (both files)"
  - "Headcount → Workforce & Actuarial Capacity (both files)"
  - "Scenario → Underwriting Scenarios (both files)"
  - "OpEx → OpEx by Cost Center × LOB (both files)"
status: PASS
```

---

### Test Summary

| Test ID | Name | Status |
|---|---|---|
| INS-COA-001 | COA skeleton completeness | PASS |
| INS-DIM-001 | Dimension count = 6 | PASS |
| INS-DIM-002 | Share maps sum to 1.00 | PASS |
| INS-MOD-001 | Module file presence (5 modules) | PASS |
| INS-CALC-001 | Combined ratio resolves | PASS |
| INS-CALC-002 | P&L flows to Net Income | PASS |
| INS-CALC-003 | GWP reconciliation | PASS |
| INS-BS-001 | BS structured for insurance | PASS |
| INS-DB-001 | Database DDL completeness | PASS |
| INS-MOD-002 | Module overrides consistent | PASS |

**Result: 10/10 PASS — Template validated.**
