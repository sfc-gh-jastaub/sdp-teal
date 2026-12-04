-- =============================================================================
-- 60_time_version_split.sql
-- Separates TIME from VERSION.
--   Before: one version per year (FY2025 Actuals, FY2026 Budget, FY2024 Actuals,
--           FY2026 YTD Actuals, FY2026 Q3 Forecast)
--   After : year-free versions that span all years in DIM_TIME
--           1 Actuals      ACTUALS   closed months only (= mapped GL)
--           2 Budget       TARGET    FY(current-1), FY(current) and FY(current+1)
--           3 Q3 Forecast  FORECAST  open months only (switchover .. +16 months);
--                                    closed months are composed from Actuals
-- GL rule: FACT_GL_ACTUALS holds exactly the closed months; the Actuals version
--          equals GL mapped through MAP_GL_TO_PLAN.
-- Fiscal years: {{FY_SHIFT}} = months added to a period to land in its fiscal year's
--   calendar year (0 = calendar FY; 3 = October start). {{TIME_START}} / {{TIME_MONTHS}} span DIM_TIME.
-- Tokens: SDP_INSUREME, {{CLOSE_PERIOD}} (last closed month, e.g. 2026-08),
--         {{SWITCHOVER}} (first open month, e.g. 2026-09)
-- Idempotent: safe to re-run.
-- =============================================================================

-- ── 1. TIME dimension ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS SDP_INSUREME.PUBLIC.DIM_TIME (
    PERIOD        VARCHAR(7)  NOT NULL PRIMARY KEY,   -- YYYY-MM
    FISCAL_YEAR   INT         NOT NULL,
    QUARTER       VARCHAR(2)  NOT NULL,               -- Q1..Q4
    MONTH_NUM     INT         NOT NULL,
    MONTH_LABEL   VARCHAR(10) NOT NULL,               -- "Sep 26"
    IS_CLOSED     BOOLEAN     NOT NULL DEFAULT FALSE  -- actuals available
);

MERGE INTO SDP_INSUREME.PUBLIC.DIM_TIME t
USING (
  SELECT TO_CHAR(d, 'YYYY-MM') AS period,
         YEAR(DATEADD(month, {{FY_SHIFT}}, d)) AS fy,          -- fiscal year (named after its end year)
         'Q' || QUARTER(DATEADD(month, {{FY_SHIFT}}, d)) AS q,  -- fiscal quarter
         MONTH(DATEADD(month, {{FY_SHIFT}}, d)) AS m,           -- fiscal month (1 = first month of the FY)
         TO_CHAR(d, 'Mon YY') AS lbl
  FROM (SELECT DATEADD(month, SEQ4(), '{{TIME_START}}-01'::DATE) d FROM TABLE(GENERATOR(ROWCOUNT => {{TIME_MONTHS}})))
) s ON t.PERIOD = s.period
WHEN MATCHED THEN UPDATE SET IS_CLOSED = (s.period <= '{{CLOSE_PERIOD}}'), FISCAL_YEAR = s.fy, QUARTER = s.q, MONTH_NUM = s.m
WHEN NOT MATCHED THEN INSERT (PERIOD, FISCAL_YEAR, QUARTER, MONTH_NUM, MONTH_LABEL, IS_CLOSED)
  VALUES (s.period, s.fy, s.q, s.m, s.lbl, s.period <= '{{CLOSE_PERIOD}}');

-- ── 2. Fold legacy per-year actuals versions into version 1 ─────────────────
-- v4 (prior-year actuals) and v5 (current-year YTD actuals) become Actuals rows.
UPDATE SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY SET VERSION_ID = 1
 WHERE VERSION_ID IN (4, 5, 6) AND PERIOD <= '{{CLOSE_PERIOD}}'
   AND PERIOD NOT IN (SELECT DISTINCT PERIOD FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY WHERE VERSION_ID = 1);
DELETE FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY WHERE VERSION_ID IN (4, 5, 6);
-- Actuals never hold open months
DELETE FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY WHERE VERSION_ID = 1 AND PERIOD > '{{CLOSE_PERIOD}}';

-- ── 3. Forecast holds open months only, extended 12 months past FY end ──────
DELETE FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY WHERE VERSION_ID = 3 AND PERIOD < '{{SWITCHOVER}}';
INSERT INTO SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY
  (ENTRY_ID, VERSION_ID, MODULE, ACCOUNT_CODE, DIM_PRIMARY, DIM_SECONDARY, DIM_TERTIARY,
   DIM_QUATERNARY, DIM_5, PERIOD, AMOUNT, INPUT_METHOD, CREATED_BY)
SELECT 'pe-fc-' || TO_CHAR(YEAR(DATEADD(year, 1, TO_DATE(a.PERIOD || '-01')))) || '-' || a.ENTRY_ID,
       3, a.MODULE, a.ACCOUNT_CODE, a.DIM_PRIMARY, a.DIM_SECONDARY, a.DIM_TERTIARY,
       a.DIM_QUATERNARY, a.DIM_5,
       TO_CHAR(DATEADD(year, 1, TO_DATE(a.PERIOD || '-01')), 'YYYY-MM'),
       a.AMOUNT * IFF(a.MODULE IN ('balance-sheet', 'cash-flow'), 1.0, 1.03),
       'SEED', 'time-version-split'
FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY a
WHERE a.VERSION_ID = 1
  AND YEAR(DATEADD(month, {{FY_SHIFT}}, TO_DATE(a.PERIOD || '-01'))) = YEAR(DATEADD(month, {{FY_SHIFT}}, TO_DATE('{{SWITCHOVER}}' || '-01')))     -- current-year closed months
  AND NOT EXISTS (SELECT 1 FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY x
                  WHERE x.VERSION_ID = 3 AND YEAR(DATEADD(month, {{FY_SHIFT}}, TO_DATE(x.PERIOD || '-01'))) > YEAR(DATEADD(month, {{FY_SHIFT}}, TO_DATE('{{SWITCHOVER}}' || '-01'))));
-- Remaining months of next year (from current-year forecast months)
INSERT INTO SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY
  (ENTRY_ID, VERSION_ID, MODULE, ACCOUNT_CODE, DIM_PRIMARY, DIM_SECONDARY, DIM_TERTIARY,
   DIM_QUATERNARY, DIM_5, PERIOD, AMOUNT, INPUT_METHOD, CREATED_BY)
SELECT 'pe-fn-' || f.ENTRY_ID, 3, f.MODULE, f.ACCOUNT_CODE, f.DIM_PRIMARY, f.DIM_SECONDARY,
       f.DIM_TERTIARY, f.DIM_QUATERNARY, f.DIM_5,
       TO_CHAR(DATEADD(year, 1, TO_DATE(f.PERIOD || '-01')), 'YYYY-MM'),
       f.AMOUNT * IFF(f.MODULE IN ('balance-sheet', 'cash-flow'), 1.0, 1.03),
       'SEED', 'time-version-split'
FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY f
WHERE f.VERSION_ID = 3 AND f.PERIOD >= '{{SWITCHOVER}}' AND YEAR(DATEADD(month, {{FY_SHIFT}}, TO_DATE(f.PERIOD || '-01'))) = YEAR(DATEADD(month, {{FY_SHIFT}}, TO_DATE('{{SWITCHOVER}}' || '-01')))
  AND NOT EXISTS (SELECT 1 FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY x
                  WHERE x.VERSION_ID = 3 AND x.PERIOD = TO_CHAR(DATEADD(year, 1, TO_DATE(f.PERIOD || '-01')), 'YYYY-MM'));

-- ── 4. Budget spans prior and current fiscal year ──────────────────────────
INSERT INTO SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY
  (ENTRY_ID, VERSION_ID, MODULE, ACCOUNT_CODE, DIM_PRIMARY, DIM_SECONDARY, DIM_TERTIARY,
   DIM_QUATERNARY, DIM_5, PERIOD, AMOUNT, INPUT_METHOD, CREATED_BY)
SELECT 'pe-bp-' || a.ENTRY_ID, 2, a.MODULE, a.ACCOUNT_CODE, a.DIM_PRIMARY, a.DIM_SECONDARY,
       a.DIM_TERTIARY, a.DIM_QUATERNARY, a.DIM_5, a.PERIOD,
       a.AMOUNT * IFF(a.MODULE IN ('balance-sheet', 'cash-flow'), 1.0, 1.015),
       'SEED', 'time-version-split'
FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY a
WHERE a.VERSION_ID = 1 AND YEAR(DATEADD(month, {{FY_SHIFT}}, TO_DATE(a.PERIOD || '-01'))) = YEAR(DATEADD(month, {{FY_SHIFT}}, TO_DATE('{{SWITCHOVER}}' || '-01'))) - 1
  AND NOT EXISTS (SELECT 1 FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY x
                  WHERE x.VERSION_ID = 2 AND YEAR(DATEADD(month, {{FY_SHIFT}}, TO_DATE(x.PERIOD || '-01'))) = YEAR(DATEADD(month, {{FY_SHIFT}}, TO_DATE(a.PERIOD || '-01'))));

-- ── 4b. Budget also carries the next fiscal year (FY+1 = current-year outturn × 1.025) ──
-- Outturn = Actuals before switchover + Forecast from switchover. Skipped if FY+1 budget rows exist.
INSERT INTO SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY
  (ENTRY_ID, VERSION_ID, MODULE, ACCOUNT_CODE, DIM_PRIMARY, DIM_SECONDARY, DIM_TERTIARY,
   DIM_QUATERNARY, DIM_5, PERIOD, AMOUNT, INPUT_METHOD, CREATED_BY)
SELECT 'pe-bn-' || a.ENTRY_ID, 2, a.MODULE, a.ACCOUNT_CODE, a.DIM_PRIMARY, a.DIM_SECONDARY,
       a.DIM_TERTIARY, a.DIM_QUATERNARY, a.DIM_5,
       TO_CHAR(DATEADD(year, 1, TO_DATE(a.PERIOD || '-01')), 'YYYY-MM'),
       a.AMOUNT * IFF(a.MODULE IN ('balance-sheet', 'cash-flow'), 1.0, 1.025),
       'SEED', 'time-version-split'
FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY a
WHERE ((a.VERSION_ID = 1 AND a.PERIOD < '{{SWITCHOVER}}') OR (a.VERSION_ID = 3 AND a.PERIOD >= '{{SWITCHOVER}}'))
  AND YEAR(DATEADD(month, {{FY_SHIFT}}, TO_DATE(a.PERIOD || '-01'))) = YEAR(DATEADD(month, {{FY_SHIFT}}, TO_DATE('{{SWITCHOVER}}' || '-01')))
  AND NOT EXISTS (SELECT 1 FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY x
                  WHERE x.VERSION_ID = 2 AND YEAR(DATEADD(month, {{FY_SHIFT}}, TO_DATE(x.PERIOD || '-01'))) > YEAR(DATEADD(month, {{FY_SHIFT}}, TO_DATE('{{SWITCHOVER}}' || '-01'))));

-- ── 5. Year-free version master ─────────────────────────────────────────────
DELETE FROM SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION WHERE VERSION_ID IN (4, 5, 6);
UPDATE SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION SET VERSION_NAME = 'Actuals',     VERSION_TYPE = 'ACTUALS',  SWITCHOVER_PERIOD = NULL,            IS_LOCKED = TRUE,  IS_CURRENT = FALSE WHERE VERSION_ID = 1;
UPDATE SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION SET VERSION_NAME = 'Budget',      VERSION_TYPE = 'TARGET',   SWITCHOVER_PERIOD = NULL,            IS_LOCKED = TRUE,  IS_CURRENT = FALSE WHERE VERSION_ID = 2;
UPDATE SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION SET VERSION_NAME = '{{FORECAST_LABEL}}', VERSION_TYPE = 'FORECAST', SWITCHOVER_PERIOD = '{{SWITCHOVER}}', IS_LOCKED = FALSE, IS_CURRENT = TRUE  WHERE VERSION_ID = 3;

-- ── 6. GL source = closed months only ───────────────────────────────────────
DELETE FROM SDP_INSUREME.PUBLIC.FACT_GL_ACTUALS WHERE PERIOD > '{{CLOSE_PERIOD}}';
-- Backfill earliest year in Actuals that GL lacks: clone the following year's GL
-- rows, scaled per plan account and month so mapped GL equals the Actuals version.
INSERT INTO SDP_INSUREME.PUBLIC.FACT_GL_ACTUALS
  (GL_ENTRY_ID, GL_ACCOUNT_CODE, DIM_PRIMARY, DIM_SECONDARY, DIM_TERTIARY, PERIOD, AMOUNT,
   CURRENCY, FISCAL_YEAR, FISCAL_PERIOD, SOURCE_SYSTEM)
WITH missing AS (
  SELECT DISTINCT PERIOD FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY
  WHERE VERSION_ID = 1 AND MODULE NOT IN ('balance-sheet', 'cash-flow')
    AND PERIOD NOT IN (SELECT DISTINCT PERIOD FROM SDP_INSUREME.PUBLIC.FACT_GL_ACTUALS)
),
plan_m AS (
  SELECT ACCOUNT_CODE, PERIOD, SUM(AMOUNT) amt FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY
  WHERE VERSION_ID = 1 GROUP BY 1, 2
)
SELECT g.GL_ENTRY_ID || '-' || m.PERIOD, g.GL_ACCOUNT_CODE, g.DIM_PRIMARY, g.DIM_SECONDARY,
       g.DIM_TERTIARY, m.PERIOD,
       g.AMOUNT * COALESCE(tgt.amt / NULLIF(src.amt, 0), 1),
       g.CURRENCY, TO_NUMBER(YEAR(DATEADD(month, {{FY_SHIFT}}, TO_DATE(m.PERIOD || '-01')))), TO_NUMBER(RIGHT(m.PERIOD, 2)), g.SOURCE_SYSTEM
FROM missing m
JOIN SDP_INSUREME.PUBLIC.FACT_GL_ACTUALS g
  ON g.PERIOD = TO_CHAR(DATEADD(year, 1, TO_DATE(m.PERIOD || '-01')), 'YYYY-MM')
LEFT JOIN (SELECT GL_ACCOUNT_CODE, MIN(PLAN_ACCOUNT_CODE) PLAN_ACCOUNT_CODE
           FROM SDP_INSUREME.PUBLIC.MAP_GL_TO_PLAN WHERE IS_ACTIVE GROUP BY 1) mp
  ON mp.GL_ACCOUNT_CODE = g.GL_ACCOUNT_CODE
LEFT JOIN plan_m tgt ON tgt.ACCOUNT_CODE = mp.PLAN_ACCOUNT_CODE AND tgt.PERIOD = m.PERIOD
LEFT JOIN plan_m src ON src.ACCOUNT_CODE = mp.PLAN_ACCOUNT_CODE AND src.PERIOD = g.PERIOD;

-- ── 7. Composed view: forecast = actuals for closed months + own open months ─
CREATE OR REPLACE VIEW SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED AS
SELECT v.VERSION_ID, v.VERSION_NAME, v.VERSION_TYPE,
       e.MODULE, e.ACCOUNT_CODE, e.DIM_PRIMARY, e.DIM_SECONDARY, e.DIM_TERTIARY,
       e.DIM_QUATERNARY, e.DIM_5, e.PERIOD, t.FISCAL_YEAR, t.QUARTER, t.MONTH_LABEL,
       e.AMOUNT, IFF(e.VERSION_ID = 1, 'ACT', IFF(v.VERSION_TYPE = 'FORECAST', 'FCST', 'PLAN')) AS SOURCE
FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY e
JOIN SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION v ON v.VERSION_ID = e.VERSION_ID
JOIN SDP_INSUREME.PUBLIC.DIM_TIME t ON t.PERIOD = e.PERIOD
WHERE v.VERSION_TYPE <> 'FORECAST' OR e.PERIOD >= v.SWITCHOVER_PERIOD
UNION ALL
SELECT v.VERSION_ID, v.VERSION_NAME, v.VERSION_TYPE,
       a.MODULE, a.ACCOUNT_CODE, a.DIM_PRIMARY, a.DIM_SECONDARY, a.DIM_TERTIARY,
       a.DIM_QUATERNARY, a.DIM_5, a.PERIOD, t.FISCAL_YEAR, t.QUARTER, t.MONTH_LABEL,
       a.AMOUNT, 'ACT'
FROM SDP_INSUREME.PUBLIC.FACT_PLAN_VERSION v
JOIN SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY a ON a.VERSION_ID = 1 AND a.PERIOD < v.SWITCHOVER_PERIOD
JOIN SDP_INSUREME.PUBLIC.DIM_TIME t ON t.PERIOD = a.PERIOD
WHERE v.VERSION_TYPE = 'FORECAST';

-- ── 8. Calculated statement on the composed view (version × year × dims) ─────
CREATE OR REPLACE VIEW SDP_INSUREME.PUBLIC.V_CALCULATED_STATEMENT AS
SELECT p.ACCOUNT_CODE, a.ACCOUNT_NAME, a.STATEMENT_SECTION, a.SORT_ORDER,
       p.VERSION_ID, p.FISCAL_YEAR, p.PERIOD,
       p.DIM_PRIMARY, p.DIM_SECONDARY, p.DIM_TERTIARY,
       SUM(p.AMOUNT) AS AMOUNT
FROM SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED p
JOIN SDP_INSUREME.PUBLIC.DIM_ACCOUNT a ON p.ACCOUNT_CODE = a.ACCOUNT_CODE
GROUP BY ALL;
