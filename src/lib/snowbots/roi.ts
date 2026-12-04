import type { BotRun } from "./types";
import { SNOWBOTS, SNOWBOT_STORY } from "./catalog";

export interface RoiSummary {
  hoursPerMonth: number;
  fteFreed: number;
  creditsPerMonth: number;
  runsPerMonth: number;
  closeDayBefore: number;
  closeDayAfter: number;
  byBot: { id: string; name: string; hours: number; runs: number; credits: number }[];
  weekly: { week: string; hours: number; runs: number }[];
}

const FTE_HOURS_PER_MONTH = 140;

export function computeRoi(runs: BotRun[]): RoiSummary {
  const byBot = SNOWBOTS.map(b => ({ id: b.id, name: b.name, hours: +(b.hoursPerRun * b.runsPerMonth).toFixed(1), runs: b.runsPerMonth, credits: +(b.creditsPerRun * b.runsPerMonth).toFixed(2) }))
    .sort((a, b) => b.hours - a.hours);
  const hoursPerMonth = byBot.reduce((s, b) => s + b.hours, 0);
  const weeks = new Map<string, { hours: number; runs: number }>();
  for (const r of runs) {
    const d = new Date(r.startedAt); const monday = new Date(d); monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const k = monday.toISOString().slice(0, 10);
    const w = weeks.get(k) ?? { hours: 0, runs: 0 }; w.hours += r.hoursSaved; w.runs += 1; weeks.set(k, w);
  }
  return {
    hoursPerMonth: Math.round(hoursPerMonth),
    fteFreed: +(hoursPerMonth / FTE_HOURS_PER_MONTH).toFixed(1),
    creditsPerMonth: +byBot.reduce((s, b) => s + b.credits, 0).toFixed(1),
    runsPerMonth: byBot.reduce((s, b) => s + b.runs, 0),
    closeDayBefore: SNOWBOT_STORY.closeDayBefore, closeDayAfter: SNOWBOT_STORY.closeDayAfter,
    byBot,
    weekly: [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([week, v]) => ({ week, hours: Math.round(v.hours), runs: v.runs })),
  };
}
