-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 — Dynamics 365 GL Mapping Template
-- Maps D365 F&O GeneralJournalAccountEntry (already in Snowflake)
-- to SDP staging format (STG_GL_IMPORT)
--
-- Source: Dynamics 365 Finance & Operations
-- Key tables: GeneralJournalAccountEntry, GeneralJournalEntry,
--             DimensionAttributeValueCombination, MainAccount
-- ═══════════════════════════════════════════════════════════════

SET sdp_source_database = 'D365_RAW';
SET sdp_source_schema   = 'FO';
SET sdp_target_database = 'FDF_MERIDIAN';
SET sdp_ledger_name     = 'USMF';        -- D365 ledger name
SET sdp_posting_cutoff  = '2024-01-01';

CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.STAGING.STG_COA_MAPPING_D365 (
    d365_main_account   VARCHAR(20) NOT NULL,
    d365_account_name   VARCHAR(200),
    sdp_account_id      VARCHAR(50) NOT NULL,
    sdp_account_label   VARCHAR(200),
    mapping_status      VARCHAR(20) DEFAULT 'MAPPED',
    PRIMARY KEY (d365_main_account)
);

CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_D365_GL_MAPPED AS
SELECT
    GJAE.RECID                          AS journal_entry_id,
    GJE.JOURNALNUMBER                   AS document_number,
    GJAE.RECID                          AS line_item,
    TO_CHAR(GJE.ACCOUNTINGDATE, 'YYYY-MM') AS period_key,
    DAVC.DISPLAYVALUE                   AS entity_id,
    COALESCE(MAP.sdp_account_id, 'UNMAPPED_' || MA.MAINACCOUNTID) AS account_id,
    COALESCE(MAP.sdp_account_label, MA.NAME) AS account_label,
    GJAE.ACCOUNTINGCURRENCYAMOUNT       AS amount_functional,
    GJAE.TRANSACTIONCURRENCYAMOUNT      AS amount_transaction,
    GJAE.TRANSACTIONCURRENCYCODE        AS transaction_currency,
    CASE WHEN GJAE.TRANSACTIONCURRENCYAMOUNT != 0
        THEN GJAE.ACCOUNTINGCURRENCYAMOUNT / GJAE.TRANSACTIONCURRENCYAMOUNT
        ELSE 1.0 END                   AS posting_fx_rate,
    DAVC_CC.DISPLAYVALUE                AS cost_center,
    DAVC_BU.DISPLAYVALUE                AS business_unit,
    GJE.JOURNALBATCHNUMBER              AS document_type,
    GJE.ACCOUNTINGDATE                  AS posting_date,
    GJE.CREATEDBY                       AS posted_by,
    CASE WHEN MAP.sdp_account_id IS NOT NULL THEN 'MAPPED' ELSE 'UNMAPPED' END AS mapping_status,
    FALSE                               AS is_statistical,
    'D365'                              AS source_system,
    CURRENT_TIMESTAMP()                 AS loaded_at
FROM IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.GENERALJOURNALACCOUNTENTRY') GJAE
JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.GENERALJOURNALENTRY') GJE
    ON GJAE.GENERALJOURNALENTRY = GJE.RECID
JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.MAINACCOUNT') MA
    ON GJAE.MAINACCOUNT = MA.RECID
LEFT JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.DIMENSIONATTRIBUTEVALUECOMBINATION') DAVC
    ON GJAE.LEDGERDIMENSION = DAVC.RECID
LEFT JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.DIMENSIONATTRIBUTEVALUECOMBINATION') DAVC_CC
    ON GJAE.DEFAULTDIMENSION = DAVC_CC.RECID
LEFT JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.DIMENSIONATTRIBUTEVALUECOMBINATION') DAVC_BU
    ON GJAE.DEFAULTDIMENSION = DAVC_BU.RECID
LEFT JOIN FDF_MERIDIAN.STAGING.STG_COA_MAPPING_D365 MAP
    ON MA.MAINACCOUNTID = MAP.d365_main_account
WHERE GJE.LEDGER = (SELECT RECID FROM IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.LEDGER') WHERE NAME = $sdp_ledger_name)
  AND GJE.ACCOUNTINGDATE >= $sdp_posting_cutoff;

CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_D365_BALANCE_CHECK AS
SELECT period_key, entity_id, SUM(amount_functional) AS net_balance,
    CASE WHEN ABS(SUM(amount_functional)) < 0.01 THEN 'PASS' ELSE 'FAIL' END AS balance_check
FROM FDF_MERIDIAN.STAGING.V_D365_GL_MAPPED WHERE mapping_status = 'MAPPED' GROUP BY period_key, entity_id;

CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_D365_UNMAPPED AS
SELECT account_id, account_label, COUNT(*) AS row_count, SUM(ABS(amount_functional)) AS total_amount
FROM FDF_MERIDIAN.STAGING.V_D365_GL_MAPPED WHERE mapping_status = 'UNMAPPED'
GROUP BY account_id, account_label ORDER BY total_amount DESC;

CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.STAGING.PROC_MAPPING_DIAGNOSTIC_D365()
RETURNS VARIANT LANGUAGE SQL EXECUTE AS CALLER
AS
BEGIN
    LET total_rows := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_D365_GL_MAPPED);
    LET mapped_rows := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_D365_GL_MAPPED WHERE mapping_status = 'MAPPED');
    LET unmapped_accounts := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_D365_UNMAPPED);
    LET balance_failures := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_D365_BALANCE_CHECK WHERE balance_check = 'FAIL');
    RETURN OBJECT_CONSTRUCT(
        'source_system', 'D365', 'total_rows', :total_rows, 'mapped_rows', :mapped_rows,
        'unmapped_account_count', :unmapped_accounts, 'balance_check_failures', :balance_failures,
        'mapping_pct', ROUND(:mapped_rows * 100.0 / NULLIF(:total_rows, 0), 1),
        'status', CASE WHEN :unmapped_accounts = 0 AND :balance_failures = 0 THEN 'HEALTHY'
            WHEN :balance_failures = 0 THEN 'WARNING' ELSE 'ERROR' END,
        'diagnostic_timestamp', CURRENT_TIMESTAMP()
    );
END;
