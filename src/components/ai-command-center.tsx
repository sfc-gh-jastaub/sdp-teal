"use client";

import { Brain } from "lucide-react";
import { useInsureMe } from "@/lib/insureme/client";

interface PreparedRow {
  ts: string;
  step: string;
  detail: string;
}

interface DecisionRow {
  status: "OPEN" | "DONE";
}

interface CockpitResponse {
  prepared: PreparedRow[];
  decisions: DecisionRow[];
}

export function AICommandCenter({ query }: { query: string }) {
  const { data } = useInsureMe<CockpitResponse>(`/api/insureme/cockpit?${query}`);
  const prepared = data?.prepared ?? [];
  const decisions = data?.decisions ?? [];
  const agentRuns = prepared.filter((row) => row.step.toLowerCase().includes("agent")).length;
  const waiting = decisions.filter((row) => row.status === "OPEN").length;

  return (
    <div>
      <div
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "12px 16px",
          background: "var(--bg-secondary)",
          border: "1px solid var(--bg-card-border)",
          borderRadius: 8,
          color: "var(--text-primary)",
        }}
      >
        <Brain size={16} style={{ color: "var(--accent)" }} />
        <span style={{ fontSize: 13, fontWeight: 600 }}>AI Command Centre</span>
        <span style={{ fontSize: 11, color: "var(--text-muted)", marginLeft: 8 }}>
          Agents: 2 · Agent runs today: {agentRuns} · Decisions waiting: {waiting}
        </span>
      </div>
    </div>
  );
}