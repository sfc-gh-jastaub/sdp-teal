// Snowbot Factory — deterministic planning agents that live in the data foundation.
// Every bot is a chain of deterministic steps (SQL / procedure / ML / DMF); LLM use is
// confined to "edge" steps (narrative, classification) and is always grounded in step output.

export type AutonomyLevel = 0 | 1 | 2 | 3 | 4;

export const AUTONOMY_LABELS: Record<AutonomyLevel, { short: string; label: string; desc: string }> = {
  0: { short: "L0", label: "Observe", desc: "Runs checks and logs findings. Changes nothing." },
  1: { short: "L1", label: "Suggest", desc: "Raises findings and recommendations to an owner." },
  2: { short: "L2", label: "Draft", desc: "Prepares the output (commentary, pack, journal) as a draft." },
  3: { short: "L3", label: "Act with approval", desc: "Executes after a human approves in the Inbox." },
  4: { short: "L4", label: "Act", desc: "Executes inside guardrails; humans review the ledger." },
};

export type StepKind = "trigger" | "sql" | "procedure" | "dmf" | "ml" | "ai" | "gate" | "publish";

export const STEP_KIND_LABELS: Record<StepKind, string> = {
  trigger: "Trigger", sql: "SQL", procedure: "Stored procedure", dmf: "Data metric function",
  ml: "Snowflake ML", ai: "Cortex AI (edge)", gate: "Guardrail gate", publish: "Publish",
};

export interface BotStep {
  id: string;
  kind: StepKind;
  label: string;
  /** Deterministic statement that this step would execute (deployable spec). */
  sql: string;
  /** Simulated duration in ms for the replay. */
  durationMs: number;
  /** Result line written to the ledger when the step completes. */
  result: string;
  rows?: number;
  /** Optional before/after values captured for the ledger. */
  before?: string;
  after?: string;
  /** Objects read/written — used for the lineage link. */
  reads?: string[];
  writes?: string[];
}

export interface Guardrail {
  id: string;
  label: string;
  rule: string;
  threshold: string;
}

export interface BotDef {
  id: string;
  name: string;
  tagline: string;
  category: "Close" | "Analysis" | "Forecast" | "Drivers" | "Data" | "Reporting" | "Spend" | "Workforce" | "Industry";
  owner: string;
  trigger: string;
  schedule: string;
  autonomy: AutonomyLevel;
  /** Manual analyst effort replaced per run, in hours. */
  hoursPerRun: number;
  runsPerMonth: number;
  creditsPerRun: number;
  steps: BotStep[];
  guardrails: Guardrail[];
  /** Approval item raised when autonomy is L3 and the run reaches its gate. */
  approval?: { title: string; detail: string; impact: string };
  /** Bots triggered when this one succeeds (Task Graph successors). */
  next?: string[];
  industryVariant?: boolean;
}

export type RunStatus = "succeeded" | "succeeded_with_retry" | "awaiting_approval" | "failed" | "running" | "queued";

export interface StepRun {
  stepId: string;
  label: string;
  kind: StepKind;
  status: "ok" | "retried" | "failed" | "waiting" | "running" | "pending";
  startedAt: string;
  durationMs: number;
  result: string;
  rows?: number;
  before?: string;
  after?: string;
  sql: string;
  reads?: string[];
  writes?: string[];
}

export interface BotRun {
  runId: string;
  botId: string;
  botName: string;
  startedAt: string;
  finishedAt: string;
  status: RunStatus;
  trigger: string;
  credits: number;
  hoursSaved: number;
  summary: string;
  steps: StepRun[];
}

export interface Approval {
  id: string;
  botId: string;
  botName: string;
  runId: string;
  raisedAt: string;
  title: string;
  detail: string;
  impact: string;
  status: "pending" | "approved" | "rejected";
  decidedBy?: string;
  decidedAt?: string;
  note?: string;
}

export interface CompiledSpec {
  name: string;
  matchedPattern: string;
  trigger: string;
  steps: { kind: StepKind; label: string; sql: string }[];
  guardrails: Guardrail[];
  autonomy: AutonomyLevel;
  ddl: string;
}
