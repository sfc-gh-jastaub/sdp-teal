-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 — SAP GL Mapping Template
-- Maps SAP BSEG/BKPF tables (already in Snowflake via OpenFlow)
-- to SDP staging format (STG_GL_IMPORT)
--
-- Expected source: SAP S/4HANA or ECC general ledger
-- Key tables: BKPF (doc headers), BSEG (doc line items)
-- Also supports: ACDOCA (Universal Journal) if S/4HANA
-- ═══════════════════════════════════════════════════════════════

-- ========================================
-- CUSTOMER CONFIGURATION — edit these values
-- ========================================
SET sdp_source_database = 'SAP_RAW';
SET sdp_source_schema   = 'S4HANA';
SET sdp_target_database = 'FDF_MERIDIAN';
SET sdp_target_schema   = 'FACTS';
SET sdp_leading_ledger  = '0L';           -- SAP ledger ID (0L = leading)
SET sdp_fiscal_variant  = 'K4';           -- fiscal year variant
SET sdp_company_codes   = '''1000'',''2000'',''3000''';  -- company codes to include
SET sdp_posting_cutoff  = '2024-01-01';   -- earliest posting date to import

-- ========================================
-- COA MAPPING TABLE
-- Source SAP account → SDP account code
-- ========================================
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.STAGING.STG_COA_MAPPING_SAP (
    sap_account_code    VARCHAR(10) NOT NULL,
    sap_account_name    VARCHAR(200),
    sdp_account_id      VARCHAR(50) NOT NULL,
    sdp_account_label   VARCHAR(200),
    mapping_status      VARCHAR(20) DEFAULT 'MAPPED',  -- MAPPED, UNMAPPED, EXCLUDED
    notes               VARCHAR(500),
    mapped_by           VARCHAR(100),
    mapped_at           TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    PRIMARY KEY (sap_account_code)
);

-- ========================================
-- MAIN MAPPING VIEW: BKPF + BSEG → STG_GL_IMPORT
-- ========================================
CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_SAP_GL_MAPPED AS
SELECT
    -- Document identification
    BSEG.BUKRS || '-' || BKPF.BELNR || '-' || BKPF.GJAHR || '-' || BSEG.BUZEI
        AS journal_entry_id,
    BKPF.BELNR                          AS document_number,
    BSEG.BUZEI                          AS line_item,

    -- Period mapping: SAP fiscal period → YYYY-MM
    CASE
        WHEN BKPF.MONAT BETWEEN 1 AND 12
        THEN BKPF.GJAHR || '-' || LPAD(BKPF.MONAT, 2, '0')
        ELSE BKPF.GJAHR || '-' || '13'   -- special periods (13-16) map to period 13
    END                                 AS period_key,

    -- Entity mapping: SAP company code → SDP entity
    BSEG.BUKRS                          AS entity_id,

    -- Account mapping: join to COA mapping table
    COALESCE(MAP.sdp_account_id, 'UNMAPPED_' || BSEG.HKONT)
                                        AS account_id,
    COALESCE(MAP.sdp_account_label, BSEG.TXT50)
                                        AS account_label,

    -- Amounts: functional currency (DMBTR) and transaction currency (WRBTR)
    BSEG.DMBTR * CASE WHEN BSEG.SHKZG = 'H' THEN -1 ELSE 1 END
                                        AS amount_functional,
    BSEG.WRBTR * CASE WHEN BSEG.SHKZG = 'H' THEN -1 ELSE 1 END
                                        AS amount_transaction,
    BSEG.PSWBT * CASE WHEN BSEG.SHKZG = 'H' THEN -1 ELSE 1 END
                                        AS amount_group_currency,

    -- Currency codes
    BKPF.WAERS                          AS transaction_currency,
    T001.WAERS                          AS functional_currency,

    -- FX rate used in posting
    BSEG.KURSF                          AS posting_fx_rate,

    -- Dimensions from SAP
    BSEG.GSBER                          AS business_area,
    BSEG.KOSTL                          AS cost_center,
    BSEG.PRCTR                          AS profit_center,
    BSEG.SEGMENT                        AS segment,

    -- Document metadata
    BKPF.BLART                          AS document_type,
    BKPF.BLDAT                          AS document_date,
    BKPF.BUDAT                          AS posting_date,
    BKPF.USNAM                          AS posted_by,
    BKPF.STBLG                          AS reversal_document,

    -- Mapping status
    CASE WHEN MAP.sdp_account_id IS NOT NULL THEN 'MAPPED' ELSE 'UNMAPPED' END
                                        AS mapping_status,

    -- Statistical indicator
    CASE WHEN BSEG.KOART = 'S' THEN TRUE ELSE FALSE END
                                        AS is_statistical,

    -- Data lineage
    'SAP'                               AS source_system,
    CURRENT_TIMESTAMP()                 AS loaded_at

FROM IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.BSEG') BSEG
JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.BKPF') BKPF
    ON  BSEG.BUKRS = BKPF.BUKRS
    AND BSEG.BELNR = BKPF.BELNR
    AND BSEG.GJAHR = BKPF.GJAHR
LEFT JOIN FDF_MERIDIAN.STAGING.STG_COA_MAPPING_SAP MAP
    ON BSEG.HKONT = MAP.sap_account_code
LEFT JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.T001') T001
    ON BSEG.BUKRS = T001.BUKRS
WHERE BKPF.LDGRP = $sdp_leading_ledger                -- leading ledger only
  AND BKPF.BUDAT >= $sdp_posting_cutoff               -- posting date cutoff
  AND BKPF.STBLG IS NULL                               -- exclude reversed documents
;

-- ========================================
-- DATA QUALITY VALIDATION QUERIES
-- ========================================

-- Q1: Trial balance check (debits = credits per period per entity)
-- Expected: delta = 0 for every row
CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_SAP_BALANCE_CHECK AS
SELECT
    period_key,
    entity_id,
    SUM(amount_functional)              AS net_balance,
    SUM(CASE WHEN amount_functional > 0 THEN amount_functional ELSE 0 END) AS total_debits,
    SUM(CASE WHEN amount_functional < 0 THEN ABS(amount_functional) ELSE 0 END) AS total_credits,
    ABS(SUM(amount_functional))         AS balance_delta,
    CASE WHEN ABS(SUM(amount_functional)) < 0.01 THEN 'PASS' ELSE 'FAIL' END AS balance_check
FROM FDF_MERIDIAN.STAGING.V_SAP_GL_MAPPED
WHERE mapping_status = 'MAPPED'
  AND is_statistical = FALSE
GROUP BY period_key, entity_id;

-- Q2: Completeness check (period coverage)
CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_SAP_COMPLETENESS AS
SELECT
    entity_id,
    MIN(period_key)                     AS first_period,
    MAX(period_key)                     AS last_period,
    COUNT(DISTINCT period_key)          AS periods_present,
    DATEDIFF('month',
        TO_DATE(MIN(period_key) || '-01', 'YYYY-MM-DD'),
        TO_DATE(MAX(period_key) || '-01', 'YYYY-MM-DD')
    ) + 1                              AS periods_expected,
    CASE WHEN COUNT(DISTINCT period_key) =
        DATEDIFF('month',
            TO_DATE(MIN(period_key) || '-01', 'YYYY-MM-DD'),
            TO_DATE(MAX(period_key) || '-01', 'YYYY-MM-DD')
        ) + 1
    THEN 'COMPLETE' ELSE 'GAPS' END    AS coverage_status
FROM FDF_MERIDIAN.STAGING.V_SAP_GL_MAPPED
WHERE mapping_status = 'MAPPED'
GROUP BY entity_id;

-- Q3: Unmapped accounts report
CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_SAP_UNMAPPED AS
SELECT
    account_id                          AS sap_account,
    account_label,
    COUNT(*)                            AS row_count,
    SUM(ABS(amount_functional))         AS total_absolute_amount,
    MIN(period_key)                     AS first_period,
    MAX(period_key)                     AS last_period
FROM FDF_MERIDIAN.STAGING.V_SAP_GL_MAPPED
WHERE mapping_status = 'UNMAPPED'
GROUP BY account_id, account_label
ORDER BY total_absolute_amount DESC;

-- Q4: Duplicate detection
CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_SAP_DUPLICATES AS
SELECT
    journal_entry_id,
    COUNT(*)                            AS occurrence_count
FROM FDF_MERIDIAN.STAGING.V_SAP_GL_MAPPED
GROUP BY journal_entry_id
HAVING COUNT(*) > 1;

-- ========================================
-- DIAGNOSTIC PROCEDURE
-- Returns a single-row summary for the integrations dashboard
-- ========================================
CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.STAGING.PROC_MAPPING_DIAGNOSTIC_SAP()
RETURNS VARIANT
LANGUAGE SQL
EXECUTE AS CALLER
AS
BEGIN
    LET total_rows := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_SAP_GL_MAPPED);
    LET mapped_rows := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_SAP_GL_MAPPED WHERE mapping_status = 'MAPPED');
    LET unmapped_rows := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_SAP_GL_MAPPED WHERE mapping_status = 'UNMAPPED');
    LET unmapped_accounts := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_SAP_UNMAPPED);
    LET balance_failures := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_SAP_BALANCE_CHECK WHERE balance_check = 'FAIL');
    LET duplicate_count := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_SAP_DUPLICATES);
    LET first_period := (SELECT MIN(first_period) FROM FDF_MERIDIAN.STAGING.V_SAP_COMPLETENESS);
    LET last_period := (SELECT MAX(last_period) FROM FDF_MERIDIAN.STAGING.V_SAP_COMPLETENESS);
    LET coverage_gaps := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_SAP_COMPLETENESS WHERE coverage_status = 'GAPS');

    RETURN OBJECT_CONSTRUCT(
        'source_system', 'SAP',
        'total_rows', :total_rows,
        'mapped_rows', :mapped_rows,
        'unmapped_rows', :unmapped_rows,
        'unmapped_account_count', :unmapped_accounts,
        'mapping_pct', ROUND(:mapped_rows * 100.0 / NULLIF(:total_rows, 0), 1),
        'balance_check_failures', :balance_failures,
        'duplicate_entries', :duplicate_count,
        'period_coverage', :first_period || ' to ' || :last_period,
        'coverage_gaps', :coverage_gaps,
        'status', CASE
            WHEN :unmapped_rows = 0 AND :balance_failures = 0 AND :duplicate_count = 0 THEN 'HEALTHY'
            WHEN :unmapped_rows > 0 AND :balance_failures = 0 THEN 'WARNING'
            ELSE 'ERROR'
        END,
        'diagnostic_timestamp', CURRENT_TIMESTAMP()
    );
END;
