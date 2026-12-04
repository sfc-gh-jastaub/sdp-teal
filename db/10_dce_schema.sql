-- ═══════════════════════════════════════════════════════════════════════
-- FDF v3 — Declarative Calculation Engine (DCE) Schema
-- Meridian Spirits Company · FDF_MERIDIAN database
-- Task: v3-dce, Step 1
-- ═══════════════════════════════════════════════════════════════════════

USE DATABASE FDF_MERIDIAN;
USE SCHEMA FACTS;

-- ─── BACKUP (zero-copy clone — rollback to this if DCE causes issues) ─
CREATE SCHEMA IF NOT EXISTS FDF_MERIDIAN.FACTS_BACKUP_PRECALC
  CLONE FDF_MERIDIAN.FACTS IGNORE HYBRID TABLES;
-- Rollback: ALTER SCHEMA FDF_MERIDIAN.FACTS SWAP WITH FDF_MERIDIAN.FACTS_BACKUP_PRECALC;

-- ─── V3 FORMULA STORE ────────────────────────────────────────────────
-- Supersedes DIM_CALC_DEFINITION for V3 (old table preserved as-is)
-- Fallback: account with no active formula row → v2 behaviour (is_leaf→INPUT, !is_leaf→AGG)

CREATE OR REPLACE TABLE FDF_MERIDIAN.FACTS.DIM_ACCOUNT_FORMULA (
    formula_id      VARCHAR PRIMARY KEY,
    account_code    VARCHAR(20) NOT NULL,       -- FK to DIM_ACCOUNT
    version_scope   VARCHAR(30) DEFAULT 'ALL',  -- 'ALL' | specific version id
    calc_type       VARCHAR(20) NOT NULL,        -- 'INPUT'|'AGG'|'FORMULA'|'ALLOCATION'|'TIME'
    expression      VARCHAR(1000),              -- formula string, e.g. "[rev-gross] * [STAT-003]"
    time_operator   VARCHAR(20),                -- 'LAG'|'CUMULATE'|'OPENING_CLOSING' — only for TIME type
    alloc_basis     VARCHAR(200),               -- e.g. "RATIO([rev])" — only for ALLOCATION type
    sort_priority   INT DEFAULT 0,              -- topological tier (0=leaf, N=depends on tier N-1)
    formula_source  VARCHAR(20) DEFAULT 'MANUAL',  -- 'MANUAL'|'AI_SUGGESTED'|'AI_CONFIRMED'
    ai_confidence   FLOAT,                      -- 0.0–1.0 for AI_SUGGESTED rows
    is_active       BOOLEAN DEFAULT TRUE,
    notes           VARCHAR(500),
    updated_by      VARCHAR DEFAULT CURRENT_USER(),
    updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP()
);

-- ─── STAT DRIVER ACCOUNTS ─────────────────────────────────────────────
-- CPG industry drivers — volume, price, rates for driver-based formulas
-- account_type='STAT' keeps them off IS/BS/CF statement faces

-- Add breakback_enabled column to DIM_ACCOUNT if it doesn't exist yet
ALTER TABLE FDF_MERIDIAN.FACTS.DIM_ACCOUNT ADD COLUMN IF NOT EXISTS
    breakback_enabled BOOLEAN DEFAULT FALSE;

-- Insert STAT driver accounts (skip if already exist)
INSERT INTO FDF_MERIDIAN.FACTS.DIM_ACCOUNT
    (account_code, account_name, account_type, statement_section, parent_account_code,
     is_leaf, sign_convention, sort_order, is_active)
SELECT column1, column2, column3, column4, column5, column6, column7, column8, TRUE
FROM VALUES
    ('STAT-001', 'Units Sold (9L Cases)',          'STAT', 'Drivers', NULL, TRUE, 1, 500),
    ('STAT-002', 'Avg Selling Price (EUR/case)',   'STAT', 'Drivers', NULL, TRUE, 1, 501),
    ('STAT-003', 'Trade Spend Pct',                'STAT', 'Drivers', NULL, TRUE, 1, 502),
    ('STAT-004', 'DSO (Days Sales Outstanding)',   'STAT', 'Drivers', NULL, TRUE, 1, 503),
    ('STAT-005', 'DIO (Days Inventory Outstandg)', 'STAT', 'Drivers', NULL, TRUE, 1, 504),
    ('STAT-006', 'DPO (Days Payable Outstanding)', 'STAT', 'Drivers', NULL, TRUE, 1, 505),
    ('STAT-007', 'CapEx Intensity Pct',            'STAT', 'Drivers', NULL, TRUE, 1, 506),
    ('STAT-008', 'Effective Tax Rate',             'STAT', 'Drivers', NULL, TRUE, 1, 507),
    ('STAT-009', 'Depreciation Rate',              'STAT', 'Drivers', NULL, TRUE, 1, 508),
    ('STAT-010', 'Interest Rate on Debt',          'STAT', 'Drivers', NULL, TRUE, 1, 509)
WHERE NOT EXISTS (
    SELECT 1 FROM FDF_MERIDIAN.FACTS.DIM_ACCOUNT a
    WHERE a.account_code = column1
);

-- ─── STAT GL SOURCE ACCOUNTS (for mapping) ───────────────────────────
INSERT INTO FDF_MERIDIAN.FACTS.DIM_GL_ACCOUNT
    (gl_account_code, gl_account_name, gl_account_group, gl_account_type, source_system)
SELECT column1, column2, column3, column4, 'SAP S4HANA'
FROM VALUES
    ('GLS-001', 'Statistical: Units Sold (9L cases)',   'Statistical', 'Statistical'),
    ('GLS-002', 'Statistical: Avg Selling Price',       'Statistical', 'Statistical'),
    ('GLS-003', 'Statistical: Trade Spend Rate',        'Statistical', 'Statistical'),
    ('GLS-004', 'Statistical: DSO Days',                'Statistical', 'Statistical'),
    ('GLS-005', 'Statistical: DIO Days',                'Statistical', 'Statistical'),
    ('GLS-006', 'Statistical: DPO Days',                'Statistical', 'Statistical'),
    ('GLS-007', 'Statistical: CapEx Intensity',         'Statistical', 'Statistical'),
    ('GLS-008', 'Statistical: Effective Tax Rate',      'Statistical', 'Statistical'),
    ('GLS-009', 'Statistical: Depreciation Rate',       'Statistical', 'Statistical'),
    ('GLS-010', 'Statistical: Interest Rate',           'Statistical', 'Statistical')
WHERE NOT EXISTS (
    SELECT 1 FROM FDF_MERIDIAN.FACTS.DIM_GL_ACCOUNT g
    WHERE g.gl_account_code = column1
);

-- ─── MAP STAT GL → STAT PLAN ACCOUNTS ────────────────────────────────
INSERT INTO FDF_MERIDIAN.FACTS.MAP_GL_TO_PLAN
    (mapping_id, gl_account_code, plan_account_code, entity_filter, multiplier, mapping_source)
SELECT column1, column2, column3, 'ALL', 1.0, 'MANUAL'
FROM VALUES
    ('ms-001', 'GLS-001', 'STAT-001'),
    ('ms-002', 'GLS-002', 'STAT-002'),
    ('ms-003', 'GLS-003', 'STAT-003'),
    ('ms-004', 'GLS-004', 'STAT-004'),
    ('ms-005', 'GLS-005', 'STAT-005'),
    ('ms-006', 'GLS-006', 'STAT-006'),
    ('ms-007', 'GLS-007', 'STAT-007'),
    ('ms-008', 'GLS-008', 'STAT-008'),
    ('ms-009', 'GLS-009', 'STAT-009'),
    ('ms-010', 'GLS-010', 'STAT-010')
WHERE NOT EXISTS (
    SELECT 1 FROM FDF_MERIDIAN.FACTS.MAP_GL_TO_PLAN m
    WHERE m.mapping_id = column1
);

COMMIT;
