"use client";

// Interactive data-flow diagram for Under the hood: the same four lanes as the block diagram, as
// icon nodes with data moving along the links. Pick a flow (the agent's flood campaign, your haze
// campaign, the morning brief) and play it step by step; every step uses live numbers from
// SDP_TEAL.DATA. Click any node to see its Snowflake objects and figures.
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Bot, BrainCircuit, ChevronLeft, ChevronRight, CloudRain, CloudSun, Database, Inbox, LayoutDashboard,
  Mail, Network, Pause, Play, Sparkles, Table2, Workflow, type LucideIcon,
} from "lucide-react";
import { SegmentedToggle } from "@/components/segmented-toggle";
import { fmtInt, fmtSgd } from "@/lib/insureme/client";
import { live } from "@/lib/teal/live";
import { IS_PAGES } from "@/lib/api-fetch";
import { agentPlan, agentRun, agentTimes, plan, ruleLine } from "@/lib/teal/model";
import type { Business } from "@/lib/teal/types";

type Lane = "source" | "snow" | "ai" | "act";
const COLOR: Record<Lane, string> = { source: "#5B6B82", snow: "#29B5E8", ai: "#7C5CFC", act: "#0E8A7A" };
const LANES: { lane: Lane; x: number; w: number; label: string }[] = [
  { lane: "source", x: 8, w: 222, label: "Sources" },
  { lane: "snow", x: 254, w: 222, label: "Into Snowflake" },
  { lane: "ai", x: 500, w: 246, label: "Intelligence" },
  { lane: "act", x: 770, w: 222, label: "Activation" },
];
const W = 1000;
const H = 420;
const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

type NodeId = "biz" | "weather" | "warning" | "land" | "rules" | "ml" | "sv" | "agent" | "llm" | "app" | "campaign" | "email";
interface FNode { id: NodeId; lane: Lane; x: number; y: number; icon: LucideIcon; label: string }

const NODES: FNode[] = [
  { id: "biz", lane: "source", x: 119, y: 92, icon: Database, label: "Business data" },
  { id: "weather", lane: "source", x: 119, y: 212, icon: CloudSun, label: "NEA PSI readings" },
  { id: "warning", lane: "source", x: 119, y: 332, icon: CloudRain, label: "Rain warning" },
  { id: "land", lane: "snow", x: 365, y: 150, icon: Table2, label: "Landed tables" },
  { id: "rules", lane: "snow", x: 365, y: 290, icon: Workflow, label: "Cohorts + rules" },
  { id: "ml", lane: "ai", x: 623, y: 80, icon: BrainCircuit, label: "ML forecast" },
  { id: "sv", lane: "ai", x: 623, y: 170, icon: Network, label: "Semantic view" },
  { id: "agent", lane: "ai", x: 623, y: 260, icon: Bot, label: "Cortex Agent" },
  { id: "llm", lane: "ai", x: 623, y: 350, icon: Sparkles, label: "AI_COMPLETE" },
  { id: "app", lane: "act", x: 881, y: 100, icon: LayoutDashboard, label: "React app" },
  { id: "campaign", lane: "act", x: 881, y: 228, icon: Inbox, label: "Campaign queue" },
  { id: "email", lane: "act", x: 881, y: 350, icon: Mail, label: "Email" },
];
const NODE = Object.fromEntries(NODES.map((n) => [n.id, n])) as Record<NodeId, FNode>;

type EdgeId = "w_land" | "b_land" | "b_rules" | "warn_rules" | "land_ml" | "land_rules" | "rules_sv" | "rules_agent" | "sv_agent"
  | "agent_llm" | "ml_llm" | "rules_llm" | "ml_app" | "llm_app" | "agent_camp" | "app_camp" | "camp_email";
const EDGES: { id: EdgeId; from: NodeId; to: NodeId; bend?: number }[] = [
  { id: "w_land", from: "weather", to: "land" },
  { id: "b_land", from: "biz", to: "land" },
  { id: "b_rules", from: "biz", to: "rules" },
  { id: "warn_rules", from: "warning", to: "rules" },
  { id: "land_ml", from: "land", to: "ml" },
  { id: "land_rules", from: "land", to: "rules" },
  { id: "rules_sv", from: "rules", to: "sv" },
  { id: "rules_agent", from: "rules", to: "agent" },
  { id: "sv_agent", from: "sv", to: "agent" },
  { id: "agent_llm", from: "agent", to: "llm" },
  { id: "ml_llm", from: "ml", to: "llm", bend: 92 },
  { id: "rules_llm", from: "rules", to: "llm" },
  { id: "ml_app", from: "ml", to: "app" },
  { id: "llm_app", from: "llm", to: "app" },
  { id: "agent_camp", from: "agent", to: "campaign" },
  { id: "app_camp", from: "app", to: "campaign" },
  { id: "camp_email", from: "campaign", to: "email" },
];

/** A curve between two node centres: S-curves across lanes, straight or bowed within a lane. */
function pathOf(from: FNode, to: FNode, bend?: number) {
  const dx = to.x - from.x;
  if (Math.abs(dx) < 20) {
    if (!bend) return `M ${from.x} ${from.y} L ${to.x} ${to.y}`;
    return `M ${from.x} ${from.y} C ${from.x + bend} ${from.y + 40}, ${to.x + bend} ${to.y - 40}, ${to.x} ${to.y}`;
  }
  return `M ${from.x} ${from.y} C ${from.x + dx / 2} ${from.y}, ${to.x - dx / 2} ${to.y}, ${to.x} ${to.y}`;
}

type FlowId = "approve" | "investigate" | "brief";
interface Step { nodes: NodeId[]; edges: EdgeId[]; time?: string; title: string; text: string }
interface Info { title: string; what: string; objects: string[]; facts: [string, string][]; href?: string; hrefLabel?: string }

const QUESTION: Record<string, string> = {
  insurance: "How many motor customers are registered at each flood hotspot?",
  automotive: "How many vehicles are in basement or ground-floor lots at each dealership?",
  energy: "Which stations at flood hotspots have a delivery due today?",
};

/** Everything the diagram says, from the live Snowflake data for this business. */
function model(biz: Business) {
  const d = live();
  const c = d?.counts ?? {};
  const n = (k: string) => (c[k] != null ? fmtInt(c[k]) : "–");
  const BIZ = biz.id.toUpperCase();
  const flood = agentPlan(biz.flood);
  const haze = plan(biz.haze, 7);
  const haze3 = plan(biz.haze, 3);
  const haze14 = plan(biz.haze, 14);
  const run = agentRun(biz.flood);
  const t = agentTimes(biz.flood);
  const psi = d?.psiActual?.length ? d.psiActual[d.psiActual.length - 1].psi : 188;
  const emailTo = (!IS_PAGES && Object.values(d?.emails ?? {})[0]?.to) || "the presenter";
  const brief = d?.briefs[biz.id]?.summary ?? `Good morning, ${biz.persona.name.split(" ")[0]}. ${biz.briefSummary}`;
  const briefLine = brief.length > 190 ? `${brief.slice(0, 187).replace(/\s+\S*$/, "")}…` : brief;
  const entities = biz.id === "insurance" ? ["INS_CUSTOMER"] : biz.id === "automotive" ? ["AUT_DEALERSHIP", "AUT_VEHICLE", "AUT_OWNER"] : ["ENE_STATION"];
  const entityText = biz.id === "insurance" ? `${n("INS_CUSTOMER")} policyholders`
    : biz.id === "automotive" ? `${n("AUT_OWNER")} car owners · ${n("AUT_VEHICLE")} vehicles` : `${n("ENE_STATION")} petrol stations`;
  const series = d?.demandSeries[biz.id] ?? biz.haze.eventNoun;
  const [l3f, l2f, l1f] = flood.ladder;
  const [l3h, l2h, l1h] = haze.ladder;
  const agentName = `TEAL_${BIZ}_AGENT`;
  const sv = `SV_TEAL_${BIZ}`;
  const limit = biz.flood.playbook?.costLimit ?? 50000;
  const campStatus = d?.campaigns[biz.id]?.floodApproved ? "Flood campaign active" : "Flood campaign awaiting approval";

  const flows: Record<FlowId, Step[]> = {
    approve: [
      { nodes: ["warning"], edges: [], time: "05:10", title: "A heavy rain warning lands",
        text: `14:00 to 20:00 today, high case 6 hours of rain. ${n("HOTSPOTS")} flash-flood hotspots on the list.` },
      { nodes: ["warning", "biz", "rules"], edges: ["warn_rules", "b_rules"], title: "Rules find who is exposed",
        text: `${fmtInt(flood.cohort)} ${biz.flood.cohortNoun} sit at hotspots that flood within ${flood.setting.value} hours of rain.` },
      { nodes: ["rules", "agent"], edges: ["rules_agent"], time: t[0] || "05:42", title: `${agentName} compares 1, 3 and 6 hours`,
        text: `scenario_options returns every option. It plans for ${flood.setting.value} hours: ${fmtSgd(flood.campaignCost)}, under the ${fmtSgd(limit)} limit, forecast range ±${flood.rangePct}%.` },
      { nodes: ["rules", "sv", "agent"], edges: ["rules_sv", "sv_agent"], title: "It checks the exposure in plain language",
        text: `Cortex Analyst on ${sv}: "${QUESTION[biz.id]}"` },
      { nodes: ["agent", "campaign"], edges: ["agent_camp"], time: t[1] || undefined, title: "plan_campaign queues the plan",
        text: `${fmtInt(flood.eligible)} messages: ${fmtInt(l3f.n)} at L3, ${fmtInt(l2f.n)} at L2, ${fmtInt(l1f.n)} at L1. ${fmtInt(flood.excluded)} excluded.` },
      { nodes: ["agent", "llm"], edges: ["agent_llm"], time: t[3] || undefined, title: "draft_messages: AI writes them",
        text: "AI_COMPLETE drafts one message per level. The agent stops here: it can't send." },
      { nodes: ["llm", "app", "campaign"], edges: ["llm_app"], title: "It waits for your yes",
        text: `The Morning AI Brief says Approve. Agent Review shows each step, its time and its reason${run?.secs ? `; the whole run took ${run.secs} s` : ""}.` },
      { nodes: ["app", "campaign", "email"], edges: ["app_camp", "camp_email"], time: "08:15", title: "You approve; Snowflake emails you",
        text: `SEND_CAMPAIGN sends ${fmtInt(flood.eligible)} messages. SEND_NBA_EMAIL sends the next best action (${l3f.action}) to ${emailTo}.` },
    ],
    investigate: [
      { nodes: ["weather", "land"], edges: ["w_land"], title: "Real NEA readings land",
        text: `${n("NEA_HOURLY")} hourly PSI readings, rolled up to ${n("AQ_DAYS")} days. PSI was ${psi} on 16 Oct.` },
      { nodes: ["biz", "land", "ml"], edges: ["b_land", "land_ml"], title: "ML learns what haze does",
        text: `Snowflake ML Forecast learns ${series.toLowerCase()} from the PSI two days earlier.` },
      { nodes: ["ml", "app"], edges: ["ml_app"], time: "08:05", title: "You pick how long the haze lasts",
        text: `A week above 150: +${fmtInt(haze.setting.events)} ${biz.haze.eventNoun}, ${fmtSgd(haze.atRisk)} cost of doing nothing (3 days ${fmtSgd(haze3.atRisk)}, 14 days ${fmtSgd(haze14.atRisk)}).` },
      { nodes: ["biz", "land", "rules"], edges: ["b_rules", "land_rules"], title: "Rules pick the cohort",
        text: `${fmtInt(haze.cohort)} ${biz.haze.cohortNoun}: ${fmtInt(l3h.n)} at L3, ${fmtInt(l2h.n)} at L2, ${fmtInt(l1h.n)} at L1. ${fmtInt(haze.excluded)} left out for consent.` },
      { nodes: ["app", "campaign"], edges: ["app_camp"], time: "08:10", title: "Create campaign",
        text: `PLAN_CAMPAIGN queues ${fmtInt(haze.eligible)} messages in CAMPAIGN_QUEUE, ${fmtSgd(haze.campaignCost)} campaign cost.` },
      { nodes: ["llm", "app"], edges: ["llm_app"], title: "AI drafts the message",
        text: "AI_COMPLETE drafted one message per level overnight. Redraft writes a fresh one live." },
      { nodes: ["app", "campaign", "email"], edges: ["app_camp", "camp_email"], time: "08:12", title: "Approve & Send",
        text: `${fmtInt(haze.eligible)} messages go out and Snowflake emails you the next best action: ${l3h.action}.` },
    ],
    brief: [
      { nodes: ["weather", "warning", "land"], edges: ["w_land"], time: "05:10", title: "Overnight signals",
        text: `PSI ${psi} and rising. A heavy rain warning for 14:00 to 20:00.` },
      { nodes: ["land", "ml", "rules", "warning"], edges: ["land_ml", "land_rules", "warn_rules"], title: "The numbers refresh",
        text: `ML forecast: haze costs ${fmtSgd(haze3.atRiskLow)}–${fmtSgd(haze14.atRiskHigh)} depending on how long it lasts. Flood campaign ${fmtSgd(flood.campaignCost)}.` },
      { nodes: ["rules", "ml", "llm"], edges: ["rules_llm", "ml_llm"], time: "05:40", title: "Rules decide",
        text: `Haze: Investigate, there is no haze playbook. Flood: Approve. ${ruleLine(biz.flood, flood, fmtSgd)}.` },
      { nodes: ["llm", "app"], edges: ["llm_app"], time: "05:40", title: "AI writes the brief",
        text: `"${briefLine}"` },
    ],
  };

  const info: Record<NodeId, Info> = {
    biz: { title: "Business data", what: `${biz.name}'s structured data: one table set per business, joined to the weather by area and hotspot.`,
      objects: entities, facts: [["Records", entityText], ["Data", "Synthetic, no personal data"]] },
    weather: { title: "NEA PSI readings", what: "External weather data: Singapore's 24-hour PSI from NEA, hour by hour.",
      objects: ["HAZE_DEMO_DB.RAW.NEA_PSI_HOURLY"], facts: [["Hourly readings", n("NEA_HOURLY")], ["PSI on 16 Oct", String(psi)], ["Data", "Real"]] },
    warning: { title: "Heavy rain warning", what: "Today's flash-flood warning, the five hotspots and past storms for the flood loss model.",
      objects: ["RAIN_WARNING", "HOTSPOT", "STORM_HISTORY"], facts: [["Window", "14:00–20:00 today"], ["Hotspots", n("HOTSPOTS")], ["Past storms", n("STORMS")]] },
    land: { title: "Landed tables", what: "Hourly PSI rolled up to an island-wide daily series; demand history lined up with the PSI two days earlier.",
      objects: ["AIR_QUALITY_DAILY", "DEMAND_DAILY", "HAZE_PATH"], facts: [["Days of air quality", n("AQ_DAYS")], ["Demand rows", n("DEMAND_DAILY")]] },
    rules: { title: "Cohorts + next best action rules", what: "Who is at risk for each choice, and the first rule that matches, highest risk first. The flood loss model runs here too.",
      objects: ["COHORT", "NBA_RULE", "SCENARIO_SUMMARY"], facts: [["Cohort rows", n("COHORT")], ["L3 rule (haze)", l3h.rule], ["L3 rule (flood)", l3f.rule]] },
    ml: { title: "ML forecast", what: "Snowflake ML Forecast, one series per business, with the PSI two days earlier as its input. Extra demand over normal air is the cost of doing nothing.",
      objects: ["TEAL_HAZE_DEMAND_FORECAST"], facts: [["Series", series], ["A week of haze", `+${fmtInt(haze.setting.events)} ${biz.haze.eventNoun}`], ["Forecast rows", n("FORECAST_RESULT")]],
      href: "/scenario", hrefLabel: `Open ${biz.haze.name}` },
    sv: { title: "Semantic view", what: "Business names for the tables, joins and metrics, so the agent can ask questions in plain language.",
      objects: [sv], facts: [["Used by", agentName], ["Example question", QUESTION[biz.id]]] },
    agent: { title: "Cortex Agent", what: "Prepares the flood campaign inside the signed-off playbook. Tools: Cortex Analyst, scenario_options, plan_campaign, draft_messages. It cannot send.",
      objects: [agentName], facts: [["Last run", run?.secs ? `${run.secs} s · ${run.tools.length} tools` : "–"], ["It chose", `${flood.setting.value} hours · ${fmtSgd(flood.campaignCost)}`], ["Runs so far", n("AGENT_RUNS")]],
      href: "/review", hrefLabel: "Open Agent Review" },
    llm: { title: "Cortex AI_COMPLETE", what: "claude-sonnet-4-5 writes the morning brief and every example message. Rules decide; AI writes.",
      objects: ["BUILD_BRIEF", "DRAFT_MESSAGES", "REDRAFT_MESSAGE"], facts: [["Briefs", n("BRIEFS")], ["Drafts", n("DRAFTS")]] },
    app: { title: "React app", what: "Next.js on Snowflake App Runtime. One state API reads everything; each button calls a procedure.",
      objects: ["SDP_TEAL.APP.SDP_TEAL", "/api/teal/state", "/api/teal/action"], facts: [["Runs as", d?.role || "–"]],
      href: "/dashboard", hrefLabel: "Open Operations Dashboard" },
    campaign: { title: "Campaign queue", what: "Plans, queues and sends are rows in Snowflake, so the hub and the agent see the same thing.",
      objects: ["CAMPAIGN", "CAMPAIGN_QUEUE"], facts: [["Status", campStatus], ["Flood queue", `${fmtInt(flood.eligible)} messages`]],
      href: "/hub", hrefLabel: "Open Agentic Campaign Hub" },
    email: { title: "Email trigger", what: "When a campaign is sent, Snowflake emails the presenter the next best action and the AI-drafted message.",
      objects: ["SEND_NBA_EMAIL", "TEAL_EMAIL_INT", "SYSTEM$SEND_SNOWFLAKE_NOTIFICATION"], facts: [["To", emailTo], ["Sent", n("EMAILS")]] },
  };

  const sub: Record<NodeId, string> = {
    biz: entityText, weather: `${n("NEA_HOURLY")} readings`, warning: "14:00–20:00 today", land: `${n("AQ_DAYS")} days`,
    rules: `${n("COHORT")} cohort rows`, ml: `+${fmtInt(haze.setting.events)} ${biz.haze.eventNoun}`, sv: sv, agent: agentName,
    llm: "claude-sonnet-4-5", app: "App Runtime", campaign: `${fmtInt(flood.eligible)} queued`, email: `${n("EMAILS")} sent`,
  };
  return { flows, info, sub };
}

const FLOW_LABEL: Record<FlowId, string> = { approve: "Approve: the agent's flood campaign", investigate: "Investigate: your haze campaign", brief: "The morning brief" };
const STEP_MS = 3600;

export function FlowDiagram({ biz }: { biz: Business }) {
  const { flows, info, sub } = model(biz);
  const [flow, setFlow] = useState<FlowId>("approve");
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [picked, setPicked] = useState<NodeId | null>(null);
  const steps = flows[flow];
  const cur = steps[Math.min(step, steps.length - 1)];

  useEffect(() => { setStep(0); setPicked(null); }, [flow, biz.id]);
  useEffect(() => {
    if (!playing) return;
    const t = window.setTimeout(() => setStep((s) => (s + 1) % steps.length), STEP_MS);
    return () => window.clearTimeout(t);
  }, [playing, step, steps.length]);

  const activeNodes = new Set(cur.nodes);
  const activeEdges = new Set(cur.edges);
  const shown = picked ?? cur.nodes[cur.nodes.length - 1];
  const nodeInfo = info[shown];
  const shownLane = NODE[shown].lane;
  const go = (i: number) => { setPlaying(false); setStep((i + steps.length) % steps.length); };

  return (
    <div>
      <style>{`
        @keyframes teal-flow-dash { to { stroke-dashoffset: -18; } }
        @keyframes teal-flow-pulse { 0% { box-shadow: 0 0 0 0 var(--pulse); } 70% { box-shadow: 0 0 0 10px transparent; } 100% { box-shadow: 0 0 0 0 transparent; } }
        .teal-flow-idle { stroke-dasharray: 2 7; animation: teal-flow-dash 1.6s linear infinite; }
        .teal-flow-live { stroke-dasharray: 8 6; animation: teal-flow-dash 0.7s linear infinite; }
      `}</style>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)", flexWrap: "wrap", marginBottom: "var(--space-3)" }}>
        <SegmentedToggle size="sm" value={flow} onChange={(v) => { setFlow(v); setPlaying(true); }}
          options={(Object.keys(FLOW_LABEL) as FlowId[]).map((f) => ({ value: f, label: FLOW_LABEL[f] }))} />
        <span style={{ font: "var(--font-caption)", color: "var(--text-muted)" }}>Click any node for its Snowflake objects and live figures</span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 290px", gap: "var(--space-4)", alignItems: "stretch" }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ position: "relative", height: H, borderRadius: "var(--radius-md)", border: "1px solid var(--bg-card-border)", background: "var(--bg-card)", overflow: "hidden" }}>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} aria-hidden>
              {LANES.map((l) => (
                <g key={l.lane}>
                  <rect x={l.x} y={8} width={l.w} height={H - 16} rx={10} fill={COLOR[l.lane]} fillOpacity={0.06} stroke={COLOR[l.lane]} strokeOpacity={0.18} vectorEffect="non-scaling-stroke" />
                </g>
              ))}
              {EDGES.map((e) => {
                const on = activeEdges.has(e.id);
                const color = COLOR[NODE[e.to].lane];
                return (
                  <path key={e.id} d={pathOf(NODE[e.from], NODE[e.to], e.bend)} fill="none" vectorEffect="non-scaling-stroke"
                    className={on ? "teal-flow-live" : "teal-flow-idle"}
                    stroke={on ? color : "var(--text-muted)"} strokeOpacity={on ? 0.95 : 0.28} strokeWidth={on ? 2.4 : 1.2} />
                );
              })}
              {cur.edges.map((id) => {
                const e = EDGES.find((x) => x.id === id)!;
                const d = pathOf(NODE[e.from], NODE[e.to], e.bend);
                const color = COLOR[NODE[e.to].lane];
                return [0, 0.55, 1.1].map((delay) => (
                  <circle key={`${flow}-${step}-${id}-${delay}`} r={4.5} fill={color}>
                    <animateMotion dur="1.65s" begin={`${delay}s`} repeatCount="indefinite" path={d} />
                  </circle>
                ));
              })}
            </svg>

            {LANES.map((l) => (
              <div key={l.lane} style={{ position: "absolute", left: `${((l.x + 10) / W) * 100}%`, top: 14, fontSize: 9.5, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: COLOR[l.lane] }}>{l.label}</div>
            ))}

            {NODES.map((nd) => {
              const on = activeNodes.has(nd.id);
              const sel = shown === nd.id;
              const color = COLOR[nd.lane];
              const Icon = nd.icon;
              return (
                <button key={nd.id} type="button" onClick={() => { setPicked(nd.id); setPlaying(false); }} aria-label={nd.label}
                  style={{
                    position: "absolute", left: `${(nd.x / W) * 100}%`, top: `${(nd.y / H) * 100}%`, transform: "translate(-50%, -24px)",
                    display: "flex", flexDirection: "column", alignItems: "center", gap: 5, background: "none", border: "none", padding: 0, cursor: "pointer", outline: "none",
                    opacity: on || sel ? 1 : 0.5, transition: "opacity 240ms ease", font: "inherit",
                  }}>
                  <span style={{
                    width: 48, height: 48, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
                    background: on ? color : "var(--bg-card)", color: on ? "#fff" : color,
                    border: `2px ${sel && !on ? "dashed" : "solid"} ${color}`,
                    boxShadow: on ? `0 6px 18px ${color}55` : "var(--shadow-sm)",
                    animation: on ? "teal-flow-pulse 1.8s ease-out infinite" : undefined,
                    transform: on ? "scale(1.08)" : "scale(1)", transition: "transform 240ms ease, background 240ms ease, color 240ms ease",
                    ["--pulse" as string]: `${color}66`,
                  }}>
                    <Icon size={20} />
                  </span>
                  <span style={{ display: "flex", flexDirection: "column", alignItems: "center", background: "var(--bg-card)", borderRadius: 6, padding: "1px 6px", maxWidth: 150 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text-primary)", whiteSpace: "nowrap" }}>{nd.label}</span>
                    <span style={{ fontSize: 9.5, color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 140, fontFeatureSettings: '"tnum"' }}>{sub[nd.id]}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)", marginTop: "var(--space-3)" }}>
            <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
              <IconBtn onClick={() => go(step - 1)} label="Previous step"><ChevronLeft size={14} /></IconBtn>
              <IconBtn onClick={() => setPlaying((p) => !p)} label={playing ? "Pause" : "Play"} primary>{playing ? <Pause size={14} /> : <Play size={14} />}</IconBtn>
              <IconBtn onClick={() => go(step + 1)} label="Next step"><ChevronRight size={14} /></IconBtn>
            </div>
            <div style={{ flex: 1, minWidth: 0, padding: "8px 12px", borderRadius: "var(--radius-sm)", background: "var(--bg-secondary)", display: "flex", alignItems: "baseline", gap: 10 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: COLOR[NODE[cur.nodes[cur.nodes.length - 1]].lane], whiteSpace: "nowrap", fontFeatureSettings: '"tnum"' }}>
                {step + 1}/{steps.length}{cur.time ? ` · ${cur.time}` : ""}
              </span>
              <span style={{ fontSize: 12.5, lineHeight: 1.5, color: "var(--text-secondary)", minWidth: 0 }}>
                <b style={{ color: "var(--text-primary)" }}>{cur.title}.</b> {cur.text}
              </span>
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, marginTop: 8, paddingLeft: 98 }}>
            {steps.map((s, i) => (
              <button key={i} type="button" onClick={() => go(i)} title={s.title} aria-label={`Step ${i + 1}: ${s.title}`}
                style={{ flex: 1, height: 4, borderRadius: 2, border: "none", padding: 0, cursor: "pointer", background: i <= step ? "var(--accent)" : "var(--bg-card-border)", transition: "background 240ms ease" }} />
            ))}
          </div>
        </div>

        <div style={{ borderRadius: "var(--radius-md)", border: "1px solid var(--bg-card-border)", background: "var(--bg-card)", padding: "14px 16px", display: "flex", flexDirection: "column", gap: 10, borderTop: `3px solid ${COLOR[shownLane]}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ width: 30, height: 30, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", background: `${COLOR[shownLane]}18`, color: COLOR[shownLane] }}>
              {(() => { const I = NODE[shown].icon; return <I size={16} />; })()}
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--text-primary)" }}>{nodeInfo.title}</div>
              <div style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: "0.07em", textTransform: "uppercase", color: COLOR[shownLane] }}>{LANES.find((l) => l.lane === shownLane)!.label}{picked ? "" : " · in this step"}</div>
            </div>
          </div>
          <div style={{ fontSize: 12, lineHeight: 1.55, color: "var(--text-secondary)" }}>{nodeInfo.what}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            {nodeInfo.objects.map((o) => (
              <span key={o} style={{ fontFamily: MONO, fontSize: 10.5, color: "var(--text-primary)", background: "var(--bg-secondary)", borderRadius: 4, padding: "2px 6px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={o}>{o}</span>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, paddingTop: 8, borderTop: "1px solid var(--bg-card-border)" }}>
            {nodeInfo.facts.map(([k, v]) => (
              <div key={k} style={{ display: "grid", gridTemplateColumns: "96px minmax(0, 1fr)", gap: 8, fontSize: 11.5 }}>
                <span style={{ color: "var(--text-muted)" }}>{k}</span>
                <span style={{ color: "var(--text-primary)", fontWeight: 600, fontFeatureSettings: '"tnum"' }}>{v}</span>
              </div>
            ))}
          </div>
          {nodeInfo.href && (
            <Link href={nodeInfo.href} className="btn-ghost" style={{ textDecoration: "none", textAlign: "center", marginTop: "auto" }}>{nodeInfo.hrefLabel} →</Link>
          )}
        </div>
      </div>
    </div>
  );
}

function IconBtn({ children, onClick, label, primary }: { children: React.ReactNode; onClick: () => void; label: string; primary?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className={primary ? "btn-primary" : "btn-ghost"}
      style={{ width: 30, height: 30, padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
      {children}
    </button>
  );
}
