-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 — NetSuite GL Mapping Template
-- Maps NetSuite TRANSACTION_LINES (already in Snowflake)
-- to SDP staging format (STG_GL_IMPORT)
--
-- Source: NetSuite via SuiteAnalytics Connect (ODBC/JDBC)
-- Key tables: TRANSACTION_LINES, TRANSACTIONS, ACCOUNTS, SUBSIDIARIES
-- ═══════════════════════════════════════════════════════════════

SET sdp_source_database = 'NETSUITE_RAW';
SET sdp_source_schema   = 'ANALYTICS';
SET sdp_target_database = 'FDF_MERIDIAN';
SET sdp_posting_cutoff  = '2024-01-01';

CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.STAGING.STG_COA_MAPPING_NETSUITE (
    netsuite_account_number VARCHAR(20) NOT NULL,
    netsuite_account_name   VARCHAR(200),
    sdp_account_id          VARCHAR(50) NOT NULL,
    sdp_account_label       VARCHAR(200),
    mapping_status          VARCHAR(20) DEFAULT 'MAPPED',
    PRIMARY KEY (netsuite_account_number)
);

CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_NETSUITE_GL_MAPPED AS
SELECT
    TL.TRANSACTION_ID || '-' || TL.TRANSACTION_LINE_ID AS journal_entry_id,
    T.TRANID                            AS document_number,
    TL.TRANSACTION_LINE_ID              AS line_item,
    TO_CHAR(T.TRANDATE, 'YYYY-MM')     AS period_key,
    S.NAME                              AS entity_id,
    COALESCE(MAP.sdp_account_id, 'UNMAPPED_' || A.ACCTNUMBER) AS account_id,
    COALESCE(MAP.sdp_account_label, A.ACCTNAME) AS account_label,
    NVL(TL.DEBIT_AMOUNT, 0) - NVL(TL.CREDIT_AMOUNT, 0) AS amount_functional,
    NVL(TL.DEBIT_FOREIGN_AMOUNT, 0) - NVL(TL.CREDIT_FOREIGN_AMOUNT, 0) AS amount_transaction,
    TL.CURRENCY_ID                      AS transaction_currency,
    TL.EXCHANGE_RATE                    AS posting_fx_rate,
    TL.DEPARTMENT_ID                    AS cost_center,
    TL.CLASS_ID                         AS product_line,
    TL.LOCATION_ID                      AS location,
    T.TRANSACTION_TYPE                  AS document_type,
    T.TRANDATE                          AS posting_date,
    T.CREATED_BY_ID                     AS posted_by,
    CASE WHEN MAP.sdp_account_id IS NOT NULL THEN 'MAPPED' ELSE 'UNMAPPED' END AS mapping_status,
    FALSE                               AS is_statistical,
    'NETSUITE'                          AS source_system,
    CURRENT_TIMESTAMP()                 AS loaded_at
FROM IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.TRANSACTION_LINES') TL
JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.TRANSACTIONS') T
    ON TL.TRANSACTION_ID = T.TRANSACTION_ID
JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.ACCOUNTS') A
    ON TL.ACCOUNT_ID = A.ACCOUNT_ID
JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.SUBSIDIARIES') S
    ON TL.SUBSIDIARY_ID = S.SUBSIDIARY_ID
LEFT JOIN FDF_MERIDIAN.STAGING.STG_COA_MAPPING_NETSUITE MAP
    ON A.ACCTNUMBER = MAP.netsuite_account_number
WHERE T.TRANDATE >= $sdp_posting_cutoff
  AND T.TRANSACTION_TYPE NOT IN ('Journal - Reversing');

CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_NETSUITE_BALANCE_CHECK AS
SELECT period_key, entity_id, SUM(amount_functional) AS net_balance,
    CASE WHEN ABS(SUM(amount_functional)) < 0.01 THEN 'PASS' ELSE 'FAIL' END AS balance_check
FROM FDF_MERIDIAN.STAGING.V_NETSUITE_GL_MAPPED
WHERE mapping_status = 'MAPPED' GROUP BY period_key, entity_id;

CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_NETSUITE_UNMAPPED AS
SELECT account_id, account_label, COUNT(*) AS row_count, SUM(ABS(amount_functional)) AS total_amount
FROM FDF_MERIDIAN.STAGING.V_NETSUITE_GL_MAPPED WHERE mapping_status = 'UNMAPPED'
GROUP BY account_id, account_label ORDER BY total_amount DESC;

CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.STAGING.PROC_MAPPING_DIAGNOSTIC_NETSUITE()
RETURNS VARIANT LANGUAGE SQL EXECUTE AS CALLER
AS
BEGIN
    LET total_rows := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_NETSUITE_GL_MAPPED);
    LET mapped_rows := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_NETSUITE_GL_MAPPED WHERE mapping_status = 'MAPPED');
    LET unmapped_accounts := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_NETSUITE_UNMAPPED);
    LET balance_failures := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_NETSUITE_BALANCE_CHECK WHERE balance_check = 'FAIL');
    RETURN OBJECT_CONSTRUCT(
        'source_system', 'NETSUITE', 'total_rows', :total_rows, 'mapped_rows', :mapped_rows,
        'unmapped_account_count', :unmapped_accounts, 'balance_check_failures', :balance_failures,
        'mapping_pct', ROUND(:mapped_rows * 100.0 / NULLIF(:total_rows, 0), 1),
        'status', CASE WHEN :unmapped_accounts = 0 AND :balance_failures = 0 THEN 'HEALTHY'
            WHEN :balance_failures = 0 THEN 'WARNING' ELSE 'ERROR' END,
        'diagnostic_timestamp', CURRENT_TIMESTAMP()
    );
END;
