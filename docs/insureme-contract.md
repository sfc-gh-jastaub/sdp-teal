# InsureMe build contract (WI-7)

Every builder follows this contract. Where it conflicts with the plan or design doc, this file wins. Keep things simple: build what's listed and nothing more.

## 0. Rules for every builder
- **Project:** `/Users/jacksonstaub/Documents/SDP Deployments/SDP_INSUREME` (Next.js 15.5, `src/`).
- **Never touch:**
  - the `SDP_PRUDENTIAL` folder, database or app
  - `~/Downloads/UNIQUE_Demo_Package`
  - `HAZE_DEMO_DB`. Only `02_real_data.sql` may read it, and only by SELECT.
- **SQL:**
  - Write SQL in `db/insureme/NN_name.sql`.
  - Run it with `snow sql -c staub_uswest_primary_pat --enable-templating NONE -f <file>`, which runs as ACCOUNTADMIN on account WAB74656.
  - Before running a file, `grep -n SDP_PRUDENTIAL <file>` must return nothing.
- **Safe to re-run:**
  - Use `CREATE OR REPLACE` for tables built from data.
  - Never drop the database or a schema.
  - Fully qualify every object as `SDP_INSUREME.OPS.X`.
- **Repeatable synthetic data:**
  - Derive every value from `ABS(HASH(<id>, '<salt>'))` arithmetic, or `UNIFORM(…, RANDOM(<fixed seed>))` over `GENERATOR`.
  - A re-run must give the same rows.
- **Node and build:**
  - Run `export PATH="$HOME/.nvm/versions/node/v20.20.2/bin:$PATH"` first.
  - Type-check with `npx tsc --noEmit -p .`. Never run `next build` or `npm run build` yourself: another builder may be building, and the orchestrator runs the full build.
- **New API routes:**
  - Path: `src/app/api/insureme/**/route.ts`.
  - Shape: `export const dynamic = "force-dynamic"; export const GET = insuremeRoute(async (req) => {...}, "/api/insureme/x")`, using `@/lib/insureme/route`.
  - Query with `executeQueryStrict` from `@/lib/snowflake`, always with binds (`?`). Never concatenate request values into SQL.
- **Client:**
  - Fetch with `useInsureMe<T>(url)` and `postJson` from `@/lib/insureme/client`.
  - Put `<PanelFooter meta={meta} error={error} />` (`@/components/insureme/panel-footer`) under every data panel.
- **Look:**
  - Reuse SDP's components and CSS variables: `PageHeader`, `KpiCard`, `ChartCard`, `MultiChart` (it has a `bands` prop), `EChart` (`src/components/charts/echart.tsx`), `SegmentedToggle`, and `StatusPill`, `StepList` and `Btn` from `src/components/snowbots/ui.tsx`.
  - Light theme, desktop only (1280–1440 px). New pages use text about 25% larger than SDP's defaults, for a projector. No serif display fonts.
  - One primary button per screen.
- **Story date:**
  - `STORY_DATE` = `2026-10-16` (`@/lib/insureme/constants`).
  - Prep and agent events show clock times only (`fmtClock`), never today's real date.
  - Nothing on screen is sourced after 16 Oct 2026.
- **Footers:** each panel shows the role it ran as and its time, via `meta` from the route.

## 1. Constants
- **Markets:** `SG`, `MY`.
- **Lines:** `HEALTH`, `MOTOR`.
- **SG regions:** `NORTH`, `SOUTH`, `EAST`, `WEST`, `CENTRAL`. The haze focus is WEST and CENTRAL.
- **KL flood warning districts:** `Sentul`, `Kampung Baru`.
- **Money:** all amounts are in SGD, shown as "S$".

## 2. Snowflake objects (database `SDP_INSUREME`, schema `OPS`)

### 02_real_data.sql: real and illustrative readings
- `AIR_QUALITY_HOURLY(READING_TS TIMESTAMP_TZ, REGION, PSI_24H, PM25_24H, PM25_SUB_INDEX)`: a copy of `HAZE_DEMO_DB.RAW.NEA_PSI_HOURLY`. Real, 45,715 rows.
- `WIND_HOURLY(READING_HOUR, DIRECTION_DEG, SPEED_KNOTS, READINGS)`: a copy of `HAZE_DEMO_DB.RAW.NEA_WIND_HOURLY`. Real.
- View `AIR_QUALITY_DAILY(DS DATE, REGION, PSI_24H_MAX, PM25_24H_AVG)`. Check: CENTRAL on 2026-10-16 has `PSI_24H_MAX` = 229.
- `SG_REGION(REGION, LABEL, LAT, LON)`: 5 rows.
- Illustrative tables. Each has `ILLUSTRATIVE BOOLEAN = TRUE`:
  - `JOHOR_STATION(STATION, LAT, LON, API_VALUE, STATUS_LABEL, ILLUSTRATIVE)`: about 6 rows.
  - `HOTSPOT(HOTSPOT_ID, AREA, LAT, LON, FRP, ILLUSTRATIVE)`: about 60 rows; AREA is 'Sumatra' or 'Kalimantan'.
  - `FLOOD_HOTSPOT(HOTSPOT_ID, NAME, DISTRICT, LAT, LON, ILLUSTRATIVE)`: 14 KL rows, including districts 'Sentul' and 'Kampung Baru'.
  - `RAIN_WARNING(WARNING_ID, ISSUED_AT TIMESTAMP_TZ, DISTRICTS ARRAY, HEAVY_RAIN_HOURS, VALID_TEXT, SOURCE, ILLUSTRATIVE)`: created empty. START_PREP inserts today's warning.
- `SIGNAL(SIGNAL_ID, TOPIC, SOURCE, HEADLINE, SIGNAL_DATE DATE, URL)`:
  - TOPIC is 'HAZE', 'FLOOD' or 'MARKET'. 5–6 rows, all with `SIGNAL_DATE` ≤ 2026-10-16.
  - Use the facts and links from `Haze Demo Script.md`, "Sources for on-stage facts": PSI 229 on 16 Oct; Johor schools closed 8 Oct; PM2.5 linked to A&E visits; free N95 masks. Add one illustrative MetMalaysia monsoon outlook.

### 03_synthetic.sql: synthetic business data, 2025-10-01 to 2026-10-16
- `CONSULTANT(CONSULTANT_ID, NAME, PHONE, MARKET)`: about 40 rows.
- `CLINIC(CLINIC_ID, NAME, MARKET, REGION)`: about 30 rows.
- `CUSTOMER`:
  - Columns: `CUSTOMER_ID ('C000001'…), FULL_NAME, FIRST_NAME, EMAIL, NRIC, MARKET, REGION, DISTRICT, AGE, LANGUAGE ('EN'|'ZH'|'MS'), CONSULTANT_ID, CLINIC_ID`.
  - About 120,000 customers: 60% SG, 40% MY.
  - For SG, DISTRICT = REGION. For MY, DISTRICT is a KL district or a state.
  - **Hero, C000001:**
    - 'Sarah Tan Wei Ling', FIRST_NAME 'Sarah', EMAIL 'jackson.staub@snowflake.com', NRIC 'S8812345D'
    - SG, WEST, age 34, EN
    - asthma, 3 INHALER claims in the 14 days to 2026-10-16, MARKETING and SERVICE consent granted
  - Every other email is `@example.com`.
- `HEALTH_POLICY(POLICY_ID, CUSTOMER_ID, MARKET, PLAN_NAME, ANNUAL_PREMIUM_SGD, START_DATE, RENEWAL_DATE, STATUS 'IN_FORCE'|'LAPSED')`: about 70k rows (SG 45k, MY 25k).
- `MOTOR_POLICY(POLICY_ID, CUSTOMER_ID, MARKET, DISTRICT, VEHICLE, FLOOD_COVER BOOLEAN, ANNUAL_PREMIUM_SGD, START_DATE, RENEWAL_DATE, STATUS)`:
  - About 60k rows (SG 25k, MY 35k).
  - About 1,400 MY cars in Sentul or Kampung Baru, about 55% of them with flood cover.
- `HEALTH_HISTORY(CUSTOMER_ID, ASTHMA BOOLEAN, LUNG_DISEASE BOOLEAN, PRESCRIPTION_DUE_DATE)`: asthma about 9%, lung disease about 3%.
- `CONTACT_PERMISSION(CUSTOMER_ID, PURPOSE 'MARKETING'|'SERVICE', GRANTED BOOLEAN, UPDATED_AT)`:
  - One row per customer per purpose.
  - MARKETING granted about 86%, SERVICE about 95%.
- `CLAIM`:
  - Columns: `CLAIM_ID, CUSTOMER_ID, POLICY_ID, LINE, CLAIM_TYPE, CLAIM_DATE, AMOUNT_SGD, MARKET, REGION, DISTRICT, STATUS`.
  - Health types: 'INHALER', 'AE_VISIT', 'HOSPITAL_STAY', 'GP_OTHER'.
  - Motor types: 'CAR_FLOOD', 'TOTAL_LOSS', 'MOTOR_OTHER'.
  - **Respiratory claims** (INHALER, AE_VISIT, HOSPITAL_STAY) for SG, by day: base + k × the PM2.5 average for WEST and CENTRAL from **2 days earlier**, plus small repeatable noise. They are strongest in WEST and CENTRAL, and customers with asthma are 5× as likely to claim.
  - The health loss ratio is about 68% normally and higher in the recent haze weeks. Motor is about 62% and steady.
  - Car flood claims and total losses occur on past storm days in KL districts.
- `CALL_NOTE(NOTE_ID, CUSTOMER_ID, NOTE_DATE, TOPIC, NOTE_TEXT)`: about 2,000 rows. The recent SG notes mention breathing, inhalers and the haze.
- `AVG_CLAIM_COST(CLAIM_TYPE, AVG_COST_SGD)`: INHALER 85, AE_VISIT 420, HOSPITAL_STAY 6800, CAR_FLOOD 9500, TOTAL_LOSS 38000.
- `CAMPAIGN_UNIT_COST(CAMPAIGN, ACTION, UNIT_COST_SGD)`:
  - HAZE: GP_REVIEW 45, MED_REMINDER 0.4, N95_PACK 6
  - FLOOD: WARNING_PLUS_STEPS 0.05, WARNING_ONLY 0.05
- `STORM_HISTORY(STORM_DATE, DISTRICT, HEAVY_RAIN_HOURS, CARS_EXPOSED, CAR_FLOOD_CLAIMS, TOTAL_LOSSES, WARNING_SENT BOOLEAN)`: about 40 past KL storms, 2024–2026.
- `PREMIUM_MONTHLY(MONTH DATE, MARKET, LINE, WRITTEN_PREMIUM_SGD, PLAN_PREMIUM_SGD)`: Oct 2025 – Oct 2026, with Oct 2026 month to date. It must agree with the policy tables.
- `SEEDED_INBOX(EMAIL)`: one row, 'jackson.staub@snowflake.com'.
- `POLICY_WORDING(CLAUSE_ID, PRODUCT, TITLE, CLAUSE_TEXT)`: about 25 clauses. Include motor flood special perils (no cover for driving into flood water or starting a flooded engine), the flood add-on, and the health GP review benefit.

### 04_governance.sql (re-run after every 03 run)
- **`MP_NAME(STRING)`:**
  - `IS_ROLE_IN_SESSION('ACCOUNTADMIN')` sees the real value.
  - Everyone else sees the first word, a space, the second word's first letter, then '••••' ("Sarah T••••").
  - It is set on `CUSTOMER.FULL_NAME`. FIRST_NAME is not masked.
- **`MP_CONTACT(STRING)`:**
  - ACCOUNTADMIN sees the real value.
  - Emails become the first letter + '•••@••••.' + the last domain part. Anything else becomes '••••' + its last character.
  - It is set on `CUSTOMER.EMAIL` and `CUSTOMER.NRIC`.
- **`RAP_CONSENT`** on `CONTACT_PERMISSION(GRANTED)` returns `GRANTED` for every role, ACCOUNTADMIN included. Rows without consent are invisible to everyone.
- Verified behaviour on this account: a caller's-rights procedure is masked, and an ACCOUNTADMIN-owned owner's-rights procedure sees real values.

### 05_models.sql
- **View `V_OUTCOME_DAILY(CAMPAIGN, OUTCOME, DS, Y, EXOG)`:**
  - HAZE outcomes: INHALER, AE_VISIT and HOSPITAL_STAY, as daily SG WEST+CENTRAL claim counts. EXOG = PM2.5 from 2 days earlier (the WEST+CENTRAL average).
  - FLOOD outcomes: CAR_FLOOD and TOTAL_LOSS, as KL daily counts. EXOG = heavy-rain hours that day.
- **Models:** `OPS.HAZE_FORECAST` and `OPS.FLOOD_FORECAST`. Both are `SNOWFLAKE.ML.FORECAST`, multi-series by OUTCOME, with EXOG as the extra input, and are trained once here.
- **`FORECAST_RESULT(CAMPAIGN, SETTING, OUTCOME, DS, FORECAST, LOWER_BOUND, UPPER_BOUND)`:**
  - HAZE:
    - SETTING is 3, 7 or 14. DS runs 2026-10-17 to 2026-10-30.
    - The future PM2.5 path is 165 for SETTING days, then falls linearly to 55 by day 14.
    - EXOG is that path lagged 2 days. The first 2 days use the actual readings from 15–16 Oct.
  - FLOOD:
    - SETTING is 1, 3 or 6. DS runs 2026-10-16 to 2026-10-18.
    - EXOG is SETTING on 16 Oct and 0 after.
  - Use `prediction_interval` 0.9, and clamp all values at ≥ 0.
- **`RISK_SCORE(CAMPAIGN, CUSTOMER_ID, SCORE, REASON_1, REASON_2, REASON_3, IN_SCOPE_LOW, IN_SCOPE_CENTRAL, IN_SCOPE_HIGH)`:**
  - **HAZE**, for SG health policies in force:
    - Points:
      - asthma 30
      - lung disease 25
      - 8 per INHALER claim in the 14 days to 2026-10-16, up to 24
      - an A&E visit in the last year 12
      - age 65 or over 10
      - region: WEST and CENTRAL 15, other regions 5
    - Reasons are the 3 largest contributions, in readable text, e.g. 'Asthma history', '3 inhaler claims in 14 days', 'West PM2.5 forecast 165'.
    - Scope is by rank of SCORE, with ties broken by CUSTOMER_ID: LOW is the top 1,100, CENTRAL the top 1,600 and HIGH the top 2,300. Sarah must be in all three.
  - **FLOOD**, for MY motor policies in force:
    - HIGH = every car in Sentul or Kampung Baru.
    - CENTRAL = about 75% of them (the lowest-lying, by hash). LOW = about 50%.
- **`NBA_RULE(CAMPAIGN, RULE_ORDER, RULE_NAME, ACTION, DESCRIPTION)`.** The first rule that matches wins. Rule 0 is the exclusion and is checked first.
  - HAZE:
    - 0 'No marketing consent' → EXCLUDED: no visible MARKETING row
    - 1 'Inhaler claims rising, 14 days' → GP_REVIEW: 2 or more INHALER claims in the 14 days to 2026-10-16
    - 2 'Asthma, prescription due' → MED_REMINDER: asthma or lung disease, with `PRESCRIPTION_DUE_DATE` within 21 days of the story date
    - 3 'Everyone else in scope' → N95_PACK
  - FLOOD:
    - 0 'Opted out of service messages' → EXCLUDED: no visible SERVICE row
    - 1 'Has flood cover' → WARNING_PLUS_STEPS
    - 2 'No flood cover' → WARNING_ONLY. These customers also go on a sales review list.

### 06_messages.sql
- **`MESSAGE_TEMPLATE(CAMPAIGN, ACTION, LANGUAGE, SUBJECT, BODY_HTML, GENERATED_AT)`:**
  - 9 haze rows (GP_REVIEW, MED_REMINDER and N95_PACK, each in EN, ZH and MS) and 6 flood rows (WARNING_PLUS_STEPS and WARNING_ONLY, each in 3 languages).
  - AI_COMPLETE writes each draft once. If the row already exists, keep it.
  - Placeholders: `{{FIRST_NAME}} {{FULL_NAME}} {{CONSULTANT}} {{CONSULTANT_PHONE}} {{CLINIC}}`. Each subject includes "InsureMe".
  - The HTML is email-safe, with inline styles and an InsureMe header, under 20 KB.
  - Haze wording is care-first: "If you're using your inhaler more…", never "we noticed your claims".
  - Flood messages open with the safety warning: move the car to higher ground or out of the basement, don't drive into flood water, don't start a flooded engine. They contain no offers.
- **`PLAYBOOK(PLAYBOOK_ID, NAME, TRIGGER_TEXT, COST_LIMIT_SGD, MAX_RANGE_RATIO, APPROVED_BY, APPROVED_ON, STATUS)`:** one row, 'FLOOD_V2' / 'Flood Playbook v2'.
  - Trigger: a heavy-rain warning for a district on the flood hotspot list.
  - Limits and status: cost limit 50000, max range ratio 0.6, approved by 'Head of Motor Claims' on 2026-08-12, status ACTIVE.
  - There is no haze playbook, so haze routes to Investigate.
- **`CAMPAIGN(CAMPAIGN_ID, NAME, KIND, MARKET, STATUS, STARTED_ON, AUDIENCE, SENT_COUNT, RESULT_TEXT, CLAIMS_PER_1000, BASELINE_PER_1000, PLAYBOOK_ID)`:**
  - About 8 past campaigns, for example earlier KL flood warnings with claims per 1,000 cars vs similar storms, a renewal reminder, and dengue awareness.
  - Today's HAZE and FLOOD campaigns are derived by the app; they are not rows here.

### 07_ai.sql
- **Semantic view `SV_INSUREME`:**
  - Tables: CLAIM, HEALTH_POLICY, MOTOR_POLICY, AIR_QUALITY_DAILY, PREMIUM_MONTHLY, and CUSTOMER with non-PII columns only (CUSTOMER_ID, MARKET, REGION, DISTRICT, AGE, LANGUAGE).
  - Metrics: claims, claim amount, written premium, plan premium, policies in force, loss ratio.
  - Synonyms for haze, respiratory and flood.
- **Cortex Search `CSS_POLICY_WORDING`:** on `POLICY_WORDING.CLAUSE_TEXT`, with attributes PRODUCT and TITLE, warehouse `SDP_INSUREME_WH`.
- **Agent `INSUREME_CAMPAIGN_AGENT`:**
  - Tools: Cortex Analyst (SV_INSUREME), `scenario_forecast` (procedure OPS.SCENARIO_FORECAST), `policy_search` (CSS_POLICY_WORDING) and `queue_campaign` (procedure OPS.QUEUE_CAMPAIGN).
  - Budget 300 s, `tool_not_accessible: reject`.
  - Instructions: follow the 4 stages in order, give a one-line reason for the plan level, and never send.
- **Agent `INSUREME_ADVISOR`:** Cortex Analyst over SV_INSUREME only.
- For the spec format, read `DESCRIBE AGENT HAZE_DEMO_DB.AGENT.FLOOD_AGENT` (read only).

### 08_procs.sql: state tables, procedures and the prep task
OUTREACH_ANALYST gets SELECT, INSERT, UPDATE and DELETE on the state tables, and SELECT only on OUTBOX.

**State tables:**
- `DEMO_SESSION(SESSION_ID, PARTNER, STARTED_AT TIMESTAMP_TZ, ENDED_AT TIMESTAMP_TZ)`; view `CURRENT_SESSION` = the latest row with `ENDED_AT IS NULL`.
- `PREP_STATE(ID=1, STATUS 'RUNNING'|'READY'|'FAILED', PREP_DATE DATE, STARTED_AT, FINISHED_AT, MESSAGE)`.
- `RUN_LOG(RUN_TS, PREP_DATE, STEP, DETAIL, MS, STATUS)`.
- `AGENT_RUN(RUN_ID, CAMPAIGN, PREP_DATE, STARTED_AT, FINISHED_AT, RAN_AS, PROMPT, RESPONSE VARIANT, STATUS, REASON)`.
- `AGENT_STEP(RUN_ID, STAGE 1..4, STAGE_NAME, TOOL, STEP_TS, KEY_NUMBER, DETAIL VARIANT, RAN_AS)`.
- `SCENARIO_SETTING(SESSION_ID, CAMPAIGN, SETTING, PLAN_LEVEL, SET_BY 'AGENT'|'YOU', REASON, SET_AT)`. The agent's rows have SESSION_ID 'PREP'.
- `CAMPAIGN_QUEUE(SESSION_ID, CAMPAIGN, CUSTOMER_ID, RULE_NAME, ACTION, LANGUAGE, STATUS 'PENDING'|'EXCLUDED', QUEUED_BY 'AGENT'|'YOU', QUEUED_AT)`. The agent's rows have SESSION_ID 'PREP'.
- `BRIEF_ITEM(PREP_DATE, ITEM_ORDER, KIND 'SUMMARY'|'INVESTIGATE'|'APPROVE', CAMPAIGN, TITLE, BODY, RULE_LINE, CREATED_AT)`.
- `ASK_CACHE(QUESTION, ANSWER_TEXT, SQL_TEXT, RESULT VARIANT, ANSWERED_AT)`.
- `OUTBOX(SESSION_ID, CAMPAIGN, CUSTOMER_ID, ACTION, LANGUAGE, SENT_AT, EMAILED BOOLEAN)`: written only by SEND_CAMPAIGN.

**Procedures.** ACCOUNTADMIN owns them all.
- **`SCENARIO_FORECAST(CAMPAIGN, SETTING, PLAN_LEVEL, REASON) RETURNS VARIANT`**, caller's rights.
  - Returns: `{campaign, setting, plan_level, outcomes:[{outcome,total,low,high}], cost_do_nothing:{central,low,high}, cost_campaign, in_scope}`.
  - While an AGENT_RUN is RUNNING, it also writes `SCENARIO_SETTING` ('PREP', 'AGENT') and AGENT_STEP stages 1 (Scenario) and 2 (Plan).
- **`QUEUE_CAMPAIGN(CAMPAIGN, PLAN_LEVEL, SESSION_ID, QUEUED_BY) RETURNS VARIANT`**, caller's rights.
  - Replaces the `CAMPAIGN_QUEUE` rows for (SESSION_ID, CAMPAIGN) with the in-scope customers, each with its first matching rule.
  - A customer with no visible consent row is EXCLUDED.
  - Returns: `{in_scope, split:[{rule_name,action,n}], excluded, queued}`.
  - With QUEUED_BY 'AGENT', it writes AGENT_STEP stages 3 (Next best action) and 4 (Message, "6 drafts").
- **`SEND_CAMPAIGN(CAMPAIGN, SESSION_ID) RETURNS VARIANT`**, **owner's rights**.
  - It reads the PENDING queue rows for (SESSION_ID, CAMPAIGN). For FLOOD it reads the agent's 'PREP' rows.
  - It is idempotent per (SESSION_ID, CAMPAIGN): if OUTBOX already has rows, it returns them.
  - It writes everything to OUTBOX in one INSERT…SELECT.
  - Then it makes one `SYSTEM$SEND_EMAIL('SDP_INSUREME_EMAIL', …, 'text/html')` per recipient whose email is in SEEDED_INBOX. The template is rendered with the real names, consultant and clinic.
  - Returns: `{sent, emailed, excluded, ms}`.
- **`START_SESSION(PARTNER) RETURNS VARIANT`**, caller's rights. It ends any open sessions and opens a new one, with `SESSION_ID = 'S'||TO_CHAR(CURRENT_TIMESTAMP,'YYYYMMDDHH24MISS')`.
- **`BUILD_BRIEF() RETURNS VARIANT`**, caller's rights. It writes today's BRIEF_ITEM rows:
  - SUMMARY: AI_COMPLETE, 3 sentences, care-first, no invented numbers.
  - INVESTIGATE (HAZE), with rule line 'New risk · no approved playbook'.
  - APPROVE (FLOOD), with rule line 'Matches Flood Playbook v2 · under S$50k'.
- **`START_PREP() RETURNS VARIANT`**, caller's rights.
  - **When it skips:** it does nothing if `PREP_STATE` is READY with `PREP_DATE` = today (Asia/Singapore). A RUNNING state older than 20 minutes counts as stale.
  - **Steps**, each logged to RUN_LOG with its duration:
    1. data checks
    2. today's RAIN_WARNING (Sentul and Kampung Baru, 3 hours, issued now)
    3. the agent run: `DATA_AGENT_RUN(INSUREME_CAMPAIGN_AGENT, …)` via EXECUTE IMMEDIATE, with the response stored
    4. if any stage 1–4 row is missing, run the missing stages by calling the procedures directly, and log that this fallback ran
    5. `BUILD_BRIEF()`
    6. the 3 Ask chips, answered by INSUREME_ADVISOR into ASK_CACHE
    7. set READY
  - On error, it sets FAILED with the message.
- **Task `OPS.T_PREP`:** created as OUTREACH_ANALYST, `WAREHOUSE = SDP_INSUREME_WH`, no schedule, `AS CALL SDP_INSUREME.OPS.START_PREP()`.

**Ask chips.** The exact text, which is also `ASK_CACHE.QUESTION`:
1. "What's driving health claims this week?"
2. "Which KL districts have the most cars at risk?"
3. "How does PM2.5 relate to A&E visits?"

## 3. API routes
All routes use `insuremeRoute`, and every response is `{status, data, meta:{role, ms, evaluatedAt}}`. The current session is `OPS.CURRENT_SESSION`, or 'NONE' if there is none.

| Route | Returns `data` |
|---|---|
| GET `/api/insureme/whoami` | `{role, user, warehouse}` |
| GET `/api/insureme/cockpit?market=ALL\|SG\|MY&line=ALL\|HEALTH\|MOTOR` | `{kpis:[{id,label,value,unit,delta,deltaLabel,trend:number[]}] (5: premium YTD vs plan, health loss ratio, motor loss ratio, policies in force, retention), claimsTrend:[{ds,health,motor}] (90 days), hazeWindow:{from,to}, premiumByMarket:[{market,written,plan}], prepared:[{ts,step,detail}], decisions:[{kind,campaign,title,ruleLine,status:'OPEN'\|'DONE'}]}` |
| GET `/api/insureme/brief` | `{greeting, summary, tiles:[{label,value,delta}], signals:[{source,headline,date,url}], decisions:[{kind,campaign,title,body,ruleLine,preparedAt,status}], chips:[{question,answeredAt}], prep:{status,prepDate}}` |
| GET `/api/insureme/risk` | `{date, regions:[{region,label,lat,lon,psi,pm25,band}], hotspots:[{area,lat,lon,frp}], wind:{directionDeg,speedKnots}, johor:[{station,lat,lon,api,status}], floodHotspots:[{name,district,lat,lon}], rainWarning:{districts,hours,issuedAt}\|null, unhealthyDays}` |
| GET `/api/insureme/scenario?campaign=HAZE\|FLOOD&setting=N` | `{campaign, setting, settings, series:[{outcome,label,points:[{ds,actual?,forecast?,lower?,upper?}]}], avgClaimCost:{[outcome]:sgd}, unitCost:{[action]:sgd}, inScope:{LOW,CENTRAL,HIGH}, current:{setting,planLevel,setBy,reason,setAt}\|null}` |
| POST `/api/insureme/campaigns/plan` `{campaign, planLevel}` | the result of `QUEUE_CAMPAIGN(campaign, level, session, 'YOU')` |
| GET `/api/insureme/campaigns/action?campaign=HAZE\|FLOOD` | `{inScope, split:[{ruleName,action,n}], excluded, examples:[{customerId,name,email,language,reasons:[…],action}] (masked; Sarah first), preview:{subject,html}, sent:{n,emailed,at}\|null}` |
| POST `/api/insureme/campaigns/send` `{campaign}` | the result of `SEND_CAMPAIGN(campaign, session)` |
| GET `/api/insureme/campaigns/flood` | `{run:{runId,startedAt,finishedAt,ranAs,reason,status}, stages:[{stage,name,tool,ts,keyNumber,ranAs,by:'AGENT'\|'YOU'}], setting, planLevel, playbook:{name,ruleLine}, sent:{n,at}\|null}` |
| GET `/api/insureme/campaigns` | `{active:[…], past:[…], playbooks:[…]}` |
| GET `/api/insureme/presenter/status` | `{prep, runLog, session, sessions, checks:[{name,ok,detail}]}` |
| POST `/api/insureme/presenter/session` `{partner}` | the result of `START_SESSION` |
| POST `/api/insureme/presenter/rerun` | resets PREP_STATE, then runs `EXECUTE TASK SDP_INSUREME.OPS.T_PREP` |

## 4. Pages
| Route | What it is |
|---|---|
| `/` | Executive Dashboard (cockpit), adapted from SDP |
| `/risk` | Risk Monitor |
| `/campaigns` | Campaigns list |
| `/campaigns/haze/scenario` | Haze scenario screen, built on SDP's Scenarios page layout |
| `/campaigns/haze/action` | Haze next best action, message preview and send |
| `/campaigns/flood` | Flood agent run: the five-stage rail |
| `/campaigns/flood/scenario` | The scenario screen, read-only, with the agent's settings |
| `/admin` | Demo control (hidden from the sidebar) |

**Shared components** in `src/components/insureme/`:
- `panel-footer.tsx` (exists)
- `stage-rail.tsx`: Scenario → Plan → Next best action → Message → Approve and send. Each stage shows done, active or waiting, "Agent" or "You", its time, tool and key number. The haze build creates it; the flood build reuses it.
- `scenario-screen.tsx`: takes `campaign` and `readOnly`. The haze build creates it; the flood scenario page reuses it.
