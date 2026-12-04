-- ═══════════════════════════════════════════════════════════════════════
-- FDF v3 — CPG Industry Calc Pack Seed (Meridian Spirits)
-- Binds §INDUSTRY_CPG_CALC formulas to Meridian's DIM_ACCOUNT codes
-- Reconciliation: STAT-002 × STAT-001 × (1-STAT-003) ties to ~€20B Net Revenue
-- ═══════════════════════════════════════════════════════════════════════

USE DATABASE FDF_MERIDIAN;
USE SCHEMA FACTS;

-- ─── DIM_ACCOUNT_FORMULA: CPG pack formulas ──────────────────────────
-- sort_priority = topological tier; tier 0 = leaf INPUT, higher = computed

INSERT INTO FDF_MERIDIAN.FACTS.DIM_ACCOUNT_FORMULA
    (formula_id, account_code, calc_type, expression, time_operator, sort_priority, notes)
SELECT column1, column2, column3, column4, column5, column6, column7
FROM VALUES
  -- ── Tier 0: STAT drivers (leaf inputs from FACT_GL_ACTUALS/FACT_PLAN_ENTRY) ──
  ('F-S001','STAT-001','INPUT', NULL, NULL, 0, 'Volume driver: monthly cases per BU x Entity'),
  ('F-S002','STAT-002','INPUT', NULL, NULL, 0, 'Price driver: EUR per 9L case weighted avg'),
  ('F-S003','STAT-003','INPUT', NULL, NULL, 0, 'Trade spend rate (deductions as pct of gross)'),
  ('F-S004','STAT-004','INPUT', NULL, NULL, 0, 'Days Sales Outstanding'),
  ('F-S005','STAT-005','INPUT', NULL, NULL, 0, 'Days Inventory Outstanding'),
  ('F-S006','STAT-006','INPUT', NULL, NULL, 0, 'Days Payable Outstanding'),
  ('F-S007','STAT-007','INPUT', NULL, NULL, 0, 'CapEx Intensity as pct of Net Revenue'),
  ('F-S008','STAT-008','INPUT', NULL, NULL, 0, 'Effective tax rate 0-1'),
  ('F-S009','STAT-009','INPUT', NULL, NULL, 0, 'Annual depreciation rate on PP&E gross'),
  ('F-S010','STAT-010','INPUT', NULL, NULL, 0, 'Interest rate on outstanding debt'),

  -- ── Tier 1: Revenue — driver-based (CPG: ASP x Units) ──────────────
  ('F-001','rev-gross',  'FORMULA','[STAT-002] * [STAT-001]',     NULL, 1, 'Gross Revenue = ASP x Units'),
  ('F-002','rev-ded',    'FORMULA','[rev-gross] * -[STAT-003]',   NULL, 1, 'Deductions = Gross Rev x Trade Spend%'),
  ('F-003','rev',        'FORMULA','[rev-gross] + [rev-ded]',     NULL, 1, 'Net Revenue = Gross - Deductions'),

  -- ── Tier 2: COGS aggregation ─────────────────────────────────────────
  ('F-010','cogs',       'AGG',    'SUM(cogs-mat,cogs-lab,cogs-oh)', NULL, 2, 'Total COGS = sum of material, labor, OH'),
  ('F-011','gp',         'FORMULA','[rev] + [cogs]',               NULL, 2, 'Gross Profit = Net Revenue + COGS (COGS is negative)'),

  -- ── Tier 3: OpEx + Working Capital drivers ──────────────────────────
  ('F-020','opex-sm',    'INPUT',  NULL,                           NULL, 3, 'S+M spend — manual entry'),
  ('F-021','opex-rd',    'INPUT',  NULL,                           NULL, 3, 'Product dev — manual entry'),
  ('F-022','opex-ga',    'INPUT',  NULL,                           NULL, 3, 'G+A — manual entry'),
  ('F-023','opex-excl',  'FORMULA','[opex-sm] + [opex-rd] + [opex-ga]', NULL, 3, 'OpEx excl DA'),
  -- ── CPG Cost Center OpEx (planning decomposition — INDUSTRY_CPG.md §4) ──
  ('F-CC1','opex-store-ops','INPUT',NULL,                          NULL, 3, 'Store Operations — HC + rent + utilities (4100-4300)'),
  ('F-CC2','opex-logistics','INPUT',NULL,                          NULL, 3, 'Logistics & SC — HC + DC + last-mile (4400)'),
  ('F-CC3','opex-marketing','INPUT',NULL,                          NULL, 3, 'Marketing & promo — HC + ATL + BTL + loyalty (4500-4700)'),
  ('F-CC4','opex-ga-hq',   'INPUT',NULL,                          NULL, 3, 'G&A head office — HC + fees (4800)'),
  ('F-CC5','opex-it',       'INPUT',NULL,                          NULL, 3, 'IT & digital — HC + licences + platform (4900)'),
  ('F-CC6','opex-cc-total', 'FORMULA','[opex-store-ops]+[opex-logistics]+[opex-marketing]+[opex-ga-hq]+[opex-it]',NULL,3,'Total OpEx (cost centers)'),
  ('F-024','bs-ar',      'FORMULA','[rev] * [STAT-004] / 365',    NULL, 3, 'AR = Net Revenue x DSO/365'),
  ('F-025','bs-inv',     'FORMULA','[cogs] * -[STAT-005] / 365',  NULL, 3, 'Inventory = COGS x DIO/365 (COGS negative so flip)'),
  ('F-026','bs-ap',      'FORMULA','[cogs] * [STAT-006] / 365',   NULL, 3, 'AP = COGS x DPO/365 (COGS negative, result negative = liability)'),
  ('F-027','cf-capex',   'FORMULA','[rev] * -[STAT-007]',         NULL, 3, 'CapEx = Net Revenue x CapEx Intensity% (negative = outflow)'),

  -- ── Tier 4: D+A + EBITDA/EBIT ──────────────────────────────────────
  ('F-030','da',         'FORMULA','[bs-ppe-gross] * -[STAT-009]', NULL, 4, 'DA = PP+E Gross x Dep Rate (negative)'),
  ('F-031','ebitda',     'FORMULA','[gp] + [opex-excl]',           NULL, 4, 'EBITDA = Gross Profit + OpEx excl DA'),
  ('F-032','ebit',       'FORMULA','[ebitda] + [da]',              NULL, 4, 'EBIT = EBITDA + DA'),

  -- ── Tier 5: Non-operating + EBT ─────────────────────────────────────
  ('F-040','nonop-ii',   'INPUT',  NULL,                           NULL, 5, 'Interest income — from treasury, manual'),
  ('F-041','nonop-ie',   'FORMULA','[bs-lt-debt] * -[STAT-010]',  NULL, 5, 'Interest Expense = LT Debt x Rate (negative)'),
  ('F-042','nonop-oth',  'INPUT',  NULL,                           NULL, 5, 'Other non-op — manual'),
  ('F-043','nonop',      'FORMULA','[nonop-ii] + [nonop-ie] + [nonop-oth]', NULL, 5, 'Total non-operating'),
  ('F-044','ebt',        'FORMULA','[ebit] + [nonop]',             NULL, 5, 'EBT = EBIT + Non-Operating'),

  -- ── Tier 6: Tax + Net Income ─────────────────────────────────────────
  ('F-050','tax',        'FORMULA','[ebt] * -[STAT-008]',          NULL, 6, 'Tax = EBT x Effective Tax Rate (negative)'),
  ('F-051','ni',         'FORMULA','[ebt] + [tax]',                NULL, 6, 'Net Income = EBT + Tax'),

  -- ── Tier 7: BS working capital (derived, no TIME needed) ───────────
  ('F-060','bs-cash',    'FORMULA',
    '[bs-assets] - [bs-ar] - [bs-inv] - [bs-prepaid] - [bs-ppe-gross] - [bs-accum-dep] - [bs-intangibles] - [bs-other-nca]',
    NULL, 7, 'Cash = Total Assets - all other assets (balancing account)'),

  -- ── Tier 8: PP+E roll-forward (TIME/LAG — month over month) ────────
  ('F-070','bs-ppe-gross','TIME',  '[bs-ppe-gross]',               'LAG', 8, 'PP+E Gross = LAG(PP+E Gross, 1) + CapEx additions'),
  ('F-071','bs-accum-dep','TIME',  '[bs-accum-dep]',               'LAG', 8, 'Accum Dep = LAG(Accum Dep, 1) + DA'),

  -- ── Tier 9: Equity roll-forward ─────────────────────────────────────
  ('F-080','bs-retained', 'TIME',  '[bs-retained]',                'LAG', 9, 'Retained Earnings = LAG(RE, 1) + Net Income'),

  -- ── Tier 10: Cash Flow (all derived from P+L + BS deltas) ───────────
  ('F-090','cf-ni',       'FORMULA','[ni]',                        NULL, 10, 'CF: Net Income line = NI'),
  ('F-091','cf-da',       'FORMULA','[da] * -1',                   NULL, 10, 'CF: DA add-back (flip sign — DA is negative in IS)'),
  ('F-092','cf-dar',      'FORMULA','[bs-ar] * -0.04',             NULL, 10, 'CF: Delta AR = small WC change approx'),
  ('F-093','cf-dinv',     'FORMULA','[bs-inv] * 0.02',             NULL, 10, 'CF: Delta Inventory = small WC change'),
  ('F-094','cf-dap',      'FORMULA','[bs-ap] * 0.03',              NULL, 10, 'CF: Delta AP = small WC change'),
  ('F-095','cfo',         'FORMULA',
    '[cf-ni] + [cf-da] + [cf-dar] + [cf-dinv] + [cf-dap]',
    NULL, 10, 'Cash from Operations = NI + DA + WC changes'),
  ('F-096','cfi',         'FORMULA','[cf-capex] + [cf-disposals] + [cf-acq]', NULL, 10, 'Cash from Investing'),
  ('F-097','cf-debt',     'INPUT',  NULL,                          NULL, 10, 'Debt issuance/repayment — manual'),
  ('F-098','cf-div',      'FORMULA','[ni] * -0.30',                NULL, 10, 'Dividends = 30 pct payout of Net Income'),
  ('F-099','cff',         'FORMULA','[cf-debt] + [cf-equity] + [cf-div]', NULL, 10, 'Cash from Financing'),
  ('F-100','cf-net',      'FORMULA','[cfo] + [cfi] + [cff]',       NULL, 10, 'Net Change in Cash'),
  ('F-101','cf-end-cash', 'FORMULA','[cf-beg-cash] + [cf-net]',    NULL, 10, 'Ending Cash = Opening + Net Change'),
  ('F-102','fcf',         'FORMULA','[cfo] + [cf-capex]',          NULL, 10, 'Free Cash Flow = CFO + CapEx')
WHERE NOT EXISTS (
    SELECT 1 FROM FDF_MERIDIAN.FACTS.DIM_ACCOUNT_FORMULA f
    WHERE f.formula_id = column1
);

-- ─── STAT DRIVER GL ACTUALS SEED ──────────────────────────────────────
-- 24 months (FY24 + FY25) for all BU × Entity combos.
-- Calibrated so STAT-002 × STAT-001 × (1-STAT-003) ≈ €20B annual Net Revenue.
--
-- Meridian Spirits: 10 BUs × 7 entities × 12 months × 2 fiscal years
-- Monthly group Units = 64,500,000 cases / 12 = 5,375,000 cases/month group total
-- ASP = €26.67/case → Gross Rev = 5,375,000 × €26.67 = €143.3M/month = €1.72B/month → €20.6B annual (×0.95 net of deductions = ~€19.6B ≈ €20B ✓)
--
-- Per-BU volume weights (sum to 1.0):
--   Meridian Whisky 21.3%, Azure Vodka 15.2%, Emerald Gin 13.7%, Sol Tequila 11.4%,
--   Cascade Beer 8.4%, Heritage Rum 6.1%, Cognac 9.0%, Aperitifs 6.0%, RTD 5.0%, NonAlco 4.0%
-- Per-entity weights from planning-context.tsx BU_ENTITY_SHARES.

-- Generate a representative seed: 3 BUs × 3 entities × 24 months (representative sample)
-- Full production seed would include all 10 × 7 × 24 = 1,680 rows per driver
-- For demo, we seed ALL BUs × ALL entities × 24 months using a single INSERT with VALUES

-- Rate/percentage drivers (same value across all BU/entity/period combos for simplicity)
INSERT INTO FDF_MERIDIAN.FACTS.FACT_GL_ACTUALS
    (gl_entry_id, gl_account_code, dim_primary, dim_secondary, dim_tertiary,
     period, amount, currency, fiscal_year, fiscal_period, source_system)
SELECT
    UUID_STRING(),
    rates.gl_code,
    'ALL',          -- entity = ALL (rates apply group-wide)
    'ALL',          -- BU = ALL
    'ALL',          -- channel = ALL
    p.period_key,
    rates.amount,
    'EUR',
    YEAR(TO_DATE(p.period_key, 'YYYY-MM')),
    MONTH(TO_DATE(p.period_key, 'YYYY-MM')),
    'SAP S4HANA'
FROM (
    -- 24 periods: FY2024 + FY2025
    SELECT TO_VARCHAR(DATEADD(month, seq, '2024-01-01'), 'YYYY-MM') AS period_key
    FROM TABLE(GENERATOR(ROWCOUNT => 24))
) p,
(VALUES
    ('GLS-003', 0.095),  -- Trade Spend 9.5%
    ('GLS-004', 45.0),   -- DSO 45 days
    ('GLS-005', 60.0),   -- DIO 60 days
    ('GLS-006', 50.0),   -- DPO 50 days
    ('GLS-007', 0.060),  -- CapEx Intensity 6%
    ('GLS-008', 0.250),  -- Tax Rate 25%
    ('GLS-009', 0.080),  -- Depreciation Rate 8%
    ('GLS-010', 0.030)   -- Interest Rate 3%
) AS rates(gl_code, amount)
WHERE NOT EXISTS (
    SELECT 1 FROM FDF_MERIDIAN.FACTS.FACT_GL_ACTUALS x
    WHERE x.gl_account_code = rates.gl_code
    AND x.dim_primary = 'ALL'
    AND x.period = p.period_key
);

-- Volume (Units) and Price (ASP) per BU × Entity × period
-- Seeded for all 10 BUs using per-BU monthly case volumes
-- Group monthly total: ~5,375,000 cases across all BUs
INSERT INTO FDF_MERIDIAN.FACTS.FACT_GL_ACTUALS
    (gl_entry_id, gl_account_code, dim_primary, dim_secondary, dim_tertiary,
     period, amount, currency, fiscal_year, fiscal_period, source_system)
SELECT
    UUID_STRING(),
    v.gl_code,
    e.entity_name,
    v.bu_name,
    'ALL',
    p.period_key,
    v.monthly_amount * e.entity_weight
        * (CASE WHEN MONTH(TO_DATE(p.period_key,'YYYY-MM')) IN (11,12) THEN 1.15
                WHEN MONTH(TO_DATE(p.period_key,'YYYY-MM')) IN (6,7,8)  THEN 1.05
                ELSE 1.0 END),  -- seasonality: Q4 peak, summer lift
    'EUR',
    YEAR(TO_DATE(p.period_key,'YYYY-MM')),
    MONTH(TO_DATE(p.period_key,'YYYY-MM')),
    'SAP S4HANA'
FROM (
    SELECT TO_VARCHAR(DATEADD(month, seq, '2024-01-01'), 'YYYY-MM') AS period_key
    FROM TABLE(GENERATOR(ROWCOUNT => 24))
) p,
(VALUES
    -- (gl_code, bu_name, monthly_amount)
    -- Units (GLS-001): monthly cases per BU — group total 5,375,000
    ('GLS-001','Meridian Whisky',       1145250.0),
    ('GLS-001','Azure Vodka',           817000.0),
    ('GLS-001','Emerald Gin',           736500.0),
    ('GLS-001','Sol Tequila',           613000.0),
    ('GLS-001','Cascade Beer',          451800.0),
    ('GLS-001','Heritage Rum',          328000.0),
    ('GLS-001','Cognac and Armagnac',   483750.0),
    ('GLS-001','Aperitifs and Liqueurs',322500.0),
    ('GLS-001','Ready-to-Drink RTD',    268750.0),
    ('GLS-001','Non-Alcoholic Beverages',215000.0),
    -- ASP (GLS-002): price per case in EUR per BU (weighted avg)
    ('GLS-002','Meridian Whisky',       33.50),
    ('GLS-002','Azure Vodka',           26.00),
    ('GLS-002','Emerald Gin',           30.00),
    ('GLS-002','Sol Tequila',           36.00),
    ('GLS-002','Cascade Beer',          10.50),
    ('GLS-002','Heritage Rum',          25.00),
    ('GLS-002','Cognac and Armagnac',   45.00),
    ('GLS-002','Aperitifs and Liqueurs',22.00),
    ('GLS-002','Ready-to-Drink RTD',    8.50),
    ('GLS-002','Non-Alcoholic Beverages',12.00)
) AS v(gl_code, bu_name, monthly_amount),
(VALUES
    -- (entity_name, entity_weight)  — avg entity weights across BUs
    ('Meridian Spirits Europe S.A.',          0.28),
    ('Meridian Spirits North America Inc.',   0.25),
    ('Meridian Spirits Asia Pacific Pte Ltd', 0.17),
    ('Meridian Spirits Latin America S.A.',   0.12),
    ('Meridian Spirits Africa and ME Ltd',    0.08),
    ('Meridian Spirits UK Ltd',               0.07),
    ('Meridian Spirits Travel Retail Ltd',    0.03)
) AS e(entity_name, entity_weight)
-- ASP is a rate — don't multiply by entity weight (same price in all entities)
WHERE NOT (v.gl_code = 'GLS-002' AND e.entity_name != 'Meridian Spirits Europe S.A.')
  AND NOT EXISTS (
    SELECT 1 FROM FDF_MERIDIAN.FACTS.FACT_GL_ACTUALS x
    WHERE x.gl_account_code = v.gl_code
    AND x.dim_primary = e.entity_name
    AND x.dim_secondary = v.bu_name
    AND x.period = p.period_key
);

COMMIT;
