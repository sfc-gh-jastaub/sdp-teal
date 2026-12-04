"use client";

// Under the hood: the architecture behind the demo, with live counts from SDP_TEAL.DATA.
// Structured business data + external weather data → into Snowflake → processed with SQL →
// ML forecast, semantic views, Cortex Agents, AI_COMPLETE → React front end + email trigger.
// Below it, an interactive data-flow diagram (components/teal/flow-diagram.tsx).
import type { CSSProperties, ReactNode } from "react";
import { ArrowRight, Bot, BrainCircuit, CloudSun, Database, LayoutDashboard, Mail, ShieldCheck, Sparkles, Table2, Workflow } from "lucide-react";
import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { AGENT_COLOR, KpiRow, Pill, Section, Stack } from "@/components/insureme/ui";
import { FlowDiagram } from "@/components/teal/flow-diagram";
import { fmtInt } from "@/lib/insureme/client";
import { live } from "@/lib/teal/live";
import { agentTimes } from "@/lib/teal/model";
import { useTeal } from "@/lib/teal/state";

const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";
const LANE = {
  source: { color: "#5B6B82", tint: "rgba(91,107,130,0.08)", label: "1 · Sources" },
  snow: { color: "#29B5E8", tint: "rgba(41,181,232,0.08)", label: "2 · Into Snowflake: land and process" },
  ai: { color: "#7C5CFC", tint: "rgba(124,92,252,0.07)", label: "3 · Intelligence: ML, semantic views, agents" },
  act: { color: "#0E8A7A", tint: "rgba(14,138,122,0.08)", label: "4 · Activation" },
};
type LaneKey = keyof typeof LANE;

export default function UnderTheHoodPage() {
  const { biz, bizId, connected, hosted, role } = useTeal();
  const d = live();
  const c = d?.counts ?? {};
  const n = (k: string) => (c[k] != null ? fmtInt(c[k]) : "–");
  const BIZ = bizId.toUpperCase();
  // The hosted demo is public: name the role, not the presenter's address.
  const emailTo = (!hosted && Object.values(d?.emails ?? {})[0]?.to) || "the presenter";
  const agentAt = agentTimes(biz.flood)[0]?.slice(0, 5) || "05:42";
  const records = ["INS_CUSTOMER", "AUT_OWNER", "AUT_VEHICLE", "ENE_STATION"].reduce((s, k) => s + (c[k] ?? 0), 0);
  const mine = (name: string) => name.includes(BIZ);

  return (
    <div>
      <PageHeader title="Under the hood" subtitle="How the Teal demo is built on Snowflake · every number on screen comes from these objects" badge="Architecture" sticky />
      <Stack>
        <KpiRow cols={4}>
          <KpiCard label="Real weather readings" value={n("NEA_HOURLY")} note="NEA hourly PSI, Jan 2023 to 16 Oct 2026" status="neutral" />
          <KpiCard label="Business records" value={records ? fmtInt(records) : "–"} note="Policyholders · car owners · vehicles · stations" status="neutral" />
          <KpiCard label="Cortex Agent runs" value={n("AGENT_RUNS")} note={`${n("AGENT_STEPS")} tool steps logged · 3 agents`} status="positive" />
          <KpiCard label="Next best action emails" value={n("EMAILS")} note={`Sent by Snowflake to ${emailTo}`} status="positive" />
        </KpiRow>

        <Section title="Architecture" subtitle="Structured data + external weather data → into Snowflake → processed → ML model, semantic views, Cortex Agents → React front end + email"
          right={<Pill label={connected ? "Live counts from SDP_TEAL.DATA" : hosted ? "Counts captured from SDP_TEAL.DATA" : "Snowflake not connected"} tone={connected || hosted ? "good" : "warn"} />}>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 26px minmax(0, 1fr) 26px minmax(0, 1.15fr) 26px minmax(0, 1fr)", alignItems: "stretch" }}>
            <Lane k="source">
              <Node k="source" icon={<Database size={15} />} title="Structured business data"
                text="Policyholders, dealerships and vehicle stock, car owners, petrol stations. One table set per business."
                objects={["INS_CUSTOMER", "AUT_DEALERSHIP · AUT_VEHICLE · AUT_OWNER", "ENE_STATION"]}
                meta={`${n("INS_CUSTOMER")} policyholders · ${n("AUT_OWNER")} car owners · ${n("AUT_VEHICLE")} vehicles · ${n("ENE_STATION")} stations`}
                tag="Synthetic · no personal data" />
              <Node k="source" icon={<CloudSun size={15} />} title="External weather data"
                text="Singapore 24-hour PSI from NEA, today's heavy rain warning, the five flash-flood hotspots and past storms."
                objects={["HAZE_DEMO_DB.RAW.NEA_PSI_HOURLY", "RAIN_WARNING · HOTSPOT · STORM_HISTORY"]}
                meta={`${n("NEA_HOURLY")} hourly readings · ${n("HOTSPOTS")} hotspots · ${n("STORMS")} past storms`}
                tag="PSI is real NEA data" />
            </Lane>
            <Arrow />
            <Lane k="snow">
              <Node k="snow" icon={<Table2 size={15} />} title="Landed and joined"
                text="Hourly PSI rolled up to an island-wide daily series; demand history lined up with the PSI two days earlier."
                objects={["AIR_QUALITY_DAILY", "DEMAND_DAILY"]}
                meta={`${n("AQ_DAYS")} days of air quality · ${n("DEMAND_DAILY")} demand rows`} />
              <Node k="snow" icon={<Workflow size={15} />} title="Processed with SQL"
                text="The haze scenarios (3, 7, 14 days), who is at risk for each choice, and the next best action rules: the first rule that matches, highest risk first."
                objects={["HAZE_PATH", "COHORT", "NBA_RULE", "SCENARIO_SUMMARY"]}
                meta={`${n("COHORT")} cohort rows · ${n("SCENARIO_SUMMARY")} scenario rows`}
                tag="Rules on governed data" />
            </Lane>
            <Arrow />
            <Lane k="ai">
              <Node k="ai" icon={<BrainCircuit size={15} />} title="ML model"
                text="Snowflake ML Forecast, one series per business, with the PSI two days earlier as its input. Extra demand over normal air = the cost of doing nothing."
                objects={["TEAL_HAZE_DEMAND_FORECAST"]}
                meta={`${n("FORECAST_RESULT")} forecast rows · 90% interval`} />
              <Node k="ai" icon={<Database size={15} />} title="Semantic views"
                text="Business names for the tables, joins and metrics, so the agent can ask questions in plain language."
                objects={["SV_TEAL_INSURANCE", "SV_TEAL_AUTOMOTIVE", "SV_TEAL_ENERGY"]} highlight={mine} />
              <Node k="ai" icon={<Bot size={15} />} title="Cortex Agents"
                text="One per business. Cortex Analyst on its semantic view, plus scenario_options, plan_campaign and draft_messages. It stops before send."
                objects={["TEAL_INSURANCE_AGENT", "TEAL_AUTOMOTIVE_AGENT", "TEAL_ENERGY_AGENT"]} highlight={mine}
                meta={`${n("AGENT_RUNS")} runs · ${n("AGENT_STEPS")} steps logged`} />
              <Node k="ai" icon={<Sparkles size={15} />} title="Cortex AI_COMPLETE"
                text="claude-sonnet-4-5 writes the morning brief and every example message. Rules decide; AI writes."
                objects={["BUILD_BRIEF", "DRAFT_MESSAGES · REDRAFT_MESSAGE"]}
                meta={`${n("BRIEFS")} briefs · ${n("DRAFTS")} drafts`} />
            </Lane>
            <Arrow />
            <Lane k="act">
              <Node k="act" icon={<LayoutDashboard size={15} />} title="React front end"
                text="Next.js on Snowflake App Runtime. One state API reads everything; each button calls a procedure."
                objects={["SDP_TEAL.APP.SDP_TEAL", "/api/teal/state · /api/teal/action"]}
                meta={role ? `Runs as ${role}` : undefined} />
              <Node k="act" icon={<Mail size={15} />} title="Email trigger"
                text="Approve & Send emails the next best action and the AI-drafted message, with the full L1–L3 ladder."
                objects={["SYSTEM$SEND_SNOWFLAKE_NOTIFICATION", "TEAL_EMAIL_INT · SEND_NBA_EMAIL"]}
                meta={`To ${emailTo} · ${n("EMAILS")} sent`} tag="Presenter's inbox only" />
              <Node k="act" icon={<Workflow size={15} />} title="Campaign state"
                text="Plans, queues and sends are rows in Snowflake, so the hub and the agent see the same thing."
                objects={["CAMPAIGN · CAMPAIGN_QUEUE", "EMAIL_LOG · AGENT_RUN · AGENT_STEP"]} />
            </Lane>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: "var(--space-4)", padding: "10px 14px", borderRadius: "var(--radius-md)", background: "var(--bg-secondary)", fontSize: 12, color: "var(--text-secondary)" }}>
            <ShieldCheck size={15} style={{ color: "var(--success)", flexShrink: 0 }} />
            <span>Everything runs inside Snowflake{role ? <> as <b style={{ color: "var(--text-primary)" }}>{role}</b></> : null}: the data never leaves, the agent cannot send, the playbook caps the cost, and consent is checked before anyone is messaged.</span>
          </div>
        </Section>

        <Section title="A morning, step by step" subtitle={`${biz.persona.name} · ${biz.name} · 16 Oct 2026`}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: "var(--space-3)" }}>
            <Step n={1} time="05:10" title="Heavy rain warning lands" by="Weather feed" obj="RAIN_WARNING" color={LANE.source.color} />
            <Step n={2} time="05:40" title="Morning brief written" by="Rules decide, AI writes" obj="BUILD_BRIEF → AI_COMPLETE" color={LANE.ai.color} />
            <Step n={3} time={agentAt} title={`Agent prepares ${biz.flood.name}`} by="4 tool calls, about 30 s" obj={`TEAL_${BIZ}_AGENT`} color={LANE.ai.color} />
            <Step n={4} time="08:12" title={`You investigate ${biz.haze.name}`} by="ML forecast → plan → send" obj="PLAN_CAMPAIGN · SEND_CAMPAIGN" color={LANE.snow.color} />
            <Step n={5} time="08:12" title="Email lands in your inbox" by="The next best action" obj="SEND_NBA_EMAIL" color={LANE.act.color} last />
          </div>
        </Section>

        <Section title="Watch the data flow" subtitle={`${biz.name} · pick a path and press play, or step through it · every number is ${hosted ? "captured" : "live"} from SDP_TEAL.DATA`}
          right={<Pill label="Interactive" tone="ai" />}>
          <FlowDiagram biz={biz} />
        </Section>
      </Stack>
    </div>
  );
}

function Lane({ k, children }: { k: LaneKey; children: ReactNode }) {
  const l = LANE[k];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: 10, borderRadius: "var(--radius-md)", background: l.tint, border: `1px solid ${l.color}22`, minWidth: 0 }}>
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.07em", textTransform: "uppercase", color: l.color }}>{l.label}</div>
      {children}
    </div>
  );
}

function Node({ k, icon, title, text, objects, meta, tag, highlight }: {
  k: LaneKey; icon: ReactNode; title: string; text: string; objects: string[]; meta?: string; tag?: string; highlight?: (name: string) => boolean;
}) {
  const l = LANE[k];
  return (
    <div style={{ background: "var(--bg-card)", borderRadius: "var(--radius-sm)", border: "1px solid var(--bg-card-border)", boxShadow: "var(--shadow-sm)", padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
        <span style={{ width: 24, height: 24, borderRadius: 6, display: "inline-flex", alignItems: "center", justifyContent: "center", background: `${l.color}18`, color: l.color, flexShrink: 0 }}>{icon}</span>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--text-primary)" }}>{title}</span>
      </div>
      <div style={{ fontSize: 11, lineHeight: 1.5, color: "var(--text-secondary)" }}>{text}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
        {objects.map((o) => {
          const on = highlight?.(o) ?? false;
          return (
            <span key={o} style={{ fontFamily: MONO, fontSize: 10, color: on ? AGENT_COLOR : "var(--text-primary)", fontWeight: on ? 700 : 500, background: on ? "rgba(124,92,252,0.10)" : "var(--bg-secondary)", borderRadius: 4, padding: "2px 6px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={o}>
              {o}{on ? "  ← this business" : ""}
            </span>
          );
        })}
      </div>
      {meta && <div style={{ fontSize: 10.5, color: l.color, fontWeight: 600, fontFeatureSettings: '"tnum"' }}>{meta}</div>}
      {tag && <div><span style={{ fontSize: 9.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)", border: "1px solid var(--bg-card-border)", borderRadius: 999, padding: "1px 7px" }}>{tag}</span></div>}
    </div>
  );
}

function Arrow() {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center" }} aria-hidden>
      <ArrowRight size={16} style={{ color: "var(--text-muted)" }} />
    </div>
  );
}

function Step({ n, time, title, by, obj, color, last }: { n: number; time: string; title: string; by: string; obj: string; color: string; last?: boolean }) {
  const dot: CSSProperties = { width: 22, height: 22, borderRadius: "50%", background: color, color: "#fff", fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={dot}>{n}</span>
        <span style={{ fontSize: 12, fontWeight: 700, color, fontFeatureSettings: '"tnum"' }}>{time}</span>
        {!last && <span style={{ flex: 1, height: 1, background: "var(--bg-card-border)" }} />}
      </div>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-primary)" }}>{title}</div>
      <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>{by}</div>
      <div style={{ fontFamily: MONO, fontSize: 10, color: "var(--text-muted)" }}>{obj}</div>
    </div>
  );
}
