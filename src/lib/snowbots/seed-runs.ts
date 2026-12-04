import type { Approval, BotDef, BotRun, StepRun } from "./types";
import { SNOWBOTS, BOT_BY_ID, SNOWBOT_STORY } from "./catalog";

// Deterministic six-week run history ending on the demo date. No randomness:
// the same history renders on every load, on App Runtime and on the static build.
export const DEMO_NOW = new Date(SNOWBOT_STORY.demoNow);
const DAY = 86_400_000;

function iso(d: Date) { return d.toISOString(); }

function hash(s: string) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }

export function buildStepRuns(bot: BotDef, start: Date, opts: { retry?: boolean; stopAtGate?: boolean } = {}): StepRun[] {
  let t = start.getTime();
  const out: StepRun[] = [];
  for (const s of bot.steps) {
    const retried = opts.retry && s.kind === "procedure" && out.every(o => o.status !== "retried");
    const isFinalGate = opts.stopAtGate && s === bot.steps[bot.steps.length - 1];
    const dur = s.durationMs * 40 * (retried ? 2 : 1); // ledger shows realistic wall-clock (simulation ×40)
    out.push({
      stepId: s.id, label: s.label, kind: s.kind,
      status: isFinalGate ? "waiting" : retried ? "retried" : "ok",
      startedAt: iso(new Date(t)), durationMs: dur,
      result: retried ? `Retry 1/2 after source timeout → ${s.result}` : s.result,
      rows: s.rows, before: s.before, after: s.after, sql: s.sql, reads: s.reads, writes: s.writes,
    });
    t += dur;
  }
  return out;
}

function mkRun(bot: BotDef, start: Date, idx: number, variant: { retry?: boolean; awaiting?: boolean; summary?: string } = {}): BotRun {
  const steps = buildStepRuns(bot, start, { retry: variant.retry, stopAtGate: variant.awaiting });
  const end = new Date(new Date(steps[steps.length - 1].startedAt).getTime() + steps[steps.length - 1].durationMs);
  return {
    runId: `${bot.id}-${start.toISOString().slice(0, 10).replace(/-/g, "")}-${idx}`,
    botId: bot.id, botName: bot.name, startedAt: iso(start), finishedAt: iso(end),
    status: variant.awaiting ? "awaiting_approval" : variant.retry ? "succeeded_with_retry" : "succeeded",
    trigger: bot.trigger, credits: +(bot.creditsPerRun * (variant.retry ? 1.3 : 1)).toFixed(2),
    hoursSaved: bot.hoursPerRun,
    summary: variant.summary || steps[steps.length - 1].result,
    steps,
  };
}

let cached: BotRun[] | null = null;

export function seedRuns(): BotRun[] {
  if (cached) return cached;
  const runs: BotRun[] = [];
  const start = DEMO_NOW.getTime() - 42 * DAY;
  for (const bot of SNOWBOTS) {
    const every = Math.max(1, Math.round(30 / bot.runsPerMonth));
    let i = 0;
    for (let t = start + (hash(bot.id) % every) * DAY; t < DEMO_NOW.getTime() - DAY; t += every * DAY) {
      const d = new Date(t); d.setUTCHours(5 + (hash(bot.id + i) % 3), (hash(bot.id) % 6) * 10, 0, 0);
      runs.push(mkRun(bot, d, i++));
    }
  }
  // Storyline runs (current close chain, notable past incidents).
  SNOWBOT_STORY.seededRuns.forEach(([botId, at, kind, summary], k) => {
    const bot = BOT_BY_ID[botId];
    if (!bot) return;
    runs.push(mkRun(bot, new Date(at), 90 + k, { retry: kind.startsWith("retry"), awaiting: kind.endsWith("awaiting"), summary }));
  });
  cached = runs.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return cached;
}

export function seedApprovals(): Approval[] {
  const runs = seedRuns();
  return SNOWBOT_STORY.seededApprovals.flatMap(([botId, raisedAt]) => {
    const b = BOT_BY_ID[botId];
    if (!b?.approval) return [];
    const run = runs.find(r => r.botId === botId && Math.abs(Date.parse(r.startedAt) - Date.parse(raisedAt)) < 3 * 3_600_000);
    return [{ id: `apr-${botId}`, botId, botName: b.name, runId: run?.runId ?? "", raisedAt, status: "pending" as const, ...b.approval }];
  });
}
