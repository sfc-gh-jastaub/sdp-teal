-- 63_collab.sql — Collaborate: Slack / Microsoft Teams channels, message log, chat approvals
-- Token: SDP_INSUREME   (see skill/template/13-collaborate.md)
-- Idempotent. Section A is required; sections B and C are optional live-mode setup.

-- ── A. Tables ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS SDP_INSUREME.PUBLIC.DIM_COLLAB_CHANNEL (
    channel_id   VARCHAR(60)   NOT NULL,
    platform     VARCHAR(10)   NOT NULL,            -- SLACK | TEAMS
    name         VARCHAR(120)  NOT NULL,            -- e.g. #fpa-close
    webhook_url  VARCHAR(1000),                     -- incoming webhook; NULL = simulated only
    events       ARRAY,                             -- subscribed event types (empty = all)
    is_active    BOOLEAN       DEFAULT TRUE,
    created_by   VARCHAR(120)  DEFAULT CURRENT_USER(),
    created_at   TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    CONSTRAINT pk_collab_channel PRIMARY KEY (channel_id)
);

CREATE TABLE IF NOT EXISTS SDP_INSUREME.PUBLIC.FACT_COLLAB_MESSAGE (
    message_id   VARCHAR(80)   NOT NULL,
    channel_id   VARCHAR(60)   NOT NULL,
    event_type   VARCHAR(40)   NOT NULL,
    title        VARCHAR(300),
    payload      VARIANT,                           -- rendered Block Kit / Adaptive Card
    mode         VARCHAR(10)   DEFAULT 'SIMULATED', -- SIMULATED | LIVE
    status       VARCHAR(12)   DEFAULT 'SENT',      -- SENT | FAILED | SKIPPED
    http_status  NUMBER,
    error        VARCHAR(1000),
    sent_by      VARCHAR(120)  DEFAULT CURRENT_USER(),
    sent_at      TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    CONSTRAINT pk_collab_message PRIMARY KEY (message_id)
);

CREATE TABLE IF NOT EXISTS SDP_INSUREME.PUBLIC.FACT_COLLAB_ACTION (
    action_id    VARCHAR(80)   NOT NULL,
    approval_id  VARCHAR(160)  NOT NULL,
    decision     VARCHAR(10)   NOT NULL,            -- approved | rejected
    decided_by   VARCHAR(200),
    platform     VARCHAR(10),                       -- SLACK | TEAMS | APP
    note         VARCHAR(500),
    decided_at   TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    CONSTRAINT pk_collab_action PRIMARY KEY (action_id)
);

-- Demo channels (simulated: no webhook URL). Phase 4C rewrites names in src/lib/collab/catalog.ts too.
MERGE INTO SDP_INSUREME.PUBLIC.DIM_COLLAB_CHANNEL t
USING (
    SELECT 'CH_SLACK_CLOSE' AS channel_id, 'SLACK' AS platform, '#fpa-close' AS name,
           ARRAY_CONSTRUCT('snowbot.finding','approval.requested','approval.decided','close.status','share','agent.answer') AS events
    UNION ALL
    SELECT 'CH_TEAMS_LEAD', 'TEAMS', 'Finance Leadership',
           ARRAY_CONSTRUCT('approval.requested','approval.decided','variance.breach','forecast.published','share','agent.answer')
) s ON t.channel_id = s.channel_id
WHEN NOT MATCHED THEN INSERT (channel_id, platform, name, events) VALUES (s.channel_id, s.platform, s.name, s.events);

-- ── B. Optional: outbound egress for LIVE mode (App Runtime posts webhooks) ──
-- The app server POSTs to Slack/Teams incoming webhooks. App Runtime needs an
-- external access integration that allows those hosts. Uncomment to enable.
--
-- CREATE OR REPLACE NETWORK RULE SDP_INSUREME.PUBLIC.COLLAB_EGRESS_RULE
--   MODE = EGRESS TYPE = HOST_PORT
--   VALUE_LIST = ('hooks.slack.com:443', '<tenant>.webhook.office.com:443', 'prod-00.westeurope.logic.azure.com:443');
-- CREATE EXTERNAL ACCESS INTEGRATION IF NOT EXISTS SDP_INSUREME_COLLAB_EAI
--   ALLOWED_NETWORK_RULES = (SDP_INSUREME.PUBLIC.COLLAB_EGRESS_RULE) ENABLED = TRUE;
--
-- Alternative without app egress: a Snowflake webhook notification integration
-- (Slack/Teams) + SYSTEM$SEND_SNOWFLAKE_NOTIFICATION from a task. See 13-collaborate.md.

-- ── C. Optional: Cortex Agents for Microsoft Teams / M365 Copilot (GA) ─────
-- Lets users ask SDP_INSUREME.PUBLIC.FINANCE_AGENT from Teams with no custom bot.
-- Prereqs: Entra ID admin consent for both Snowflake apps (URLs in 13-collaborate.md),
-- one-to-one Entra ↔ Snowflake user mapping, non-admin default role with agent grants.
--
-- CREATE SECURITY INTEGRATION IF NOT EXISTS ENTRA_ID_CORTEX_AGENTS_INTEGRATION
--   TYPE = EXTERNAL_OAUTH ENABLED = TRUE
--   EXTERNAL_OAUTH_TYPE = AZURE
--   EXTERNAL_OAUTH_ISSUER = 'https://login.microsoftonline.com/<tenant-id>/v2.0'
--   EXTERNAL_OAUTH_JWS_KEYS_URL = 'https://login.microsoftonline.com/<tenant-id>/discovery/v2.0/keys'
--   EXTERNAL_OAUTH_AUDIENCE_LIST = ('5a840489-78db-4a42-8772-47be9d833efe')
--   EXTERNAL_OAUTH_TOKEN_USER_MAPPING_CLAIM = ('email', 'upn')
--   EXTERNAL_OAUTH_SNOWFLAKE_USER_MAPPING_ATTRIBUTE = 'email_address'
--   EXTERNAL_OAUTH_ANY_ROLE_MODE = 'ENABLE';
-- CREATE ROLE IF NOT EXISTS SDP_INSUREME_TEAMS_AGENT_USER;
-- GRANT USAGE ON DATABASE SDP_INSUREME TO ROLE SDP_INSUREME_TEAMS_AGENT_USER;
-- GRANT USAGE ON SCHEMA SDP_INSUREME.PUBLIC TO ROLE SDP_INSUREME_TEAMS_AGENT_USER;
-- GRANT USAGE ON AGENT SDP_INSUREME.PUBLIC.FINANCE_AGENT TO ROLE SDP_INSUREME_TEAMS_AGENT_USER;
-- -- plus SELECT on the agent's semantic view / tables and USAGE on its warehouse
-- GRANT ROLE SDP_INSUREME_TEAMS_AGENT_USER TO USER <user>;
-- ALTER USER <user> SET DEFAULT_SECONDARY_ROLES = ('ALL');
