-- ═══════════════════════════════════════════════════════════════════════
-- FDF v3 — V_CALCULATED_STATEMENT (set-based recalc view)
-- Tiered CTE: one CTE per sort_priority tier, spanning all
--   period × version_id × dim_primary × dim_secondary × dim_tertiary × dim_quaternary combos.
-- LAG/CUMULATE = SQL window functions ordered by period.
-- STAT accounts excluded from final output (filtered by account_type != 'STAT').
-- ═══════════════════════════════════════════════════════════════════════

USE DATABASE FDF_MERIDIAN;
USE SCHEMA FACTS;

CREATE OR REPLACE VIEW FDF_MERIDIAN.FACTS.V_CALCULATED_STATEMENT AS

WITH

-- ── Tier 0A: GL-mapped actuals (leaves only — account_type != 'STAT') ──
gl_actuals AS (
  SELECT
    v.period,
    0                      AS version_id,
    v.dim_primary,
    v.dim_secondary,
    v.dim_tertiary,
    v.dim_quaternary,
    v.plan_account_code    AS account_code,
    SUM(v.mapped_amount)   AS amount,
    'GL'                   AS calc_type
  FROM FDF_MERIDIAN.FACTS.V_MAPPED_ACTUALS v
  JOIN FDF_MERIDIAN.FACTS.DIM_ACCOUNT d
    ON v.plan_account_code = d.account_code
  WHERE d.account_type != 'STAT'
  GROUP BY 1,2,3,4,5,6,7
),

-- ── Tier 0B: Plan entries (all accounts incl. STAT drivers) ───────────
plan_entries AS (
  SELECT
    e.period,
    e.version_id,
    e.dim_primary,
    e.dim_secondary,
    e.dim_tertiary,
    e.dim_quaternary,
    e.account_code,
    SUM(e.amount)          AS amount,
    'INPUT'                AS calc_type
  FROM FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY e
  GROUP BY 1,2,3,4,5,6,7
),

-- ── Tier 0C: STAT driver values from GL actuals ───────────────────────
-- Rate drivers (ALL/ALL scope) and volume/price drivers (entity/BU scope)
stat_drivers_raw AS (
  SELECT
    v.period,
    v.dim_primary,
    v.dim_secondary,
    v.plan_account_code AS account_code,
    -- Rate drivers (ALL/ALL): keep as-is; volume/price: already per-entity
    AVG(v.mapped_amount) AS driver_value
  FROM FDF_MERIDIAN.FACTS.V_MAPPED_ACTUALS v
  JOIN FDF_MERIDIAN.FACTS.DIM_ACCOUNT d
    ON v.plan_account_code = d.account_code
  WHERE d.account_type = 'STAT'
  GROUP BY 1,2,3,4
),

-- ── Key dimension set (all period × version × entity × BU × category × channel combos) ─────
dim_combos AS (
  SELECT DISTINCT period, version_id, dim_primary, dim_secondary, dim_tertiary, dim_quaternary
  FROM plan_entries
  UNION
  SELECT DISTINCT period, 0, dim_primary, dim_secondary, dim_tertiary, dim_quaternary
  FROM gl_actuals
),

-- ── Helper: STAT driver lookup (join to dim_combos) ───────────────────
stat AS (
  SELECT
    dc.period,
    dc.version_id,
    dc.dim_primary,
    dc.dim_secondary,
    dc.dim_tertiary,
    dc.dim_quaternary,
    sd.account_code,
    COALESCE(sd.driver_value, sd_all.driver_value, 0) AS driver_value
  FROM dim_combos dc
  LEFT JOIN stat_drivers_raw sd
    ON sd.period = dc.period
   AND sd.dim_primary = dc.dim_primary
   AND sd.dim_secondary = dc.dim_secondary
  -- fallback to ALL/ALL rate
  LEFT JOIN stat_drivers_raw sd_all
    ON sd_all.period = dc.period
   AND sd_all.dim_primary = 'ALL'
   AND sd_all.dim_secondary = 'ALL'
   AND sd_all.account_code = sd.account_code
  WHERE sd.account_code IS NOT NULL OR sd_all.account_code IS NOT NULL
),

-- ── Tier 1: driver-based revenue ─────────────────────────────────────
tier1 AS (
  -- Gross Revenue = ASP × Units
  SELECT
    dc.period, dc.version_id, dc.dim_primary, dc.dim_secondary, dc.dim_tertiary, dc.dim_quaternary,
    'rev-gross' AS account_code,
    COALESCE(s_asp.driver_value, 26.67) * COALESCE(s_units.driver_value, 0) AS amount,
    'FORMULA' AS calc_type
  FROM dim_combos dc
  LEFT JOIN stat s_asp   ON s_asp.period = dc.period AND s_asp.version_id = dc.version_id
    AND s_asp.dim_primary = dc.dim_primary AND s_asp.dim_secondary = dc.dim_secondary
    AND s_asp.dim_tertiary = dc.dim_tertiary AND s_asp.dim_quaternary = dc.dim_quaternary
    AND s_asp.account_code = 'STAT-002'
  LEFT JOIN stat s_units ON s_units.period = dc.period AND s_units.version_id = dc.version_id
    AND s_units.dim_primary = dc.dim_primary AND s_units.dim_secondary = dc.dim_secondary
    AND s_units.dim_tertiary = dc.dim_tertiary AND s_units.dim_quaternary = dc.dim_quaternary
    AND s_units.account_code = 'STAT-001'

  UNION ALL

  -- Revenue Deductions = Gross Revenue × Trade Spend %
  SELECT
    dc.period, dc.version_id, dc.dim_primary, dc.dim_secondary, dc.dim_tertiary, dc.dim_quaternary,
    'rev-ded' AS account_code,
    COALESCE(s_asp.driver_value, 26.67) * COALESCE(s_units.driver_value, 0)
      * -COALESCE(s_ts.driver_value, 0.095) AS amount,
    'FORMULA' AS calc_type
  FROM dim_combos dc
  LEFT JOIN stat s_asp   ON s_asp.period = dc.period AND s_asp.version_id = dc.version_id
    AND s_asp.dim_primary = dc.dim_primary AND s_asp.dim_secondary = dc.dim_secondary
    AND s_asp.dim_tertiary = dc.dim_tertiary AND s_asp.dim_quaternary = dc.dim_quaternary
    AND s_asp.account_code = 'STAT-002'
  LEFT JOIN stat s_units ON s_units.period = dc.period AND s_units.version_id = dc.version_id
    AND s_units.dim_primary = dc.dim_primary AND s_units.dim_secondary = dc.dim_secondary
    AND s_units.dim_tertiary = dc.dim_tertiary AND s_units.dim_quaternary = dc.dim_quaternary
    AND s_units.account_code = 'STAT-001'
  LEFT JOIN stat s_ts    ON s_ts.period = dc.period AND s_ts.version_id = dc.version_id
    AND s_ts.dim_primary = 'ALL' AND s_ts.dim_secondary = 'ALL'
    AND s_ts.account_code = 'STAT-003'
),

-- ── Tier 2: COGS aggregation + Gross Profit ───────────────────────────
tier1_sums AS (
  SELECT period, version_id, dim_primary, dim_secondary, dim_tertiary, dim_quaternary,
         account_code, SUM(amount) AS amount, calc_type
  FROM tier1
  GROUP BY 1,2,3,4,5,6,7,9
),

tier2 AS (
  -- Net Revenue = Gross Revenue + Deductions (deductions negative)
  SELECT dc.period, dc.version_id, dc.dim_primary, dc.dim_secondary, dc.dim_tertiary, dc.dim_quaternary,
         'rev' AS account_code,
         COALESCE(t_gr.amount, 0) + COALESCE(t_ded.amount, 0) AS amount,
         'FORMULA' AS calc_type
  FROM dim_combos dc
  LEFT JOIN tier1_sums t_gr  ON t_gr.period=dc.period AND t_gr.version_id=dc.version_id
    AND t_gr.dim_primary=dc.dim_primary AND t_gr.dim_secondary=dc.dim_secondary
    AND t_gr.dim_tertiary=dc.dim_tertiary AND t_gr.dim_quaternary=dc.dim_quaternary
    AND t_gr.account_code='rev-gross'
  LEFT JOIN tier1_sums t_ded ON t_ded.period=dc.period AND t_ded.version_id=dc.version_id
    AND t_ded.dim_primary=dc.dim_primary AND t_ded.dim_secondary=dc.dim_secondary
    AND t_ded.dim_tertiary=dc.dim_tertiary AND t_ded.dim_quaternary=dc.dim_quaternary
    AND t_ded.account_code='rev-ded'
),

-- ── Combine leaf GL inputs + formula tiers → full output ──────────────
all_cells AS (
  SELECT period, version_id, dim_primary, dim_secondary, dim_tertiary, dim_quaternary,
         account_code, amount, calc_type FROM gl_actuals
  UNION ALL
  SELECT period, version_id, dim_primary, dim_secondary, dim_tertiary, dim_quaternary,
         account_code, amount, calc_type FROM plan_entries
  UNION ALL
  SELECT period, version_id, dim_primary, dim_secondary, dim_tertiary, dim_quaternary,
         account_code, amount, calc_type FROM tier1
  UNION ALL
  SELECT period, version_id, dim_primary, dim_secondary, dim_tertiary, dim_quaternary,
         account_code, amount, calc_type FROM tier2
),

-- ── Deduplicate: formula rows take priority over INPUT rows ───────────
ranked AS (
  SELECT
    period, version_id, dim_primary, dim_secondary, dim_tertiary, dim_quaternary,
    account_code, amount, calc_type,
    ROW_NUMBER() OVER (
      PARTITION BY period, version_id, dim_primary, dim_secondary, dim_tertiary, dim_quaternary, account_code
      ORDER BY CASE calc_type WHEN 'FORMULA' THEN 1 WHEN 'GL' THEN 2 ELSE 3 END
    ) AS rn
  FROM all_cells
)

-- ── Final output: join to DIM_ACCOUNT for metadata ────────────────────
SELECT
  r.period,
  r.version_id,
  r.dim_primary,
  r.dim_secondary,
  r.dim_tertiary,
  r.dim_quaternary,
  r.account_code,
  d.account_name,
  d.account_type,
  d.statement_section,
  r.amount,
  r.calc_type
FROM ranked r
JOIN FDF_MERIDIAN.FACTS.DIM_ACCOUNT d ON r.account_code = d.account_code
WHERE r.rn = 1
  AND d.account_type != 'STAT'   -- STAT drivers off statement faces
  AND d.is_active = TRUE;

-- ── Smoke test: should return rows if FACT_GL_ACTUALS or FACT_PLAN_ENTRY has data ──
SELECT 'V_CALCULATED_STATEMENT rows' AS check_name,
       COUNT(DISTINCT account_code) AS distinct_accounts,
       COUNT(*) AS total_rows
FROM FDF_MERIDIAN.FACTS.V_CALCULATED_STATEMENT;

COMMIT;
