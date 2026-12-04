# SDP v2.0 | Tier: 2A | Source: NEW

## Tests — Private Equity

### T1: P&L Chain Integrity

```
TEST: FRE Calculation
  GIVEN: Fee-Related Revenue = $702M, GP OpEx = $475M
  WHEN:  FRE = Fee_Related_Revenue - GP_OpEx
  THEN:  FRE = $227M
  AND:   FRE Margin = $227M / $702M = 32.3%

TEST: DE Calculation
  GIVEN: FRE = $227M, Realized Carry = $380M, GP Co-Invest = $45M,
         Fund Interest = $8M, Carry Comp = $190M
  WHEN:  DE = FRE + Realized_Carry + Co_Invest + Interest - Carry_Comp
  THEN:  DE = $227M + $380M + $45M + $8M - $190M = $470M
  
TEST: Fee-Related Revenue
  GIVEN: Mgmt Fees = $600M, Txn Fees = $85M, Co-Invest Fees = $35M,
         Formation Fees = $12M, Consulting Fees = $28M, Fund OpEx = $58M
  WHEN:  FRR = (600+85+35+12+28) - 58
  THEN:  FRR = $702M
```

---

### T2: Management Fee Step-Down

```
TEST: Investment Period Fee
  GIVEN: Committed Capital = $12B, Fee Rate = 200 bps, Fund Age = 3 years
  WHEN:  fund_age <= investment_period (5 years)
  THEN:  Annual Fee = $12B × 0.0200 = $240M

TEST: Harvest Period Fee
  GIVEN: Invested Capital = $9.6B, Fee Rate = 150 bps, Fund Age = 7 years
  WHEN:  fund_age > investment_period
  THEN:  Annual Fee = $9.6B × 0.0150 = $144M
  AND:   Fee step-down = ($240M - $144M) / $240M = 40% reduction

TEST: Fee Base Switch
  GIVEN: Fund transitions from investment to harvest period
  WHEN:  fund_age crosses investment_period_years
  THEN:  fee_base switches from committed_capital to invested_capital
  AND:   fee_rate switches from investment_rate to harvest_rate
```

---

### T3: Carry Waterfall (European)

```
TEST: Full Waterfall at 2.0x MOIC
  GIVEN: Paid-In = $10B, Total Value = $20B (2.0x), Hurdle = 8%, Carry = 20%
         Fund Life = 7 years, Total Profit = $10B
  WHEN:  European waterfall calculated
  THEN:  Return of Capital = $10B
  AND:   Preferred Return ≈ $7.14B (8% compounded over 7 years)
  AND:   GP Catch-Up ≈ $1.78B (20/80 of preferred)
  AND:   Remaining = $10B - $7.14B - $1.78B = $1.08B
  AND:   GP carry on remaining = $1.08B × 0.20 = $0.22B
  AND:   Total GP Carry = $1.78B + $0.22B = $2.00B
  CHECK: Total GP Carry / Total Profit = $2.00B / $10B = 20% ✓

TEST: Below Hurdle — No Carry
  GIVEN: Paid-In = $10B, Total Value = $14B (1.4x), Hurdle = 8%, 5 years
         Required for hurdle = $10B × 1.08^5 = $14.69B
  WHEN:  Total Value < Hurdle Value
  THEN:  GP Carry = $0
  AND:   All distributions to LP (return of capital + limited profit)
```

---

### T4: TVPI / DPI / RVPI Consistency

```
TEST: TVPI = DPI + RVPI
  GIVEN: Paid-In = $8B, Cumulative Distributions = $5B, Current NAV = $9.4B
  WHEN:  Metrics calculated
  THEN:  TVPI = ($5B + $9.4B) / $8B = 1.80x
  AND:   DPI  = $5B / $8B = 0.625x
  AND:   RVPI = $9.4B / $8B = 1.175x
  CHECK: DPI + RVPI = 0.625 + 1.175 = 1.800 = TVPI ✓

TEST: Mature Fund (fully realized)
  GIVEN: All PortCos exited, NAV = $0
  WHEN:  Fund fully liquidated
  THEN:  RVPI = 0
  AND:   TVPI = DPI
```

---

### T5: NAV Bridge Reconciliation

```
TEST: NAV Bridge Balances
  GIVEN: Beginning NAV = $8.0B, Capital Called = $1.2B,
         Unrealized Gains = $0.6B, Realized Gains = $0.3B,
         Mgmt Fees = $0.16B, Fund Expenses = $0.04B, Distributions = $0.5B
  WHEN:  NAV bridge calculated
  THEN:  Ending NAV = $8.0B + $1.2B + $0.6B + $0.3B - $0.16B - $0.04B - $0.5B
  AND:   Ending NAV = $9.4B
  CHECK: All components sum correctly (±$1K tolerance)

TEST: Fund NAV = Sum of PortCo NAV + Cash
  GIVEN: 10 PortCos with individual NAV shares, Cash = $200M, Liabilities = $50M
  WHEN:  Fund NAV = Σ PortCo NAV + Cash - Liabilities
  THEN:  Fund NAV = sum of FACT_PORTFOLIO_VALUATION.NAV_SHARE + $200M - $50M
```

---

### T6: Capital Call Pacing

```
TEST: Pro-Rata LP Allocation
  GIVEN: Total Call = $500M, LP_A commitment = $100M (20%), LP_B = $400M (80%)
  WHEN:  Pro-rata allocation
  THEN:  LP_A call = $100M, LP_B call = $400M
  CHECK: Σ LP calls = total call ✓

TEST: Drawdown Percentage
  GIVEN: Total Commitment = $12B, Cumulative Called = $7.2B
  WHEN:  pct_drawn calculated
  THEN:  pct_drawn = $7.2B / $12B = 60.0%
  AND:   Uncalled = $12B - $7.2B = $4.8B

TEST: Dry Powder
  GIVEN: 3 active funds with uncalled: $4.8B, $2.1B, $1.5B
  WHEN:  Firm dry powder calculated
  THEN:  Dry Powder = $4.8B + $2.1B + $1.5B = $8.4B
```

---

### T7: J-Curve Breakeven

```
TEST: Breakeven Year Calculation
  GIVEN: Cumulative CF series: Y0=-$2B, Y1=-$3.5B, Y2=-$4.2B, Y3=-$3.8B,
         Y4=-$2.0B, Y5=+$1.5B
  WHEN:  Breakeven interpolated
  THEN:  Breakeven between Y4 and Y5
  AND:   t* = 4 + abs(-$2.0B) / ($1.5B - (-$2.0B)) = 4 + 2.0/3.5 = 4.57 years

TEST: Credit Fund Faster Breakeven
  GIVEN: Credit fund with current income from year 1
  WHEN:  J-curve modeled
  THEN:  Breakeven < 3 years (income offsets fee drag)
```

---

### T8: Dimension Share Sums

```
TEST: Fund AUM Shares Sum to 1.0
  GIVEN: Fund shares from dimension-arrays
  THEN:  0.00 + 0.08 + 0.14 + 0.22 + 0.30 + 0.12 + 0.14 = 1.00 ✓

TEST: Strategy AUM Shares Sum to 1.0
  THEN:  0.42 + 0.22 + 0.08 + 0.18 + 0.10 = 1.00 ✓

TEST: LP Segment Commitment Shares Sum to 1.0
  THEN:  0.35 + 0.22 + 0.13 + 0.15 + 0.08 + 0.07 = 1.00 ✓

TEST: Cross-Dimension Matrix Row Sums
  THEN:  Each Strategy × LP Segment row sums to 1.00 ✓
```

---

### T9: Clawback Reserve

```
TEST: Clawback Exposure Calculation
  GIVEN: Cumulative carry distributed = $50M,
         Carry if recalculated on whole-fund = $35M
  WHEN:  Clawback exposure calculated
  THEN:  Exposure = max(0, $50M - $35M) = $15M
  AND:   Reserve at 30% = $50M × 0.30 = $15M
  CHECK: Reserve >= Exposure ✓

TEST: No Clawback When Whole-Fund > Deal-by-Deal
  GIVEN: Whole-fund carry = $60M, Deal-by-deal distributed = $50M
  WHEN:  Clawback calculated
  THEN:  Exposure = max(0, $50M - $60M) = $0
```

---

### T10: OpEx Allocation Zero-Sum

```
TEST: Shared GP OpEx Allocation
  GIVEN: Occupancy = $28M, allocated by FTE across 5 strategies
         Buyout FTE = 50, Growth = 25, Venture = 10, Infra = 20, Credit = 15
  WHEN:  FTE-weighted allocation
  THEN:  Buyout = $28M × 50/120 = $11.67M
  AND:   Growth = $28M × 25/120 = $5.83M
  AND:   Σ allocated = $28M (zero-sum)
  CHECK: Pre-allocated total = post-allocated total ✓
```
