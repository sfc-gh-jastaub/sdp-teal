-- Teal Enterprises (WI-8): the email trigger. When a campaign is sent (Approve & Send on the haze
-- path, Approve on the agent's flood campaign), Snowflake emails the presenter the next best action:
-- the AI-drafted message the highest-risk (L3) example recipient gets, plus the full L1-L3 ladder.
-- One email per send; a repeat click sends nothing. Reset demo lets the next send email again.
-- Re-runnable; run after 60_agents.sql, then re-run 40_procs.sql (SEND_CAMPAIGN calls SEND_NBA_EMAIL).
USE ROLE ACCOUNTADMIN;
USE WAREHOUSE SDP_TEAL_WH;
USE SCHEMA SDP_TEAL.DATA;

-- Only ever sends to the presenter's own (verified) address.
CREATE NOTIFICATION INTEGRATION IF NOT EXISTS TEAL_EMAIL_INT
  TYPE = EMAIL
  ENABLED = TRUE
  ALLOWED_RECIPIENTS = ('jackson.staub@snowflake.com')
  COMMENT = 'Teal Enterprises demo: next best action emails to the presenter only';

CREATE OR REPLACE TABLE DEMO_SETTING (KEY STRING, VALUE STRING) AS
SELECT * FROM VALUES
  ('EMAIL_TO', 'jackson.staub@snowflake.com'),
  ('APP_URL', 'https://kzrt6u2hihe7p-apps.sfseeurope-demo-staub-us-west-2-primary.us-west-2.aws.snowflake.app');

CREATE TABLE IF NOT EXISTS EMAIL_LOG (BIZ STRING, SCENARIO STRING, TO_ADDRESS STRING, SUBJECT STRING, LEVEL STRING,
  ACTION STRING, SENT_AT TIMESTAMP_NTZ, STATUS STRING, ERROR STRING);

CREATE OR REPLACE PROCEDURE SEND_NBA_EMAIL(BIZ STRING, SCENARIO STRING)
RETURNS STRING LANGUAGE SQL EXECUTE AS CALLER AS
$$
DECLARE
  to_addr STRING; app_url STRING;
  brand STRING; persona STRING; camp STRING; noun STRING; setting NUMBER;
  eligible NUMBER; cost FLOAT; at_risk FLOAT; net FLOAT;
  rname STRING; rlevel STRING; raction STRING; rrule STRING; dsubj STRING; dbody STRING;
  rows_html STRING; lead STRING; html STRING; subject STRING; content STRING; cfg STRING; err STRING;
BEGIN
  SELECT MAX(IFF(KEY = 'EMAIL_TO', VALUE, NULL)), MAX(IFF(KEY = 'APP_URL', VALUE, NULL)) INTO :to_addr, :app_url
  FROM SDP_TEAL.DATA.DEMO_SETTING;
  SELECT b.BRAND, b.PERSONA_NAME, IFF(:SCENARIO = 'HAZE', b.HAZE_NAME, b.FLOOD_NAME), IFF(:SCENARIO = 'HAZE', b.HAZE_NOUN, b.FLOOD_NOUN), c.SETTING
    INTO :brand, :persona, :camp, :noun, :setting
  FROM SDP_TEAL.DATA.BUSINESS b JOIN SDP_TEAL.DATA.CAMPAIGN c ON c.BIZ = b.BIZ AND c.SCENARIO = :SCENARIO
  WHERE b.BIZ = :BIZ;
  SELECT ELIGIBLE_N, CAMPAIGN_COST, AT_RISK, NET_VALUE INTO :eligible, :cost, :at_risk, :net
  FROM SDP_TEAL.DATA.SCENARIO_SUMMARY WHERE BIZ = :BIZ AND SCENARIO = :SCENARIO AND SETTING = :setting;
  -- The highest-risk example recipient and the message the AI drafted for them.
  SELECT r.NAME, r.LEVEL, n.ACTION, n.RULE_TEXT, COALESCE(d.SUBJECT, n.ACTION), COALESCE(d.BODY, '')
    INTO :rname, :rlevel, :raction, :rrule, :dsubj, :dbody
  FROM SDP_TEAL.DATA.EXAMPLE_RECIPIENT r
  JOIN SDP_TEAL.DATA.NBA_RULE n ON n.BIZ = r.BIZ AND n.SCENARIO = r.SCENARIO AND n.LEVEL = r.LEVEL
  LEFT JOIN SDP_TEAL.DATA.MESSAGE_DRAFT d ON d.RECIPIENT_ID = r.RECIPIENT_ID
  WHERE r.BIZ = :BIZ AND r.SCENARIO = :SCENARIO AND r.LEVEL = 'L3';
  -- The full next best action ladder for this campaign (template table rows).
  SELECT LISTAGG('<tr style="border-bottom: 1px solid #D5DAE4;">'
           || '<td style="padding: 8px; vertical-align: top; font-weight: 600;">' || n.LEVEL || '</td>'
           || '<td style="padding: 8px; vertical-align: top;">' || n.RULE_TEXT || '</td>'
           || '<td style="padding: 8px; vertical-align: top; color: #333333;">' || n.ACTION || '</td>'
           || '<td style="padding: 8px; vertical-align: top; text-align: right;">'
           || SDP_TEAL.DATA.FMT_INT(CASE n.LEVEL WHEN 'L3' THEN s.L3_N WHEN 'L2' THEN s.L2_N ELSE s.L1_N END) || '</td>'
           || '<td style="padding: 8px; vertical-align: top; text-align: right;">'
           || SDP_TEAL.DATA.FMT_SGD(CASE n.LEVEL WHEN 'L3' THEN s.L3_COST WHEN 'L2' THEN s.L2_COST ELSE s.L1_COST END) || '</td>'
           || '</tr>', '') WITHIN GROUP (ORDER BY n.LEVEL DESC)
    INTO :rows_html
  FROM SDP_TEAL.DATA.NBA_RULE n
  JOIN SDP_TEAL.DATA.SCENARIO_SUMMARY s ON s.BIZ = n.BIZ AND s.SCENARIO = n.SCENARIO AND s.SETTING = :setting
  WHERE n.BIZ = :BIZ AND n.SCENARIO = :SCENARIO;

  lead := IFF(:SCENARIO = 'FLOOD',
    :persona || ' approved the campaign the Cortex Agent prepared overnight at ' || :setting || ' hours of heavy rain, the high case. ',
    :persona || ' investigated the haze, planned for ' || :setting || ' days above PSI 150 and sent the campaign. ')
    || SDP_TEAL.DATA.FMT_INT(:eligible) || ' ' || :noun || ' were messaged. Cost of doing nothing ' || SDP_TEAL.DATA.FMT_SGD(:at_risk)
    || ', campaign cost ' || SDP_TEAL.DATA.FMT_SGD(:cost) || ', net value ' || SDP_TEAL.DATA.FMT_SGD(:net) || '.';
  subject := 'Next best action · ' || :brand || ' ' || :camp || ': ' || :dsubj;

  -- Snowflake-branded email (notification email template): header, next best action, the message, the ladder.
  html := '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">'
    || '<html><head><meta http-equiv="Content-Type" content="text/html charset=UTF-8" /></head>'
    || '<body style="background: #F5F8F9; font-family: Arial, Helvetica, sans-serif; color: #666666; font-size: 16px">'
    || '<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0"><tr><td>&nbsp;<br></td></tr>'
    || '<tr><td width="100%" align="center">'
    || '<table role="presentation" width="600" style="min-width: 600px" border="0" cellspacing="0" cellpadding="0">'
    || '<tr><td style="padding: 40px; line-height: 1.4em; text-align: left; background: #FFFFFF; font-family: sans-serif">'
    || '<img src="https://www.snowflake.com/wp-content/themes/snowflake/img/snowflake-logo-blue.png" height="36" style="margin-bottom: 20px" alt="Snowflake" />'
    || '<h2 style="color: #29B5E8; font-size: 20px; margin: 0 0 12px 0;">&#x1F4A1; ' || :brand || ' · ' || :camp || ': next best action sent</h2>'
    || '<p style="font-size: 14px; margin: 0 0 18px 0;">' || :lead || '</p>'
    || '<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin: 0 0 18px 0;">'
    || '<tr><td style="background: #EAF6FC; border-left: 4px solid #29B5E8; padding: 14px 16px;">'
    || '<div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #11567F; font-weight: bold;">Next best action · ' || :rlevel || '</div>'
    || '<div style="font-size: 18px; color: #11567F; font-weight: bold; margin-top: 4px;">' || :raction || '</div>'
    || '<div style="font-size: 13px; color: #555555; margin-top: 4px;">Rule: ' || :rrule || ' · example recipient ' || :rname || ' (masked)</div>'
    || '</td></tr></table>'
    || '<div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; color: #999999; margin-bottom: 6px;">The message they received · drafted with Cortex AI_COMPLETE</div>'
    || '<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="border: 1px solid #D5DAE4; margin: 0 0 18px 0;">'
    || '<tr><td style="padding: 10px 14px; background: #F7F7F7; border-bottom: 1px solid #D5DAE4; font-weight: bold; color: #333333; font-size: 14px;">'
    || REPLACE(REPLACE(REPLACE(:dsubj, '&', '&amp;'), '<', '&lt;'), '>', '&gt;') || '</td></tr>'
    || '<tr><td style="padding: 14px; font-size: 14px; color: #444444; line-height: 1.6em;">'
    || REPLACE(REPLACE(REPLACE(REPLACE(:dbody, '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '\n', '<br>') || '</td></tr></table>'
    || '<div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; color: #999999; margin-bottom: 6px;">Next best action for everyone in the campaign</div>'
    || '<table border="0" cellpadding="8px" cellspacing="0" style="border: 1px solid #D5DAE4; border-collapse: collapse; margin: 0 0 16px 0; width: 100%; font-size: 13px;">'
    || '<tr style="border-bottom: 1px solid #D5DAE4; background-color: #F7F7F7;">'
    || '<th style="padding: 8px; text-align: left; font-weight: 600;">Level</th>'
    || '<th style="padding: 8px; text-align: left; font-weight: 600;">Rule</th>'
    || '<th style="padding: 8px; text-align: left; font-weight: 600;">Action</th>'
    || '<th style="padding: 8px; text-align: right; font-weight: 600;">' || INITCAP(:noun) || '</th>'
    || '<th style="padding: 8px; text-align: right; font-weight: 600;">Cost</th></tr>'
    || :rows_html || '</table>'
    || '<p style="color: #999999; font-size: 12px; margin-top: 15px;">3 row(s) | Rules on governed data in SDP_TEAL.DATA · message drafted with Cortex AI_COMPLETE · sent by Snowflake with SYSTEM$SEND_SNOWFLAKE_NOTIFICATION</p>'
    || '<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin: 20px 0;"><tr>'
    || '<td align="center" style="border-radius: 24px" bgcolor="#29B5E8">'
    || '<a href="' || :app_url || '/hub" style="background: #29B5E8; min-width: 300px; font-family: sans-serif; text-decoration: none; border-radius: 24px; border: 12px solid #29B5E8; font-weight: bold; display: block; text-align: center; color: #FFFFFF; text-transform: uppercase;">Open the Agentic Campaign Hub</a>'
    || '</td></tr></table>'
    || '</td></tr><tr><td>&nbsp;<br></td></tr>'
    || '<tr><td style="padding: 10px 40px; font-size: 11px; color: #aaaaaa; text-align: center; font-family: Arial, Helvetica, sans-serif">'
    || '<p><a href="https://www.snowflake.com" style="color: inherit">Snowflake</a> | <a href="https://www.snowflake.com/privacy-policy/" style="color: inherit">Privacy</a></p>'
    || '<p>Teal Enterprises is a fictional company in a Snowflake demo. This email was sent to the presenter only. Please do not reply to this message.</p>'
    || '<p>&copy; ' || YEAR(CURRENT_DATE()) || ' Snowflake Inc. All Rights Reserved.<br>135 Constitution Dr, Menlo Park, CA 94025, United States</p>'
    || '</td></tr></table></td></tr><tr><td>&nbsp;<br></td></tr></table></body></html>';

  SELECT SNOWFLAKE.NOTIFICATION.TEXT_HTML(:html),
         TO_JSON(OBJECT_CONSTRUCT('TEAL_EMAIL_INT', OBJECT_CONSTRUCT('subject', :subject, 'toAddress', ARRAY_CONSTRUCT(:to_addr))))
    INTO :content, :cfg;
  BEGIN
    CALL SYSTEM$SEND_SNOWFLAKE_NOTIFICATION(:content, :cfg);
    INSERT INTO SDP_TEAL.DATA.EMAIL_LOG (BIZ, SCENARIO, TO_ADDRESS, SUBJECT, LEVEL, ACTION, SENT_AT, STATUS)
      SELECT :BIZ, :SCENARIO, :to_addr, :subject, :rlevel, :raction, CURRENT_TIMESTAMP(), 'SENT';
  EXCEPTION WHEN OTHER THEN
    err := SQLERRM;
    INSERT INTO SDP_TEAL.DATA.EMAIL_LOG (BIZ, SCENARIO, TO_ADDRESS, SUBJECT, LEVEL, ACTION, SENT_AT, STATUS, ERROR)
      SELECT :BIZ, :SCENARIO, :to_addr, :subject, :rlevel, :raction, CURRENT_TIMESTAMP(), 'FAILED', LEFT(:err, 400);
    RETURN OBJECT_CONSTRUCT('emailed', FALSE, 'error', :err)::STRING;
  END;
  RETURN OBJECT_CONSTRUCT('emailed', TRUE, 'to', :to_addr, 'subject', :subject)::STRING;
END;
$$;
