-- ═══════════════════════════════════════════════════════════════════════
-- SDP v5.0 — Phase 5E Verification Gate (BLOCKING)
-- ALL checks must return PASS. Do NOT proceed to Phase 6 if any fails.
-- ═══════════════════════════════════════════════════════════════════════

USE DATABASE SDP_INSUREME;
USE SCHEMA PUBLIC;

SELECT
  CASE WHEN cnt >= 30 THEN 'PASS' ELSE 'FAIL — expected >=30, got ' || cnt END AS check_result,
  'DIM_ACCOUNT row count' AS check_name, cnt AS actual_count
FROM (SELECT COUNT(*) AS cnt FROM SDP_INSUREME.PUBLIC.DIM_ACCOUNT)

UNION ALL
SELECT
  CASE WHEN cnt >= 20 THEN 'PASS' ELSE 'FAIL — expected >=20, got ' || cnt END,
  'DIM_DIMENSION_MEMBER row count', cnt
FROM (SELECT COUNT(*) AS cnt FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER)

UNION ALL
SELECT
  CASE WHEN cnt >= 3 THEN 'PASS' ELSE 'FAIL — expected >=3, got ' || cnt END,
  'FACT_PLAN_VERSION row count', cnt
FROM (SELECT COUNT(*) AS cnt FROM SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION)

UNION ALL
SELECT
  CASE WHEN cnt >= 10000 THEN 'PASS' ELSE 'FAIL — expected >=10000, got ' || cnt END,
  'FACT_PLAN_ENTRY row count', cnt
FROM (SELECT COUNT(*) AS cnt FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY)

UNION ALL
SELECT
  CASE WHEN cnt >= 1000 THEN 'PASS' ELSE 'FAIL — expected >=1000, got ' || cnt END,
  'FACT_GL_ACTUALS row count', cnt
FROM (SELECT COUNT(*) AS cnt FROM SDP_INSUREME.PUBLIC.FACT_GL_ACTUALS)

UNION ALL
SELECT
  CASE WHEN cnt >= 20 THEN 'PASS' ELSE 'FAIL — expected >=20, got ' || cnt END,
  'DIM_GL_ACCOUNT row count', cnt
FROM (SELECT COUNT(*) AS cnt FROM SDP_INSUREME.PUBLIC.DIM_GL_ACCOUNT)

UNION ALL
SELECT
  CASE WHEN cnt >= 20 THEN 'PASS' ELSE 'FAIL — expected >=20, got ' || cnt END,
  'MAP_GL_TO_PLAN row count', cnt
FROM (SELECT COUNT(*) AS cnt FROM SDP_INSUREME.PUBLIC.MAP_GL_TO_PLAN)

UNION ALL
SELECT
  CASE WHEN dim_count >= 4 THEN 'PASS' ELSE 'FAIL — expected >=4 dimensions, got ' || dim_count END,
  'DIM_DIMENSION_MEMBER dimension coverage', dim_count
FROM (SELECT COUNT(DISTINCT dimension_name) AS dim_count FROM SDP_INSUREME.PUBLIC.DIM_DIMENSION_MEMBER)

UNION ALL
SELECT
  CASE WHEN ver_count >= 3 THEN 'PASS' ELSE 'FAIL — expected >=3 versions in plan entries, got ' || ver_count END,
  'FACT_PLAN_ENTRY version coverage', ver_count
FROM (SELECT COUNT(DISTINCT version_id) AS ver_count FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY)

UNION ALL
SELECT
  CASE WHEN v_count > 0 THEN 'PASS' ELSE 'FAIL — V_MAPPED_ACTUALS is empty' END,
  'V_MAPPED_ACTUALS returns rows', v_count
FROM (SELECT COUNT(*) AS v_count FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS)

UNION ALL
SELECT
  CASE WHEN v_count > 0 THEN 'PASS' ELSE 'FAIL — V_CALCULATED_STATEMENT is empty' END,
  'V_CALCULATED_STATEMENT returns rows', v_count
FROM (SELECT COUNT(*) AS v_count FROM SDP_INSUREME.PUBLIC.V_CALCULATED_STATEMENT)

ORDER BY check_name;
