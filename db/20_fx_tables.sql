-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 W1: Multi-Currency Engine — FX Schema
-- Run as FDF_MERIDIAN.APP.FDF_MERIDIAN_APP service role.
-- ═══════════════════════════════════════════════════════════════

-- ── DIM_FX_RATE_TYPE: Rate type dimension ──────────────────────
-- Governs which exchange rate to apply per statement line type.
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.DIM_FX_RATE_TYPE (
    rate_type_id    VARCHAR(20) NOT NULL,        -- 'CLOSING', 'AVERAGE', 'HISTORICAL', 'BUDGET'
    description     VARCHAR(200),
    usage_rule      VARCHAR(500),                -- e.g. 'BS monetary items', 'IS flow items'
    CONSTRAINT pk_dim_fx_rate_type PRIMARY KEY (rate_type_id)
);

INSERT INTO FDF_MERIDIAN.FACTS.DIM_FX_RATE_TYPE (rate_type_id, description, usage_rule)
SELECT column1, column2, column3
FROM VALUES
    ('CLOSING',    'Period-end spot rate',         'BS monetary items (cash, receivables, payables, debt)'),
    ('AVERAGE',    'Period average rate',           'IS flow items, CF operating/investing/financing'),
    ('HISTORICAL', 'Rate at origination/acquisition', 'BS non-monetary items (PP&E, inventory at cost, equity)'),
    ('BUDGET',     'Budget/plan rate',              'Plan-locked rates at version creation')
WHERE NOT EXISTS (
    SELECT 1 FROM FDF_MERIDIAN.FACTS.DIM_FX_RATE_TYPE t WHERE t.rate_type_id = column1
);

-- ── FACT_FX_RATE: One row per from/to/type/period ─────────────
-- Supports triangulation via pivot currency when no direct rate exists.
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_FX_RATE (
    rate_id         VARCHAR(50) NOT NULL,         -- '{from}_{to}_{type}_{period}'
    from_currency   VARCHAR(3) NOT NULL,          -- ISO 4217
    to_currency     VARCHAR(3) NOT NULL,          -- ISO 4217
    rate_type_id    VARCHAR(20) NOT NULL,          -- FK to DIM_FX_RATE_TYPE
    period_key      VARCHAR(7) NOT NULL,           -- 'YYYY-MM'
    rate            NUMBER(18,8) NOT NULL,
    inverse_rate    NUMBER(18,8) NOT NULL,
    source          VARCHAR(50) DEFAULT 'MANUAL',  -- 'MANUAL', 'ECB', 'BLOOMBERG', 'BUDGET'
    loaded_at       TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    loaded_by       VARCHAR(100) DEFAULT CURRENT_USER(),
    CONSTRAINT pk_fact_fx_rate PRIMARY KEY (rate_id),
    CONSTRAINT fk_fx_rate_type FOREIGN KEY (rate_type_id)
        REFERENCES FDF_MERIDIAN.FACTS.DIM_FX_RATE_TYPE(rate_type_id)
);

-- Clustering key for calc engine lookups (Snowflake equivalent of index)
ALTER TABLE FDF_MERIDIAN.FACTS.FACT_FX_RATE
    CLUSTER BY (from_currency, to_currency, rate_type_id, period_key);

-- ── FACT_CTA_ENTRY: Currency Translation Adjustment tracking ──
-- Records CTA per entity/period/account for BS translation differences.
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_CTA_ENTRY (
    cta_id              VARCHAR(50) NOT NULL,
    version_id          VARCHAR(50) NOT NULL,
    entity_id           VARCHAR(50) NOT NULL,
    period_key          VARCHAR(7) NOT NULL,       -- 'YYYY-MM'
    account_id          VARCHAR(50) NOT NULL,       -- BS account being translated
    local_amount        NUMBER(18,2),
    translated_amount   NUMBER(18,2),
    cta_amount          NUMBER(18,2),               -- = translated - (local × prior rate)
    rate_type_used      VARCHAR(20),
    from_currency       VARCHAR(3),
    to_currency         VARCHAR(3),
    rate_applied        NUMBER(18,8),
    created_at          TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    CONSTRAINT pk_fact_cta_entry PRIMARY KEY (cta_id)
);

ALTER TABLE FDF_MERIDIAN.FACTS.FACT_CTA_ENTRY
    CLUSTER BY (version_id, entity_id, period_key);

-- ── FACT_REVALUATION_ENTRY: Monetary BS item revaluation ──────
-- Records FX revaluation gains/losses when closing rates change.
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_REVALUATION_ENTRY (
    reval_id            VARCHAR(50) NOT NULL,
    version_id          VARCHAR(50) NOT NULL,
    entity_id           VARCHAR(50) NOT NULL,
    period_key          VARCHAR(7) NOT NULL,
    account_id          VARCHAR(50) NOT NULL,       -- monetary BS account
    original_local      NUMBER(18,2),
    original_rate       NUMBER(18,8),
    closing_rate        NUMBER(18,8),
    reval_gain_loss     NUMBER(18,2),               -- P&L impact
    created_at          TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    CONSTRAINT pk_fact_reval_entry PRIMARY KEY (reval_id)
);

ALTER TABLE FDF_MERIDIAN.FACTS.FACT_REVALUATION_ENTRY
    CLUSTER BY (version_id, entity_id, period_key);
