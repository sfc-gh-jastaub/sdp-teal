-- Teal Enterprises (WI-8): data. Real NEA air quality + synthetic business data for three businesses.
-- Re-runnable. Run as ACCOUNTADMIN with: snow sql -c staub_uswest_primary_pat --enable-templating NONE -f db/teal/10_data.sql
USE ROLE ACCOUNTADMIN;
USE WAREHOUSE SDP_TEAL_WH;
CREATE SCHEMA IF NOT EXISTS SDP_TEAL.DATA;
USE SCHEMA SDP_TEAL.DATA;

-- ── Shared signals ──────────────────────────────────────────────────────────────────────────
-- Real: NEA 24-hour PSI and PM2.5, island-wide daily average, Jan 2023 to 16 Oct 2026.
CREATE OR REPLACE TABLE AIR_QUALITY_DAILY AS
SELECT READING_TS::DATE AS DS, ROUND(AVG(PSI_24H)) AS PSI, ROUND(AVG(PM25_24H), 1) AS PM25
FROM HAZE_DEMO_DB.RAW.NEA_PSI_HOURLY
GROUP BY 1;

-- The haze scenarios for 17-30 Oct: PSI stays high for N days (the lever: 3, 7 or 14), then clears,
-- halving its distance to normal air (55) each day. Setting 0 = normal air all fortnight (the baseline).
CREATE OR REPLACE TABLE HAZE_PATH AS
WITH plateau AS (
  SELECT COLUMN1 AS N, COLUMN2 AS PSI FROM VALUES
    (1, 192), (2, 198), (3, 201), (4, 199), (5, 195), (6, 190), (7, 186),
    (8, 182), (9, 178), (10, 175), (11, 172), (12, 169), (13, 166), (14, 163)
), settings AS (SELECT COLUMN1 AS SETTING FROM VALUES (3), (7), (14))
SELECT s.SETTING, p.N, DATEADD(DAY, p.N, '2026-10-16'::DATE) AS DS,
       IFF(p.N <= s.SETTING, p.PSI, ROUND(55 + (l.PSI - 55) * POWER(0.5, p.N - s.SETTING))) AS PSI
FROM settings s CROSS JOIN plateau p JOIN plateau l ON l.N = s.SETTING
UNION ALL
SELECT 0, N, DATEADD(DAY, N, '2026-10-16'::DATE), 55 FROM plateau;

CREATE OR REPLACE TABLE HOTSPOT (HOTSPOT_ID STRING PRIMARY KEY, NAME STRING, AREA STRING, FLOODS_AFTER_HOURS NUMBER) AS
SELECT * FROM VALUES
  ('BT', 'Bukit Timah Road', 'CENTRAL', 1),
  ('OR', 'Orchard / Stamford Canal', 'CENTRAL', 1),
  ('TP', 'Tampines Ave 10', 'EAST', 3),
  ('AM', 'Ang Mo Kio Ave 6', 'NORTH-EAST', 3),
  ('JR', 'Jurong Town Hall Rd', 'WEST', 6);

CREATE OR REPLACE TABLE RAIN_WARNING (WARNING_ID STRING, KIND STRING, ISSUED_AT STRING, WINDOW_TEXT STRING, CENTRAL_HOURS NUMBER, HIGH_HOURS NUMBER, DETAIL STRING) AS
SELECT 'W20261016', 'FLASH_FLOOD', '05:10', '14:00-20:00 today', 3, 6,
       'Heavy rain warning for Singapore, 14:00 to 20:00 today. Flash floods possible at all five hotspots. Central case 3 hours of heavy rain, high case 6 hours.';

CREATE OR REPLACE TABLE BUSINESS (BIZ STRING PRIMARY KEY, BRAND STRING, PERSONA_NAME STRING, PERSONA_TITLE STRING, HAZE_NAME STRING, FLOOD_NAME STRING,
  HAZE_NOUN STRING, FLOOD_NOUN STRING, HAZE_EVENT STRING, FLOOD_EVENT STRING) AS
SELECT * FROM VALUES
  ('INSURANCE', 'Teal Insurance', 'Rachel Tan', 'Area Manager, Health and Motor', 'Haze Outreach', 'Flood Warning', 'customers', 'motor customers', 'hospital visits', 'flood claims'),
  ('AUTOMOTIVE', 'Teal Motors', 'Marcus Lim', 'Area Manager, Dealerships', 'Haze Car Care', 'Dealership Flood', 'customers', 'vehicles', 'service jobs', 'vehicles written off'),
  ('ENERGY', 'Teal Energy', 'Siti Rahman', 'Area Manager, Petrol Stations', 'Haze Stock-up', 'Station Flood', 'stations', 'stations', 'stock-out days', 'run-outs and failed deliveries');

-- One signed-off playbook per business, for flash floods. There is no haze playbook: haze is a new risk.
CREATE OR REPLACE TABLE PLAYBOOK (BIZ STRING, PLAYBOOK_ID STRING, NAME STRING, TRIGGER_KIND STRING, COST_LIMIT_SGD NUMBER, MAX_RANGE_PCT NUMBER, SIGNED_OFF STRING) AS
SELECT * FROM VALUES
  ('INSURANCE', 'FLOOD_V2', 'Flood Playbook v2', 'FLASH_FLOOD', 50000, 25, 'Signed off by Rachel Tan and Motor Claims, Aug 2026'),
  ('AUTOMOTIVE', 'FLOOD_V2', 'Flood Playbook v2', 'FLASH_FLOOD', 50000, 25, 'Signed off by Marcus Lim and Group Risk, Aug 2026'),
  ('ENERGY', 'FLOOD_V2', 'Flood Playbook v2', 'FLASH_FLOOD', 50000, 25, 'Signed off by Siti Rahman and Fuel Logistics, Aug 2026');

-- Model parameters per business and scenario: value per event, share of the at-risk value a campaign
-- avoids or captures, value factor (margin for sales), and the cohort cut-off for the haze path.
CREATE OR REPLACE TABLE BIZ_PARAM (BIZ STRING, SCENARIO STRING, UNIT_VALUE_SGD FLOAT, EFFECTIVENESS FLOAT, VALUE_FACTOR FLOAT, P_THRESHOLD FLOAT, SERIES_IN_SGD BOOLEAN) AS
SELECT * FROM VALUES
  ('INSURANCE', 'HAZE', 4300, 0.28, 1.0, 0.05, FALSE),
  ('AUTOMOTIVE', 'HAZE', 280, 0.42, 1.0, 0.25, FALSE),
  ('ENERGY', 'HAZE', 2400, 0.60, 0.38, 2.0, TRUE),
  ('INSURANCE', 'FLOOD', 14900, 0.18, 1.0, NULL, FALSE),
  ('AUTOMOTIVE', 'FLOOD', 96000, 0.85, 1.0, NULL, FALSE),
  ('ENERGY', 'FLOOD', 28000, 0.80, 1.0, NULL, FALSE);

-- Next best action ladder: the rule text shown in the app and the unit cost. The rule logic lives in
-- REFRESH_SUMMARY (30_summary.sql); higher risk gets a higher level.
CREATE OR REPLACE TABLE NBA_RULE (BIZ STRING, SCENARIO STRING, LEVEL STRING, RULE_TEXT STRING, ACTION STRING, UNIT_COST_SGD FLOAT) AS
SELECT * FROM VALUES
  ('INSURANCE', 'HAZE', 'L3', 'Hospital stay for asthma or COPD in the last 12 months', 'Proactive GP visit', 85),
  ('INSURANCE', 'HAZE', 'L2', 'On an asthma inhaler, no refill in 60 days', 'Reminder to refill asthma medicine', 2),
  ('INSURANCE', 'HAZE', 'L1', 'Other respiratory history', 'Free N95 mask pack', 9),
  ('INSURANCE', 'FLOOD', 'L3', 'Parks in a basement at a hotspot, or a past flood claim', 'Tow truck on standby', 35),
  ('INSURANCE', 'FLOOD', 'L2', 'Has flood cover', 'Safety warning + what to do if the car floods', 0.08),
  ('INSURANCE', 'FLOOD', 'L1', 'Other motor customers in or near a hotspot', 'Safety warning: move the car to higher ground, don''t drive through water', 0.08),
  ('AUTOMOTIVE', 'HAZE', 'L3', 'Car 10+ years old, or a past air-con complaint', 'Priority service slot with courtesy pick-up', 45),
  ('AUTOMOTIVE', 'HAZE', 'L2', 'Cabin filter last changed over 12 months ago', 'Discounted PM2.5 cabin filter, book a slot now', 18),
  ('AUTOMOTIVE', 'HAZE', 'L1', 'Other customers in the worst-hit areas', 'Haze tip + free cabin-filter check at their next visit', 3),
  ('AUTOMOTIVE', 'FLOOD', 'L3', 'Basement lot at a hotspot dealership', 'Move stock off site + sandbag the service bays', 120),
  ('AUTOMOTIVE', 'FLOOD', 'L2', 'Customer delivery or service booking during the warning', 'Move the delivery or booking to another day', 25),
  ('AUTOMOTIVE', 'FLOOD', 'L1', 'Ground-floor stock at hotspot dealerships', 'Move the stock to upper floors', 15),
  ('ENERGY', 'HAZE', 'L3', 'Top-decile footfall in the worst-hit areas', 'Rush a supplier order + loyalty-app promotion', 1800),
  ('ENERGY', 'HAZE', 'L2', 'Stock cover under 3 days', 'Move stock over from low-risk stations', 350),
  ('ENERGY', 'HAZE', 'L1', 'Other busy stations in the worst-hit areas', 'Put masks at the front of the store', 0),
  ('ENERGY', 'FLOOD', 'L3', 'Tank fill point within 200 m of a flood-prone drain', 'Secure the tank fill points, close pumps at the worst-hit sites', 2500),
  ('ENERGY', 'FLOOD', 'L2', 'Tank above 40% at the start of the warning', 'Delay the delivery until the warning ends', 0),
  ('ENERGY', 'FLOOD', 'L1', 'Other stations with a delivery due', 'Bring the delivery forward: fill tanks before the rain', 600);

-- ── Demand history for the ML forecasts (synthetic, driven by the REAL PSI two days earlier) ──
CREATE OR REPLACE TABLE DEMAND_DAILY AS
WITH aq AS (
  SELECT DS, LAG(PSI, 2) OVER (ORDER BY DS) AS PSI_2D FROM AIR_QUALITY_DAILY
), s AS (
  SELECT * FROM VALUES
    ('INSURANCE', 'Respiratory hospital visits', 9.0, 0.16, 0.8),
    ('AUTOMOTIVE', 'Air-con and cabin-filter jobs', 40.0, 0.73, 3.0),
    ('ENERGY', 'Haze-item sales (S$)', 8000.0, 156.0, 400.0) AS t(BIZ, SERIES, BASE, SLOPE, NOISE)
)
-- Demand moves linearly with PSI two days earlier (above and below normal air at 55), so the model
-- can learn the slope from everyday variation, not only from the few haze days.
SELECT s.BIZ, s.SERIES, aq.DS, aq.PSI_2D,
       GREATEST(0, ROUND(
         s.BASE * CASE
           WHEN s.BIZ = 'INSURANCE' AND DAYOFWEEKISO(aq.DS) >= 6 THEN 0.85
           WHEN s.BIZ = 'AUTOMOTIVE' AND DAYOFWEEKISO(aq.DS) = 7 THEN 0.5
           WHEN s.BIZ = 'ENERGY' AND DAYOFWEEKISO(aq.DS) >= 6 THEN 1.15
           ELSE 1 END
         + s.SLOPE * (aq.PSI_2D - 55)
         + s.NOISE * NORMAL(0, 1, RANDOM(7)), 1)) AS Y
FROM aq CROSS JOIN s
WHERE aq.PSI_2D IS NOT NULL AND aq.DS <= '2026-10-16';

-- ── Insurance: 120,400 policyholders (78,600 health, 41,800 motor), no personal data ──────────
CREATE OR REPLACE TABLE INS_CUSTOMER AS
WITH g AS (SELECT SEQ4() AS K FROM TABLE(GENERATOR(ROWCOUNT => 120400))),
r AS (
  SELECT K, K - 78600 AS M, IFF(K < 78600, 'HEALTH', 'MOTOR') AS LINE,
         UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(101)) AS U1, UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(102)) AS U2,
         UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(103)) AS U3, UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(104)) AS U4,
         UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(105)) AS U5, UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(106)) AS U6,
         UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(107)) AS U7, UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(108)) AS U8,
         UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(109)) AS U9, UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(110)) AS U10,
         UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(111)) AS U11, NORMAL(0, 1, RANDOM(112)) AS Z
  FROM g
), h AS (
  SELECT *, CASE WHEN LINE = 'MOTOR' AND M < 1600 THEN 'BT' WHEN LINE = 'MOTOR' AND M < 2850 THEN 'OR'
                 WHEN LINE = 'MOTOR' AND M < 4750 THEN 'TP' WHEN LINE = 'MOTOR' AND M < 6400 THEN 'AM'
                 WHEN LINE = 'MOTOR' AND M < 9200 THEN 'JR' END AS HOTSPOT_ID,
         (LINE = 'HEALTH' AND U3 < 0.036) AS RESP
  FROM r
)
SELECT 'C' || LPAD(TO_VARCHAR(K + 1), 6, '0') AS CUSTOMER_ID,
       LINE,
       COALESCE(hs.AREA,
                CASE WHEN U1 < 0.24 THEN 'WEST' WHEN U1 < 0.44 THEN 'CENTRAL' WHEN U1 < 0.60 THEN 'NORTH' WHEN U1 < 0.80 THEN 'NORTH-EAST' ELSE 'EAST' END) AS AREA,
       22 + FLOOR(U2 * 58)::INT AS AGE,
       RESP AS RESPIRATORY_HISTORY,
       (RESP AND U4 < 0.22) AS HOSPITAL_STAY_12M,
       (RESP AND U5 < 0.55) AS ON_INHALER,
       IFF(RESP AND U5 < 0.55, FLOOR(U6 * 120)::INT, NULL) AS DAYS_SINCE_REFILL,
       (U7 < 0.93) AS MARKETING_CONSENT,
       (U11 < 0.95) AS SERVICE_CONSENT,
       HOTSPOT_ID,
       (LINE = 'MOTOR' AND U8 < 0.04) AS BASEMENT_PARKING,
       (HOTSPOT_ID IS NOT NULL AND U9 < 0.015) AS PAST_FLOOD_CLAIM,
       (LINE = 'MOTOR' AND U10 < 0.46) AS FLOOD_COVER,
       Z AS RISK_NOISE
FROM h LEFT JOIN HOTSPOT hs USING (HOTSPOT_ID);
ALTER TABLE INS_CUSTOMER ADD PRIMARY KEY (CUSTOMER_ID);

-- ── Automotive: 6 dealerships, 1,450 vehicles, 24,000 car owners ─────────────────────────────
CREATE OR REPLACE TABLE AUT_DEALERSHIP (DEALERSHIP_ID STRING PRIMARY KEY, NAME STRING, AREA STRING, HOTSPOT_ID STRING, SERVICE_BAYS NUMBER) AS
SELECT * FROM VALUES
  ('D1', 'Bukit Timah', 'CENTRAL', 'BT', 12), ('D2', 'Tampines', 'EAST', 'TP', 12), ('D3', 'Ang Mo Kio', 'NORTH-EAST', 'AM', 10),
  ('D4', 'Jurong East', 'WEST', 'JR', 12), ('D5', 'Ubi', 'EAST', NULL, 10), ('D6', 'Leng Kee', 'CENTRAL', NULL, 8);

-- Per dealership: vehicles, how many sit on basement or ground-floor lots, how many of those are in
-- the basement, and how many have a customer delivery or service booking during the warning.
CREATE OR REPLACE TABLE AUT_VEHICLE AS
WITH spec AS (
  SELECT * FROM VALUES ('D1', 260, 120, 37, 25), ('D2', 250, 60, 19, 12), ('D3', 230, 50, 15, 11),
                       ('D4', 260, 82, 25, 17), ('D5', 230, 0, 0, 0), ('D6', 220, 0, 0, 0)
    AS t(DEALERSHIP_ID, N, AT_RISK, BASEMENT, BOOKED)
), seq AS (SELECT SEQ4() + 1 AS K FROM TABLE(GENERATOR(ROWCOUNT => 300)))
SELECT s.DEALERSHIP_ID || '-' || LPAD(TO_VARCHAR(q.K), 3, '0') AS VEHICLE_ID,
       s.DEALERSHIP_ID,
       CASE WHEN q.K <= s.BASEMENT THEN 'BASEMENT' WHEN q.K <= s.AT_RISK THEN 'GROUND' ELSE 'UPPER' END AS LOT,
       (q.K > s.BASEMENT AND q.K <= s.BASEMENT + s.BOOKED) AS CUSTOMER_BOOKING_TODAY,
       NOT (q.K > s.BASEMENT AND q.K <= s.BASEMENT + s.BOOKED AND MOD(q.K, 13) = 0) AS CUSTOMER_SMS_CONSENT,
       ROUND(70000 + UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(201)) * 64000, -2) AS VALUE_SGD
FROM spec s JOIN seq q ON q.K <= s.N;
ALTER TABLE AUT_VEHICLE ADD PRIMARY KEY (VEHICLE_ID);

CREATE OR REPLACE TABLE AUT_OWNER AS
WITH g AS (SELECT SEQ4() AS K FROM TABLE(GENERATOR(ROWCOUNT => 24000))),
r AS (
  SELECT K, UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(301)) AS U1, UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(302)) AS U2,
         UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(303)) AS U3, UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(304)) AS U4,
         UNIFORM(0::FLOAT, 1::FLOAT, RANDOM(305)) AS U5, UNIFORM(1, 6, RANDOM(306)) AS D, NORMAL(0, 1, RANDOM(307)) AS Z
  FROM g
)
SELECT 'O' || LPAD(TO_VARCHAR(K + 1), 5, '0') AS OWNER_ID,
       CASE WHEN U1 < 0.24 THEN 'WEST' WHEN U1 < 0.44 THEN 'CENTRAL' WHEN U1 < 0.60 THEN 'NORTH' WHEN U1 < 0.80 THEN 'NORTH-EAST' ELSE 'EAST' END AS AREA,
       'D' || D AS HOME_DEALERSHIP_ID,
       2012 + FLOOR(SQRT(U2) * 14)::INT AS CAR_YEAR,
       DATEADD(DAY, -FLOOR(U3 * 540)::INT, '2026-10-16'::DATE) AS FILTER_LAST_CHANGED,
       (U4 < 0.05) AS AIRCON_COMPLAINT,
       (U5 < 0.91) AS MARKETING_CONSENT,
       Z AS RISK_NOISE
FROM r;
ALTER TABLE AUT_OWNER ADD PRIMARY KEY (OWNER_ID);

-- ── Energy: 38 petrol stations, each with a convenience store ────────────────────────────────
CREATE OR REPLACE TABLE ENE_STATION (STATION_ID STRING PRIMARY KEY, NAME STRING, AREA STRING, HOTSPOT_ID STRING, FOOTFALL_DECILE NUMBER,
  STOCK_COVER_DAYS FLOAT, FILL_POINT_DIST_M NUMBER, TANK_PCT NUMBER, DELIVERY_DUE STRING, DEALER_OWNED BOOLEAN) AS
SELECT * FROM VALUES
  ('S01', 'Bukit Timah', 'CENTRAL', 'BT', 10, 2.0, 120, 34, '15:10', FALSE),
  ('S02', 'Dunearn Road', 'CENTRAL', 'BT', 8, 3.5, 420, 38, '16:20', FALSE),
  ('S03', 'Orchard Road', 'CENTRAL', 'OR', 9, 4.0, 350, 55, '14:40', FALSE),
  ('S04', 'Tampines Ave 10', 'EAST', 'TP', 7, 5.0, 310, 31, '15:50', FALSE),
  ('S05', 'Tampines North', 'EAST', 'TP', 6, 6.0, 280, 48, '18:30', FALSE),
  ('S06', 'Ang Mo Kio', 'NORTH-EAST', 'AM', 7, 4.5, 260, 62, '17:40', FALSE),
  ('S07', 'Jurong Town Hall', 'WEST', 'JR', 8, 3.0, 180, 36, '14:20', FALSE),
  ('S08', 'Jurong West', 'WEST', 'JR', 9, 6.0, 330, 29, '16:00', FALSE),
  ('S09', 'Boon Lay', 'WEST', 'JR', 7, 4.0, 290, 33, '19:10', FALSE),
  ('S10', 'Clementi', 'WEST', NULL, 9, 2.5, 500, 58, NULL, FALSE),
  ('S11', 'Bukit Batok', 'WEST', NULL, 8, 3.5, 450, 61, NULL, FALSE),
  ('S12', 'Choa Chu Kang', 'WEST', NULL, 8, 2.8, 520, 66, NULL, FALSE),
  ('S13', 'Pioneer', 'WEST', NULL, 5, 5.5, 610, 70, NULL, FALSE),
  ('S14', 'Bukit Panjang', 'WEST', NULL, 7, 3.2, 480, 52, NULL, FALSE),
  ('S15', 'Queenstown', 'CENTRAL', NULL, 7, 4.2, 400, 57, NULL, FALSE),
  ('S16', 'Toa Payoh', 'CENTRAL', NULL, 10, 2.2, 430, 49, NULL, FALSE),
  ('S17', 'Novena', 'CENTRAL', NULL, 8, 3.8, 390, 63, NULL, FALSE),
  ('S18', 'Kallang', 'CENTRAL', NULL, 6, 5.0, 300, 54, NULL, TRUE),
  ('S19', 'Bishan', 'CENTRAL', NULL, 9, 2.6, 470, 60, NULL, FALSE),
  ('S20', 'Tiong Bahru', 'CENTRAL', NULL, 6, 4.8, 520, 64, NULL, FALSE),
  ('S21', 'Woodlands', 'NORTH', NULL, 9, 2.9, 540, 59, NULL, FALSE),
  ('S22', 'Yishun', 'NORTH', NULL, 8, 3.4, 460, 51, NULL, FALSE),
  ('S23', 'Sembawang', 'NORTH', NULL, 5, 5.8, 580, 68, NULL, FALSE),
  ('S24', 'Admiralty', 'NORTH', NULL, 6, 4.6, 600, 65, NULL, FALSE),
  ('S25', 'Sengkang', 'NORTH-EAST', NULL, 8, 3.6, 410, 53, NULL, FALSE),
  ('S26', 'Punggol', 'NORTH-EAST', NULL, 7, 4.4, 640, 67, NULL, FALSE),
  ('S27', 'Hougang', 'NORTH-EAST', NULL, 7, 3.9, 380, 56, NULL, FALSE),
  ('S28', 'Serangoon', 'NORTH-EAST', NULL, 6, 5.2, 450, 62, NULL, TRUE),
  ('S29', 'Bedok', 'EAST', NULL, 9, 3.1, 500, 58, NULL, FALSE),
  ('S30', 'Pasir Ris', 'EAST', NULL, 6, 7.0, 560, 69, NULL, FALSE),
  ('S31', 'Changi', 'EAST', NULL, 5, 6.5, 700, 72, NULL, FALSE),
  ('S32', 'Simei', 'EAST', NULL, 5, 6.2, 610, 66, NULL, FALSE),
  ('S33', 'Paya Lebar', 'EAST', NULL, 7, 4.1, 420, 55, NULL, FALSE),
  ('S34', 'Marine Parade', 'EAST', NULL, 6, 5.6, 380, 60, NULL, FALSE),
  ('S35', 'Upper Thomson', 'NORTH', NULL, 7, 4.3, 510, 63, NULL, FALSE),
  ('S36', 'West Coast', 'WEST', NULL, 8, 3.3, 470, 57, NULL, FALSE),
  ('S37', 'Holland Road', 'CENTRAL', NULL, 8, 3.7, 440, 61, NULL, FALSE),
  ('S38', 'Tuas', 'WEST', NULL, 4, 7.5, 750, 74, NULL, FALSE);

-- ── Past storms (synthetic): losses per exposed unit per hour of heavy rain, no warning sent ──
CREATE OR REPLACE TABLE STORM_HISTORY AS
WITH b AS (
  SELECT * FROM VALUES ('INSURANCE', 0.0016, 9200), ('AUTOMOTIVE', 0.0166, 312), ('ENERGY', 0.204, 9) AS t(BIZ, RATE, EXPOSED)
), s AS (SELECT SEQ4() + 1 AS K FROM TABLE(GENERATOR(ROWCOUNT => 10)))
SELECT b.BIZ, DATEADD(DAY, -45 * s.K, '2026-10-01'::DATE) AS STORM_DATE,
       1 + MOD(s.K * 7, 6) AS RAIN_HOURS,
       ROUND(b.EXPOSED * (0.6 + MOD(s.K * 3, 5) / 10)) AS EXPOSED_UNITS,
       b.RATE * (0.85 + MOD(s.K * 11, 7) * 0.05) AS EVENTS_PER_UNIT_HOUR
FROM b CROSS JOIN s;

-- ── Example recipients for the message previews (personal data masked) ──────────────────────
CREATE OR REPLACE TABLE EXAMPLE_RECIPIENT (RECIPIENT_ID STRING, BIZ STRING, SCENARIO STRING, LEVEL STRING, NAME STRING, CONTACT STRING,
  WHY ARRAY, CHANNEL STRING, GREETING STRING, SIGNOFF STRING, FACTS STRING) AS
SELECT COLUMN1, COLUMN2, COLUMN3, COLUMN4, COLUMN5, COLUMN6, SPLIT(COLUMN7, '|'), COLUMN8, COLUMN9, COLUMN10, COLUMN11 FROM VALUES
  ('ins-h-1','INSURANCE','HAZE','L3','Tan W*** M***','t*****@gmail.com','Age 67|Hospital stay for asthma, Mar 2026|Jurong West','email to a health policyholder','Dear Mr Tan','Rachel Tan, Area Manager, Teal Insurance',
   'Haze is forecast for Singapore from 17 Oct. He had a hospital stay for asthma in March 2026 and lives in Jurong West. Offer a free proactive GP review at a Teal panel clinic near Jurong West within the next 7 days, booked in the Teal Insurance app at no cost. Add two short haze tips.'),
  ('ins-h-2','INSURANCE','HAZE','L2','Priya R***','p****.r@outlook.com','Age 41|Inhaler, last refill 74 days ago|Bukit Batok','email to a health policyholder','Dear Priya','Rachel Tan, Area Manager, Teal Insurance',
   'Haze is forecast for Singapore from 17 Oct. Her last asthma inhaler refill was 74 days ago. Remind her to refill her asthma medicine before the haze, at any Teal panel pharmacy, covered by her plan. Add one short haze tip.'),
  ('ins-h-3','INSURANCE','HAZE','L1','Lim C*** H***','l*****@yahoo.com.sg','Age 55|Bronchitis claim, 2024|Clementi','email to a health policyholder','Dear Mr Lim','Rachel Tan, Area Manager, Teal Insurance',
   'Haze is forecast for Singapore from 17 Oct. He has a respiratory history (a bronchitis claim in 2024). A free pack of N95 masks is on its way to his home address. Add two short haze tips.'),
  ('ins-f-1','INSURANCE','FLOOD','L3','Ahmad F***','a****.f@gmail.com','Basement car park, Bukit Timah|Flood claim, Apr 2025','SMS-length email to a motor policyholder','Dear Ahmad','Teal Insurance Motor',
   'A heavy rain warning is out for 14:00 to 20:00 today and flash floods are possible near Bukit Timah, where his car is registered to a basement car park. He has made a flood claim before. A Teal tow truck is on standby for him today through the Teal 24-hour motor line. If it is safe, move the car out of the basement before 14:00, and never drive through flood water.'),
  ('ins-f-2','INSURANCE','FLOOD','L2','Chua S*** L***','c*****@singnet.com.sg','Has flood cover|Registered near Stamford Canal','SMS-length email to a motor policyholder','Dear Ms Chua','Teal Insurance Motor',
   'A heavy rain warning is out for 14:00 to 20:00 today and flash floods are possible near Stamford Canal, where her car is registered. Move the car to higher ground if she can and do not drive through flood water. She has flood cover: if the car floods, do not start the engine, take photos and call the Teal 24-hour motor line.'),
  ('ins-f-3','INSURANCE','FLOOD','L1','Goh K*** W***','g*****@gmail.com','Registered near Tampines Ave 10|No flood cover','SMS-length email to a motor policyholder','Dear Mr Goh','Teal Insurance Motor',
   'A heavy rain warning is out for 14:00 to 20:00 today and flash floods are possible near Tampines Ave 10, where his car is registered. Safety warning: move the car to higher ground before 14:00 if he can, and do not drive through flood water.'),
  ('aut-h-1','AUTOMOTIVE','HAZE','L3','Ng B*** H***','n*****@gmail.com','Toyota Camry, 2016|Air-con complaint, Jun 2026|Jurong East','email to a car owner','Dear Mr Ng','Marcus Lim, Area Manager, Teal Motors',
   'Haze is forecast for Singapore from 17 Oct, which clogs cabin air filters. His car is a 2016 Toyota Camry and he reported an air-con problem in June 2026. Offer a priority service slot this week for an air-con check and PM2.5 cabin filter, with a free courtesy pick-up and drop-off from his home in Jurong East.'),
  ('aut-h-2','AUTOMOTIVE','HAZE','L2','Sharon T***','s*****.t@hotmail.com','Honda Vezel, 2021|Filter last changed Aug 2025|Bukit Panjang','email to a car owner','Dear Sharon','Marcus Lim, Area Manager, Teal Motors',
   'Haze is forecast for Singapore from 17 Oct. Her 2021 Honda Vezel last had its cabin filter changed in August 2025, over 12 months ago. Offer 20% off a PM2.5 cabin filter if she books a slot now, at the Teal Motors service centre nearest Bukit Panjang. Slots fill fast in haze weeks.'),
  ('aut-h-3','AUTOMOTIVE','HAZE','L1','Rajesh K***','r*****@gmail.com','Mazda 3, 2023|Woodlands','email to a car owner','Dear Rajesh','Marcus Lim, Area Manager, Teal Motors',
   'Haze is forecast for Singapore from 17 Oct. Give one haze driving tip for his 2023 Mazda 3 (switch the air-con to recirculate) and tell him a free cabin-filter check is waiting at his next service visit.'),
  ('aut-f-1','AUTOMOTIVE','FLOOD','L3','Dealership manager, Bukit Timah','bt.manager@teal-auto.sg','Basement lot, 37 vehicles|Bukit Timah Road is a flood hotspot','internal message to a dealership manager','Hi Bukit Timah team','Teal Motors Campaign Agent, for Marcus Lim',
   'A heavy rain warning is out for 14:00 to 20:00 today and Bukit Timah Road is a flood hotspot. Action: move the 37 vehicles in the basement lot to the Leng Kee dealership before 13:00 (transport is booked for 10:30) and sandbag the service bay entrances before 13:30. Confirm with one reply when done.'),
  ('aut-f-2','AUTOMOTIVE','FLOOD','L2','Daniel O***','d*****@gmail.com','New car delivery 16:30 today|Tampines dealership','email to a customer','Dear Daniel','Marcus Lim, Area Manager, Teal Motors',
   'A heavy rain warning is out for 14:00 to 20:00 today. His new car delivery at the Tampines dealership was due at 16:30 today. For his safety and to protect the new car, offer to move the handover to tomorrow at 10:00, 14:00 or 17:00, with a full tank on us. Apologise briefly.'),
  ('aut-f-3','AUTOMOTIVE','FLOOD','L1','Dealership manager, Ang Mo Kio','amk.manager@teal-auto.sg','Ground-floor showroom, 35 vehicles','internal message to a dealership manager','Hi Ang Mo Kio team','Teal Motors Campaign Agent, for Marcus Lim',
   'A heavy rain warning is out for 14:00 to 20:00 today. Action: move the 35 vehicles on the ground-floor showroom and forecourt to the upper deck before 13:30. Keep keys tagged by bay. Confirm with one reply when done.'),
  ('ene-h-1','ENERGY','HAZE','L3','Station manager, Toa Payoh','tp.manager@teal-energy.sg','Top-decile footfall|Mask stock: 2 days','internal message to a station manager','Hi Toa Payoh team','Siti Rahman, Area Manager, Teal Energy',
   'Haze is forecast for Singapore from 17 Oct. Toa Payoh is a top-footfall station and mask stock covers only 2 days. A rush supplier order of N95 masks, eye drops and bottled water arrives tomorrow at 07:00, and a loyalty-app promotion for the store goes live on 17 Oct. Please make shelf space at the front of the store.'),
  ('ene-h-2','ENERGY','HAZE','L2','Station manager, Clementi','cl.manager@teal-energy.sg','Stock cover: 2.5 days|Transfer from Pasir Ris (low risk)','internal message to a station manager','Hi Clementi team','Siti Rahman, Area Manager, Teal Energy',
   'Haze is forecast for Singapore from 17 Oct. Clementi has 2.5 days of stock cover for masks and eye drops. A stock transfer from the Pasir Ris station (low risk) arrives today at 18:00. Please receive it and put masks at the front of the store.'),
  ('ene-h-3','ENERGY','HAZE','L1','Station manager, Jurong West','jw.manager@teal-energy.sg','Busy forecourt shop|Stock cover: 6 days','internal message to a station manager','Hi Jurong West team','Siti Rahman, Area Manager, Teal Energy',
   'Haze is forecast for Singapore from 17 Oct. Jurong West has 6 days of stock cover. Please move N95 masks, eye drops and bottled water to the front of the store and next to the counter today.'),
  ('ene-f-1','ENERGY','FLOOD','L3','Station manager, Bukit Timah','bt.manager@teal-energy.sg','Fill point 120 m from Bukit Timah Canal|Delivery due 15:10','internal message to a station manager','Hi Bukit Timah team','Teal Energy Campaign Agent, for Siti Rahman',
   'A heavy rain warning is out for 14:00 to 20:00 today. The tank fill point is 120 m from the Bukit Timah Canal. Action: secure and cap the fill points before 13:30, and be ready to close the two pumps nearest the drain if water rises. Today''s 15:10 delivery is cancelled and rebooked for after the warning.'),
  ('ene-f-2','ENERGY','FLOOD','L2','Station manager, Ang Mo Kio','amk.manager@teal-energy.sg','Tank at 62%|Delivery due 17:40','internal message to a station manager','Hi Ang Mo Kio team','Teal Energy Campaign Agent, for Siti Rahman',
   'A heavy rain warning is out for 14:00 to 20:00 today. Today''s 17:40 fuel delivery is delayed until the warning ends. The tank is at 62%, which covers sales until tomorrow morning. No action needed beyond the usual checks.'),
  ('ene-f-3','ENERGY','FLOOD','L1','Fuel logistics · tanker dispatch','dispatch@teal-energy.sg','4 deliveries to bring forward|Tankers T-07 and T-11','internal message to fuel logistics','Hi dispatch team','Teal Energy Campaign Agent, for Siti Rahman',
   'A heavy rain warning is out for 14:00 to 20:00 today. Action: bring forward 4 deliveries to hotspot stations so tanks are filled before 13:00, using tankers T-07 and T-11. The station list and new times are on the dispatch board. Confirm with one reply.');

-- ── State: campaigns, queue, drafts, agent runs, briefs ────────────────────────────────────
CREATE TABLE IF NOT EXISTS CAMPAIGN (BIZ STRING, SCENARIO STRING, SETTING NUMBER, STATUS STRING, PLANNED_BY STRING, REASON STRING,
  PLANNED_AT TIMESTAMP_NTZ, SENT_AT TIMESTAMP_NTZ, APPROVED_AT TIMESTAMP_NTZ);
CREATE TABLE IF NOT EXISTS CAMPAIGN_QUEUE (BIZ STRING, SCENARIO STRING, ENTITY_ID STRING, LEVEL STRING, STATUS STRING);
CREATE TABLE IF NOT EXISTS MESSAGE_DRAFT (RECIPIENT_ID STRING, SUBJECT STRING, BODY STRING, DRAFTED_AT TIMESTAMP_NTZ, DRAFTED_BY STRING, MODEL STRING);
CREATE TABLE IF NOT EXISTS AGENT_RUN (RUN_ID STRING, BIZ STRING, STARTED_AT TIMESTAMP_NTZ, FINISHED_AT TIMESTAMP_NTZ, STATUS STRING,
  PROMPT STRING, RESPONSE VARIANT, RESPONSE_TEXT STRING, TOOLS_USED ARRAY, ERROR STRING, RAN_AS STRING);
CREATE TABLE IF NOT EXISTS AGENT_STEP (RUN_ID STRING, BIZ STRING, STAGE NUMBER, NAME STRING, TOOL STRING, TS TIMESTAMP_NTZ, KEY_NUMBER STRING, REASON STRING, DONE_BY STRING);
CREATE TABLE IF NOT EXISTS BRIEF (BIZ STRING, SUMMARY STRING, HAZE_DECISION STRING, HAZE_RULE STRING, FLOOD_DECISION STRING, FLOOD_RULE STRING, WRITTEN_AT TIMESTAMP_NTZ, MODEL STRING);

-- Checks
SELECT 'INS_CUSTOMER' AS T, COUNT(*) AS N, COUNT_IF(LINE = 'HEALTH') AS A, COUNT_IF(RESPIRATORY_HISTORY) AS B, COUNT_IF(HOTSPOT_ID IS NOT NULL) AS C FROM INS_CUSTOMER
UNION ALL SELECT 'AUT_VEHICLE', COUNT(*), COUNT_IF(LOT = 'BASEMENT'), COUNT_IF(LOT IN ('BASEMENT', 'GROUND')), COUNT_IF(CUSTOMER_BOOKING_TODAY) FROM AUT_VEHICLE
UNION ALL SELECT 'AUT_OWNER', COUNT(*), COUNT_IF(AREA IN ('WEST', 'CENTRAL', 'NORTH')), COUNT_IF(FILTER_LAST_CHANGED < '2026-04-16'), COUNT_IF(AIRCON_COMPLAINT) FROM AUT_OWNER
UNION ALL SELECT 'ENE_STATION', COUNT(*), COUNT_IF(HOTSPOT_ID IS NOT NULL), COUNT_IF(DELIVERY_DUE IS NOT NULL), COUNT_IF(DEALER_OWNED) FROM ENE_STATION
UNION ALL SELECT 'DEMAND_DAILY', COUNT(*), COUNT(DISTINCT BIZ), 0, MAX(PSI_2D) FROM DEMAND_DAILY;
