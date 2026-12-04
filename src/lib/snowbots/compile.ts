import type { AutonomyLevel, CompiledSpec, StepKind } from "./types";
import { SNOWBOT_DB, SNOWBOT_STORY } from "./catalog";

// Deterministic natural-language → bot spec compiler. Pattern library, no live LLM:
// the description selects a pattern; parameters (threshold, schedule, scope) are
// extracted with regexes. The output is reviewable SQL, never a prompt.
const S = `${SNOWBOT_DB}.SNOWBOTS`;
const P = `${SNOWBOT_DB}.PUBLIC`;

interface Pattern {
  id: string; label: string; keywords: RegExp; trigger: string;
  steps: (p: Params) => { kind: StepKind; label: string; sql: string }[];
  autonomy: AutonomyLevel;
}
interface Params { threshold: number | null; schedule: string; scope: string }

const PATTERNS: Pattern[] = [
  {
    id: "threshold-alert", label: "Threshold monitor", keywords: /(alert|flag|warn|notify|below|above|exceed|drops?)/i, trigger: "Daily schedule", autonomy: 1,
    steps: p => [
      { kind: "sql", label: `Compute metric for ${p.scope}`, sql: `SELECT dim, metric FROM ${S}.V_METRIC WHERE scope = '${p.scope}';` },
      { kind: "gate", label: `Guardrail: metric vs ${p.threshold ?? 5}%`, sql: `SELECT * FROM ${S}.V_METRIC WHERE ABS(metric_pct) > ${(p.threshold ?? 5) / 100};` },
      { kind: "publish", label: "Notify owner", sql: `INSERT INTO ${P}.NOTIFICATIONS (bot, payload) SELECT 'custom', OBJECT_CONSTRUCT(*) FROM ...;` },
    ],
  },
  {
    id: "reconcile", label: "Reconciliation", keywords: /(reconcil|match|tie.?out|compare .* to)/i, trigger: "Stream on source table", autonomy: 3,
    steps: p => [
      { kind: "trigger", label: "Source data landed", sql: `SELECT SYSTEM$STREAM_HAS_DATA('${P}.STR_SOURCE');` },
      { kind: "sql", label: `Match ${p.scope} to ledger`, sql: `CALL ${S}.SP_RECONCILE(scope => '${p.scope}', tolerance_pct => ${p.threshold ?? 0.5});` },
      { kind: "gate", label: "Guardrail: unmatched within tolerance", sql: `SELECT SUM(ABS(diff)) FROM ${S}.CLOSE_BREAKS WHERE scope = '${p.scope}';` },
      { kind: "procedure", label: "Post or raise to Inbox", sql: `CALL ${S}.SP_RAISE_APPROVAL('custom', :breaks);` },
    ],
  },
  {
    id: "forecast", label: "Forecast refresh", keywords: /(forecast|predict|project|reforecast)/i, trigger: "Monthly after close", autonomy: 3,
    steps: p => [
      { kind: "ml", label: `Retrain ML forecast for ${p.scope}`, sql: `CREATE OR REPLACE SNOWFLAKE.ML.FORECAST ${S}.M_CUSTOM(INPUT_DATA => TABLE(${S}.V_HISTORY), TIMESTAMP_COLNAME => 'month', TARGET_COLNAME => 'value');` },
      { kind: "gate", label: `Guardrail: MAPE ≤ ${p.threshold ?? 4}%`, sql: `CALL ${S}.M_CUSTOM!SHOW_EVALUATION_METRICS();` },
      { kind: "procedure", label: "Write draft forecast version", sql: `CALL ${P}.SP_ROLL_FORECAST(new_version => 'RF_CUSTOM');` },
    ],
  },
  {
    id: "commentary", label: "Commentary writer", keywords: /(comment|explain|narrative|summar|write)/i, trigger: "After close", autonomy: 2,
    steps: p => [
      { kind: "sql", label: `Variance bridge for ${p.scope}`, sql: `SELECT * FROM ${S}.V_PVM_BRIDGE WHERE scope = '${p.scope}';` },
      { kind: "ai", label: "AI_COMPLETE commentary grounded in bridge", sql: `SELECT AI_COMPLETE('claude-sonnet-4-5', 'Use ONLY: ' || OBJECT_CONSTRUCT(*)::STRING) FROM ...;` },
      { kind: "gate", label: "Guardrail: every number grounded", sql: `SELECT ${S}.FN_NUMBERS_GROUNDED(:text, 'V_PVM_BRIDGE');` },
    ],
  },
  {
    id: "classify", label: "Classifier", keywords: /(classif|map|categor|tag)/i, trigger: "On new records", autonomy: 3,
    steps: p => [
      { kind: "ai", label: `AI_CLASSIFY ${p.scope}`, sql: `SELECT id, AI_CLASSIFY(text, :labels) FROM ${S}.V_UNCLASSIFIED;` },
      { kind: "gate", label: `Guardrail: confidence ≥ ${p.threshold ? p.threshold / 100 : 0.92}`, sql: `SELECT * FROM ${S}.PROPOSALS WHERE confidence < ${p.threshold ? p.threshold / 100 : 0.92};` },
      { kind: "sql", label: "Apply high-confidence results", sql: `INSERT INTO ${P}.MAP_TABLE SELECT ... WHERE confidence >= ...;` },
    ],
  },
];

function extract(text: string): Params {
  const th = text.match(/(\d+(?:\.\d+)?)\s*(%|pct|percent)/i);
  const sched = /daily|every day/i.test(text) ? "Daily 06:00" : /weekly|every (monday|week)/i.test(text) ? "Weekly Monday 07:00" : /month|close/i.test(text) ? "Monthly after close" : "On data arrival";
  const lower = text.toLowerCase();
  const scope = [...SNOWBOT_STORY.scopeWords].sort((a, b) => b.length - a.length).find(w => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(lower)) ?? "all";
  return { threshold: th ? parseFloat(th[1]) : null, schedule: sched, scope: scope.toLowerCase() };
}

export function compileBot(description: string): CompiledSpec {
  const text = description.trim();
  const p = extract(text);
  const pattern = PATTERNS.find(x => x.keywords.test(text)) ?? PATTERNS[0];
  const steps = pattern.steps(p);
  const name = text.split(/\s+/).slice(0, 4).join(" ").replace(/[^\w\s&-]/g, "") || "Custom bot";
  const taskName = `${S}.T_CUSTOM_${name.toUpperCase().replace(/\W+/g, "_").slice(0, 24)}`;
  const ddl = [
    `-- Compiled from: "${text.replace(/"/g, "'")}"`,
    `-- Pattern: ${pattern.label} · review before enabling`,
    `CREATE OR REPLACE TASK ${taskName}`,
    `  WAREHOUSE = SDP_BOT_WH`,
    p.schedule.startsWith("Daily") ? `  SCHEDULE = 'USING CRON 0 6 * * * ${SNOWBOT_STORY.timeZone}'` : p.schedule.startsWith("Weekly") ? `  SCHEDULE = 'USING CRON 0 7 * * 1 ${SNOWBOT_STORY.timeZone}'` : `  -- triggered: ${p.schedule}`,
    `  CONFIG = '{"autonomy": ${pattern.autonomy}}'`,
    `AS`,
    `BEGIN`,
    ...steps.map((s, i) => `  -- ${i + 1}. ${s.label}\n  ${s.sql}`),
    `END;`,
  ].join("\n");
  return {
    name, matchedPattern: pattern.label, trigger: p.schedule, steps, autonomy: pattern.autonomy, ddl,
    guardrails: [{ id: "c1", label: "Threshold", rule: "Extracted from description", threshold: p.threshold != null ? `${p.threshold}%` : "default" }],
  };
}

export const COMPILE_EXAMPLES = SNOWBOT_STORY.builderExamples;
