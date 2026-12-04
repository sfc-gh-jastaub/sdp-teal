-- Teal Enterprises (WI-8): campaign procedures, shared by the app (Investigate path) and the
-- Cortex Agents (Approve path), plus the morning brief and prep. Re-runnable; run after 30_summary.sql.
-- Procedures return OBJECT_CONSTRUCT(...)::STRING (SAR reads a string; agents get a single value).
USE ROLE ACCOUNTADMIN;
USE WAREHOUSE SDP_TEAL_WH;
USE SCHEMA SDP_TEAL.DATA;

CREATE OR REPLACE FUNCTION FMT_SGD(N FLOAT) RETURNS STRING AS
$$
  CASE WHEN N IS NULL THEN '-'
       WHEN ABS(N) >= 1000000 THEN 'S$' || TO_VARCHAR(ROUND(N / 1000000, 2)::NUMBER(12, 2)) || 'm'
       WHEN ABS(N) >= 100000 THEN 'S$' || TO_VARCHAR(ROUND(N / 1000)::NUMBER(12, 0)) || 'k'
       WHEN ABS(N) >= 1000 THEN 'S$' || TO_VARCHAR(ROUND(N / 1000, 1)::NUMBER(12, 1)) || 'k'
       ELSE 'S$' || TO_VARCHAR(ROUND(N)::NUMBER(12, 0)) END
$$;

CREATE OR REPLACE FUNCTION FMT_INT(N FLOAT) RETURNS STRING AS
$$ TRIM(TO_VARCHAR(ROUND(N), '999,999,999')) $$;

-- ── PLAN_CAMPAIGN: the cohort for one setting goes into the queue (app and agent) ────────────
CREATE OR REPLACE PROCEDURE PLAN_CAMPAIGN(BIZ STRING, SCENARIO STRING, SETTING NUMBER, REASON STRING, PLANNED_BY STRING)
RETURNS STRING LANGUAGE SQL EXECUTE AS CALLER AS
$$
DECLARE
  res STRING;
BEGIN
  DELETE FROM SDP_TEAL.DATA.CAMPAIGN WHERE BIZ = :BIZ AND SCENARIO = :SCENARIO;
  DELETE FROM SDP_TEAL.DATA.CAMPAIGN_QUEUE WHERE BIZ = :BIZ AND SCENARIO = :SCENARIO;
  INSERT INTO SDP_TEAL.DATA.CAMPAIGN (BIZ, SCENARIO, SETTING, STATUS, PLANNED_BY, REASON, PLANNED_AT)
    SELECT :BIZ, :SCENARIO, :SETTING, IFF(:PLANNED_BY = 'AGENT', 'AWAITING_APPROVAL', 'PLANNED'), :PLANNED_BY, :REASON, CURRENT_TIMESTAMP();
  INSERT INTO SDP_TEAL.DATA.CAMPAIGN_QUEUE (BIZ, SCENARIO, ENTITY_ID, LEVEL, STATUS)
    SELECT BIZ, SCENARIO, ENTITY_ID, LEVEL, IFF(LEVEL = 'EXCLUDED', 'EXCLUDED', 'PENDING')
    FROM SDP_TEAL.DATA.COHORT WHERE BIZ = :BIZ AND SCENARIO = :SCENARIO AND SETTING = :SETTING;
  SELECT OBJECT_CONSTRUCT('biz', BIZ, 'scenario', SCENARIO, 'setting', SETTING, 'cohort', COHORT_N, 'excluded', EXCLUDED_N,
           'to_message', ELIGIBLE_N, 'l3', L3_N, 'l2', L2_N, 'l1', L1_N, 'campaign_cost_sgd', CAMPAIGN_COST,
           'at_risk_sgd', AT_RISK, 'net_value_sgd', NET_VALUE, 'status', 'queued, waiting for a person to send')::STRING
    INTO :res
  FROM SDP_TEAL.DATA.SCENARIO_SUMMARY WHERE BIZ = :BIZ AND SCENARIO = :SCENARIO AND SETTING = :SETTING;
  RETURN res;
END;
$$;

-- ── DRAFT_MESSAGES: one AI_COMPLETE draft per example recipient (one per level) ────────────
CREATE OR REPLACE PROCEDURE DRAFT_MESSAGES(BIZ STRING, SCENARIO STRING, DRAFTED_BY STRING)
RETURNS STRING LANGUAGE SQL EXECUTE AS CALLER AS
$$
DECLARE
  res STRING;
BEGIN
  DELETE FROM SDP_TEAL.DATA.MESSAGE_DRAFT
    WHERE RECIPIENT_ID IN (SELECT RECIPIENT_ID FROM SDP_TEAL.DATA.EXAMPLE_RECIPIENT WHERE BIZ = :BIZ AND SCENARIO = :SCENARIO);
  -- The raw AI text lands in BODY first and is split in a second statement, so the AI call is
  -- evaluated once per recipient.
  INSERT INTO SDP_TEAL.DATA.MESSAGE_DRAFT (RECIPIENT_ID, SUBJECT, BODY, DRAFTED_AT, DRAFTED_BY, MODEL)
    SELECT r.RECIPIENT_ID, NULL,
      AI_COMPLETE('claude-sonnet-4-5',
        'You write short messages for ' || b.BRAND || ', part of Teal Enterprises in Singapore. Write one ' || r.CHANNEL || '. ' ||
        'Greeting: "' || r.GREETING || '". Situation: ' || r.FACTS || ' ' ||
        'Rules: plain British English, calm and warm, 60 to 110 words in the body, one clear action, no emojis, no markdown, ' ||
        'no placeholders in square brackets, no phone numbers, keep every date and number exactly as given, sign off with: ' || r.SIGNOFF || '. ' ||
        'Output exactly: a first line starting "SUBJECT: ", then a blank line, then the body including the greeting and sign-off.'),
      CURRENT_TIMESTAMP(), :DRAFTED_BY, 'claude-sonnet-4-5'
    FROM SDP_TEAL.DATA.EXAMPLE_RECIPIENT r JOIN SDP_TEAL.DATA.BUSINESS b ON b.BIZ = r.BIZ
    WHERE r.BIZ = :BIZ AND r.SCENARIO = :SCENARIO;
  UPDATE SDP_TEAL.DATA.MESSAGE_DRAFT
    SET SUBJECT = TRIM(REGEXP_SUBSTR(BODY, 'SUBJECT:[ ]*([^\n]+)', 1, 1, 'e', 1)),
        BODY = TRIM(REGEXP_REPLACE(BODY, '^[[:space:]]*SUBJECT:[^\n]*', ''), ' \n\r\t')
    WHERE SUBJECT IS NULL;
  SELECT OBJECT_CONSTRUCT('drafted', COUNT(*), 'model', 'claude-sonnet-4-5', 'subjects', ARRAY_AGG(SUBJECT))::STRING INTO :res
  FROM SDP_TEAL.DATA.MESSAGE_DRAFT d JOIN SDP_TEAL.DATA.EXAMPLE_RECIPIENT r ON r.RECIPIENT_ID = d.RECIPIENT_ID
  WHERE r.BIZ = :BIZ AND r.SCENARIO = :SCENARIO;
  RETURN res;
END;
$$;

-- ── REDRAFT_MESSAGE: the app's live "Redraft" for one recipient ────────────────────────────
CREATE OR REPLACE PROCEDURE REDRAFT_MESSAGE(RECIPIENT_ID STRING)
RETURNS STRING LANGUAGE SQL EXECUTE AS CALLER AS
$$
DECLARE
  res STRING;
BEGIN
  DELETE FROM SDP_TEAL.DATA.MESSAGE_DRAFT WHERE RECIPIENT_ID = :RECIPIENT_ID;
  INSERT INTO SDP_TEAL.DATA.MESSAGE_DRAFT (RECIPIENT_ID, SUBJECT, BODY, DRAFTED_AT, DRAFTED_BY, MODEL)
    SELECT r.RECIPIENT_ID, NULL,
      AI_COMPLETE('claude-sonnet-4-5',
        'You write short messages for ' || b.BRAND || ', part of Teal Enterprises in Singapore. Write one ' || r.CHANNEL || '. ' ||
        'Greeting: "' || r.GREETING || '". Situation: ' || r.FACTS || ' ' ||
        'Rules: plain British English, calm and warm, 60 to 110 words in the body, one clear action, no emojis, no markdown, ' ||
        'no placeholders in square brackets, no phone numbers, keep every date and number exactly as given, sign off with: ' || r.SIGNOFF || '. ' ||
        'Write a fresh version with a different opening line. ' ||
        'Output exactly: a first line starting "SUBJECT: ", then a blank line, then the body including the greeting and sign-off.'),
      CURRENT_TIMESTAMP(), 'YOU', 'claude-sonnet-4-5'
    FROM SDP_TEAL.DATA.EXAMPLE_RECIPIENT r JOIN SDP_TEAL.DATA.BUSINESS b ON b.BIZ = r.BIZ
    WHERE r.RECIPIENT_ID = :RECIPIENT_ID;
  UPDATE SDP_TEAL.DATA.MESSAGE_DRAFT
    SET SUBJECT = TRIM(REGEXP_SUBSTR(BODY, 'SUBJECT:[ ]*([^\n]+)', 1, 1, 'e', 1)),
        BODY = TRIM(REGEXP_REPLACE(BODY, '^[[:space:]]*SUBJECT:[^\n]*', ''), ' \n\r\t')
    WHERE RECIPIENT_ID = :RECIPIENT_ID AND SUBJECT IS NULL;
  SELECT OBJECT_CONSTRUCT('recipientId', RECIPIENT_ID, 'subject', SUBJECT, 'body', BODY)::STRING INTO :res
  FROM SDP_TEAL.DATA.MESSAGE_DRAFT WHERE RECIPIENT_ID = :RECIPIENT_ID;
  RETURN res;
END;
$$;

-- ── SEND_CAMPAIGN: Approve & Send (haze) and Approve (flood). Idempotent ─────────────────────
-- The first send emails the presenter the next best action (SEND_NBA_EMAIL, 70_email.sql); a repeat
-- click finds the campaign already ACTIVE and sends nothing. Customers are never emailed.
CREATE OR REPLACE PROCEDURE SEND_CAMPAIGN(BIZ STRING, SCENARIO STRING)
RETURNS STRING LANGUAGE SQL EXECUTE AS CALLER AS
$$
DECLARE
  res STRING;
  was_active NUMBER;
  mail STRING DEFAULT NULL;
BEGIN
  SELECT COUNT_IF(STATUS = 'ACTIVE') INTO :was_active FROM SDP_TEAL.DATA.CAMPAIGN WHERE BIZ = :BIZ AND SCENARIO = :SCENARIO;
  UPDATE SDP_TEAL.DATA.CAMPAIGN
    SET STATUS = 'ACTIVE', SENT_AT = COALESCE(SENT_AT, CURRENT_TIMESTAMP()),
        APPROVED_AT = IFF(:SCENARIO = 'FLOOD', COALESCE(APPROVED_AT, CURRENT_TIMESTAMP()), APPROVED_AT)
    WHERE BIZ = :BIZ AND SCENARIO = :SCENARIO;
  UPDATE SDP_TEAL.DATA.CAMPAIGN_QUEUE SET STATUS = 'SENT' WHERE BIZ = :BIZ AND SCENARIO = :SCENARIO AND STATUS = 'PENDING';
  IF (was_active = 0) THEN
    CALL SDP_TEAL.DATA.SEND_NBA_EMAIL(:BIZ, :SCENARIO) INTO :mail;
  END IF;
  SELECT OBJECT_CONSTRUCT('sent', COUNT_IF(STATUS = 'SENT'), 'excluded', COUNT_IF(STATUS = 'EXCLUDED'), 'email', TRY_PARSE_JSON(:mail))::STRING INTO :res
  FROM SDP_TEAL.DATA.CAMPAIGN_QUEUE WHERE BIZ = :BIZ AND SCENARIO = :SCENARIO;
  RETURN res;
END;
$$;

-- ── RESET_DEMO: between partners. Clears sends and approvals; keeps the overnight agent work ─
CREATE OR REPLACE PROCEDURE RESET_DEMO()
RETURNS STRING LANGUAGE SQL EXECUTE AS CALLER AS
$$
BEGIN
  DELETE FROM SDP_TEAL.DATA.CAMPAIGN WHERE SCENARIO = 'HAZE';
  DELETE FROM SDP_TEAL.DATA.CAMPAIGN_QUEUE WHERE SCENARIO = 'HAZE';
  UPDATE SDP_TEAL.DATA.CAMPAIGN SET STATUS = 'AWAITING_APPROVAL', SENT_AT = NULL, APPROVED_AT = NULL WHERE SCENARIO = 'FLOOD';
  UPDATE SDP_TEAL.DATA.CAMPAIGN_QUEUE SET STATUS = 'PENDING' WHERE SCENARIO = 'FLOOD' AND STATUS = 'SENT';
  RETURN OBJECT_CONSTRUCT('reset', TRUE)::STRING;
END;
$$;

-- ── Agent tools ─────────────────────────────────────────────────────────────────────────────
-- scenario_forecast: the options for every setting, plus the warning and the playbook limits.
CREATE OR REPLACE PROCEDURE TEAL_SCENARIO_OPTIONS(BIZ STRING, SCENARIO STRING)
RETURNS STRING LANGUAGE SQL EXECUTE AS CALLER AS
$$
DECLARE
  run_id STRING;
  w STRING;
  pb STRING;
  opts STRING;
BEGIN
  SELECT MAX(RUN_ID) INTO :run_id FROM SDP_TEAL.DATA.AGENT_RUN WHERE BIZ = :BIZ AND STATUS = 'RUNNING';
  IF (run_id IS NOT NULL) THEN
    DELETE FROM SDP_TEAL.DATA.AGENT_STEP WHERE RUN_ID = :run_id AND STAGE = 1;
    INSERT INTO SDP_TEAL.DATA.AGENT_STEP (RUN_ID, BIZ, STAGE, NAME, TOOL, TS, KEY_NUMBER, REASON, DONE_BY)
      SELECT :run_id, :BIZ, 1, 'Scenario', 'scenario_forecast', CURRENT_TIMESTAMP(), NULL, NULL, 'AGENT';
  END IF;
  -- Built in parts: SELECT ... INTO is not allowed with scalar subqueries in the select list.
  SELECT OBJECT_CONSTRUCT('detail', DETAIL, 'window', WINDOW_TEXT, 'central_hours', CENTRAL_HOURS, 'high_hours', HIGH_HOURS)::STRING INTO :w
  FROM SDP_TEAL.DATA.RAIN_WARNING;
  SELECT OBJECT_CONSTRUCT('name', NAME, 'cost_limit_sgd', COST_LIMIT_SGD, 'max_forecast_range_pct', MAX_RANGE_PCT)::STRING INTO :pb
  FROM SDP_TEAL.DATA.PLAYBOOK WHERE BIZ = :BIZ;
  SELECT ARRAY_AGG(OBJECT_CONSTRUCT('setting', SETTING, 'unit', IFF(:SCENARIO = 'HAZE', 'days of haze', 'hours of heavy rain'),
          'cohort', COHORT_N, 'to_message', ELIGIBLE_N, 'events_at_risk', EVENTS, 'at_risk_sgd', AT_RISK, 'low_sgd', AT_RISK_LOW,
          'high_sgd', AT_RISK_HIGH, 'forecast_range_pct', RANGE_PCT, 'campaign_cost_sgd', CAMPAIGN_COST, 'net_value_sgd', NET_VALUE))
        WITHIN GROUP (ORDER BY SETTING)::STRING INTO :opts
  FROM SDP_TEAL.DATA.SCENARIO_SUMMARY WHERE BIZ = :BIZ AND SCENARIO = :SCENARIO;
  RETURN OBJECT_CONSTRUCT('warning', PARSE_JSON(:w), 'playbook', PARSE_JSON(:pb),
    'model', IFF(:SCENARIO = 'HAZE', 'Snowflake ML Forecast TEAL_HAZE_DEMAND_FORECAST', 'Rate model from past storms (STORM_HISTORY)'),
    'options', PARSE_JSON(:opts))::STRING;
END;
$$;

-- plan_campaign: plans the flood campaign at the agent's chosen setting and logs stages 1-3.
CREATE OR REPLACE PROCEDURE TEAL_AGENT_PLAN(BIZ STRING, SETTING NUMBER, REASON STRING)
RETURNS STRING LANGUAGE SQL EXECUTE AS CALLER AS
$$
DECLARE
  run_id STRING;
  t1 TIMESTAMP_NTZ;
  res STRING;
BEGIN
  SELECT MAX(RUN_ID) INTO :run_id FROM SDP_TEAL.DATA.AGENT_RUN WHERE BIZ = :BIZ AND STATUS = 'RUNNING';
  CALL SDP_TEAL.DATA.PLAN_CAMPAIGN(:BIZ, 'FLOOD', :SETTING, :REASON, 'AGENT') INTO :res;
  IF (run_id IS NOT NULL) THEN
    SELECT MIN(TS) INTO :t1 FROM SDP_TEAL.DATA.AGENT_STEP WHERE RUN_ID = :run_id AND STAGE = 1;
    DELETE FROM SDP_TEAL.DATA.AGENT_STEP WHERE RUN_ID = :run_id AND STAGE IN (1, 2, 3);
    INSERT INTO SDP_TEAL.DATA.AGENT_STEP (RUN_ID, BIZ, STAGE, NAME, TOOL, TS, KEY_NUMBER, REASON, DONE_BY)
      SELECT :run_id, :BIZ, 1, 'Scenario', 'scenario_forecast', COALESCE(:t1, CURRENT_TIMESTAMP()), :SETTING || ' hours', :REASON, 'AGENT';
    INSERT INTO SDP_TEAL.DATA.AGENT_STEP (RUN_ID, BIZ, STAGE, NAME, TOOL, TS, KEY_NUMBER, REASON, DONE_BY)
      SELECT :run_id, :BIZ, 2, 'Plan', 'plan_campaign', CURRENT_TIMESTAMP(), SDP_TEAL.DATA.FMT_INT(s.COHORT_N) || ' ' || b.FLOOD_NOUN,
             'Selected ' || SDP_TEAL.DATA.FMT_INT(s.COHORT_N) || ' ' || b.FLOOD_NOUN || ' at the hotspots that flood within ' || :SETTING || ' hours of heavy rain.', 'AGENT'
      FROM SDP_TEAL.DATA.SCENARIO_SUMMARY s JOIN SDP_TEAL.DATA.BUSINESS b ON b.BIZ = s.BIZ
      WHERE s.BIZ = :BIZ AND s.SCENARIO = 'FLOOD' AND s.SETTING = :SETTING;
    INSERT INTO SDP_TEAL.DATA.AGENT_STEP (RUN_ID, BIZ, STAGE, NAME, TOOL, TS, KEY_NUMBER, REASON, DONE_BY)
      SELECT :run_id, :BIZ, 3, 'Next best action', 'plan_campaign', CURRENT_TIMESTAMP(), SDP_TEAL.DATA.FMT_INT(s.ELIGIBLE_N) || ' to message',
             'Applied the ' || p.NAME || ' rules: ' || SDP_TEAL.DATA.FMT_INT(s.L3_N) || ' at L3, ' || SDP_TEAL.DATA.FMT_INT(s.L2_N) || ' at L2, '
             || SDP_TEAL.DATA.FMT_INT(s.L1_N) || ' at L1, ' || SDP_TEAL.DATA.FMT_INT(s.EXCLUDED_N) || ' excluded. Cost '
             || SDP_TEAL.DATA.FMT_SGD(s.CAMPAIGN_COST) || ', under the ' || SDP_TEAL.DATA.FMT_SGD(p.COST_LIMIT_SGD) || ' limit.', 'AGENT'
      FROM SDP_TEAL.DATA.SCENARIO_SUMMARY s JOIN SDP_TEAL.DATA.PLAYBOOK p ON p.BIZ = s.BIZ
      WHERE s.BIZ = :BIZ AND s.SCENARIO = 'FLOOD' AND s.SETTING = :SETTING;
  END IF;
  RETURN res;
END;
$$;

-- draft_messages: AI_COMPLETE drafts for the flood campaign's example recipients; logs stage 4.
CREATE OR REPLACE PROCEDURE TEAL_AGENT_DRAFT(BIZ STRING)
RETURNS STRING LANGUAGE SQL EXECUTE AS CALLER AS
$$
DECLARE
  run_id STRING;
  res STRING;
BEGIN
  SELECT MAX(RUN_ID) INTO :run_id FROM SDP_TEAL.DATA.AGENT_RUN WHERE BIZ = :BIZ AND STATUS = 'RUNNING';
  CALL SDP_TEAL.DATA.DRAFT_MESSAGES(:BIZ, 'FLOOD', 'AGENT') INTO :res;
  IF (run_id IS NOT NULL) THEN
    DELETE FROM SDP_TEAL.DATA.AGENT_STEP WHERE RUN_ID = :run_id AND STAGE = 4;
    INSERT INTO SDP_TEAL.DATA.AGENT_STEP (RUN_ID, BIZ, STAGE, NAME, TOOL, TS, KEY_NUMBER, REASON, DONE_BY)
      SELECT :run_id, :BIZ, 4, 'Message', 'draft_messages', CURRENT_TIMESTAMP(), 'AI-drafted',
             'Drafted one message per level with Cortex AI_COMPLETE (claude-sonnet-4-5), in the wording the playbook allows.', 'AGENT';
  END IF;
  RETURN res;
END;
$$;
