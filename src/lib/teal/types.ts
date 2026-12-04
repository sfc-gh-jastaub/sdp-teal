// Teal Enterprises demo: one app, three businesses, the same two-path story.
// Every business is one config object of this shape; src/lib/teal/model.ts computes every
// figure from it, so the brief, Scenario pages, Agent Review and hub always agree.

export type BizId = "insurance" | "automotive" | "energy";
export type ScenarioId = "HAZE" | "FLOOD";
export type Level = "L1" | "L2" | "L3";

export interface Kpi {
  label: string;
  value: string;
  note: string;
  status: "positive" | "negative" | "neutral";
  spark?: number[];
}

/** One lever choice (3 / 7 / 14 days, or 1 / 3 / 6 hours) and what it produces. */
export interface Setting {
  value: number;
  name: string;          // "A week of haze"
  assumption: string;    // one line on the card
  cohort: number;        // size of the at-risk group the lever produces
  events: number;        // extra hospital visits / service jobs / stock-out days … at risk
  atRisk: number;        // S$: cost of doing nothing (central)
}

/** One rung of the next-best-action ladder. Higher risk gets a higher level. */
export interface Rung {
  level: Level;
  rule: string;          // who qualifies
  action: string;        // what they get
  share: number;         // share of the eligible cohort (L1 takes the remainder)
  unitCost: number;      // S$ per person or site
}

export interface Recipient {
  id: string;
  name: string;          // masked
  contact: string;       // masked email / role
  level: Level;
  why: string[];
}

/** AI-drafted message for one example recipient (src/lib/teal/messages.ts). */
export interface Draft { subject: string; body: string }

export interface Scenario {
  id: ScenarioId;
  /** Set in businesses/index.ts: which business this scenario belongs to (keys the live data). */
  biz?: BizId;
  name: string;              // "Haze Outreach" / "Dealership Flood"
  trigger: string;
  effect: string;
  doNothing: string;         // "Claims cost spikes"
  atRiskLabel: string;       // "Claims cost" / "Missed service revenue"
  recoveredLabel: string;    // "Claims avoided" / "Revenue captured"
  valueLabel: string;        // "Claims avoided − campaign cost"
  valueFactor: number;       // 1 for cost avoided / revenue; margin % for sales
  eventNoun: string;         // "hospital visits"
  eventVerb: string;         // "avoided" / "captured"
  leverQuestion: string;
  leverFixed: string;        // what stays fixed
  unit: "day" | "hour";
  settings: Setting[];
  defaultSetting: number;
  range: { low: number; high: number };   // cost of doing nothing, low / high as a share of central
  cohortLabel: string;
  cohortNoun: string;        // "customers" / "stations"
  howLeverWorks: string;
  ladder: Rung[];
  excluded: { share: number; reason: string };
  effectiveness: number;     // share of the at-risk value the campaign avoids or captures
  recipientType: string;     // "Each customer (personalised email)"
  recipients: Recipient[];
  /** Scenario 2 only: the playbook the agent works within, and its choice. */
  playbook?: { name: string; costLimit: number; signedOff: string };
  agent?: { setting: number; ranAt: [string, string, string, string] };
}

export interface PastCampaign {
  name: string;
  when: string;
  reached: string;
  expected: number;
  actual: number;
  unit: string;   // "hospital visits avoided"
}

export interface Business {
  id: BizId;
  name: string;              // "Insurance"
  icon: "shield" | "car" | "fuel";
  persona: { name: string; title: string; initials: string };
  looksAfter: string;
  scope: string;             // header subtitle: "Health and motor · Singapore"
  intro: string;             // who the persona is, shown above the brief
  remit: string[];           // 3 short chips: what they look after
  kpis: [Kpi, Kpi, Kpi, Kpi]; // the first one is the size of the remit
  briefSummary: string;      // the brief's opening sentence(s)
  haze: Scenario;
  flood: Scenario;
  past: PastCampaign[];
}
