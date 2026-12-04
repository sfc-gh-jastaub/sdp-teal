"use client";

// Stage rail for the campaign flows, styled like the original SDP CompactStepper: a slim grey bar,
// 18px numbered circles (green when done, accent when active), the stage label and its key number
// on the right ("7 days", "High · 2,300"). Who runs each stage (Agent / You) is shown only when a
// flow mixes the two. size="full" adds a detail line per stage (time, tool, ran as) for the agent
// replay. Agent stages use the AI presence colour (--ai-spark).
import Link from "next/link";
import { Bot, User } from "lucide-react";
import { AGENT_COLOR } from "@/components/insureme/ui";

type StageState = "done" | "active" | "waiting";
type StageRole = "Agent" | "You";

export interface StageRailItem {
  label: string;
  by: StageRole;
  href?: string;
  time?: string;
  tool?: string;
  keyNumber?: string | number;
  ranAs?: string;
}

export function StageRail({ stages, active, size = "compact" }: { stages: StageRailItem[]; active: number; size?: "compact" | "full" }) {
  const full = size === "full";
  const mixed = new Set(stages.map((stage) => stage.by)).size > 1;
  return (
    <div style={{ display: "flex", alignItems: "stretch", gap: 2, padding: "6px 8px", background: "var(--bg-secondary)", borderRadius: "var(--radius-sm)" }}>
      {stages.map((stage, index) => {
        const step = index + 1;
        const state: StageState = step < active ? "done" : step === active ? "active" : "waiting";
        const circleBg = state === "done" ? "var(--success)" : state === "active" ? "var(--accent)" : "var(--bg-hover)";
        const circleColor = state === "waiting" ? "var(--text-muted)" : "#fff";
        const agent = stage.by === "Agent";
        const RoleIcon = agent ? Bot : User;
        const body = (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
              <span style={{ width: 18, height: 18, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 700, background: circleBg, color: circleColor, flexShrink: 0 }}>
                {state === "done" ? "✓" : step}
              </span>
              <span style={{ fontSize: 11, fontWeight: state === "active" ? 700 : 600, color: state === "waiting" ? "var(--text-muted)" : "var(--text-primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {stage.label}
              </span>
              {mixed && (
                <span title={agent ? "Done by the agent" : "Done by you"} style={{ display: "inline-flex", alignItems: "center", gap: 3, font: "var(--font-caption)", fontWeight: 600, color: agent ? AGENT_COLOR : "var(--text-muted)", flexShrink: 0, ...(full ? { marginLeft: "auto" } : {}) }}>
                  <RoleIcon size={10} /> {full ? stage.by : null}
                </span>
              )}
              {!full && stage.keyNumber != null && (
                <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, color: state === "waiting" ? "var(--text-muted)" : "var(--text-primary)", fontFeatureSettings: '"tnum"', whiteSpace: "nowrap", flexShrink: 0 }}>
                  {stage.keyNumber}
                </span>
              )}
            </div>
            {full && (stage.time || stage.tool || stage.keyNumber != null) ? (
              <div style={{ marginTop: 4, paddingLeft: 24, font: "var(--font-caption)", color: "var(--text-muted)" }}>
                {stage.keyNumber != null ? <div style={{ fontWeight: 700, color: "var(--text-primary)", fontFeatureSettings: '"tnum"' }}>{stage.keyNumber}</div> : null}
                {(stage.time || stage.tool) ? <div>{[stage.time, stage.tool].filter(Boolean).join(" · ")}</div> : null}
                {stage.ranAs ? <div>as {stage.ranAs}</div> : null}
              </div>
            ) : null}
          </>
        );
        const style: React.CSSProperties = {
          display: "block", flex: 1, minWidth: 0, padding: full ? "6px 10px" : "4px 10px", borderRadius: 6, textDecoration: "none",
          background: state === "active" ? "rgba(30,95,160,0.08)" : "transparent",
        };
        return stage.href
          ? <Link key={stage.label} href={stage.href} style={style}>{body}</Link>
          : <div key={stage.label} style={style}>{body}</div>;
      })}
    </div>
  );
}
