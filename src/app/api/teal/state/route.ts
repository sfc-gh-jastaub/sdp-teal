// GET /api/teal/state — everything the Teal screens need from SDP_TEAL.DATA in one call:
// scenario figures (SCENARIO_SUMMARY), the real NEA PSI and the scenario paths, the ML demand
// forecast, AI drafts, the latest agent run with its logged steps, the AI brief and campaign state.
import { executeQueryStrict } from "@/lib/snowflake";
import { insuremeRoute, parseVariant } from "@/lib/insureme/route";
import type { BizId } from "@/lib/teal/types";
import type { LiveData, LiveFact } from "@/lib/teal/live";

export const dynamic = "force-dynamic";

const D = "SDP_TEAL.DATA";
const lower = (b: string) => b.toLowerCase() as BizId;
const num = (v: unknown) => (v == null ? 0 : Number(v));
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? "" : String(v));
const day = (v: unknown) => {
  const d = v instanceof Date ? v : new Date(String(v));
  return `${d.getUTCDate()} Oct`;
};

export const GET = insuremeRoute(async () => {
  const [facts, psi, paths, demand, series, drafts, runs, steps, briefs, campaigns, role, recipients, rules, emails, counts] = await Promise.all([
    executeQueryStrict(`SELECT * FROM ${D}.SCENARIO_SUMMARY`),
    executeQueryStrict(`SELECT DS, PSI FROM ${D}.AIR_QUALITY_DAILY WHERE DS BETWEEN '2026-10-07' AND '2026-10-16' ORDER BY DS`),
    executeQueryStrict(`SELECT SETTING, N, PSI FROM ${D}.HAZE_PATH WHERE SETTING > 0 ORDER BY SETTING, N`),
    executeQueryStrict(`SELECT f.BIZ, f.SETTING, f.DS, f.FORECAST, f.LOWER_BOUND, f.UPPER_BOUND, b.FORECAST AS BASE
       FROM ${D}.FORECAST_RESULT f JOIN ${D}.FORECAST_RESULT b ON b.BIZ = f.BIZ AND b.DS = f.DS AND b.SETTING = 0
       WHERE f.SETTING > 0 ORDER BY f.BIZ, f.SETTING, f.DS`),
    executeQueryStrict(`SELECT DISTINCT BIZ, SERIES FROM ${D}.DEMAND_DAILY`),
    executeQueryStrict(`SELECT RECIPIENT_ID, SUBJECT, BODY, DRAFTED_BY FROM ${D}.MESSAGE_DRAFT`),
    executeQueryStrict(`SELECT RUN_ID, BIZ, STATUS, STARTED_AT, DATEDIFF(SECOND, STARTED_AT, FINISHED_AT) AS SECS, RESPONSE_TEXT, TOOLS_USED, ERROR, RAN_AS
       FROM ${D}.AGENT_RUN WHERE STATUS = 'SUCCEEDED' QUALIFY ROW_NUMBER() OVER (PARTITION BY BIZ ORDER BY STARTED_AT DESC) = 1`),
    executeQueryStrict(`SELECT s.RUN_ID, s.STAGE, s.NAME, s.TOOL, DATEDIFF(MILLISECOND, r.STARTED_AT, s.TS) AS MS, s.KEY_NUMBER, s.REASON
       FROM ${D}.AGENT_STEP s JOIN ${D}.AGENT_RUN r ON r.RUN_ID = s.RUN_ID WHERE r.STATUS = 'SUCCEEDED' ORDER BY s.STAGE`),
    executeQueryStrict(`SELECT BIZ, SUMMARY, HAZE_RULE, FLOOD_RULE, FLOOD_DECISION, MODEL FROM ${D}.BRIEF`),
    executeQueryStrict(`SELECT BIZ, SCENARIO, SETTING, STATUS, SENT_AT FROM ${D}.CAMPAIGN`),
    executeQueryStrict(`SELECT CURRENT_ROLE() AS R`),
    executeQueryStrict(`SELECT RECIPIENT_ID, BIZ, SCENARIO, LEVEL, NAME, CONTACT, WHY FROM ${D}.EXAMPLE_RECIPIENT ORDER BY RECIPIENT_ID`),
    executeQueryStrict(`SELECT BIZ, SCENARIO, LEVEL, RULE_TEXT, ACTION, UNIT_COST_SGD FROM ${D}.NBA_RULE`),
    // The email sent when each live campaign went out (none after Reset demo).
    executeQueryStrict(`SELECT e.BIZ, e.SCENARIO, e.TO_ADDRESS, e.SUBJECT, e.LEVEL, e.ACTION, e.STATUS, e.ERROR
       FROM ${D}.EMAIL_LOG e JOIN ${D}.CAMPAIGN c ON c.BIZ = e.BIZ AND c.SCENARIO = e.SCENARIO
       WHERE c.STATUS = 'ACTIVE' AND e.SENT_AT >= DATEADD(MINUTE, -2, c.SENT_AT)
       QUALIFY ROW_NUMBER() OVER (PARTITION BY e.BIZ, e.SCENARIO ORDER BY e.SENT_AT DESC) = 1`),
    executeQueryStrict(`SELECT
       (SELECT COUNT(*) FROM HAZE_DEMO_DB.RAW.NEA_PSI_HOURLY) AS NEA_HOURLY,
       (SELECT COUNT(*) FROM ${D}.AIR_QUALITY_DAILY) AS AQ_DAYS,
       (SELECT COUNT(*) FROM ${D}.STORM_HISTORY) AS STORMS,
       (SELECT COUNT(*) FROM ${D}.HOTSPOT) AS HOTSPOTS,
       (SELECT COUNT(*) FROM ${D}.INS_CUSTOMER) AS INS_CUSTOMER,
       (SELECT COUNT(*) FROM ${D}.AUT_OWNER) AS AUT_OWNER,
       (SELECT COUNT(*) FROM ${D}.AUT_VEHICLE) AS AUT_VEHICLE,
       (SELECT COUNT(*) FROM ${D}.ENE_STATION) AS ENE_STATION,
       (SELECT COUNT(*) FROM ${D}.DEMAND_DAILY) AS DEMAND_DAILY,
       (SELECT COUNT(*) FROM ${D}.FORECAST_RESULT) AS FORECAST_RESULT,
       (SELECT COUNT(*) FROM ${D}.COHORT) AS COHORT,
       (SELECT COUNT(*) FROM ${D}.SCENARIO_SUMMARY) AS SCENARIO_SUMMARY,
       (SELECT COUNT(*) FROM ${D}.AGENT_RUN WHERE STATUS = 'SUCCEEDED') AS AGENT_RUNS,
       (SELECT COUNT(*) FROM ${D}.AGENT_STEP) AS AGENT_STEPS,
       (SELECT COUNT(*) FROM ${D}.MESSAGE_DRAFT) AS DRAFTS,
       (SELECT COUNT(*) FROM ${D}.BRIEF) AS BRIEFS,
       (SELECT COUNT(*) FROM ${D}.EMAIL_LOG WHERE STATUS = 'SENT') AS EMAILS`),
  ]);

  const out: LiveData = {
    facts: {}, psiActual: [], psiPaths: {}, demand: {}, demandSeries: {} as LiveData["demandSeries"],
    drafts: {}, runs: {}, briefs: {}, campaigns: {}, recipients: {}, rules: {}, emails: {}, counts: {}, role: String(role[0]?.R ?? ""),
  };

  for (const r of facts) {
    const f: LiveFact = {
      cohort: num(r.COHORT_N), excluded: num(r.EXCLUDED_N), eligible: num(r.ELIGIBLE_N),
      l3: num(r.L3_N), l2: num(r.L2_N), l1: num(r.L1_N), l3Cost: num(r.L3_COST), l2Cost: num(r.L2_COST), l1Cost: num(r.L1_COST),
      campaignCost: num(r.CAMPAIGN_COST), events: num(r.EVENTS), atRisk: num(r.AT_RISK), atRiskLow: num(r.AT_RISK_LOW), atRiskHigh: num(r.AT_RISK_HIGH),
      recovered: num(r.RECOVERED), eventsRecovered: num(r.EVENTS_RECOVERED), after: num(r.AFTER_COST), net: num(r.NET_VALUE), rangePct: num(r.RANGE_PCT),
    };
    out.facts[`${lower(String(r.BIZ))}|${r.SCENARIO}|${num(r.SETTING)}`] = f;
  }
  out.psiActual = psi.map((r) => ({ ds: day(r.DS), psi: num(r.PSI) }));
  for (const r of paths) (out.psiPaths[num(r.SETTING)] ??= []).push(num(r.PSI));
  for (const r of demand) {
    const k = `${lower(String(r.BIZ))}|${num(r.SETTING)}`;
    (out.demand[k] ??= []).push({ ds: day(r.DS), Forecast: num(r.FORECAST), Low: num(r.LOWER_BOUND), High: num(r.UPPER_BOUND), "Normal air": num(r.BASE) });
  }
  for (const r of series) out.demandSeries[lower(String(r.BIZ))] = String(r.SERIES);
  for (const r of drafts) out.drafts[String(r.RECIPIENT_ID)] = { subject: String(r.SUBJECT ?? ""), body: String(r.BODY ?? ""), by: String(r.DRAFTED_BY ?? "") };
  for (const r of runs) {
    const runId = String(r.RUN_ID);
    out.runs[lower(String(r.BIZ))] = {
      runId, status: String(r.STATUS), at: iso(r.STARTED_AT), secs: r.SECS == null ? null : num(r.SECS),
      text: r.RESPONSE_TEXT == null ? null : String(r.RESPONSE_TEXT),
      tools: (parseVariant<string[]>(r.TOOLS_USED) || []).filter((t) => t && t !== "system_execute_sql"),
      error: r.ERROR == null ? null : String(r.ERROR), ranAs: r.RAN_AS == null ? null : String(r.RAN_AS),
      steps: steps.filter((s) => s.RUN_ID === runId).map((s) => ({
        stage: num(s.STAGE), name: String(s.NAME), tool: String(s.TOOL), at: String(num(s.MS)),
        key: s.KEY_NUMBER == null ? null : String(s.KEY_NUMBER), reason: s.REASON == null ? null : String(s.REASON),
      })),
    };
  }
  for (const r of briefs) {
    out.briefs[lower(String(r.BIZ))] = { summary: String(r.SUMMARY ?? ""), hazeRule: String(r.HAZE_RULE ?? ""), floodRule: String(r.FLOOD_RULE ?? ""),
      floodDecision: String(r.FLOOD_DECISION ?? ""), model: String(r.MODEL ?? "") };
  }
  for (const r of campaigns) {
    const b = lower(String(r.BIZ));
    const c = (out.campaigns[b] ??= { hazeSetting: null, hazeSent: false, floodSetting: null, floodApproved: false, floodStatus: null });
    if (r.SCENARIO === "HAZE") { c.hazeSetting = num(r.SETTING); c.hazeSent = r.STATUS === "ACTIVE"; }
    if (r.SCENARIO === "FLOOD") { c.floodSetting = num(r.SETTING); c.floodStatus = String(r.STATUS); c.floodApproved = r.STATUS === "ACTIVE"; }
  }
  for (const r of recipients) {
    const k = `${lower(String(r.BIZ))}|${r.SCENARIO}`;
    (out.recipients[k] ??= []).push({ id: String(r.RECIPIENT_ID), name: String(r.NAME), contact: String(r.CONTACT),
      level: String(r.LEVEL) as "L1" | "L2" | "L3", why: parseVariant<string[]>(r.WHY) || [] });
  }
  for (const r of rules) {
    out.rules[`${lower(String(r.BIZ))}|${r.SCENARIO}|${r.LEVEL}`] = { rule: String(r.RULE_TEXT), action: String(r.ACTION), unitCost: num(r.UNIT_COST_SGD) };
  }
  for (const r of emails) {
    out.emails[`${lower(String(r.BIZ))}|${r.SCENARIO}`] = { to: String(r.TO_ADDRESS), subject: String(r.SUBJECT ?? ""), level: String(r.LEVEL ?? ""),
      action: String(r.ACTION ?? ""), status: String(r.STATUS), error: r.ERROR == null ? null : String(r.ERROR) };
  }
  for (const [k, v] of Object.entries(counts[0] ?? {})) out.counts[k] = num(v);
  return out;
}, "teal-state");
