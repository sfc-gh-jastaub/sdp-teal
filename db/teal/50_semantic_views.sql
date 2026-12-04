-- Teal Enterprises (WI-8): one semantic view and one Cortex Agent per business. Re-runnable; run
-- after 40_procs.sql. The agent prepares the flash-flood campaign inside the signed-off playbook and
-- stops before send (sending is a button for a person in the app).
USE ROLE ACCOUNTADMIN;
USE WAREHOUSE SDP_TEAL_WH;
USE SCHEMA SDP_TEAL.DATA;

-- Per-business views so each semantic view only sees its own business.
CREATE OR REPLACE VIEW V_INS_COHORT AS SELECT SCENARIO, SETTING, ENTITY_ID AS CUSTOMER_ID, LEVEL FROM COHORT WHERE BIZ = 'INSURANCE';
CREATE OR REPLACE VIEW V_AUT_VEHICLE_COHORT AS SELECT SETTING, ENTITY_ID AS VEHICLE_ID, LEVEL FROM COHORT WHERE BIZ = 'AUTOMOTIVE' AND SCENARIO = 'FLOOD';
CREATE OR REPLACE VIEW V_AUT_OWNER_COHORT AS SELECT SETTING, ENTITY_ID AS OWNER_ID, LEVEL FROM COHORT WHERE BIZ = 'AUTOMOTIVE' AND SCENARIO = 'HAZE';
CREATE OR REPLACE VIEW V_ENE_COHORT AS SELECT SCENARIO, SETTING, ENTITY_ID AS STATION_ID, LEVEL FROM COHORT WHERE BIZ = 'ENERGY';
CREATE OR REPLACE VIEW V_DEMAND AS SELECT BIZ, SERIES, DS, PSI_2D, Y AS DEMAND FROM DEMAND_DAILY;
CREATE OR REPLACE VIEW V_INS_DEMAND AS SELECT DS, PSI_2D, DEMAND FROM V_DEMAND WHERE BIZ = 'INSURANCE';
CREATE OR REPLACE VIEW V_AUT_DEMAND AS SELECT DS, PSI_2D, DEMAND FROM V_DEMAND WHERE BIZ = 'AUTOMOTIVE';
CREATE OR REPLACE VIEW V_ENE_DEMAND AS SELECT DS, PSI_2D, DEMAND FROM V_DEMAND WHERE BIZ = 'ENERGY';

-- ── Insurance ───────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE SEMANTIC VIEW SV_TEAL_INSURANCE
  TABLES (
    customer AS SDP_TEAL.DATA.INS_CUSTOMER PRIMARY KEY (CUSTOMER_ID)
      WITH SYNONYMS ('policyholders', 'customers', 'health customers', 'motor customers')
      COMMENT = 'Teal Insurance policyholders in Singapore (health and motor), no personal data.',
    hotspot AS SDP_TEAL.DATA.HOTSPOT PRIMARY KEY (HOTSPOT_ID)
      WITH SYNONYMS ('flood hotspots', 'flood-prone areas')
      COMMENT = 'Singapore flash-flood hotspots and how many hours of heavy rain flood each one.',
    cohort AS SDP_TEAL.DATA.V_INS_COHORT
      WITH SYNONYMS ('campaign cohort', 'at-risk customers', 'audience')
      COMMENT = 'Customers in each campaign cohort by scenario (HAZE or FLOOD) and setting (days of haze or hours of rain), with the next best action level.',
    demand AS SDP_TEAL.DATA.V_INS_DEMAND
      WITH SYNONYMS ('respiratory hospital visits', 'hospital visits', 'respiratory claims')
      COMMENT = 'Daily respiratory hospital visits and the PSI two days earlier.'
  )
  RELATIONSHIPS (
    customer_to_hotspot AS customer (HOTSPOT_ID) REFERENCES hotspot,
    cohort_to_customer AS cohort (CUSTOMER_ID) REFERENCES customer
  )
  DIMENSIONS (
    customer.line AS LINE COMMENT = 'Insurance line' SAMPLE_VALUES ('HEALTH', 'MOTOR') IS_ENUM,
    customer.area AS AREA COMMENT = 'Region of Singapore' SAMPLE_VALUES ('WEST', 'CENTRAL', 'NORTH', 'NORTH-EAST', 'EAST') IS_ENUM,
    customer.age AS AGE COMMENT = 'Age in years',
    customer.respiratory_history AS RESPIRATORY_HISTORY COMMENT = 'Has a respiratory history (asthma, COPD, bronchitis)',
    customer.flood_cover AS FLOOD_COVER COMMENT = 'Motor policy includes flood cover',
    customer.basement_parking AS BASEMENT_PARKING COMMENT = 'Car registered to a basement car park',
    hotspot.hotspot_name AS NAME COMMENT = 'Flood hotspot name' SAMPLE_VALUES ('Bukit Timah Road', 'Orchard / Stamford Canal', 'Tampines Ave 10', 'Ang Mo Kio Ave 6', 'Jurong Town Hall Rd') IS_ENUM,
    hotspot.floods_after_hours AS FLOODS_AFTER_HOURS COMMENT = 'Hours of heavy rain after which the hotspot floods',
    cohort.scenario AS SCENARIO COMMENT = 'Campaign scenario' SAMPLE_VALUES ('HAZE', 'FLOOD') IS_ENUM,
    cohort.setting AS SETTING COMMENT = 'Days of haze (3, 7, 14) or hours of heavy rain (1, 3, 6)',
    cohort.level AS LEVEL COMMENT = 'Next best action level, or EXCLUDED for no consent' SAMPLE_VALUES ('L1', 'L2', 'L3', 'EXCLUDED') IS_ENUM,
    demand.ds AS DS COMMENT = 'Date'
  )
  METRICS (
    customer.policyholder_count AS COUNT(customer.CUSTOMER_ID) COMMENT = 'Number of policyholders',
    cohort.cohort_size AS COUNT(cohort.CUSTOMER_ID) COMMENT = 'Number of customers in the cohort',
    demand.hospital_visits AS SUM(demand.DEMAND) COMMENT = 'Respiratory hospital visits',
    demand.avg_psi AS AVG(demand.PSI_2D) COMMENT = 'Average PSI two days earlier'
  )
  COMMENT = 'Teal Insurance: policyholders, flood hotspots, campaign cohorts and respiratory hospital visits.';

-- ── Automotive ──────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE SEMANTIC VIEW SV_TEAL_AUTOMOTIVE
  TABLES (
    dealership AS SDP_TEAL.DATA.AUT_DEALERSHIP PRIMARY KEY (DEALERSHIP_ID)
      WITH SYNONYMS ('dealerships', 'showrooms', 'sites')
      COMMENT = 'Teal Motors dealerships in Singapore, their service bays and flood hotspot.',
    vehicle AS SDP_TEAL.DATA.AUT_VEHICLE PRIMARY KEY (VEHICLE_ID)
      WITH SYNONYMS ('vehicles', 'stock', 'cars in stock')
      COMMENT = 'Vehicles in stock by dealership and lot (BASEMENT, GROUND, UPPER), with value in S$.',
    owner AS SDP_TEAL.DATA.AUT_OWNER PRIMARY KEY (OWNER_ID)
      WITH SYNONYMS ('car owners', 'service customers')
      COMMENT = 'Service customers: car year, cabin filter last changed, air-con complaints.',
    hotspot AS SDP_TEAL.DATA.HOTSPOT PRIMARY KEY (HOTSPOT_ID)
      WITH SYNONYMS ('flood hotspots')
      COMMENT = 'Singapore flash-flood hotspots and how many hours of heavy rain flood each one.',
    vehicle_cohort AS SDP_TEAL.DATA.V_AUT_VEHICLE_COHORT
      WITH SYNONYMS ('vehicles at risk', 'flood cohort')
      COMMENT = 'Vehicles at risk in the flood scenario by hours of heavy rain, with the next best action level.',
    owner_cohort AS SDP_TEAL.DATA.V_AUT_OWNER_COHORT
      WITH SYNONYMS ('haze cohort', 'customers to contact')
      COMMENT = 'Car owners in the haze campaign cohort by days of haze, with the next best action level.'
  )
  RELATIONSHIPS (
    dealership_to_hotspot AS dealership (HOTSPOT_ID) REFERENCES hotspot,
    vehicle_to_dealership AS vehicle (DEALERSHIP_ID) REFERENCES dealership,
    vehicle_cohort_to_vehicle AS vehicle_cohort (VEHICLE_ID) REFERENCES vehicle,
    owner_cohort_to_owner AS owner_cohort (OWNER_ID) REFERENCES owner
  )
  DIMENSIONS (
    dealership.dealership_name AS NAME COMMENT = 'Dealership' SAMPLE_VALUES ('Bukit Timah', 'Tampines', 'Ang Mo Kio', 'Jurong East', 'Ubi', 'Leng Kee') IS_ENUM,
    vehicle.lot AS LOT COMMENT = 'Where the vehicle is parked' SAMPLE_VALUES ('BASEMENT', 'GROUND', 'UPPER') IS_ENUM,
    vehicle.customer_booking_today AS CUSTOMER_BOOKING_TODAY COMMENT = 'Customer delivery or service booking during today''s warning',
    owner.owner_area AS AREA COMMENT = 'Region of Singapore' SAMPLE_VALUES ('WEST', 'CENTRAL', 'NORTH', 'NORTH-EAST', 'EAST') IS_ENUM,
    owner.car_year AS CAR_YEAR COMMENT = 'Model year of the car',
    hotspot.hotspot_name AS NAME COMMENT = 'Flood hotspot name' SAMPLE_VALUES ('Bukit Timah Road', 'Tampines Ave 10', 'Ang Mo Kio Ave 6', 'Jurong Town Hall Rd') IS_ENUM,
    vehicle_cohort.flood_setting AS SETTING COMMENT = 'Hours of heavy rain (1, 3, 6)',
    vehicle_cohort.flood_level AS LEVEL COMMENT = 'Next best action level' SAMPLE_VALUES ('L1', 'L2', 'L3', 'EXCLUDED') IS_ENUM,
    owner_cohort.haze_setting AS SETTING COMMENT = 'Days of haze (3, 7, 14)',
    owner_cohort.haze_level AS LEVEL COMMENT = 'Next best action level' SAMPLE_VALUES ('L1', 'L2', 'L3', 'EXCLUDED') IS_ENUM
  )
  METRICS (
    dealership.dealership_count AS COUNT(dealership.DEALERSHIP_ID) COMMENT = 'Number of dealerships',
    dealership.total_service_bays AS SUM(dealership.SERVICE_BAYS) COMMENT = 'Service bays',
    vehicle.vehicle_count AS COUNT(vehicle.VEHICLE_ID) COMMENT = 'Number of vehicles in stock',
    vehicle.stock_value_sgd AS SUM(vehicle.VALUE_SGD) COMMENT = 'Stock value in S$',
    vehicle_cohort.vehicles_at_risk AS COUNT(vehicle_cohort.VEHICLE_ID) COMMENT = 'Vehicles in the flood cohort',
    owner_cohort.owners_in_cohort AS COUNT(owner_cohort.OWNER_ID) COMMENT = 'Car owners in the haze cohort'
  )
  COMMENT = 'Teal Motors: dealerships, vehicle stock, service customers and campaign cohorts.';

-- ── Energy ──────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE SEMANTIC VIEW SV_TEAL_ENERGY
  TABLES (
    station AS SDP_TEAL.DATA.ENE_STATION PRIMARY KEY (STATION_ID)
      WITH SYNONYMS ('petrol stations', 'stations', 'convenience stores', 'sites')
      COMMENT = 'Teal Energy petrol stations in Singapore: footfall, stock cover, tank level, fill-point distance to a drain and today''s delivery.',
    hotspot AS SDP_TEAL.DATA.HOTSPOT PRIMARY KEY (HOTSPOT_ID)
      WITH SYNONYMS ('flood hotspots')
      COMMENT = 'Singapore flash-flood hotspots and how many hours of heavy rain flood each one.',
    cohort AS SDP_TEAL.DATA.V_ENE_COHORT
      WITH SYNONYMS ('campaign cohort', 'stations at risk')
      COMMENT = 'Stations in each campaign cohort by scenario (HAZE or FLOOD) and setting, with the next best action level.',
    demand AS SDP_TEAL.DATA.V_ENE_DEMAND
      WITH SYNONYMS ('haze-item sales', 'mask sales', 'sales')
      COMMENT = 'Daily sales of haze items (masks, eye drops, water) across all stations in S$, and the PSI two days earlier.'
  )
  RELATIONSHIPS (
    station_to_hotspot AS station (HOTSPOT_ID) REFERENCES hotspot,
    cohort_to_station AS cohort (STATION_ID) REFERENCES station
  )
  DIMENSIONS (
    station.station_name AS NAME COMMENT = 'Station name',
    station.station_area AS AREA COMMENT = 'Region of Singapore' SAMPLE_VALUES ('WEST', 'CENTRAL', 'NORTH', 'NORTH-EAST', 'EAST') IS_ENUM,
    station.delivery_due AS DELIVERY_DUE COMMENT = 'Time of today''s tanker delivery, if any',
    station.dealer_owned AS DEALER_OWNED COMMENT = 'Dealer-owned station, outside company campaigns',
    hotspot.hotspot_name AS NAME COMMENT = 'Flood hotspot name' SAMPLE_VALUES ('Bukit Timah Road', 'Orchard / Stamford Canal', 'Tampines Ave 10', 'Ang Mo Kio Ave 6', 'Jurong Town Hall Rd') IS_ENUM,
    cohort.scenario AS SCENARIO COMMENT = 'Campaign scenario' SAMPLE_VALUES ('HAZE', 'FLOOD') IS_ENUM,
    cohort.setting AS SETTING COMMENT = 'Days of haze (3, 7, 14) or hours of heavy rain (1, 3, 6)',
    cohort.level AS LEVEL COMMENT = 'Next best action level' SAMPLE_VALUES ('L1', 'L2', 'L3', 'EXCLUDED') IS_ENUM,
    demand.ds AS DS COMMENT = 'Date'
  )
  METRICS (
    station.station_count AS COUNT(station.STATION_ID) COMMENT = 'Number of stations',
    station.avg_stock_cover_days AS AVG(station.STOCK_COVER_DAYS) COMMENT = 'Average days of haze-item stock cover',
    station.avg_tank_pct AS AVG(station.TANK_PCT) COMMENT = 'Average tank level, percent',
    cohort.stations_in_cohort AS COUNT(cohort.STATION_ID) COMMENT = 'Stations in the cohort',
    demand.haze_item_sales_sgd AS SUM(demand.DEMAND) COMMENT = 'Haze-item sales in S$',
    demand.avg_psi AS AVG(demand.PSI_2D) COMMENT = 'Average PSI two days earlier'
  )
  COMMENT = 'Teal Energy: petrol stations, flood hotspots, campaign cohorts and haze-item sales.';
