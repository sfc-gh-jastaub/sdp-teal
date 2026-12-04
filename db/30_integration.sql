-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 W5: Integration Framework — Reverse ETL, Streams, Tasks
-- Run as FDF_MERIDIAN.APP.FDF_MERIDIAN_APP service role.
-- ═══════════════════════════════════════════════════════════════

-- ── API Key Management ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.DIM_API_KEY (
    key_id          VARCHAR(50) NOT NULL,
    key_hash        VARCHAR(64) NOT NULL,            -- SHA-256 hash of the actual key
    display_name    VARCHAR(200),
    scopes          VARIANT,                         -- JSON array of allowed scopes
    created_by      VARCHAR(100),
    created_at      TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    expires_at      TIMESTAMP_NTZ,
    is_active       BOOLEAN DEFAULT TRUE,
    last_used_at    TIMESTAMP_NTZ,
    CONSTRAINT pk_api_key PRIMARY KEY (key_id)
);

-- ── Integration Sync History ──────────────────────────────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_SYNC_HISTORY (
    sync_id         VARCHAR(50) NOT NULL,
    sync_type       VARCHAR(20) NOT NULL,            -- 'IMPORT', 'EXPORT'
    connector_name  VARCHAR(100),
    source_system   VARCHAR(50),
    status          VARCHAR(20),                     -- 'SUCCESS', 'FAILED', 'PARTIAL'
    rows_processed  INT DEFAULT 0,
    rows_failed     INT DEFAULT 0,
    error_message   VARCHAR(2000),
    started_at      TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    completed_at    TIMESTAMP_NTZ,
    initiated_by    VARCHAR(100),
    CONSTRAINT pk_sync_history PRIMARY KEY (sync_id)
);

-- ═══════════════════════════════════════════════════════════════
-- PROC_EXPORT_APPROVED_PLAN: Reverse ETL for approved plans
-- ═══════════════════════════════════════════════════════════════

CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.FACTS.PROC_EXPORT_APPROVED_PLAN(
    p_version_id VARCHAR,
    p_target_format VARCHAR DEFAULT 'JSON'           -- 'SAP_BAPI', 'ORACLE_INTERFACE', 'CSV', 'JSON'
)
  RETURNS VARIANT
  LANGUAGE JAVASCRIPT
  EXECUTE AS CALLER
AS
$$
  var stats = { version_id: P_VERSION_ID, format: P_TARGET_FORMAT, rows_exported: 0 };
  var syncId = 'EXPORT_' + P_VERSION_ID + '_' + P_TARGET_FORMAT + '_' + Date.now();

  // Record sync start
  snowflake.execute({
    sqlText: "INSERT INTO FDF_MERIDIAN.FACTS.FACT_SYNC_HISTORY (sync_id, sync_type, connector_name, source_system, status, initiated_by) VALUES (?, 'EXPORT', ?, 'SDP', 'IN_PROGRESS', CURRENT_USER())",
    binds: [syncId, P_TARGET_FORMAT]
  });

  try {
    // Read all plan entries for the version
    var entries = snowflake.execute({
      sqlText: "SELECT COUNT(*) AS cnt FROM FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY WHERE version_id = ?",
      binds: [P_VERSION_ID]
    });
    entries.next();
    var rowCount = entries.getColumnValue(1);

    if (P_TARGET_FORMAT === 'JSON' || P_TARGET_FORMAT === 'CSV') {
      // Generic export: create staging table with full dimension breakdown
      var stagingTable = 'STG_EXPORT_' + P_TARGET_FORMAT + '_' + P_VERSION_ID.replace(/[^A-Za-z0-9]/g, '_');
      snowflake.execute({
        sqlText: "CREATE OR REPLACE TABLE FDF_MERIDIAN.FACTS." + stagingTable + " AS SELECT * FROM FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY WHERE version_id = ?",
        binds: [P_VERSION_ID]
      });
      stats.staging_table = stagingTable;
    }
    else if (P_TARGET_FORMAT === 'SAP_BAPI') {
      // SAP BAPI_ACC_DOCUMENT_POST compatible structure
      snowflake.execute({
        sqlText: "CREATE OR REPLACE TABLE FDF_MERIDIAN.FACTS.STG_EXPORT_SAP_" + P_VERSION_ID.replace(/[^A-Za-z0-9]/g, '_') + " AS " +
          "SELECT account_code AS ACCOUNTGL, period_key AS PSTNG_DATE, entity_id AS COMP_CODE, " +
          "CASE WHEN value >= 0 THEN value ELSE 0 END AS AMT_DOCCUR_D, " +
          "CASE WHEN value < 0 THEN ABS(value) ELSE 0 END AS AMT_DOCCUR_C, " +
          "'SDP_PLAN' AS REF_DOC_NO FROM FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY WHERE version_id = ?",
        binds: [P_VERSION_ID]
      });
    }
    else if (P_TARGET_FORMAT === 'ORACLE_INTERFACE') {
      // Oracle GL_INTERFACE compatible structure
      snowflake.execute({
        sqlText: "CREATE OR REPLACE TABLE FDF_MERIDIAN.FACTS.STG_EXPORT_ORA_" + P_VERSION_ID.replace(/[^A-Za-z0-9]/g, '_') + " AS " +
          "SELECT 'SDP' AS USER_JE_SOURCE_NAME, 'SDP_PLAN' AS USER_JE_CATEGORY_NAME, " +
          "account_code AS SEGMENT3, entity_id AS SEGMENT1, " +
          "CASE WHEN value >= 0 THEN value ELSE 0 END AS ENTERED_DR, " +
          "CASE WHEN value < 0 THEN ABS(value) ELSE 0 END AS ENTERED_CR, " +
          "period_key AS ACCOUNTING_DATE FROM FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY WHERE version_id = ?",
        binds: [P_VERSION_ID]
      });
    }

    stats.rows_exported = rowCount;

    // Record sync completion
    snowflake.execute({
      sqlText: "UPDATE FDF_MERIDIAN.FACTS.FACT_SYNC_HISTORY SET status = 'SUCCESS', rows_processed = ?, completed_at = CURRENT_TIMESTAMP() WHERE sync_id = ?",
      binds: [rowCount, syncId]
    });

    // Audit log
    snowflake.execute({
      sqlText: "INSERT INTO FDF_MERIDIAN.FACTS.CALC_CHANGE_LOG (change_id, change_type, account_code, old_expression, new_expression, changed_by, changed_at) VALUES (?, 'EXPORT', 'SYSTEM', ?, ?, CURRENT_USER(), CURRENT_TIMESTAMP())",
      binds: [syncId, P_VERSION_ID, JSON.stringify(stats)]
    });
  } catch (e) {
    snowflake.execute({
      sqlText: "UPDATE FDF_MERIDIAN.FACTS.FACT_SYNC_HISTORY SET status = 'FAILED', error_message = ?, completed_at = CURRENT_TIMESTAMP() WHERE sync_id = ?",
      binds: [e.message, syncId]
    });
    stats.error = e.message;
  }

  return stats;
$$;


-- ═══════════════════════════════════════════════════════════════
-- Real-Time Actuals Pipeline: Streams + Tasks
-- ═══════════════════════════════════════════════════════════════

-- Stream on GL staging table for real-time actuals refresh
-- CREATE OR REPLACE STREAM FDF_MERIDIAN.FACTS.STM_GL_IMPORT_CHANGES
--     ON TABLE FDF_MERIDIAN.FACTS.STG_GL_IMPORT;

-- Task: process new GL entries every 5 minutes
-- CREATE OR REPLACE TASK FDF_MERIDIAN.FACTS.TSK_PROCESS_GL_STREAM
--     WAREHOUSE = 'SDP_WH'
--     SCHEDULE = '5 MINUTE'
--     WHEN SYSTEM$STREAM_HAS_DATA('FDF_MERIDIAN.FACTS.STM_GL_IMPORT_CHANGES')
-- AS
--     CALL FDF_MERIDIAN.FACTS.PROC_IMPORT_GL_ACTUALS('STREAM');

-- Task: recalculate after actuals import (chained after GL stream task)
-- CREATE OR REPLACE TASK FDF_MERIDIAN.FACTS.TSK_RECALC_AFTER_IMPORT
--     WAREHOUSE = 'SDP_WH'
--     AFTER FDF_MERIDIAN.FACTS.TSK_PROCESS_GL_STREAM
-- AS
--     CALL FDF_MERIDIAN.FACTS.PROC_CALCULATE_PLAN_V4(
--         (SELECT version_id FROM FDF_MERIDIAN.FACTS.FACT_PLAN_VERSION WHERE is_current = TRUE LIMIT 1),
--         TRUE  -- dirty_only = TRUE (incremental recalc)
--     );

-- NOTE: Stream + Task DDL is commented out because it requires:
-- 1. STG_GL_IMPORT table to exist (created by GL layer)
-- 2. SDP_WH warehouse to exist
-- 3. PROC_IMPORT_GL_ACTUALS to exist
-- Uncomment and run after full deployment.
