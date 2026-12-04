import type { BotDef } from "./types";
import { CONFIG } from "../industry-config-data";

// ─────────────────────────────────────────────────────────────────────────────
// CREATIVE FILE — Phase 4C-Snowbots rewrites SNOWBOT_STORY and every bot's step
// results / approval text with the customer storyline (see skill/template/12-snowbots.md).
// Customer storyline: Prudential plc, October 2026 month-end close across the multi-market ledgers.
// ─────────────────────────────────────────────────────────────────────────────
export const SNOWBOT_DB = "SDP_INSUREME";
export const SNOWBOT_CCY = CONFIG.currency.code;
const S = `${SNOWBOT_DB}.SNOWBOTS`;
const P = `${SNOWBOT_DB}.PUBLIC`;

/** Customer storyline used by the Autopilot pages. Phase 4C rewrites this block per customer. */
export const SNOWBOT_STORY = {
  timeZone: "Asia/Hong_Kong",
  demoNow: "2026-11-04T08:40:00+08:00",
  /** Overnight window (UTC) shown in the Control Tower timeline. */
  windowStartUtc: "2026-11-03T20:00:00Z",
  windowEndUtc: "2026-11-03T23:00:00Z",
  windowLabels: ["04:00", "05:00", "06:00", "07:00"],
  closeLabel: "October",
  closeDayLabel: "Close day WD+3, 4 November 2026",
  closeDayBefore: 10, closeDayAfter: 6, closeDayTarget: 6,
  approver: "Ben Bulmer (CFO)",
  sourceIssue: "Indonesia ledger extract timed out → replica fallback",
  approvalsHint: "Period lock, forecast promotion, GL mappings",
  overnightNarrative: `By 07:00 Hong Kong time the bots had backfilled the Indonesia ledger from the replica, reconciled ${SNOWBOT_CCY} 1,180M of October insurance revenue across six markets, drafted the NBP and CSM variance commentary and rolled the October forecast. In September the same work took the team until WD+10.`,
  industryPackLabel: "LIFE & HEALTH PACK",
  builderPlaceholder: `e.g. Alert me when medical claims per 1,000 lives in Malaysia rise more than 5% month on month`,
  builderExamples: [
    "Alert me daily when CITIC-Prudential bancassurance APE falls below the forecast run-rate",
    "Reconcile Eastspring management fees to the life fund mandates after each close within 0.5%",
    "Write weekly commentary on Hong Kong new business margin vs budget, split domestic and Mainland China visitors",
    "Classify new medical claims cost codes into claims or attributable expenses with 92% confidence",
  ],
  /** Words the compiler recognises as a scope (dimension members, feeds). */
  scopeWords: ["hong kong", "singapore", "malaysia", "indonesia", "china", "citic", "vietnam", "agency", "bancassurance", "medical", "health", "savings", "eastspring", "csm", "claims", "ledger", "accounts"],
  roiNote: "hours per run are the manual effort each routine replaces across the six-market close and reporting calendar. Cost rates are indicative.",
  analystCostPerHour: 120,
  creditPrice: 3,
  /** Special seeded runs: [botId, startedAtUtc, kind, summary]. kind: retry | awaiting | retry-awaiting | ok */
  seededRuns: [
    ["close-sentinel", "2026-10-03T21:10:00Z", "retry", "September close · Vietnam ledger timeout · replica fallback · passed at WD+3 (manual close finished WD+10)"],
    ["close-sentinel", "2026-11-03T20:02:00Z", "retry-awaiting", "October close · Indonesia ledger extract timed out after 0.9M lines → replica backfill → TB diff USD 0.0M · lock awaiting approval"],
    ["variance-explainer", "2026-11-03T20:31:00Z", "ok", ""],
    ["rolling-forecast", "2026-11-03T20:44:00Z", "awaiting", "October forecast drafted · MAPE 3.4% · FY NBP USD 2,890M · promotion awaiting approval"],
    ["gl-mapper", "2026-11-03T20:20:00Z", "ok", "6 of 8 accounts mapped · 2 in Inbox"],
    ["driver-refresh", "2026-11-03T20:00:00Z", "ok", ""],
    ["claims-trend-sentry", "2026-11-03T19:30:00Z", "ok", ""],
  ] as [string, string, "retry" | "awaiting" | "retry-awaiting" | "ok", string][],
  /** Approvals open at demo start: [botId, raisedAtUtc]. */
  seededApprovals: [["close-sentinel", "2026-11-03T20:40:00Z"], ["rolling-forecast", "2026-11-03T21:02:00Z"], ["gl-mapper", "2026-11-03T20:27:00Z"]] as [string, string][],
};

export const SNOWBOTS: BotDef[] = [
  {
    id: "close-sentinel", name: "Close Sentinel", category: "Close", owner: "Group Finance",
    tagline: "Watches every market ledger feed, reconciles, and locks the period when it is clean.",
    trigger: "Stream on market GL + policy admin landing tables", schedule: "On data arrival (WD+1 → WD+6)",
    autonomy: 3, hoursPerRun: 18, runsPerMonth: 6, creditsPerRun: 0.42, next: ["variance-explainer", "rolling-forecast"],
    steps: [
      { id: "cs1", kind: "trigger", label: "Actuals landed: October GL + policy admin", durationMs: 500, sql: `SELECT SYSTEM$STREAM_HAS_DATA('${P}.STR_GL_JOURNAL') OR SYSTEM$STREAM_HAS_DATA('${P}.STR_POLICY_ADMIN');`, result: "14 feeds changed · 3.2M journal lines expected across 6 markets", reads: ["STR_GL_JOURNAL", "STR_POLICY_ADMIN"] },
      { id: "cs2", kind: "dmf", label: "Completeness DMFs per feed", durationMs: 1400, sql: `SELECT feed, SNOWFLAKE.CORE.ROW_COUNT(...) AS rows_loaded, expected_rows,\n       rows_loaded / expected_rows AS completeness\nFROM ${S}.V_FEED_EXPECTATIONS WHERE period = '2026-10';`, result: "Indonesia GL 64.3% — extract timed out after 0.9M of 1.4M lines", rows: 14, before: "Indonesia GL 0.9M lines", reads: ["V_FEED_EXPECTATIONS"] },
      { id: "cs3", kind: "procedure", label: "Fallback: paged extract from ledger replica", durationMs: 1800, sql: `CALL ${S}.SP_BACKFILL_FROM_REPLICA('ID_GL', '2026-10', page_size => 250000);`, result: "0.5M lines backfilled · reconciled to Indonesia trial balance, difference USD 0.0M", rows: 500000, before: "0.9M lines", after: "1.4M lines", writes: ["FACT_GL_ACTUAL"] },
      { id: "cs4", kind: "sql", label: "Reconcile: GL to policy admin + intercompany", durationMs: 1500, sql: `CALL ${S}.SP_RECONCILE(period => '2026-10', tolerance_pct => 0.5);`, result: "Auto-match 95.1% · unmatched USD 42.6M · IC mismatch USD 6.8M (Eastspring fees, 3 entities)", rows: 1180, reads: ["FACT_GL_ACTUAL", "FACT_POLICY_ADMIN"], writes: ["CLOSE_BREAKS"] },
      { id: "cs5", kind: "gate", label: "Guardrail: completeness ≥ 98% and TB difference = 0", durationMs: 600, sql: `SELECT MIN(completeness) >= 0.98 AND ABS(SUM(tb_diff)) = 0 FROM ${S}.V_CLOSE_STATUS WHERE period = '2026-10';`, result: "Passed · completeness 99.6% after backfill" },
      { id: "cs6", kind: "procedure", label: "Lock period 2026-10 (awaiting controller approval)", durationMs: 700, sql: `CALL ${P}.SP_LOCK_PERIOD('2026-10', approved_by => :approver);`, result: "Period lock raised to Inbox", writes: ["PERIOD_LOCK"] },
    ],
    guardrails: [
      { id: "g1", label: "Feed completeness", rule: "Every feed ≥ threshold before lock", threshold: "98%" },
      { id: "g2", label: "Trial balance tie-out", rule: "Backfill must reconcile to the market TB", threshold: "USD 0.0M" },
      { id: "g3", label: "Retry budget", rule: "Max automatic fallbacks per feed", threshold: "2" },
    ],
    approval: { title: "Lock period October 2026", detail: "All 14 feeds ≥ 98% complete after the replica backfill of the Indonesia ledger. TB difference USD 0.0M. Eastspring fee IC items (USD 6.8M, 3 entities) carried as open items with owners.", impact: "Close at WD+6 (September: WD+10)" },
  },
  {
    id: "variance-explainer", name: "Variance Explainer", category: "Analysis", owner: "Group FP&A",
    tagline: "Computes the APE / margin / mix bridge for new business profit and writes commentary grounded only in those numbers.",
    trigger: "Successor of Close Sentinel", schedule: "After each close + weekly flash",
    autonomy: 2, hoursPerRun: 12, runsPerMonth: 5, creditsPerRun: 0.31, next: ["board-pack"],
    steps: [
      { id: "ve1", kind: "trigger", label: "Close Sentinel succeeded", durationMs: 400, sql: `-- Task graph: AFTER ${S}.T_CLOSE_SENTINEL`, result: "Predecessor return value: period=2026-10" },
      { id: "ve2", kind: "sql", label: "NBP bridge: APE volume / margin / mix by market × channel", durationMs: 1600, sql: `SELECT market, channel,\n  (act_ape - bud_ape) * bud_margin          AS volume_eff,\n  (act_margin - bud_margin) * act_ape       AS margin_eff,\n  mix_eff, act_nbp - bud_nbp                AS nbp_var\nFROM ${S}.V_NBP_BRIDGE WHERE period = '2026-10';`, result: "October NBP USD 246M vs budget USD 262M · margin 42.6% · largest driver: CITIC-Prudential bancassurance volume", rows: 24, reads: ["FACT_GL_ACTUAL", "FACT_PLAN_ENTRY"], writes: ["NBP_BRIDGE_RESULT"] },
      { id: "ve3", kind: "sql", label: "Rank top 5 drivers (|effect| ≥ USD 2M)", durationMs: 700, sql: `SELECT * FROM ${S}.NBP_BRIDGE_RESULT WHERE ABS(effect) >= 2e6 QUALIFY ROW_NUMBER() OVER (ORDER BY ABS(effect) DESC) <= 5;`, result: "5 drivers selected — China bancassurance volume, HK margin, Malaysia H&P, Singapore ILP, Indonesia agency", rows: 5 },
      { id: "ve4", kind: "ai", label: "AI_COMPLETE commentary (grounded in step 3 only)", durationMs: 2200, sql: `SELECT AI_COMPLETE('claude-sonnet-4-5',\n  'Write CFO commentary using ONLY these figures: ' || OBJECT_CONSTRUCT(*)::STRING)\nFROM ${S}.NBP_BRIDGE_RESULT_TOP5;`, result: "Commentary drafted (192 words) · numeric check: 12/12 figures match bridge", writes: ["REPORT_NARRATIVE_LOG"] },
      { id: "ve5", kind: "gate", label: "Guardrail: every number in text exists in bridge", durationMs: 500, sql: `SELECT ${S}.FN_NUMBERS_GROUNDED(:commentary, 'NBP_BRIDGE_RESULT_TOP5');`, result: "Passed · 0 ungrounded figures" },
      { id: "ve6", kind: "publish", label: "Draft commentary to Close Control + dashboard", durationMs: 500, sql: `INSERT INTO ${P}.REPORT_NARRATIVE_LOG (page, text, source) VALUES ('close-control', :commentary, 'SNOWBOT:variance-explainer');`, result: "Draft published (badge: Written by Variance Explainer)" },
    ],
    guardrails: [
      { id: "g1", label: "Grounding", rule: "Every figure in the text must exist in the bridge result", threshold: "0 ungrounded" },
      { id: "g2", label: "Materiality", rule: "Only drivers above threshold are explained", threshold: "USD 2M" },
    ],
  },
  {
    id: "rolling-forecast", name: "Rolling Forecast", category: "Forecast", owner: "Group FP&A",
    tagline: "Retrains the APE and NBP forecast after close and rolls the forecast version if accuracy holds.",
    trigger: "Successor of Close Sentinel", schedule: "Monthly after close",
    autonomy: 3, hoursPerRun: 20, runsPerMonth: 1, creditsPerRun: 1.8,
    steps: [
      { id: "rf1", kind: "trigger", label: "Close Sentinel succeeded", durationMs: 400, sql: `-- Task graph: AFTER ${S}.T_CLOSE_SENTINEL`, result: "New actual month: 2026-10" },
      { id: "rf2", kind: "ml", label: "Retrain SNOWFLAKE.ML.FORECAST per market × channel", durationMs: 2600, sql: `CREATE OR REPLACE SNOWFLAKE.ML.FORECAST ${S}.M_APE_FC(\n  INPUT_DATA => TABLE(${S}.V_APE_HISTORY), SERIES_COLNAME => 'series',\n  TIMESTAMP_COLNAME => 'month', TARGET_COLNAME => 'ape');`, result: "24 series retrained · 46 months history", rows: 24 },
      { id: "rf3", kind: "gate", label: "Guardrail: backtest MAPE ≤ 5%", durationMs: 800, sql: `CALL ${S}.M_APE_FC!SHOW_EVALUATION_METRICS();`, result: "MAPE 3.4% (previous model 4.1%) · passed" },
      { id: "rf4", kind: "procedure", label: "Roll forecast: actuals Jan–Oct + ML Nov–Dec", durationMs: 1400, sql: `CALL ${P}.SP_ROLL_FORECAST(source_version => 'Q3F', new_version => 'OCTF', actual_through => '2026-10');`, result: "Draft version OCTF · FY NBP USD 2,920M → 2,890M", before: "Q3F FY NBP USD 2,920M", after: "OCTF FY NBP USD 2,890M", writes: ["FACT_PLAN_ENTRY"] },
      { id: "rf5", kind: "gate", label: "Promote October forecast to current (approval)", durationMs: 500, sql: `CALL ${P}.SP_PROMOTE_VERSION('OCTF', approved_by => :approver);`, result: "Promotion raised to Inbox" },
    ],
    guardrails: [
      { id: "g1", label: "Accuracy", rule: "Backtest MAPE must not exceed threshold", threshold: "5%" },
      { id: "g2", label: "Movement", rule: "FY change vs prior forecast above this needs approval", threshold: "±0.5%" },
    ],
    approval: { title: "Promote the October forecast as current", detail: "Actuals Jan–Oct + ML forecast Nov–Dec. Backtest MAPE 3.4%. FY NBP USD 2,890M vs Q3F 2,920M (−1.0%), driven by the slower CITIC-Prudential recovery; Hong Kong and ASEAN bancassurance on plan.", impact: "FY NBP −USD 30M vs Q3F" },
  },
  {
    id: "driver-refresh", name: "Driver Refresh", category: "Drivers", owner: "Group FP&A",
    tagline: "Pulls FX and interest-rate curves from Marketplace and recalculates the plan and CSM accretion impact.",
    trigger: "Marketplace listing refresh (FX + rates)", schedule: "Daily 06:00 HKT",
    autonomy: 4, hoursPerRun: 1.5, runsPerMonth: 22, creditsPerRun: 0.08,
    steps: [
      { id: "dr1", kind: "trigger", label: "Marketplace share refreshed", durationMs: 400, sql: `SELECT MAX(date) FROM FX_MARKETPLACE.PUBLIC.FX_RATES_DAILY;`, result: "USD/HKD, USD/SGD, USD/MYR, USD/IDR, USD/CNY and the UST curve for 2026-11-03" },
      { id: "dr2", kind: "sql", label: "Upsert FX and rate drivers", durationMs: 900, sql: `MERGE INTO ${P}.DIM_FX_RATE t USING (SELECT * FROM FX_MARKETPLACE.PUBLIC.FX_RATES_DAILY WHERE date = CURRENT_DATE) s ON t.pair = s.pair ...;`, result: "USD/IDR 16,420 (+0.9%) · UST 10Y 4.62% (+6bp)", rows: 6, before: "USD/IDR 16,275", after: "USD/IDR 16,420", writes: ["DIM_FX_RATE"] },
      { id: "dr3", kind: "gate", label: "Guardrail: daily move ≤ 3%", durationMs: 400, sql: `SELECT MAX(ABS(pct_change)) <= 0.03 FROM ${S}.V_FX_MOVES;`, result: "Passed · max move 0.9%" },
      { id: "dr4", kind: "procedure", label: "Recalculate Nov–Dec revenue in USD", durationMs: 1200, sql: `CALL ${P}.SP_RECALC(scope => 'REVENUE', from_period => '2026-11');`, result: "Translated revenue −USD 3.1M on Nov–Dec (IDR weaker)", writes: ["FACT_PLAN_ENTRY"] },
      { id: "dr5", kind: "ai", label: "One-line impact note", durationMs: 900, sql: `SELECT AI_COMPLETE('claude-sonnet-4-5', 'One sentence on: ' || :impact_json);`, result: "Note posted to Impact Analyser" },
    ],
    guardrails: [
      { id: "g1", label: "Rate sanity", rule: "Daily FX move above threshold pauses the bot", threshold: "3%" },
      { id: "g2", label: "Scope", rule: "Only forecast periods are recalculated, never actuals", threshold: "≥ current month" },
    ],
  },
  {
    id: "gl-mapper", name: "GL Mapper", category: "Data", owner: "Group Finance",
    tagline: "Classifies new and unmapped accounts with AI_CLASSIFY; applies only high-confidence mappings.",
    trigger: "New account in a market chart of accounts", schedule: "On data arrival",
    autonomy: 3, hoursPerRun: 3, runsPerMonth: 4, creditsPerRun: 0.12,
    steps: [
      { id: "gm1", kind: "trigger", label: "Unmapped accounts detected", durationMs: 400, sql: `SELECT COUNT(*) FROM ${P}.V_UNMAPPED_ACCOUNTS;`, result: "8 new accounts (BSI Syariah partner fees in Indonesia + Malaysia medical TPA codes)", rows: 8 },
      { id: "gm2", kind: "ai", label: "AI_CLASSIFY against group COA", durationMs: 1800, sql: `SELECT account_code, AI_CLASSIFY(account_name || ' ' || sample_postings,\n  (SELECT ARRAY_AGG(label) FROM ${P}.DIM_ACCOUNT WHERE is_leaf)) AS mapping\nFROM ${P}.V_UNMAPPED_ACCOUNTS;`, result: "8 proposals · 6 ≥ 0.92 confidence", rows: 8 },
      { id: "gm3", kind: "gate", label: "Guardrail: confidence ≥ 0.92 auto-apply, rest to Inbox", durationMs: 500, sql: `SELECT * FROM ${S}.GL_MAP_PROPOSALS WHERE confidence < 0.92;`, result: "6 auto-applied · 2 sent for review (BSI partner fees → acquisition cash flows or distribution OpEx?)" },
      { id: "gm4", kind: "sql", label: "Apply mappings + DMF on unmapped balance", durationMs: 700, sql: `INSERT INTO ${P}.MAP_ACCOUNT SELECT ... FROM ${S}.GL_MAP_PROPOSALS WHERE confidence >= 0.92;`, result: "Unmapped balance USD 4.8M → USD 0.9M", before: "USD 4.8M unmapped", after: "USD 0.9M unmapped", writes: ["MAP_ACCOUNT"] },
    ],
    guardrails: [
      { id: "g1", label: "Confidence", rule: "Auto-apply only above threshold", threshold: "0.92" },
      { id: "g2", label: "Materiality", rule: "Any account with balance above this goes to review", threshold: "USD 5M" },
    ],
    approval: { title: "Map 2 BSI Syariah partner-fee accounts", detail: "AI_CLASSIFY proposes Amortisation of Insurance Acquisition Cash Flows (confidence 0.83): the fees are directly attributable to new policies. Consistent with the Standard Chartered fee treatment.", impact: "USD 0.9M reclassified into insurance service expenses" },
  },
  {
    id: "board-pack", name: "Board Pack", category: "Reporting", owner: "CFO Office",
    tagline: "Assembles the monthly CFO pack and publishes it to CoWork once commentary is approved.",
    trigger: "Successor of Variance Explainer", schedule: "WD+6",
    autonomy: 2, hoursPerRun: 14, runsPerMonth: 1, creditsPerRun: 0.25,
    steps: [
      { id: "bp1", kind: "trigger", label: "Variance Explainer succeeded", durationMs: 400, sql: `-- Task graph: AFTER ${S}.T_VARIANCE_EXPLAINER`, result: "Commentary draft available" },
      { id: "bp2", kind: "sql", label: "Assemble 8 report frames (NBP, CSM, AOP, markets, capital)", durationMs: 1500, sql: `CALL ${S}.SP_BUILD_PACK(period => '2026-10', template => 'CFO_MONTHLY');`, result: "8 frames built from SV_PRUDENTIAL_FINANCE", rows: 8, reads: ["SV_PRUDENTIAL_FINANCE"] },
      { id: "bp3", kind: "ai", label: "Executive summary (grounded)", durationMs: 1600, sql: `SELECT AI_COMPLETE('claude-sonnet-4-5', 'Summarise for the CFO using only: ' || :frames_json);`, result: "Executive summary drafted · 7/7 figures grounded" },
      { id: "bp4", kind: "publish", label: "Publish draft to CoWork + email the CFO", durationMs: 700, sql: `CALL SYSTEM$SEND_EMAIL('PRU_EMAIL', 'cfo-office@example.com', 'October pack (draft)', :link);`, result: "Draft pack published for review" },
    ],
    guardrails: [{ id: "g1", label: "Commentary state", rule: "Pack only uses approved or draft-flagged commentary", threshold: "draft badge" }],
  },
  {
    id: "spend-guardian", name: "Spend Guardian", category: "Spend", owner: "Procurement",
    tagline: "Flags vendor renewals in the next 90 days that price above benchmark.",
    trigger: "Contract register", schedule: "Weekly Monday 07:00 HKT",
    autonomy: 1, hoursPerRun: 4, runsPerMonth: 4, creditsPerRun: 0.06,
    steps: [
      { id: "sg1", kind: "sql", label: "Renewals due ≤ 90 days", durationMs: 800, sql: `SELECT * FROM ${P}.DIM_CONTRACT WHERE renewal_date <= DATEADD(day, 90, CURRENT_DATE);`, result: "14 renewals · USD 46.2M annual value", rows: 14 },
      { id: "sg2", kind: "sql", label: "Compare unit price vs benchmark", durationMs: 900, sql: `SELECT c.vendor, c.unit_price / b.p50 - 1 AS premium FROM ... JOIN ${S}.V_VENDOR_BENCHMARK b ...;`, result: "3 above benchmark: claims TPA, call-centre outsourcing, market data licences (+8% to +15%)", rows: 3 },
      { id: "sg3", kind: "publish", label: "Recommendations to Procurement", durationMs: 500, sql: `INSERT INTO ${P}.NOTIFICATIONS ...;`, result: "Potential saving USD 3.4M/yr raised" },
    ],
    guardrails: [{ id: "g1", label: "Benchmark premium", rule: "Flag when unit price exceeds p50 by", threshold: "5%" }],
  },
  {
    id: "hc-reconciler", name: "HC Reconciler", category: "Workforce", owner: "HR Finance",
    tagline: "Reconciles payroll to the headcount plan and ages to-be-hired roles.",
    trigger: "Payroll file load", schedule: "Monthly payroll + WD+2",
    autonomy: 2, hoursPerRun: 6, runsPerMonth: 1, creditsPerRun: 0.07,
    steps: [
      { id: "hc1", kind: "sql", label: "Payroll vs plan by market and function", durationMs: 1000, sql: `SELECT market, function, payroll_fte, plan_fte FROM ${S}.V_HC_RECON WHERE period = '2026-10';`, result: "Actual 14,820 FTE vs plan 15,000 · 180 open roles", rows: 42 },
      { id: "hc2", kind: "sql", label: "Age TBH roles > 60 days", durationMs: 600, sql: `SELECT * FROM ${P}.FACT_TBH WHERE DATEDIFF(day, opened, CURRENT_DATE) > 60;`, result: "26 roles aged > 60 days (11 actuarial and data science)", rows: 26 },
      { id: "hc3", kind: "procedure", label: "Draft vacancy-savings adjustment", durationMs: 800, sql: `CALL ${P}.SP_DRAFT_ADJUSTMENT('HC_VACANCY', '2026-11');`, result: "Draft: vacancy savings USD 2.6M Nov–Dec" },
    ],
    guardrails: [{ id: "g1", label: "Critical roles", rule: "Actuarial sign-off roles are never auto-released", threshold: "always review" }],
  },
  {
    id: "claims-trend-sentry", name: "Claims Trend Sentry", category: "Industry", owner: "Health Actuarial", industryVariant: true,
    tagline: "Daily medical claims trend check by market; quantifies loss-component risk before repricing lands.",
    trigger: "Stream on medical claims landing table", schedule: "Daily 05:30 HKT",
    autonomy: 2, hoursPerRun: 2.5, runsPerMonth: 30, creditsPerRun: 0.05,
    steps: [
      { id: "ct1", kind: "sql", label: "Claims per 1,000 lives and severity by market", durationMs: 900, sql: `SELECT market, product, claims_per_1000, avg_severity, trend_12m FROM ${S}.V_MEDICAL_TREND WHERE product = 'Medical & Health';`, result: "Malaysia medical trend 12.1% (priced 8.0%) · Indonesia 11.4% (priced 9.0%)", rows: 66 },
      { id: "ct2", kind: "sql", label: "Loss-component risk before repricing", durationMs: 700, sql: `SELECT SUM(loss_component_risk) FROM ${S}.V_ONEROUS_RISK WHERE repricing_date > CURRENT_DATE;`, result: "USD 22M loss-component risk · 4 portfolio groups near the onerous trigger" },
      { id: "ct3", kind: "publish", label: "Draft repricing and provider-action proposal", durationMs: 600, sql: `CALL ${S}.SP_DRAFT_REPRICING(market => 'MY', product => 'Medical & Health');`, result: "Draft: bring forward the Q1 FY27 repricing tranche + co-payment rider" },
    ],
    guardrails: [{ id: "g1", label: "Trend threshold", rule: "Alert when 12-month medical trend exceeds pricing by", threshold: "2pts" }],
  },
  {
    id: "persistency-guardian", name: "Persistency Guardian", category: "Industry", owner: "Hong Kong Finance", industryVariant: true,
    tagline: "Tracks lapse experience against assumption at each policy anniversary and protects the CSM.",
    trigger: "Policy anniversary file", schedule: "Daily",
    autonomy: 1, hoursPerRun: 3, runsPerMonth: 8, creditsPerRun: 0.05,
    steps: [
      { id: "pg1", kind: "sql", label: "Lapse vs assumption by cohort", durationMs: 1000, sql: `SELECT cohort, product, actual_lapse, assumed_lapse, csm_at_risk FROM ${S}.V_LAPSE_EXPERIENCE WHERE anniversary_date = CURRENT_DATE - 1;`, result: "YTD experience variance −USD 140M · Mainland China visitor multi-currency cohorts 9% vs 6% assumed", rows: 6 },
      { id: "pg2", kind: "publish", label: "Flag cohorts for retention campaigns", durationMs: 500, sql: `INSERT INTO ${P}.NOTIFICATIONS ...;`, result: "2 cohorts flagged for the month-22 persistency campaign (USD 45M CSM protected)" },
    ],
    guardrails: [{ id: "g1", label: "Lapse tolerance", rule: "Flag cohorts lapsing above assumption by", threshold: "1.5pts" }],
  },
];

export const BOT_BY_ID: Record<string, BotDef> = Object.fromEntries(SNOWBOTS.map(b => [b.id, b]));

/** The October close chain played by the "Drop October actuals" demo. */
export const CLOSE_CHAIN = ["close-sentinel", "variance-explainer", "rolling-forecast", "board-pack"];

export function deployableDdl(bot: BotDef): string {
  const task = `${S}.T_${bot.id.toUpperCase().replace(/-/g, "_")}`;
  const after = SNOWBOTS.filter(b => b.next?.includes(bot.id)).map(b => `${S}.T_${b.id.toUpperCase().replace(/-/g, "_")}`);
  const when = bot.trigger.toLowerCase().startsWith("stream") ? `\n  WHEN SYSTEM$STREAM_HAS_DATA('${P}.STR_GL_JOURNAL')` : "";
  return [
    `-- Deployable spec (not executed in demo mode)`,
    `CREATE OR REPLACE TASK ${task}`,
    `  WAREHOUSE = SDP_BOT_WH`,
    after.length ? `  AFTER ${after.join(", ")}` : `  SCHEDULE = 'USING CRON 0 6 * * * ${SNOWBOT_STORY.timeZone}'`,
    `  CONFIG = '{"autonomy": ${bot.autonomy}}'${when}`,
    `AS`,
    `  CALL ${S}.SP_RUN_BOT('${bot.id}');`,
    ``,
    ...bot.steps.map((s, i) => `-- step ${i + 1} · ${s.label}\n${s.sql}`),
  ].join("\n");
}
