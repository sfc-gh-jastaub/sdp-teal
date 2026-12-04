-- Chart Gallery extended datasets (served by /api/charts/extended).
-- Optional: if absent the gallery falls back to demo data for these 6 types.
-- Replace the seeded rows with real feeds (GL posting counts, market prices, ownership register).

CREATE OR REPLACE TABLE CHART_DAILY_POSTINGS AS
SELECT DATEADD(day, SEQ4(), DATE_FROM_PARTS({{CURRENT_FY}}, 1, 1)) AS POST_DATE,
  CASE WHEN DAYOFWEEKISO(DATEADD(day, SEQ4(), DATE_FROM_PARTS({{CURRENT_FY}}, 1, 1))) >= 6 THEN UNIFORM(0, 3, RANDOM(11))
       WHEN DAY(DATEADD(day, SEQ4(), DATE_FROM_PARTS({{CURRENT_FY}}, 1, 1))) <= 5 THEN UNIFORM(28, 46, RANDOM(12))
       ELSE UNIFORM(6, 20, RANDOM(13)) END AS POSTINGS
FROM TABLE(GENERATOR(ROWCOUNT => 365));

-- Daily price of the customer's key commodity / input (seeded walk around {{OHLC_START_PRICE}}).
CREATE OR REPLACE TABLE CHART_PRICE_OHLC AS
WITH d AS (SELECT SEQ4() i, DATEADD(day, SEQ4(), DATE_FROM_PARTS({{CURRENT_FY}}, 7, 1)) dt, NORMAL(0, {{OHLC_START_PRICE}} * 0.008, RANDOM(2026)) z,
             UNIFORM(0::float, {{OHLC_START_PRICE}} * 0.01, RANDOM(77)) hw, UNIFORM(0::float, {{OHLC_START_PRICE}} * 0.01, RANDOM(78)) lw FROM TABLE(GENERATOR(ROWCOUNT => 120))),
w AS (SELECT i, dt, hw, lw, {{OHLC_START_PRICE}} + SUM(z) OVER (ORDER BY i) AS c FROM d WHERE DAYOFWEEKISO(dt) <= 5)
SELECT dt AS PRICE_DATE, ROUND(LAG(c, 1, {{OHLC_START_PRICE}}) OVER (ORDER BY i), 2) AS OPEN_PX,
  ROUND(GREATEST(c, LAG(c, 1, {{OHLC_START_PRICE}}) OVER (ORDER BY i)) + hw, 2) AS HIGH_PX,
  ROUND(LEAST(c, LAG(c, 1, {{OHLC_START_PRICE}}) OVER (ORDER BY i)) - lw, 2) AS LOW_PX, ROUND(c, 2) AS CLOSE_PX
FROM w ORDER BY dt;

-- Group → legal entities (from the primary dimension) → JV / partner stakes.
CREATE OR REPLACE TABLE CHART_ENTITY_NETWORK (SOURCE STRING, TARGET STRING, OWNERSHIP_PCT NUMBER(5,1), TARGET_TYPE STRING);
INSERT INTO CHART_ENTITY_NETWORK
SELECT 'Prudential Group', MEMBER_NAME, 100, 'Entity' FROM DIM_DIMENSION_MEMBER WHERE DIMENSION_KEY = 'dim_primary';
