"use client";
import { useState } from "react";
import { ChevronDown, X } from "lucide-react";

interface AgentMemoryEntry {
  agent_name: string;
  dimension_primary: string;
  proposals_total: number;
  proposals_accepted: number;
  proposals_rejected: number;
  avg_edit_magnitude: number;
  common_rejection_reason: string;
  acceptance_rate: number;
}

// CUSTOMIZE: Replace agent names and dimensions during Phase 4C generation.
// Data is inline (not fetched) because SPCS ingress auth intercepts client-side API calls.
const AGENT_MEMORY: AgentMemoryEntry[] = [
  { agent_name: "New Business & Premium Agent", dimension_primary: "Health & Protection", proposals_total: 18, proposals_accepted: 14, proposals_rejected: 4, avg_edit_magnitude: 3.2, common_rejection_reason: "Magnitude too aggressive", acceptance_rate: 77.8 },
  { agent_name: "New Business & Premium Agent", dimension_primary: "Participating Savings", proposals_total: 12, proposals_accepted: 11, proposals_rejected: 1, avg_edit_magnitude: 1.8, common_rejection_reason: "Timing premature", acceptance_rate: 91.7 },
  { agent_name: "New Business & Premium Agent", dimension_primary: "Non-Par & Linked Savings", proposals_total: 15, proposals_accepted: 9, proposals_rejected: 6, avg_edit_magnitude: 5.1, common_rejection_reason: "Data not yet available", acceptance_rate: 60.0 },
  { agent_name: "Claims & Medical Cost Agent", dimension_primary: "Health & Protection", proposals_total: 10, proposals_accepted: 9, proposals_rejected: 1, avg_edit_magnitude: 2.0, common_rejection_reason: "Already captured in plan", acceptance_rate: 90.0 },
  { agent_name: "Claims & Medical Cost Agent", dimension_primary: "Eastspring Asset Management", proposals_total: 8, proposals_accepted: 7, proposals_rejected: 1, avg_edit_magnitude: 1.5, common_rejection_reason: "Market conditions changed", acceptance_rate: 87.5 },
  { agent_name: "Agency Productivity Agent", dimension_primary: "Health & Protection", proposals_total: 14, proposals_accepted: 8, proposals_rejected: 6, avg_edit_magnitude: 4.8, common_rejection_reason: "Magnitude too aggressive", acceptance_rate: 57.1 },
  { agent_name: "Agency Productivity Agent", dimension_primary: "Non-Par & Linked Savings", proposals_total: 9, proposals_accepted: 6, proposals_rejected: 3, avg_edit_magnitude: 3.5, common_rejection_reason: "Market conditions changed", acceptance_rate: 66.7 },
  { agent_name: "Agency Productivity Agent", dimension_primary: "Eastspring Asset Management", proposals_total: 7, proposals_accepted: 3, proposals_rejected: 4, avg_edit_magnitude: 6.2, common_rejection_reason: "Data not yet available", acceptance_rate: 42.9 },
];

export function AgentMemoryCard() {
  const [expanded, setExpanded] = useState(false);
  const memory = AGENT_MEMORY;

  const byAgent: Record<string, AgentMemoryEntry[]> = {};
  memory.forEach(m => {
    if (!byAgent[m.agent_name]) byAgent[m.agent_name] = [];
    byAgent[m.agent_name].push(m);
  });

  const agentSummary = Object.entries(byAgent).map(([name, entries]) => {
    const totalAccepted = entries.reduce((s, e) => s + e.proposals_accepted, 0);
    const totalProposals = entries.reduce((s, e) => s + e.proposals_total, 0);
    const rate = totalProposals > 0 ? Math.round((totalAccepted / totalProposals) * 100) : 0;
    return { name, rate, total: totalProposals, entries };
  });

  return (
    <>
      <div className="card expandable-card" style={{ padding: "1rem 1.25rem", cursor: "pointer" }} onClick={() => setExpanded(true)}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h4 style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", textTransform: "uppercase" }}>Agent Memory & Learning</h4>
          <ChevronDown size={14} style={{ color: "var(--text-muted)" }} />
        </div>
        <div style={{ display: "flex", gap: 16 }}>
          {agentSummary.map(a => (
            <div key={a.name}>
              <span style={{ fontSize: 10, color: "var(--text-muted)", display: "block" }}>{a.name}</span>
              <span style={{ fontSize: 16, fontWeight: 700, color: a.rate >= 70 ? "var(--accent)" : a.rate >= 50 ? "var(--warning)" : "var(--error)" }}>{a.rate}%</span>
              <span style={{ fontSize: 10, color: "var(--text-muted)", display: "block" }}>accept rate</span>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 8, padding: "4px 8px", background: "rgba(41,181,232,0.08)", borderRadius: 4, display: "inline-block" }}>
          <span style={{ fontSize: 9, color: "var(--accent)", fontWeight: 600 }}>Powered by Cortex Agents + Hybrid Tables</span>
        </div>
      </div>

      {expanded && (
        <>
          <div onClick={() => setExpanded(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 60 }} />
          <div style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: 720, maxHeight: "80vh", background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 12, zIndex: 65, display: "flex", flexDirection: "column", overflow: "hidden" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1rem 1.5rem", borderBottom: "1px solid var(--bg-card-border)" }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)" }}>Agent Memory & Continuous Learning</h3>
                <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>Rolling 90-day decision memory per agent × dimension</p>
              </div>
              <button onClick={() => setExpanded(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}><X size={18} /></button>
            </div>
            <div style={{ padding: "0.75rem 1.5rem", borderBottom: "1px solid var(--bg-card-border)", background: "rgba(41,181,232,0.04)" }}>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <span style={{ fontSize: 10, padding: "3px 8px", borderRadius: 4, background: "rgba(41,181,232,0.12)", color: "var(--accent)", fontWeight: 600 }}>Cortex Agents (multi-agent orchestration)</span>
                <span style={{ fontSize: 10, padding: "3px 8px", borderRadius: 4, background: "rgba(41,181,232,0.12)", color: "var(--accent)", fontWeight: 600 }}>Hybrid Tables (low-latency decision writes)</span>
                <span style={{ fontSize: 10, padding: "3px 8px", borderRadius: 4, background: "rgba(41,181,232,0.12)", color: "var(--accent)", fontWeight: 600 }}>Dynamic Tables (rolling aggregation)</span>
              </div>
              <p style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 6 }}>Each accept/reject/edit decision is recorded. Dynamic Tables compute rolling acceptance rates, calibrating agent confidence for future proposals.</p>
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: "1rem 1.5rem" }}>
              {agentSummary.map(agent => (
                <div key={agent.name} style={{ marginBottom: 20 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                    <h4 style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>{agent.name}</h4>
                    <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 4, background: agent.rate >= 70 ? "rgba(41,181,232,0.12)" : agent.rate >= 50 ? "rgba(245,158,11,0.12)" : "rgba(239,68,68,0.12)", color: agent.rate >= 70 ? "var(--accent)" : agent.rate >= 50 ? "var(--warning)" : "var(--error)", fontWeight: 600 }}>
                      {agent.rate >= 70 ? "Well-Calibrated" : agent.rate >= 50 ? "Learning" : "Under-Performing"}
                    </span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)", marginLeft: "auto" }}>{agent.rate}% overall</span>
                  </div>
                  <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                        <th style={{ textAlign: "left", padding: "6px 8px", color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Dimension</th>
                        <th style={{ textAlign: "right", padding: "6px 8px", color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Proposals</th>
                        <th style={{ textAlign: "right", padding: "6px 8px", color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Accept Rate</th>
                        <th style={{ textAlign: "right", padding: "6px 8px", color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Avg Edit</th>
                        <th style={{ textAlign: "left", padding: "6px 8px", color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Top Rejection Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {agent.entries.map(e => (
                        <tr key={e.dimension_primary} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                          <td style={{ padding: "6px 8px", color: "var(--text-primary)" }}>{e.dimension_primary}</td>
                          <td style={{ textAlign: "right", padding: "6px 8px", color: "var(--text-secondary)" }}>{e.proposals_total}</td>
                          <td style={{ textAlign: "right", padding: "6px 8px", fontWeight: 600, color: e.acceptance_rate >= 70 ? "var(--accent)" : e.acceptance_rate >= 50 ? "var(--warning)" : "var(--error)" }}>{e.acceptance_rate.toFixed(0)}%</td>
                          <td style={{ textAlign: "right", padding: "6px 8px", color: "var(--text-secondary)" }}>±{e.avg_edit_magnitude}%</td>
                          <td style={{ padding: "6px 8px", color: "var(--text-muted)", fontSize: 11 }}>{e.common_rejection_reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}
