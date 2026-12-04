-- Teal Enterprises (WI-8): the three campaign agents, the agent runner, the morning brief and prep.
-- Re-runnable; run after 50_semantic_views.sql. Then CALL SDP_TEAL.DATA.RUN_PREP(); ("overnight").
USE ROLE ACCOUNTADMIN;
USE WAREHOUSE SDP_TEAL_WH;
USE SCHEMA SDP_TEAL.DATA;

CREATE OR REPLACE AGENT TEAL_INSURANCE_AGENT
FROM SPECIFICATION $$
{
  "models": {"orchestration": "auto"},
  "orchestration": {"budget": {"seconds": 240}, "tool_not_accessible": "reject"},
  "instructions": {
    "system": "You are the campaign agent for Teal Insurance (health and motor, Singapore), working for Rachel Tan, Area Manager. You prepare campaigns inside a playbook the business has signed off, on governed data, and you stop before anything is sent. You cannot send: sending is a button for a person in the app.",
    "orchestration": "Run these stages in order, each once. 1 Scenario: call scenario_options with biz INSURANCE and scenario FLOOD. Compare the 1, 3 and 6 hour options. Plan for the warning's high case, because flash floods rise fast and acting early costs little, as long as that option's campaign cost is under the playbook cost limit and its forecast range is within the playbook's maximum. 2 Exposure check: ask analyst how many motor customers are registered at each flood hotspot. 3 Plan: call plan_campaign with biz INSURANCE, the setting you chose and a one-line reason that names the hours, the cost and the limit. 4 Message: only after plan_campaign has returned, call draft_messages with biz INSURANCE. Never call a tool more than twice.",
    "response": "Three short sentences: the scenario you chose and why, the plan (how many motor customers, the cost against the limit), and that it is waiting for approval. Amounts in S$. Never name customers."
  },
  "tools": [
    {"tool_spec": {"type": "cortex_analyst_text_to_sql", "name": "analyst",
      "description": "Teal Insurance policyholders, flood hotspots, campaign cohorts and respiratory hospital visits."}},
    {"tool_spec": {"type": "generic", "name": "scenario_options",
      "description": "The flood scenario for every option (1, 3, 6 hours of heavy rain): customers in scope, claims and S$ at risk with low and high, forecast range, campaign cost and net value; plus today's warning and the playbook limits.",
      "input_schema": {"type": "object", "properties": {
        "biz": {"type": "string", "description": "Always INSURANCE"},
        "scenario": {"type": "string", "description": "Always FLOOD"}}, "required": ["biz", "scenario"]}}},
    {"tool_spec": {"type": "generic", "name": "plan_campaign",
      "description": "Plans the flood campaign at one setting: builds the cohort, applies the next best action rules (L1 to L3), excludes customers without consent and queues the messages for a person to approve. It cannot send.",
      "input_schema": {"type": "object", "properties": {
        "biz": {"type": "string", "description": "Always INSURANCE"},
        "setting": {"type": "number", "description": "Hours of heavy rain to plan for: 1, 3 or 6"},
        "reason": {"type": "string", "description": "One line: why this setting"}}, "required": ["biz", "setting", "reason"]}}},
    {"tool_spec": {"type": "generic", "name": "draft_messages",
      "description": "Drafts one example message per next best action level with Cortex AI_COMPLETE, for review before sending.",
      "input_schema": {"type": "object", "properties": {
        "biz": {"type": "string", "description": "Always INSURANCE"}}, "required": ["biz"]}}}
  ],
  "tool_resources": {
    "analyst": {"semantic_view": "SDP_TEAL.DATA.SV_TEAL_INSURANCE", "execution_environment": {"type": "warehouse", "warehouse": "SDP_TEAL_WH"}},
    "scenario_options": {"type": "procedure", "identifier": "SDP_TEAL.DATA.TEAL_SCENARIO_OPTIONS", "execution_environment": {"type": "warehouse", "warehouse": "SDP_TEAL_WH", "query_timeout": 120}},
    "plan_campaign": {"type": "procedure", "identifier": "SDP_TEAL.DATA.TEAL_AGENT_PLAN", "execution_environment": {"type": "warehouse", "warehouse": "SDP_TEAL_WH", "query_timeout": 120}},
    "draft_messages": {"type": "procedure", "identifier": "SDP_TEAL.DATA.TEAL_AGENT_DRAFT", "execution_environment": {"type": "warehouse", "warehouse": "SDP_TEAL_WH", "query_timeout": 180}}
  }
}
$$;

CREATE OR REPLACE AGENT TEAL_AUTOMOTIVE_AGENT
FROM SPECIFICATION $$
{
  "models": {"orchestration": "auto"},
  "orchestration": {"budget": {"seconds": 240}, "tool_not_accessible": "reject"},
  "instructions": {
    "system": "You are the campaign agent for Teal Motors (6 dealerships, Singapore), working for Marcus Lim, Area Manager. You prepare campaigns inside a playbook the business has signed off, on governed data, and you stop before anything is sent. You cannot send: sending is a button for a person in the app.",
    "orchestration": "Run these stages in order, each once. 1 Scenario: call scenario_options with biz AUTOMOTIVE and scenario FLOOD. Compare the 1, 3 and 6 hour options. Plan for the warning's high case, because flash floods rise fast and acting early costs little, as long as that option's campaign cost is under the playbook cost limit and its forecast range is within the playbook's maximum. 2 Exposure check: ask analyst how many vehicles are in basement or ground-floor lots at each dealership. 3 Plan: call plan_campaign with biz AUTOMOTIVE, the setting you chose and a one-line reason that names the hours, the cost and the limit. 4 Message: only after plan_campaign has returned, call draft_messages with biz AUTOMOTIVE. Never call a tool more than twice.",
    "response": "Three short sentences: the scenario you chose and why, the plan (how many vehicles, the cost against the limit), and that it is waiting for approval. Amounts in S$. Never name customers."
  },
  "tools": [
    {"tool_spec": {"type": "cortex_analyst_text_to_sql", "name": "analyst",
      "description": "Teal Motors dealerships, vehicle stock by lot, service customers and campaign cohorts."}},
    {"tool_spec": {"type": "generic", "name": "scenario_options",
      "description": "The flood scenario for every option (1, 3, 6 hours of heavy rain): vehicles in scope, vehicles and S$ at risk with low and high, forecast range, campaign cost and net value; plus today's warning and the playbook limits.",
      "input_schema": {"type": "object", "properties": {
        "biz": {"type": "string", "description": "Always AUTOMOTIVE"},
        "scenario": {"type": "string", "description": "Always FLOOD"}}, "required": ["biz", "scenario"]}}},
    {"tool_spec": {"type": "generic", "name": "plan_campaign",
      "description": "Plans the flood campaign at one setting: builds the list of vehicles to move, applies the next best action rules (L1 to L3), and queues the dealership and customer messages for a person to approve. It cannot send.",
      "input_schema": {"type": "object", "properties": {
        "biz": {"type": "string", "description": "Always AUTOMOTIVE"},
        "setting": {"type": "number", "description": "Hours of heavy rain to plan for: 1, 3 or 6"},
        "reason": {"type": "string", "description": "One line: why this setting"}}, "required": ["biz", "setting", "reason"]}}},
    {"tool_spec": {"type": "generic", "name": "draft_messages",
      "description": "Drafts one example message per next best action level with Cortex AI_COMPLETE, for review before sending.",
      "input_schema": {"type": "object", "properties": {
        "biz": {"type": "string", "description": "Always AUTOMOTIVE"}}, "required": ["biz"]}}}
  ],
  "tool_resources": {
    "analyst": {"semantic_view": "SDP_TEAL.DATA.SV_TEAL_AUTOMOTIVE", "execution_environment": {"type": "warehouse", "warehouse": "SDP_TEAL_WH"}},
    "scenario_options": {"type": "procedure", "identifier": "SDP_TEAL.DATA.TEAL_SCENARIO_OPTIONS", "execution_environment": {"type": "warehouse", "warehouse": "SDP_TEAL_WH", "query_timeout": 120}},
    "plan_campaign": {"type": "procedure", "identifier": "SDP_TEAL.DATA.TEAL_AGENT_PLAN", "execution_environment": {"type": "warehouse", "warehouse": "SDP_TEAL_WH", "query_timeout": 120}},
    "draft_messages": {"type": "procedure", "identifier": "SDP_TEAL.DATA.TEAL_AGENT_DRAFT", "execution_environment": {"type": "warehouse", "warehouse": "SDP_TEAL_WH", "query_timeout": 180}}
  }
}
$$;

CREATE OR REPLACE AGENT TEAL_ENERGY_AGENT
FROM SPECIFICATION $$
{
  "models": {"orchestration": "auto"},
  "orchestration": {"budget": {"seconds": 240}, "tool_not_accessible": "reject"},
  "instructions": {
    "system": "You are the campaign agent for Teal Energy (38 petrol stations, Singapore), working for Siti Rahman, Area Manager. You prepare campaigns inside a playbook the business has signed off, on governed data, and you stop before anything is sent. You cannot send: sending is a button for a person in the app.",
    "orchestration": "Run these stages in order, each once. 1 Scenario: call scenario_options with biz ENERGY and scenario FLOOD. Compare the 1, 3 and 6 hour options. Plan for the warning's high case, because flash floods rise fast and acting early costs little, as long as that option's campaign cost is under the playbook cost limit and its forecast range is within the playbook's maximum. 2 Exposure check: ask analyst which stations at flood hotspots have a delivery due today. 3 Plan: call plan_campaign with biz ENERGY, the setting you chose and a one-line reason that names the hours, the cost and the limit. 4 Message: only after plan_campaign has returned, call draft_messages with biz ENERGY. Never call a tool more than twice.",
    "response": "Three short sentences: the scenario you chose and why, the plan (how many stations, the cost against the limit), and that it is waiting for approval. Amounts in S$."
  },
  "tools": [
    {"tool_spec": {"type": "cortex_analyst_text_to_sql", "name": "analyst",
      "description": "Teal Energy petrol stations, flood hotspots, today's deliveries, campaign cohorts and haze-item sales."}},
    {"tool_spec": {"type": "generic", "name": "scenario_options",
      "description": "The flood scenario for every option (1, 3, 6 hours of heavy rain): stations in scope, run-outs and S$ at risk with low and high, forecast range, campaign cost and net value; plus today's warning and the playbook limits.",
      "input_schema": {"type": "object", "properties": {
        "biz": {"type": "string", "description": "Always ENERGY"},
        "scenario": {"type": "string", "description": "Always FLOOD"}}, "required": ["biz", "scenario"]}}},
    {"tool_spec": {"type": "generic", "name": "plan_campaign",
      "description": "Plans the flood campaign at one setting: picks the stations with a delivery due at flooding hotspots, applies the next best action rules (L1 to L3), and queues the station and logistics messages for a person to approve. It cannot send.",
      "input_schema": {"type": "object", "properties": {
        "biz": {"type": "string", "description": "Always ENERGY"},
        "setting": {"type": "number", "description": "Hours of heavy rain to plan for: 1, 3 or 6"},
        "reason": {"type": "string", "description": "One line: why this setting"}}, "required": ["biz", "setting", "reason"]}}},
    {"tool_spec": {"type": "generic", "name": "draft_messages",
      "description": "Drafts one example message per next best action level with Cortex AI_COMPLETE, for review before sending.",
      "input_schema": {"type": "object", "properties": {
        "biz": {"type": "string", "description": "Always ENERGY"}}, "required": ["biz"]}}}
  ],
  "tool_resources": {
    "analyst": {"semantic_view": "SDP_TEAL.DATA.SV_TEAL_ENERGY", "execution_environment": {"type": "warehouse", "warehouse": "SDP_TEAL_WH"}},
    "scenario_options": {"type": "procedure", "identifier": "SDP_TEAL.DATA.TEAL_SCENARIO_OPTIONS", "execution_environment": {"type": "warehouse", "warehouse": "SDP_TEAL_WH", "query_timeout": 120}},
    "plan_campaign": {"type": "procedure", "identifier": "SDP_TEAL.DATA.TEAL_AGENT_PLAN", "execution_environment": {"type": "warehouse", "warehouse": "SDP_TEAL_WH", "query_timeout": 120}},
    "draft_messages": {"type": "procedure", "identifier": "SDP_TEAL.DATA.TEAL_AGENT_DRAFT", "execution_environment": {"type": "warehouse", "warehouse": "SDP_TEAL_WH", "query_timeout": 180}}
  }
}
$$;

-- ── RUN_AGENT: one real agent run for a business, every tool call logged by the tools ─────────
CREATE OR REPLACE PROCEDURE RUN_AGENT(BIZ STRING)
RETURNS STRING LANGUAGE SQL EXECUTE AS CALLER AS
$$
DECLARE
  run_id STRING;
  prompt STRING;
  body STRING;
  q STRING;
  resp STRING;
  err STRING;
  n_steps NUMBER;
  has_plan NUMBER;
  has_draft NUMBER;
  high_hours NUMBER;
BEGIN
  run_id := 'AR-' || :BIZ || '-' || TO_CHAR(CURRENT_TIMESTAMP(), 'YYYYMMDDHH24MISS');
  SELECT HIGH_HOURS INTO :high_hours FROM SDP_TEAL.DATA.RAIN_WARNING;
  SELECT 'Flash-flood warning this morning: ' || w.DETAIL || ' Prepare the ' || b.FLOOD_NAME || ' campaign for ' || b.PERSONA_NAME
         || ' inside ' || p.NAME || '. Say why you picked the hours you planned for. Stop before anything is sent.'
    INTO :prompt
  FROM SDP_TEAL.DATA.RAIN_WARNING w CROSS JOIN SDP_TEAL.DATA.BUSINESS b JOIN SDP_TEAL.DATA.PLAYBOOK p ON p.BIZ = b.BIZ
  WHERE b.BIZ = :BIZ;
  UPDATE SDP_TEAL.DATA.AGENT_RUN SET STATUS = 'SUPERSEDED' WHERE BIZ = :BIZ AND STATUS = 'RUNNING';
  INSERT INTO SDP_TEAL.DATA.AGENT_RUN (RUN_ID, BIZ, STARTED_AT, STATUS, PROMPT, RAN_AS)
    SELECT :run_id, :BIZ, CURRENT_TIMESTAMP(), 'RUNNING', :prompt, CURRENT_ROLE();
  BEGIN
    -- DATA_AGENT_RUN needs a constant request body, so the call is built as text.
    body := '{"messages":[{"role":"user","content":[{"type":"text","text":"' || REPLACE(REPLACE(:prompt, '\\', '\\\\'), '"', '\\"') || '"}]}]}';
    q := 'SELECT SNOWFLAKE.CORTEX.DATA_AGENT_RUN(''SDP_TEAL.DATA.TEAL_' || :BIZ || '_AGENT'', ''' || REPLACE(:body, '''', '''''') || ''') AS R';
    LET rs RESULTSET := (EXECUTE IMMEDIATE :q);
    LET c1 CURSOR FOR rs;
    FOR r IN c1 DO
      resp := r.R;
    END FOR;
    UPDATE SDP_TEAL.DATA.AGENT_RUN
      SET RESPONSE = TRY_PARSE_JSON(:resp)
      WHERE RUN_ID = :run_id;
  EXCEPTION WHEN OTHER THEN
    err := SQLERRM;
    UPDATE SDP_TEAL.DATA.AGENT_RUN SET ERROR = 'Agent error: ' || LEFT(:err, 400) WHERE RUN_ID = :run_id;
  END;
  -- The agent's own words (its last text block; earlier ones are working notes) and the tools it used.
  UPDATE SDP_TEAL.DATA.AGENT_RUN a SET
    RESPONSE_TEXT = TRIM(x.TXT, ' \n\r\t'), TOOLS_USED = x.TOOLS
  FROM (
    SELECT MAX_BY(IFF(f.value:type::STRING = 'text', f.value:text::STRING, NULL), IFF(f.value:type::STRING = 'text', f.index, NULL)) AS TXT,
           ARRAY_UNIQUE_AGG(IFF(f.value:type::STRING = 'tool_use', f.value:tool_use:name::STRING, NULL)) AS TOOLS
    FROM SDP_TEAL.DATA.AGENT_RUN r, LATERAL FLATTEN(INPUT => r.RESPONSE:content, OUTER => TRUE) f
    WHERE r.RUN_ID = :run_id
  ) x
  WHERE a.RUN_ID = :run_id;
  -- If the agent skipped a stage, run the same tool directly (still logged under this run).
  SELECT COUNT(DISTINCT STAGE), COUNT_IF(STAGE = 3), COUNT_IF(STAGE = 4) INTO :n_steps, :has_plan, :has_draft
  FROM SDP_TEAL.DATA.AGENT_STEP WHERE RUN_ID = :run_id;
  IF (has_plan = 0) THEN
    CALL SDP_TEAL.DATA.TEAL_AGENT_PLAN(:BIZ, :high_hours, 'Planned for the high case: flash floods rise fast and acting early costs little.');
  END IF;
  IF (has_draft = 0) THEN
    CALL SDP_TEAL.DATA.TEAL_AGENT_DRAFT(:BIZ);
  END IF;
  UPDATE SDP_TEAL.DATA.AGENT_RUN
    SET FINISHED_AT = CURRENT_TIMESTAMP(), STATUS = 'SUCCEEDED',
        ERROR = IFF(:n_steps < 4, COALESCE(ERROR || ' · ', '') || 'Agent completed ' || :n_steps || ' of 4 stages; ran the rest directly', ERROR)
    WHERE RUN_ID = :run_id;
  RETURN OBJECT_CONSTRUCT('run_id', :run_id, 'stages_by_agent', :n_steps)::STRING;
END;
$$;

-- ── BUILD_BRIEF: rules decide Investigate or Approve; AI_COMPLETE writes the opening lines ──
CREATE OR REPLACE PROCEDURE BUILD_BRIEF(BIZ STRING)
RETURNS STRING LANGUAGE SQL EXECUTE AS CALLER AS
$$
DECLARE
  first_name STRING;
  brand STRING;
  facts STRING;
  haze_rule STRING;
  flood_rule STRING;
  flood_decision STRING;
  summary STRING;
  psi STRING;
BEGIN
  SELECT SPLIT_PART(PERSONA_NAME, ' ', 1), BRAND INTO :first_name, :brand FROM SDP_TEAL.DATA.BUSINESS WHERE BIZ = :BIZ;
  -- Flood: approve only when the alert matches the playbook, the range is narrow and the cost is under the limit.
  SELECT IFF(w.KIND = p.TRIGGER_KIND AND s.RANGE_PCT <= p.MAX_RANGE_PCT AND s.CAMPAIGN_COST <= p.COST_LIMIT_SGD, 'APPROVE', 'INVESTIGATE'),
         'Matches ' || p.NAME || ' · ' || SDP_TEAL.DATA.FMT_SGD(s.CAMPAIGN_COST) || ', under the ' || SDP_TEAL.DATA.FMT_SGD(p.COST_LIMIT_SGD)
         || ' limit · forecast range ±' || s.RANGE_PCT || '%'
    INTO :flood_decision, :flood_rule
  FROM SDP_TEAL.DATA.RAIN_WARNING w CROSS JOIN SDP_TEAL.DATA.PLAYBOOK p
  JOIN SDP_TEAL.DATA.SCENARIO_SUMMARY s ON s.BIZ = p.BIZ AND s.SCENARIO = 'FLOOD' AND s.SETTING = w.HIGH_HOURS
  WHERE p.BIZ = :BIZ;
  -- Haze: no playbook, and the cost depends on how long it lasts, so a person decides.
  SELECT 'New risk · no haze playbook · cost of doing nothing ' || SDP_TEAL.DATA.FMT_SGD(MIN(AT_RISK_LOW)) || '–' || SDP_TEAL.DATA.FMT_SGD(MAX(AT_RISK_HIGH))
         || ' depending on how long it lasts'
    INTO :haze_rule
  FROM SDP_TEAL.DATA.SCENARIO_SUMMARY WHERE BIZ = :BIZ AND SCENARIO = 'HAZE';
  SELECT TO_VARCHAR(PSI) INTO :psi FROM SDP_TEAL.DATA.AIR_QUALITY_DAILY WHERE DS = '2026-10-16';
  SELECT 'PSI was ' || :psi || ' yesterday and the haze is forecast to stay unhealthy from 17 Oct; the Snowflake ML forecast puts the cost of doing nothing for '
         || b.BRAND || ' at ' || SDP_TEAL.DATA.FMT_SGD(h3.AT_RISK) || ' if it lasts 3 days and ' || SDP_TEAL.DATA.FMT_SGD(h14.AT_RISK) || ' if it lasts 14 days. '
         || 'There is no haze playbook, so it needs ' || :first_name || '''s judgement. '
         || 'A heavy rain warning is out for 14:00 to 20:00 today. It matches the signed-off flood playbook, so the campaign agent has already prepared the '
         || b.FLOOD_NAME || ' campaign for ' || SDP_TEAL.DATA.FMT_INT(f.COHORT_N) || ' ' || b.FLOOD_NOUN || ' and only needs approval.'
    INTO :facts
  FROM SDP_TEAL.DATA.BUSINESS b
  JOIN SDP_TEAL.DATA.SCENARIO_SUMMARY h3 ON h3.BIZ = b.BIZ AND h3.SCENARIO = 'HAZE' AND h3.SETTING = 3
  JOIN SDP_TEAL.DATA.SCENARIO_SUMMARY h14 ON h14.BIZ = b.BIZ AND h14.SCENARIO = 'HAZE' AND h14.SETTING = 14
  JOIN SDP_TEAL.DATA.SCENARIO_SUMMARY f ON f.BIZ = b.BIZ AND f.SCENARIO = 'FLOOD' AND f.SETTING = 6
  WHERE b.BIZ = :BIZ;
  summary := (SELECT AI_COMPLETE('claude-sonnet-4-5',
    'Write the opening of a morning brief for ' || :first_name || ', an area manager at ' || :brand || ' in Singapore. '
    || 'Two or three short sentences in plain British English. Start with "Good morning, ' || :first_name || '." '
    || 'Use only these facts and keep every number exactly as written: ' || :facts || ' No markdown, no emojis, no headings.'));
  DELETE FROM SDP_TEAL.DATA.BRIEF WHERE BIZ = :BIZ;
  INSERT INTO SDP_TEAL.DATA.BRIEF (BIZ, SUMMARY, HAZE_DECISION, HAZE_RULE, FLOOD_DECISION, FLOOD_RULE, WRITTEN_AT, MODEL)
    SELECT :BIZ, TRIM(:summary, ' \n\r\t"'), 'INVESTIGATE', :haze_rule, :flood_decision, :flood_rule, CURRENT_TIMESTAMP(), 'claude-sonnet-4-5';
  RETURN OBJECT_CONSTRUCT('biz', :BIZ, 'flood_decision', :flood_decision)::STRING;
END;
$$;

-- ── RUN_PREP: the overnight run for all three businesses ─────────────────────────────────────
CREATE OR REPLACE PROCEDURE RUN_PREP()
RETURNS STRING LANGUAGE SQL EXECUTE AS CALLER AS
$$
DECLARE
  out ARRAY DEFAULT ARRAY_CONSTRUCT();
  r STRING;
  biz STRING;
  c1 CURSOR FOR SELECT BIZ FROM SDP_TEAL.DATA.BUSINESS ORDER BY BIZ;
BEGIN
  CALL SDP_TEAL.DATA.RESET_DEMO();
  FOR rec IN c1 DO
    biz := rec.BIZ;
    CALL SDP_TEAL.DATA.RUN_AGENT(:biz) INTO :r;
    out := ARRAY_APPEND(out, PARSE_JSON(r));
    CALL SDP_TEAL.DATA.DRAFT_MESSAGES(:biz, 'HAZE', 'PREP');
    CALL SDP_TEAL.DATA.BUILD_BRIEF(:biz);
  END FOR;
  RETURN TO_JSON(out);
END;
$$;
