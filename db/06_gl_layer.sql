-- ═══════════════════════════════════════════════════════════════════════
-- FDF v3 — GL Source Layer
-- Meridian Spirits Company · FDF_MSP database
-- Source ERP: SAP S/4HANA
-- Run after 01_calc_definition.sql
-- ═══════════════════════════════════════════════════════════════════════

USE DATABASE FDF_MSP;
USE SCHEMA FACTS;

-- ─── PLANNING CHART OF ACCOUNTS ────────────────────────────────────────
-- The target hierarchy: IS → BS → CF

CREATE OR REPLACE TABLE FDF_MSP.FACTS.DIM_ACCOUNT (
    account_code        VARCHAR(20) PRIMARY KEY,
    account_name        VARCHAR(200) NOT NULL,
    account_type        VARCHAR(10) NOT NULL,   -- 'IS' | 'BS' | 'CF'
    statement_section   VARCHAR(100),
    parent_account_code VARCHAR(20),
    is_leaf             BOOLEAN DEFAULT TRUE,
    sign_convention     INT DEFAULT 1,          -- 1=debit-normal, -1=credit-normal
    sort_order          INT,
    is_active           BOOLEAN DEFAULT TRUE,
    created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP(),
    updated_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP()
);

-- ─── SOURCE GL ACCOUNTS (SAP S/4HANA mock) ────────────────────────────

CREATE OR REPLACE TABLE FDF_MSP.FACTS.DIM_GL_ACCOUNT (
    gl_account_code     VARCHAR(30) PRIMARY KEY,
    gl_account_name     VARCHAR(300) NOT NULL,
    gl_account_group    VARCHAR(100),
    gl_account_type     VARCHAR(20),            -- 'P&L' | 'Balance Sheet' | 'Statistical'
    is_active           BOOLEAN DEFAULT TRUE,
    source_system       VARCHAR(50) DEFAULT 'SAP S/4HANA'
);

-- ─── GL → PLANNING ACCOUNT MAPPING ────────────────────────────────────

CREATE OR REPLACE HYBRID TABLE FDF_MSP.FACTS.MAP_GL_TO_PLAN (
    mapping_id          VARCHAR PRIMARY KEY,
    gl_account_code     VARCHAR(30) NOT NULL,
    plan_account_code   VARCHAR(20) NOT NULL,
    entity_filter       VARCHAR(100) DEFAULT 'ALL',
    multiplier          FLOAT DEFAULT 1.0,
    mapping_source      VARCHAR(20) DEFAULT 'MANUAL',  -- 'MANUAL'|'AI_SUGGESTED'|'AI_CONFIRMED'
    ai_confidence       FLOAT,
    mapped_by           VARCHAR DEFAULT CURRENT_USER(),
    mapped_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP(),
    is_active           BOOLEAN DEFAULT TRUE
);

-- ─── MOCK GL ACTUALS ──────────────────────────────────────────────────
-- 24 months of prior-year data from SAP S/4HANA (FY24 + FY25)

CREATE OR REPLACE TABLE FDF_MSP.FACTS.FACT_GL_ACTUALS (
    gl_entry_id         VARCHAR PRIMARY KEY,
    gl_account_code     VARCHAR(30) NOT NULL,
    dim_primary         VARCHAR(100),   -- Legal Entity
    dim_secondary       VARCHAR(100),   -- Business Unit
    dim_tertiary        VARCHAR(100),   -- Channel
    period              VARCHAR(10),    -- 'YYYY-MM'
    amount              FLOAT NOT NULL,
    currency            VARCHAR(3) DEFAULT 'EUR',
    fiscal_year         INT,
    fiscal_period       INT,
    source_system       VARCHAR(50) DEFAULT 'SAP S/4HANA',
    loaded_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP()
);

-- ─── MAPPED ACTUALS VIEW ──────────────────────────────────────────────
-- Bridges source GL data to planning COA for use in Financial Statements

CREATE OR REPLACE VIEW FDF_MSP.FACTS.V_MAPPED_ACTUALS AS
SELECT
    g.period,
    g.fiscal_year,
    g.dim_primary,
    g.dim_secondary,
    g.dim_tertiary,
    m.plan_account_code,
    a.account_name,
    a.account_type,
    a.statement_section,
    SUM(g.amount * m.multiplier) AS mapped_amount
FROM FDF_MSP.FACTS.FACT_GL_ACTUALS g
JOIN FDF_MSP.FACTS.MAP_GL_TO_PLAN m
    ON g.gl_account_code = m.gl_account_code
    AND (m.entity_filter = 'ALL' OR m.entity_filter = g.dim_primary)
    AND m.is_active = TRUE
JOIN FDF_MSP.FACTS.DIM_ACCOUNT a
    ON m.plan_account_code = a.account_code
GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9;

-- ─── DIMENSION MEMBERS ────────────────────────────────────────────────

CREATE OR REPLACE TABLE FDF_MSP.FACTS.DIM_DIMENSION_MEMBER (
    member_id           VARCHAR PRIMARY KEY,
    dimension_name      VARCHAR(50) NOT NULL,   -- 'dim_primary'|'dim_secondary'|'dim_tertiary'
    member_code         VARCHAR(50) NOT NULL,
    member_name         VARCHAR(200) NOT NULL,
    parent_member_id    VARCHAR,
    level_number        INT DEFAULT 1,
    sort_order          INT,
    is_active           BOOLEAN DEFAULT TRUE,
    created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP(),
    updated_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP(),
    UNIQUE (dimension_name, member_code)
);

-- ─── DIMENSION PROPERTY SCHEMA ────────────────────────────────────────

CREATE OR REPLACE HYBRID TABLE FDF_MSP.FACTS.DIM_DIMENSION_PROPERTY_SCHEMA (
    property_id         VARCHAR PRIMARY KEY,
    dimension_name      VARCHAR(50) NOT NULL,
    property_name       VARCHAR(100) NOT NULL,
    property_type       VARCHAR(20) DEFAULT 'TEXT',  -- 'TEXT'|'NUMBER'|'BOOLEAN'|'DATE'|'LIST'
    property_options    VARIANT,
    is_required         BOOLEAN DEFAULT FALSE,
    display_label       VARCHAR(100),
    sort_order          INT,
    created_by          VARCHAR DEFAULT CURRENT_USER(),
    created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP()
);

-- ─── DIMENSION PROPERTY VALUES ────────────────────────────────────────

CREATE OR REPLACE HYBRID TABLE FDF_MSP.FACTS.DIM_DIMENSION_PROPERTY_VALUE (
    value_id            VARCHAR PRIMARY KEY,
    member_id           VARCHAR NOT NULL,
    property_id         VARCHAR NOT NULL,
    value_text          VARCHAR(500),
    value_number        FLOAT,
    value_boolean       BOOLEAN,
    value_date          DATE,
    updated_by          VARCHAR DEFAULT CURRENT_USER(),
    updated_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP(),
    UNIQUE (member_id, property_id)
);

-- ─── REPORT SNAPSHOT TABLE ────────────────────────────────────────────

CREATE OR REPLACE HYBRID TABLE FDF_MSP.FACTS.FACT_REPORT_SNAPSHOT (
    snapshot_id         VARCHAR PRIMARY KEY,
    report_type         VARCHAR(50) NOT NULL,  -- 'IS_VARIANCE'|'IBCS_PNL'|'KPI_DASH'|'OPEX'|'NARRATIVE'
    version_id          INT NOT NULL,
    period              VARCHAR(10),
    dim_primary         VARCHAR(100) DEFAULT 'ALL',
    snapshot_json       VARIANT,
    ai_narrative        VARCHAR(4000),
    created_by          VARCHAR DEFAULT CURRENT_USER(),
    created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP()
);

-- ─── VARIANCE ANOMALY TABLE ───────────────────────────────────────────

CREATE OR REPLACE TABLE FDF_MSP.FACTS.FACT_VARIANCE_ANOMALY (
    anomaly_id          VARCHAR PRIMARY KEY,
    account_code        VARCHAR(20),
    dim_primary         VARCHAR(100),
    period              VARCHAR(10),
    actual_amount       FLOAT,
    expected_amount     FLOAT,
    anomaly_score       FLOAT,
    is_anomaly          BOOLEAN,
    direction           VARCHAR(10),  -- 'HIGH'|'LOW'
    detected_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP()
);

COMMIT;
