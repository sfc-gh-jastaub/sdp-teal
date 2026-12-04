-- ═══════════════════════════════════════════════════════════════
-- FDF Meridian: Calc-Definition Layer DDL
-- Run as FDF_MERIDIAN.APP.FDF_MERIDIAN_APP service role.
-- ═══════════════════════════════════════════════════════════════

-- 1. Add missing IS calc-only accounts to DIM_ACCOUNT
--    (Non-operating items, tax, and virtual subtotals like GP/EBITDA/EBIT/EBT/NI
--    that currently only exist in client-side statement-cube.ts)

INSERT INTO FDF_MERIDIAN.FACTS.DIM_ACCOUNT (account_code, account_name, account_type, statement_section, parent_account_code, is_leaf, sign_convention, sort_order, breakback_enabled)
SELECT column1, column2, column3, column4, column5, column6, column7, column8, column9
FROM VALUES
  -- Gross Profit (IS virtual subtotal)
  ('2500', 'Gross Profit',              'IS', 'Profitability', NULL,   FALSE, '+', 37, FALSE),
  -- OpEx excl D&A (IS virtual subtotal — 3000 includes D&A, this is the sub-group without it)
  ('3050', 'OpEx (excl. D&A)',          'IS', 'OpEx',          NULL,   FALSE, '-', 38, FALSE),
  -- EBITDA
  ('3500', 'EBITDA',                    'IS', 'Profitability', NULL,   FALSE, '+', 39, FALSE),
  -- EBIT
  ('3600', 'EBIT (Operating Income)',   'IS', 'Profitability', NULL,   FALSE, '+', 40, FALSE),
  -- Non-Operating section
  ('3700', 'Non-Operating Items',       'IS', 'Non-Operating', NULL,   FALSE, '+', 41, FALSE),
  ('3710', 'Interest Income',           'IS', 'Non-Operating', '3700', TRUE,  '+', 42, FALSE),
  ('3720', 'Interest Expense',          'IS', 'Non-Operating', '3700', TRUE,  '-', 43, FALSE),
  ('3730', 'Other Income / (Expense)',  'IS', 'Non-Operating', '3700', TRUE,  '-', 44, FALSE),
  -- EBT
  ('3800', 'EBT (Pre-tax Income)',      'IS', 'Profitability', NULL,   FALSE, '+', 45, FALSE),
  -- Tax
  ('3850', 'Income Tax Expense',        'IS', 'Tax',           NULL,   TRUE,  '-', 46, FALSE),
  -- Net Income
  ('3900', 'Net Income',                'IS', 'Profitability', NULL,   FALSE, '+', 47, FALSE),
  -- BS totals
  ('5500', 'Total Assets',              'BS', 'Assets',        NULL,   FALSE, '+', 48, FALSE),
  ('7500', 'Total Liabilities',         'BS', 'Liabilities',   NULL,   FALSE, '-', 49, FALSE),
  ('8500', 'Total Liabilities & Equity','BS', 'L+E',           NULL,   FALSE, '-', 50, FALSE),
  -- CF total
  ('9900', 'Net Change in Cash',        'CF', 'Total',         NULL,   FALSE, '+', 51, FALSE)
WHERE NOT EXISTS (
  SELECT 1 FROM FDF_MERIDIAN.FACTS.DIM_ACCOUNT a WHERE a.account_code = column1
);

-- 2. Declarative, editable calc definitions (Anaplan-style line-item logic)
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.DIM_CALC_DEFINITION (
    calc_id            VARCHAR PRIMARY KEY,
    account_code       VARCHAR(20) NOT NULL,        -- FK to DIM_ACCOUNT (target line item)
    expression         VARCHAR(4000) NOT NULL,      -- business-friendly formula, references account_codes / drivers
    depends_on         ARRAY,                       -- [account_code, ...] parents in the calc DAG
    statement_section  VARCHAR(100),                -- IS / BS / CF section for lineage grouping
    calc_version       INT DEFAULT 1,
    rationale          VARCHAR(2000),
    is_active          BOOLEAN DEFAULT TRUE,
    updated_by         VARCHAR DEFAULT CURRENT_USER(),
    updated_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP()
);

-- 3. Immutable audit trail of every change made through the Admin Agent
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.CALC_CHANGE_LOG (
    change_id          VARCHAR PRIMARY KEY,
    calc_id            VARCHAR,
    account_code       VARCHAR(20),
    nl_prompt          VARCHAR(4000),               -- what the user typed
    before_expression  VARCHAR(4000),
    after_expression   VARCHAR(4000),
    before_version     INT,
    after_version      INT,
    validation_result  VARIANT,                     -- output of VALIDATE_CALC_DIFF
    applied_by         VARCHAR,
    applied_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP()
);
