-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 — Oracle GL Mapping Template
-- Maps Oracle GL_JE_LINES/GL_JE_HEADERS (already in Snowflake)
-- to SDP staging format (STG_GL_IMPORT)
--
-- Source: Oracle EBS R12 or Oracle Fusion Cloud GL
-- Key tables: GL_JE_HEADERS (journal headers), GL_JE_LINES (journal lines)
-- Also: GL_CODE_COMBINATIONS (flex field decode)
-- ═══════════════════════════════════════════════════════════════

-- ========================================
-- CUSTOMER CONFIGURATION
-- ========================================
SET sdp_source_database = 'ORACLE_RAW';
SET sdp_source_schema   = 'GL';
SET sdp_target_database = 'FDF_MERIDIAN';
SET sdp_target_schema   = 'FACTS';
SET sdp_ledger_id       = '1';            -- primary ledger ID
SET sdp_posting_cutoff  = '2024-01-01';

-- ========================================
-- COA MAPPING TABLE
-- ========================================
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.STAGING.STG_COA_MAPPING_ORACLE (
    oracle_account_code VARCHAR(25) NOT NULL,
    oracle_account_name VARCHAR(200),
    sdp_account_id      VARCHAR(50) NOT NULL,
    sdp_account_label   VARCHAR(200),
    mapping_status      VARCHAR(20) DEFAULT 'MAPPED',
    PRIMARY KEY (oracle_account_code)
);

-- ========================================
-- MAIN MAPPING VIEW
-- ========================================
CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_ORACLE_GL_MAPPED AS
SELECT
    H.JE_HEADER_ID || '-' || L.JE_LINE_NUM AS journal_entry_id,
    H.JE_HEADER_ID                      AS document_number,
    L.JE_LINE_NUM                       AS line_item,
    TO_CHAR(H.DEFAULT_EFFECTIVE_DATE, 'YYYY-MM') AS period_key,
    CC.SEGMENT1                         AS entity_id,
    COALESCE(MAP.sdp_account_id, 'UNMAPPED_' || CC.SEGMENT3) AS account_id,
    COALESCE(MAP.sdp_account_label, L.DESCRIPTION) AS account_label,
    NVL(L.ACCOUNTED_DR, 0) - NVL(L.ACCOUNTED_CR, 0) AS amount_functional,
    NVL(L.ENTERED_DR, 0) - NVL(L.ENTERED_CR, 0)     AS amount_transaction,
    H.CURRENCY_CODE                     AS transaction_currency,
    H.CURRENCY_CONVERSION_RATE          AS posting_fx_rate,
    CC.SEGMENT2                         AS cost_center,
    CC.SEGMENT4                         AS product_line,
    CC.SEGMENT5                         AS intercompany,
    H.JE_CATEGORY                       AS document_type,
    H.DEFAULT_EFFECTIVE_DATE            AS posting_date,
    H.CREATED_BY                        AS posted_by,
    CASE WHEN H.ACCRUAL_REV_JE_HEADER_ID IS NOT NULL THEN TRUE ELSE FALSE END AS is_reversal,
    CASE WHEN MAP.sdp_account_id IS NOT NULL THEN 'MAPPED' ELSE 'UNMAPPED' END AS mapping_status,
    CASE WHEN L.STAT_AMOUNT IS NOT NULL THEN TRUE ELSE FALSE END AS is_statistical,
    'ORACLE'                            AS source_system,
    CURRENT_TIMESTAMP()                 AS loaded_at
FROM IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.GL_JE_LINES') L
JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.GL_JE_HEADERS') H
    ON L.JE_HEADER_ID = H.JE_HEADER_ID
JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.GL_CODE_COMBINATIONS') CC
    ON L.CODE_COMBINATION_ID = CC.CODE_COMBINATION_ID
LEFT JOIN FDF_MERIDIAN.STAGING.STG_COA_MAPPING_ORACLE MAP
    ON CC.SEGMENT3 = MAP.oracle_account_code
WHERE H.LEDGER_ID = $sdp_ledger_id
  AND H.STATUS = 'P'
  AND H.DEFAULT_EFFECTIVE_DATE >= $sdp_posting_cutoff
  AND H.ACCRUAL_REV_JE_HEADER_ID IS NULL;

-- ========================================
-- DATA QUALITY VIEWS
-- ========================================
CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_ORACLE_BALANCE_CHECK AS
SELECT period_key, entity_id,
    SUM(amount_functional) AS net_balance,
    CASE WHEN ABS(SUM(amount_functional)) < 0.01 THEN 'PASS' ELSE 'FAIL' END AS balance_check
FROM FDF_MERIDIAN.STAGING.V_ORACLE_GL_MAPPED
WHERE mapping_status = 'MAPPED' AND is_statistical = FALSE
GROUP BY period_key, entity_id;

CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_ORACLE_UNMAPPED AS
SELECT account_id AS oracle_account, account_label,
    COUNT(*) AS row_count, SUM(ABS(amount_functional)) AS total_amount
FROM FDF_MERIDIAN.STAGING.V_ORACLE_GL_MAPPED
WHERE mapping_status = 'UNMAPPED'
GROUP BY account_id, account_label ORDER BY total_amount DESC;

CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_ORACLE_COMPLETENESS AS
SELECT entity_id, MIN(period_key) AS first_period, MAX(period_key) AS last_period,
    COUNT(DISTINCT period_key) AS periods_present
FROM FDF_MERIDIAN.STAGING.V_ORACLE_GL_MAPPED WHERE mapping_status = 'MAPPED'
GROUP BY entity_id;

-- ========================================
-- DIAGNOSTIC PROCEDURE
-- ========================================
CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.STAGING.PROC_MAPPING_DIAGNOSTIC_ORACLE()
RETURNS VARIANT LANGUAGE SQL EXECUTE AS CALLER
AS
BEGIN
    LET total_rows := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_ORACLE_GL_MAPPED);
    LET mapped_rows := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_ORACLE_GL_MAPPED WHERE mapping_status = 'MAPPED');
    LET unmapped_accounts := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_ORACLE_UNMAPPED);
    LET balance_failures := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_ORACLE_BALANCE_CHECK WHERE balance_check = 'FAIL');
    RETURN OBJECT_CONSTRUCT(
        'source_system', 'ORACLE', 'total_rows', :total_rows, 'mapped_rows', :mapped_rows,
        'unmapped_account_count', :unmapped_accounts, 'balance_check_failures', :balance_failures,
        'mapping_pct', ROUND(:mapped_rows * 100.0 / NULLIF(:total_rows, 0), 1),
        'status', CASE WHEN :unmapped_accounts = 0 AND :balance_failures = 0 THEN 'HEALTHY'
            WHEN :balance_failures = 0 THEN 'WARNING' ELSE 'ERROR' END,
        'diagnostic_timestamp', CURRENT_TIMESTAMP()
    );
END;
