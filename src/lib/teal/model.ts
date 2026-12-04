// Every figure on every Teal screen comes from these functions, so numbers tie by construction.
// With Snowflake loaded (live.ts) they return SDP_TEAL.DATA.SCENARIO_SUMMARY: cohorts and next best
// action levels from rules on the data, cost of doing nothing from the ML forecast (haze) or the
// storm-history rate model (flood). The config values are the fallback.
import type { Level, Recipient, Rung, Scenario, Setting } from "./types";
import { factKey, live, storyTime } from "./live";

export interface LadderRow extends Rung { n: number; cost: number }

export interface Plan {
  setting: Setting;
  cohort: number;
  excluded: number;
  eligible: number;
  ladder: LadderRow[];      // L3 first (highest risk)
  campaignCost: number;
  atRisk: number;           // cost of doing nothing, central
  atRiskLow: number;
  atRiskHigh: number;
  recovered: number;        // S$ avoided or captured
  eventsRecovered: number;
  after: number;            // cost after the campaign: atRisk − recovered + campaignCost
  net: number;              // recovered × valueFactor − campaignCost
  rangePct: number;         // half-width of the forecast range, % of central
}

const ORDER: Level[] = ["L3", "L2", "L1"];

export function settingOf(s: Scenario, value: number): Setting {
  return s.settings.find((x) => x.value === value) ?? s.settings[0];
}

/** The rung text and unit cost, from NBA_RULE when loaded. */
function rung(s: Scenario, level: Level): Rung {
  const base = s.ladder.find((r) => r.level === level)!;
  const r = s.biz ? live()?.rules[`${s.biz}|${s.id}|${level}`] : undefined;
  return r ? { ...base, rule: r.rule, action: r.action, unitCost: r.unitCost } : base;
}

export function plan(s: Scenario, value: number): Plan {
  const setting = settingOf(s, value);
  const f = s.biz ? live()?.facts[factKey(s.biz, s.id, setting.value)] : undefined;
  if (f) {
    const n: Record<Level, number> = { L3: f.l3, L2: f.l2, L1: f.l1 };
    const cost: Record<Level, number> = { L3: f.l3Cost, L2: f.l2Cost, L1: f.l1Cost };
    return {
      setting: { ...setting, cohort: f.cohort, events: f.events, atRisk: f.atRisk },
      cohort: f.cohort, excluded: f.excluded, eligible: f.eligible,
      ladder: ORDER.map((level) => ({ ...rung(s, level), n: n[level], cost: cost[level] })),
      campaignCost: f.campaignCost, atRisk: f.atRisk, atRiskLow: f.atRiskLow, atRiskHigh: f.atRiskHigh,
      recovered: f.recovered, eventsRecovered: f.eventsRecovered, after: f.after, net: f.net, rangePct: f.rangePct,
    };
  }
  const cohort = setting.cohort;
  const excluded = Math.round(cohort * s.excluded.share);
  const eligible = cohort - excluded;
  // L3 and L2 by share, L1 takes the remainder so the ladder sums to the eligible cohort.
  const byLevel: Record<Level, number> = { L3: 0, L2: 0, L1: 0 };
  for (const r of s.ladder) if (r.level !== "L1") byLevel[r.level] = Math.round(eligible * r.share);
  byLevel.L1 = eligible - byLevel.L3 - byLevel.L2;
  const ladder = ORDER
    .map((level) => s.ladder.find((r) => r.level === level)!)
    .map((r) => ({ ...r, n: byLevel[r.level], cost: byLevel[r.level] * r.unitCost }));
  const campaignCost = ladder.reduce((sum, r) => sum + r.cost, 0);
  const atRisk = setting.atRisk;
  const recovered = atRisk * s.effectiveness;
  return {
    setting, cohort, excluded, eligible, ladder, campaignCost,
    atRisk, atRiskLow: atRisk * s.range.low, atRiskHigh: atRisk * s.range.high,
    recovered, eventsRecovered: Math.round(setting.events * s.effectiveness),
    after: atRisk - recovered + campaignCost,
    net: recovered * s.valueFactor - campaignCost,
    rangePct: Math.round(((s.range.high - s.range.low) / 2) * 100),
  };
}

/** The agent's plan for Scenario 2: the setting its run chose (it plans for the high case). */
export function agentPlan(s: Scenario): Plan {
  const chosen = s.biz ? live()?.campaigns[s.biz]?.floodSetting : undefined;
  return plan(s, chosen ?? s.agent?.setting ?? s.settings[s.settings.length - 1].value);
}

/** The latest real agent run for this scenario's business, if Snowflake is loaded. */
export function agentRun(s: Scenario) {
  return s.biz ? live()?.runs[s.biz] ?? null : null;
}

/** When the agent finished each of its 4 stages, on the story clock. */
export function agentTimes(s: Scenario): string[] {
  const run = agentRun(s);
  if (run && run.steps.length >= 4) {
    return [1, 2, 3, 4].map((stage) => {
      const st = run.steps.find((x) => x.stage === stage);
      return st ? storyTime(Number(st.at)) : "";
    });
  }
  return s.agent?.ranAt ?? ["", "", "", ""];
}

/** Example recipients for the message preview, from EXAMPLE_RECIPIENT when loaded. */
export function recipientsOf(s: Scenario): Recipient[] {
  const r = s.biz ? live()?.recipients[`${s.biz}|${s.id}`] : undefined;
  return r && r.length ? r : s.recipients;
}

export const unitLabel = (s: Scenario, n: number) => `${n} ${s.unit}${n === 1 ? "" : "s"}`;

/** Rule line shown on the brief and the hub: why this went to Investigate or Approve. */
export function ruleLine(s: Scenario, p: Plan, fmt: (n: number) => string): string {
  if (s.playbook) {
    return `Matches ${s.playbook.name} · ${fmt(p.campaignCost)}, under the ${fmt(s.playbook.costLimit)} limit · forecast range ±${p.rangePct}%`;
  }
  // The real uncertainty is how long the haze lasts: show the cost across all three choices.
  const all = s.settings.map((x) => plan(s, x.value));
  const low = Math.min(...all.map((x) => x.atRiskLow));
  const high = Math.max(...all.map((x) => x.atRiskHigh));
  return `New risk · no haze playbook · cost of doing nothing ${fmt(low)}–${fmt(high)} depending on how long it lasts`;
}
