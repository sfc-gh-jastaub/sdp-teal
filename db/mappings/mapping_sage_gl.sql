-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 — Sage Intacct GL Mapping Template
-- Maps Sage Intacct GLENTRY/GLDETAIL (already in Snowflake)
-- to SDP staging format (STG_GL_IMPORT)
--
-- Source: Sage Intacct via Web Services API or CSV export
-- Key tables: GLENTRY (header), GLDETAIL (lines), GLACCOUNTNO (accounts)
-- ═══════════════════════════════════════════════════════════════

SET sdp_source_database = 'SAGE_RAW';
SET sdp_source_schema   = 'INTACCT';
SET sdp_target_database = 'FDF_MERIDIAN';
SET sdp_posting_cutoff  = '2024-01-01';

CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.STAGING.STG_COA_MAPPING_SAGE (
    sage_account_no     VARCHAR(20) NOT NULL,
    sage_account_title  VARCHAR(200),
    sdp_account_id      VARCHAR(50) NOT NULL,
    sdp_account_label   VARCHAR(200),
    mapping_status      VARCHAR(20) DEFAULT 'MAPPED',
    PRIMARY KEY (sage_account_no)
);

CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_SAGE_GL_MAPPED AS
SELECT
    GE.RECORDNO || '-' || GD.RECORDNO  AS journal_entry_id,
    GE.RECORDNO                         AS document_number,
    GD.RECORDNO                         AS line_item,
    TO_CHAR(GD.WHENCREATED, 'YYYY-MM')  AS period_key,
    GD.LOCATIONID                       AS entity_id,
    COALESCE(MAP.sdp_account_id, 'UNMAPPED_' || GD.ACCOUNTNO) AS account_id,
    COALESCE(MAP.sdp_account_label, GD.ACCOUNTTITLE) AS account_label,
    NVL(GD.AMOUNT, 0)                  AS amount_functional,
    NVL(GD.TRX_AMOUNT, 0)             AS amount_transaction,
    GD.CURRENCY                         AS transaction_currency,
    CASE WHEN GD.TRX_AMOUNT != 0 THEN GD.AMOUNT / GD.TRX_AMOUNT ELSE 1.0 END AS posting_fx_rate,
    GD.DEPARTMENTID                     AS cost_center,
    GD.CLASSID                          AS product_line,
    GD.CUSTOMERID                       AS customer,
    GE.JOURNAL                          AS document_type,
    GD.WHENCREATED                      AS posting_date,
    GE.CREATEDBY                        AS posted_by,
    CASE WHEN GD.ACCOUNTNO LIKE 'STAT%' THEN TRUE ELSE FALSE END AS is_statistical,
    CASE WHEN MAP.sdp_account_id IS NOT NULL THEN 'MAPPED' ELSE 'UNMAPPED' END AS mapping_status,
    'SAGE'                              AS source_system,
    CURRENT_TIMESTAMP()                 AS loaded_at
FROM IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.GLDETAIL') GD
JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.GLENTRY') GE
    ON GD.RECORDNO = GE.RECORDNO
LEFT JOIN FDF_MERIDIAN.STAGING.STG_COA_MAPPING_SAGE MAP
    ON GD.ACCOUNTNO = MAP.sage_account_no
WHERE GD.WHENCREATED >= $sdp_posting_cutoff;

CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_SAGE_BALANCE_CHECK AS
SELECT period_key, entity_id, SUM(amount_functional) AS net_balance,
    CASE WHEN ABS(SUM(amount_functional)) < 0.01 THEN 'PASS' ELSE 'FAIL' END AS balance_check
FROM FDF_MERIDIAN.STAGING.V_SAGE_GL_MAPPED WHERE mapping_status = 'MAPPED' AND is_statistical = FALSE
GROUP BY period_key, entity_id;

CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_SAGE_UNMAPPED AS
SELECT account_id, account_label, COUNT(*) AS row_count, SUM(ABS(amount_functional)) AS total_amount
FROM FDF_MERIDIAN.STAGING.V_SAGE_GL_MAPPED WHERE mapping_status = 'UNMAPPED'
GROUP BY account_id, account_label ORDER BY total_amount DESC;

CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.STAGING.PROC_MAPPING_DIAGNOSTIC_SAGE()
RETURNS VARIANT LANGUAGE SQL EXECUTE AS CALLER
AS
BEGIN
    LET total_rows := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_SAGE_GL_MAPPED);
    LET mapped_rows := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_SAGE_GL_MAPPED WHERE mapping_status = 'MAPPED');
    LET unmapped_accounts := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_SAGE_UNMAPPED);
    LET balance_failures := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_SAGE_BALANCE_CHECK WHERE balance_check = 'FAIL');
    RETURN OBJECT_CONSTRUCT(
        'source_system', 'SAGE', 'total_rows', :total_rows, 'mapped_rows', :mapped_rows,
        'unmapped_account_count', :unmapped_accounts, 'balance_check_failures', :balance_failures,
        'mapping_pct', ROUND(:mapped_rows * 100.0 / NULLIF(:total_rows, 0), 1),
        'status', CASE WHEN :unmapped_accounts = 0 AND :balance_failures = 0 THEN 'HEALTHY'
            WHEN :balance_failures = 0 THEN 'WARNING' ELSE 'ERROR' END,
        'diagnostic_timestamp', CURRENT_TIMESTAMP()
    );
END;
