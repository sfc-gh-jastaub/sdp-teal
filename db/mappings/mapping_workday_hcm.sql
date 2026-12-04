-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 — Workday HCM Mapping Template
-- Maps Workday Worker/Position/Compensation (already in Snowflake)
-- to SDP headcount seed format
--
-- Source: Workday via Report-as-a-Service (RaaS) REST API
-- Key tables: WORKER, POSITION, COMPENSATION_PLAN, SUPERVISORY_ORG
-- ═══════════════════════════════════════════════════════════════

SET sdp_source_database = 'WORKDAY_RAW';
SET sdp_source_schema   = 'HCM';
SET sdp_target_database = 'FDF_MERIDIAN';
SET sdp_effective_date  = '2026-01-01';   -- point-in-time snapshot date

CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.STAGING.STG_ORG_MAPPING_WORKDAY (
    workday_org_id      VARCHAR(50) NOT NULL,
    workday_org_name    VARCHAR(200),
    sdp_entity_id       VARCHAR(50),
    sdp_cost_center     VARCHAR(50),
    sdp_business_unit   VARCHAR(50),
    PRIMARY KEY (workday_org_id)
);

CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.STAGING.STG_HCM_IMPORT (
    employee_id         VARCHAR(50) NOT NULL,
    employee_name       VARCHAR(200),
    entity_id           VARCHAR(50),
    cost_center         VARCHAR(50),
    business_unit       VARCHAR(50),
    job_family          VARCHAR(100),
    job_profile         VARCHAR(100),
    management_level    VARCHAR(50),
    worker_type         VARCHAR(20),       -- 'EMPLOYEE', 'CONTINGENT'
    fte                 NUMBER(5,2),
    annual_base_salary  NUMBER(18,2),
    annual_bonus_target NUMBER(18,2),
    annual_benefits     NUMBER(18,2),
    total_compensation  NUMBER(18,2),
    currency_code       VARCHAR(3),
    hire_date           DATE,
    termination_date    DATE,
    is_active           BOOLEAN,
    location            VARCHAR(100),
    country             VARCHAR(3),
    snapshot_date       DATE,
    source_system       VARCHAR(20) DEFAULT 'WORKDAY',
    loaded_at           TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    PRIMARY KEY (employee_id, snapshot_date)
);

CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_WORKDAY_HCM_MAPPED AS
SELECT
    W.WORKER_ID                         AS employee_id,
    W.FULL_NAME                         AS employee_name,
    COALESCE(OM.sdp_entity_id, SO.ORG_NAME) AS entity_id,
    COALESCE(OM.sdp_cost_center, SO.ORG_CODE) AS cost_center,
    COALESCE(OM.sdp_business_unit, SO.PARENT_ORG_NAME) AS business_unit,
    P.JOB_FAMILY_NAME                   AS job_family,
    P.JOB_PROFILE_NAME                  AS job_profile,
    P.MANAGEMENT_LEVEL                  AS management_level,
    W.WORKER_TYPE                       AS worker_type,
    P.FTE_PERCENT / 100.0              AS fte,
    CP.BASE_SALARY                      AS annual_base_salary,
    CP.BONUS_TARGET                     AS annual_bonus_target,
    CP.BENEFITS_COST                    AS annual_benefits,
    CP.BASE_SALARY + NVL(CP.BONUS_TARGET, 0) + NVL(CP.BENEFITS_COST, 0)
                                        AS total_compensation,
    CP.CURRENCY_CODE                    AS currency_code,
    W.HIRE_DATE                         AS hire_date,
    W.TERMINATION_DATE                  AS termination_date,
    CASE WHEN W.TERMINATION_DATE IS NULL OR W.TERMINATION_DATE > $sdp_effective_date
        THEN TRUE ELSE FALSE END        AS is_active,
    W.WORK_LOCATION                     AS location,
    W.COUNTRY_CODE                      AS country,
    TO_DATE($sdp_effective_date)        AS snapshot_date,
    'WORKDAY'                           AS source_system,
    CURRENT_TIMESTAMP()                 AS loaded_at
FROM IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.WORKER') W
LEFT JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.POSITION') P
    ON W.PRIMARY_POSITION_ID = P.POSITION_ID
LEFT JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.COMPENSATION_PLAN') CP
    ON W.WORKER_ID = CP.WORKER_ID AND CP.IS_CURRENT = TRUE
LEFT JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.SUPERVISORY_ORG') SO
    ON P.SUPERVISORY_ORG_ID = SO.ORG_ID
LEFT JOIN FDF_MERIDIAN.STAGING.STG_ORG_MAPPING_WORKDAY OM
    ON SO.ORG_ID = OM.workday_org_id
WHERE W.WORKER_TYPE IN ('Employee', 'Contingent')
  AND (W.TERMINATION_DATE IS NULL OR W.TERMINATION_DATE > DATEADD('month', -12, $sdp_effective_date));

-- Headcount summary by entity/cost center for SDP seed
CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_WORKDAY_HC_SUMMARY AS
SELECT
    entity_id, cost_center, business_unit, job_family,
    COUNT(*) FILTER (WHERE is_active AND worker_type = 'Employee') AS active_fte_employees,
    COUNT(*) FILTER (WHERE is_active AND worker_type = 'Contingent') AS active_contingent,
    SUM(fte) FILTER (WHERE is_active) AS total_fte,
    AVG(total_compensation) FILTER (WHERE is_active AND worker_type = 'Employee') AS avg_compensation,
    SUM(total_compensation) FILTER (WHERE is_active) AS total_compensation_cost,
    COUNT(*) FILTER (WHERE hire_date >= DATEADD('month', -12, snapshot_date)) AS new_hires_12m,
    COUNT(*) FILTER (WHERE termination_date IS NOT NULL AND termination_date >= DATEADD('month', -12, snapshot_date)) AS terms_12m
FROM FDF_MERIDIAN.STAGING.V_WORKDAY_HCM_MAPPED
GROUP BY entity_id, cost_center, business_unit, job_family;

CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.STAGING.PROC_MAPPING_DIAGNOSTIC_WORKDAY()
RETURNS VARIANT LANGUAGE SQL EXECUTE AS CALLER
AS
BEGIN
    LET total_workers := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_WORKDAY_HCM_MAPPED);
    LET active_workers := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_WORKDAY_HCM_MAPPED WHERE is_active = TRUE);
    LET unmapped_orgs := (SELECT COUNT(DISTINCT cost_center) FROM FDF_MERIDIAN.STAGING.V_WORKDAY_HCM_MAPPED WHERE entity_id LIKE '%ORG%');
    LET missing_comp := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_WORKDAY_HCM_MAPPED WHERE total_compensation IS NULL AND is_active = TRUE);
    LET total_fte := (SELECT SUM(fte) FROM FDF_MERIDIAN.STAGING.V_WORKDAY_HCM_MAPPED WHERE is_active = TRUE);
    RETURN OBJECT_CONSTRUCT(
        'source_system', 'WORKDAY', 'total_workers', :total_workers, 'active_workers', :active_workers,
        'total_fte', :total_fte, 'unmapped_org_count', :unmapped_orgs,
        'missing_compensation', :missing_comp,
        'status', CASE WHEN :unmapped_orgs = 0 AND :missing_comp = 0 THEN 'HEALTHY'
            WHEN :missing_comp = 0 THEN 'WARNING' ELSE 'ERROR' END,
        'diagnostic_timestamp', CURRENT_TIMESTAMP()
    );
END;
