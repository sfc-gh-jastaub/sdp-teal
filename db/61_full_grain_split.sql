-- =============================================================================
-- 61_full_grain_split.sql
-- Splits REVENUE and COGS plan rows (volume-driven lines, down to gross margin)
-- from Entity × Category to the full planning grain:
--   DIM_PRIMARY (Entity) × DIM_SECONDARY (Category) × DIM_TERTIARY (Product Line)
--   × DIM_QUATERNARY (Region) × DIM_5 (Brand)
-- Rules:
--   Product Line — Actuals: GL mix per account/entity/category/month (reconciles to
--                  FACT_GL_ACTUALS); Budget/Forecast: MAP_GRAIN_PRODUCT_LINE shares.
--   Region       — 1:1 from Entity (MAP_GRAIN_REGION).
--   Brand        — MAP_GRAIN_BRAND shares (GL carries no brand).
--   OpEx, D&A, non-operating, tax, BS and CF stay at Entity × Category grain
--   (market practice: managed by entity/function; brand/product views below
--   gross margin are allocated at report time). Only Region is filled.
-- Requires 60_time_version_split.sql first. Idempotent (only splits rows still at 'ALL').
-- Token: SDP_INSUREME
-- =============================================================================

CREATE TABLE IF NOT EXISTS SDP_INSUREME.PUBLIC.MAP_GRAIN_PRODUCT_LINE (CATEGORY VARCHAR, PRODUCT_LINE VARCHAR, SHARE FLOAT);
CREATE TABLE IF NOT EXISTS SDP_INSUREME.PUBLIC.MAP_GRAIN_REGION (ENTITY VARCHAR, REGION VARCHAR);
CREATE TABLE IF NOT EXISTS SDP_INSUREME.PUBLIC.MAP_GRAIN_BRAND (BRAND VARCHAR, SHARE FLOAT);

INSERT INTO SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY
  (ENTRY_ID, VERSION_ID, MODULE, ACCOUNT_CODE, DIM_PRIMARY, DIM_SECONDARY, DIM_TERTIARY,
   DIM_QUATERNARY, DIM_5, PERIOD, AMOUNT, INPUT_METHOD, CREATED_BY)
WITH src AS (
  SELECT * FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY
  WHERE MODULE IN ('revenue', 'cogs') AND DIM_TERTIARY = 'ALL'
),
gl AS (   -- GL product-line mix per plan account × entity × category × month
  SELECT PLAN_ACCOUNT_CODE, DIM_PRIMARY, DIM_SECONDARY, DIM_TERTIARY AS PL, PERIOD,
         MAPPED_AMOUNT / NULLIF(SUM(MAPPED_AMOUNT) OVER (PARTITION BY PLAN_ACCOUNT_CODE, DIM_PRIMARY, DIM_SECONDARY, PERIOD), 0) AS SHARE
  FROM SDP_INSUREME.PUBLIC.V_MAPPED_ACTUALS
),
pl AS (
  SELECT s.ENTRY_ID, m.PRODUCT_LINE,
         COALESCE(IFF(s.VERSION_ID = 1, g.SHARE, NULL), m.SHARE) AS SHARE
  FROM src s
  JOIN SDP_INSUREME.PUBLIC.MAP_GRAIN_PRODUCT_LINE m ON m.CATEGORY = s.DIM_SECONDARY
  LEFT JOIN gl g ON s.VERSION_ID = 1 AND g.PLAN_ACCOUNT_CODE = s.ACCOUNT_CODE AND g.DIM_PRIMARY = s.DIM_PRIMARY
               AND g.DIM_SECONDARY = s.DIM_SECONDARY AND g.PL = m.PRODUCT_LINE AND g.PERIOD = s.PERIOD
)
SELECT s.ENTRY_ID || '|' || p.PRODUCT_LINE || '|' || b.BRAND,
       s.VERSION_ID, s.MODULE, s.ACCOUNT_CODE, s.DIM_PRIMARY, s.DIM_SECONDARY,
       p.PRODUCT_LINE, COALESCE(r.REGION, 'ALL'), b.BRAND, s.PERIOD,
       s.AMOUNT * p.SHARE * b.SHARE, s.INPUT_METHOD, s.CREATED_BY
FROM src s
JOIN pl p ON p.ENTRY_ID = s.ENTRY_ID
CROSS JOIN SDP_INSUREME.PUBLIC.MAP_GRAIN_BRAND b
LEFT JOIN SDP_INSUREME.PUBLIC.MAP_GRAIN_REGION r ON r.ENTITY = s.DIM_PRIMARY;

DELETE FROM SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY
WHERE MODULE IN ('revenue', 'cogs') AND DIM_TERTIARY = 'ALL'
  AND EXISTS (SELECT 1 FROM SDP_INSUREME.PUBLIC.MAP_GRAIN_PRODUCT_LINE m WHERE m.CATEGORY = DIM_SECONDARY);

UPDATE SDP_INSUREME.PUBLIC.FACT_PLAN_ENTRY e SET DIM_QUATERNARY = r.REGION
FROM SDP_INSUREME.PUBLIC.MAP_GRAIN_REGION r
WHERE e.DIM_PRIMARY = r.ENTITY AND e.DIM_QUATERNARY = 'ALL';
