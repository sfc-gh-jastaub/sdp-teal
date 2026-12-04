"use client";
import { useState } from "react";
import { Sparkles, X, Check, XCircle, TrendingUp, TrendingDown } from "lucide-react";

export interface AgentProposal {
  id: string;
  level: "cluster" | "leaf";
  dimensions: Record<string, string>;
  metric: string;
  current_value: number;
  proposed_value: number;
  confidence: number;
  rationale: string;
  status: "pending" | "accepted" | "rejected" | "edited";
  suggestion_type?: { method: "PROBABILISTIC" | "DETERMINISTIC" | "HEURISTIC"; model?: string };
}

interface AgentPanelProps {
  proposals: AgentProposal[];
  onAccept: (id: string) => void;
  onReject: (id: string, reason: string) => void;
  agentName: string;
  phaseName: string;
  forceCollapsed?: boolean;
}

export function AgentPanel({ proposals, onAccept, onReject, agentName, phaseName, forceCollapsed }: AgentPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const isExpanded = expanded && !forceCollapsed;

  const pending = proposals.filter(p => p.status === "pending");
  const accepted = proposals.filter(p => p.status === "accepted");
  const rejected = proposals.filter(p => p.status === "rejected");
  const clusters = pending.filter(p => p.level === "cluster");
  const leaves = pending.filter(p => p.level === "leaf");

  return (
    <div className={`agent-panel custom-scroll ${isExpanded ? "" : "collapsed"}`} onClick={() => !isExpanded && !forceCollapsed && setExpanded(true)}>
      {/* Collapsed: vertical tab with advisor name */}
      {!isExpanded && (
        <div className="agent-panel-tab">
          <span>{forceCollapsed ? "AI Review active" : agentName}</span>
          {pending.length > 0 && <span className="agent-panel-badge">{pending.length}</span>}
        </div>
      )}

      {/* Expanded content */}
      {isExpanded && (
        <>
          {/* Prominent count strip */}
          {pending.length > 0 && (
            <div style={{ background: "#DC2626", padding: "10px 20px", display: "flex", justifyContent: "center", alignItems: "center", gap: 16, flexShrink: 0, borderTopLeftRadius: 12 }}>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 22, fontWeight: 800, color: "#fff", fontFeatureSettings: '"tnum"' }}>{pending.length}</div>
                <div style={{ fontSize: 9, fontWeight: 600, color: "rgba(255,255,255,0.8)", textTransform: "uppercase", letterSpacing: "0.5px" }}>Pending</div>
              </div>
              <div style={{ width: 1, height: 28, background: "rgba(255,255,255,0.3)" }} />
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: "#fff", fontFeatureSettings: '"tnum"' }}>{clusters.length}</div>
                <div style={{ fontSize: 9, fontWeight: 600, color: "rgba(255,255,255,0.8)", textTransform: "uppercase", letterSpacing: "0.5px" }}>Cluster</div>
              </div>
              <div style={{ width: 1, height: 28, background: "rgba(255,255,255,0.3)" }} />
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: "#fff", fontFeatureSettings: '"tnum"' }}>{leaves.length}</div>
                <div style={{ fontSize: 9, fontWeight: 600, color: "rgba(255,255,255,0.8)", textTransform: "uppercase", letterSpacing: "0.5px" }}>Cell</div>
              </div>
            </div>
          )}

          {/* Header — centered advisor name */}
          <div className="agent-panel-header">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ flex: 1 }} />
              <div style={{ textAlign: "center", flex: 3 }}>
                <h3>{agentName}</h3>
                <p>{phaseName}</p>
              </div>
              <div style={{ flex: 1, display: "flex", justifyContent: "flex-end" }}>
                <button
                  onClick={() => setExpanded(false)}
                  style={{ background: "rgba(255,255,255,0.15)", border: "none", borderRadius: "var(--radius-sm)", width: 26, height: 26, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#fff", transition: "background 100ms" }}
                  onMouseOver={e => e.currentTarget.style.background = "rgba(255,255,255,0.25)"}
                  onMouseOut={e => e.currentTarget.style.background = "rgba(255,255,255,0.15)"}
                >
                  <X size={13} />
                </button>
              </div>
            </div>

            {/* Stats strip */}
            <div style={{ display: "flex", justifyContent: "center", gap: 16, marginTop: 10, fontSize: 11, opacity: 0.85 }}>
              <span><strong>{pending.length}</strong> Pending</span>
              <span><strong>{accepted.length}</strong> Accepted</span>
              <span><strong>{rejected.length}</strong> Rejected</span>
            </div>
          </div>

          {/* Proposals list */}
          <div style={{ padding: "8px 0", flex: 1, overflowY: "auto" }}>
            {clusters.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                <h4 style={{ fontSize: 10, textTransform: "uppercase", color: "var(--text-muted)", letterSpacing: "0.8px", fontWeight: 600, padding: "6px 16px" }}>
                  Cluster-Level Proposals ({clusters.length})
                </h4>
                {clusters.map(p => (
                  <ProposalCard key={p.id} proposal={p} onAccept={onAccept} onReject={() => setRejectingId(p.id)} />
                ))}
              </div>
            )}

            {leaves.length > 0 && (
              <div>
                <h4 style={{ fontSize: 10, textTransform: "uppercase", color: "var(--text-muted)", letterSpacing: "0.8px", fontWeight: 600, padding: "6px 16px" }}>
                  Cell-Level Proposals ({leaves.length})
                </h4>
                {leaves.map(p => (
                  <ProposalCard key={p.id} proposal={p} onAccept={onAccept} onReject={() => setRejectingId(p.id)} />
                ))}
              </div>
            )}

            {pending.length === 0 && (
              <div style={{ textAlign: "center", padding: "40px 20px", color: "var(--text-muted)" }}>
                <Sparkles size={28} style={{ margin: "0 auto 10px", opacity: 0.3 }} />
                <p style={{ fontSize: 13 }}>No pending proposals</p>
                <p style={{ fontSize: 11, marginTop: 4 }}>The advisor will surface recommendations as you plan.</p>
              </div>
            )}
          </div>

          {/* Reject reason modal */}
          {rejectingId && (
            <div style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)", WebkitBackdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <div className="glass-card" style={{ width: 360, borderLeft: "none", padding: 24 }}>
                <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 12, color: "var(--text-primary)" }}>Rejection Reason</h4>
                <textarea
                  value={rejectReason}
                  onChange={e => setRejectReason(e.target.value)}
                  placeholder="Why are you rejecting this proposal?"
                  style={{ width: "100%", minHeight: 80, background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: "var(--radius-sm)", padding: 10, color: "var(--text-primary)", fontSize: 13, resize: "vertical", outline: "none" }}
                />
                <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                  <button onClick={() => { onReject(rejectingId, rejectReason); setRejectingId(null); setRejectReason(""); }} className="btn-primary" style={{ flex: 1 }}>Reject</button>
                  <button onClick={() => { setRejectingId(null); setRejectReason(""); }} className="btn-ghost" style={{ flex: 1 }}>Cancel</button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ProposalCard({ proposal, onAccept, onReject }: { proposal: AgentProposal; onAccept: (id: string) => void; onReject: () => void }) {
  const deltaPct = ((proposal.proposed_value - proposal.current_value) / proposal.current_value * 100);
  const deltaStr = deltaPct.toFixed(1);
  const isUp = deltaPct >= 0;
  const dimLabel = Object.values(proposal.dimensions).join(" / ");

  return (
    <div className="proposal-card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>{dimLabel}</div>
          <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 1 }}>
            {proposal.level === "cluster" ? "Cluster" : "Cell"} — {proposal.metric}
          </div>
        </div>
        <span className={`proposal-delta ${isUp ? "up" : "down"}`}>
          {isUp ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
          {isUp ? "+" : ""}{deltaStr}%
        </span>
      </div>

      <p style={{ fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.5, marginBottom: 8 }}>{proposal.rationale}</p>

      <div className="confidence-bar">
        <div className="confidence-bar-fill" style={{ width: `${proposal.confidence * 100}%` }} />
      </div>
      <div style={{ fontSize: 10, color: "var(--text-muted)", textAlign: "right", marginTop: 3, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        {proposal.suggestion_type && (
          <span style={{
            fontSize: 9,
            fontWeight: 600,
            padding: "1px 5px",
            borderRadius: 3,
            background: proposal.suggestion_type.method === "PROBABILISTIC" ? "rgba(139,92,246,0.15)" : proposal.suggestion_type.method === "DETERMINISTIC" ? "rgba(59,130,246,0.15)" : "rgba(245,158,11,0.15)",
            color: proposal.suggestion_type.method === "PROBABILISTIC" ? "#8B5CF6" : proposal.suggestion_type.method === "DETERMINISTIC" ? "#3B82F6" : "#F59E0B",
          }}>
            {proposal.suggestion_type.method === "PROBABILISTIC" ? "ML" : proposal.suggestion_type.method === "DETERMINISTIC" ? "Rule" : "Heuristic"}
            {proposal.suggestion_type.model && ` · ${proposal.suggestion_type.model}`}
          </span>
        )}
        <span>{(proposal.confidence * 100).toFixed(0)}% confidence</span>
      </div>

      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
        <button
          onClick={() => onAccept(proposal.id)}
          className="btn-primary"
          style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 4, padding: "6px 0", fontSize: 11, borderRadius: "var(--radius-sm)" }}
        >
          <Check size={12} /> Accept
        </button>
        <button
          onClick={onReject}
          className="btn-ghost"
          style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 4, padding: "6px 0", fontSize: 11, borderRadius: "var(--radius-sm)" }}
        >
          <XCircle size={12} /> Reject
        </button>
      </div>
    </div>
  );
}
