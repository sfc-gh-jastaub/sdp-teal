-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 — SAP SuccessFactors HCM Mapping Template
-- Maps SuccessFactors PerPerson/EmpJob/EmpCompensation
-- (already in Snowflake) to SDP headcount seed format
--
-- Source: SAP SuccessFactors via OData API
-- Key tables: PerPerson, PerPersonal, EmpJob, EmpCompensation
-- ═══════════════════════════════════════════════════════════════

SET sdp_source_database = 'SF_RAW';
SET sdp_source_schema   = 'EC';
SET sdp_target_database = 'FDF_MERIDIAN';
SET sdp_effective_date  = '2026-01-01';

CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.STAGING.STG_ORG_MAPPING_SF (
    sf_department_code  VARCHAR(50) NOT NULL,
    sf_department_name  VARCHAR(200),
    sdp_entity_id       VARCHAR(50),
    sdp_cost_center     VARCHAR(50),
    sdp_business_unit   VARCHAR(50),
    PRIMARY KEY (sf_department_code)
);

CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_SF_HCM_MAPPED AS
SELECT
    PP.PERSON_ID_EXTERNAL               AS employee_id,
    PER.DISPLAY_NAME                    AS employee_name,
    COALESCE(OM.sdp_entity_id, EJ.COMPANY) AS entity_id,
    COALESCE(OM.sdp_cost_center, EJ.COST_CENTER) AS cost_center,
    COALESCE(OM.sdp_business_unit, EJ.DIVISION) AS business_unit,
    EJ.JOB_TITLE                        AS job_profile,
    EJ.EMPLOYEE_CLASS                   AS worker_type,
    EJ.FTE                              AS fte,
    EC.PAY_COMP_VALUE                   AS annual_base_salary,
    EC.BONUS_TARGET                     AS annual_bonus_target,
    EC.BENEFITS_COST                    AS annual_benefits,
    NVL(EC.PAY_COMP_VALUE, 0) + NVL(EC.BONUS_TARGET, 0) + NVL(EC.BENEFITS_COST, 0)
                                        AS total_compensation,
    EC.CURRENCY_CODE                    AS currency_code,
    PP.HIRE_DATE                        AS hire_date,
    EJ.END_DATE                         AS termination_date,
    CASE WHEN EJ.EMPL_STATUS = 'A' THEN TRUE ELSE FALSE END AS is_active,
    EJ.LOCATION                         AS location,
    EJ.COUNTRY_OF_COMPANY               AS country,
    TO_DATE($sdp_effective_date)        AS snapshot_date,
    'SUCCESSFACTORS'                    AS source_system,
    CURRENT_TIMESTAMP()                 AS loaded_at
FROM IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.PERPERSON') PP
LEFT JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.PERPERSONAL') PER
    ON PP.PERSON_ID_EXTERNAL = PER.PERSON_ID_EXTERNAL
LEFT JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.EMPJOB') EJ
    ON PP.PERSON_ID_EXTERNAL = EJ.USER_ID
    AND EJ.START_DATE = (SELECT MAX(START_DATE) FROM IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.EMPJOB') WHERE USER_ID = PP.PERSON_ID_EXTERNAL AND START_DATE <= $sdp_effective_date)
LEFT JOIN IDENTIFIER($sdp_source_database || '.' || $sdp_source_schema || '.EMPCOMPENSATION') EC
    ON PP.PERSON_ID_EXTERNAL = EC.USER_ID AND EC.IS_CURRENT = TRUE
LEFT JOIN FDF_MERIDIAN.STAGING.STG_ORG_MAPPING_SF OM
    ON EJ.DEPARTMENT = OM.sf_department_code
WHERE EJ.EMPL_STATUS IN ('A', 'T');

CREATE OR REPLACE VIEW FDF_MERIDIAN.STAGING.V_SF_HC_SUMMARY AS
SELECT entity_id, cost_center, business_unit,
    COUNT(*) FILTER (WHERE is_active) AS active_employees,
    SUM(fte) FILTER (WHERE is_active) AS total_fte,
    AVG(total_compensation) FILTER (WHERE is_active) AS avg_compensation,
    SUM(total_compensation) FILTER (WHERE is_active) AS total_cost
FROM FDF_MERIDIAN.STAGING.V_SF_HCM_MAPPED GROUP BY entity_id, cost_center, business_unit;

CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.STAGING.PROC_MAPPING_DIAGNOSTIC_SUCCESSFACTORS()
RETURNS VARIANT LANGUAGE SQL EXECUTE AS CALLER
AS
BEGIN
    LET total_workers := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_SF_HCM_MAPPED);
    LET active_workers := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_SF_HCM_MAPPED WHERE is_active = TRUE);
    LET unmapped_orgs := (SELECT COUNT(DISTINCT cost_center) FROM FDF_MERIDIAN.STAGING.V_SF_HCM_MAPPED WHERE entity_id = cost_center);
    LET missing_comp := (SELECT COUNT(*) FROM FDF_MERIDIAN.STAGING.V_SF_HCM_MAPPED WHERE total_compensation IS NULL AND is_active = TRUE);
    RETURN OBJECT_CONSTRUCT(
        'source_system', 'SUCCESSFACTORS', 'total_workers', :total_workers, 'active_workers', :active_workers,
        'unmapped_org_count', :unmapped_orgs, 'missing_compensation', :missing_comp,
        'status', CASE WHEN :unmapped_orgs = 0 AND :missing_comp = 0 THEN 'HEALTHY'
            WHEN :missing_comp = 0 THEN 'WARNING' ELSE 'ERROR' END,
        'diagnostic_timestamp', CURRENT_TIMESTAMP()
    );
END;
