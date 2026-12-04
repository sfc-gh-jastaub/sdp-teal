"use client";
import { useState } from "react";

// Workflow approval table with status badges and action buttons
// Supports: submit, review, challenge, approve, reject

export type WorkflowStatus = "DRAFT" | "SUBMITTED" | "IN_REVIEW" | "CHALLENGED" | "APPROVED" | "REJECTED" | "ESCALATED";

export interface WorkflowItem {
  id: number;
  module: string;
  versionName: string;
  submittedBy: string;
  submittedAt: string;
  status: WorkflowStatus;
  reviewer?: string;
  reviewedAt?: string;
  comment?: string;
}

interface WorkflowTableProps {
  items: WorkflowItem[];
  currentUser: string;
  onApprove?: (id: number, comment: string) => void;
  onChallenge?: (id: number, comment: string) => void;
  onReject?: (id: number, comment: string) => void;
}

const STATUS_CONFIG: Record<WorkflowStatus, { color: string; bg: string; label: string }> = {
  DRAFT: { color: "var(--text-muted)", bg: "var(--bg-secondary)", label: "Draft" },
  SUBMITTED: { color: "#3b82f6", bg: "rgba(59,130,246,0.1)", label: "Submitted" },
  IN_REVIEW: { color: "var(--warning)", bg: "rgba(245,158,11,0.1)", label: "In Review" },
  CHALLENGED: { color: "#f97316", bg: "rgba(249,115,22,0.1)", label: "Challenged" },
  APPROVED: { color: "var(--accent)", bg: "rgba(41,181,232,0.1)", label: "Approved" },
  REJECTED: { color: "var(--error)", bg: "rgba(239,68,68,0.1)", label: "Rejected" },
  ESCALATED: { color: "var(--error)", bg: "rgba(239,68,68,0.1)", label: "Escalated" },
};

export function WorkflowTable({ items, currentUser, onApprove, onChallenge, onReject }: WorkflowTableProps) {
  const [comments, setComments] = useState<Record<number, string>>({});
  const getComment = (id: number) => comments[id] || "";
  const setComment = (id: number, v: string) => setComments(prev => ({ ...prev, [id]: v }));

  const StatusBadge = ({ status }: { status: WorkflowStatus }) => {
    const cfg = STATUS_CONFIG[status];
    return (
      <span style={{ display: "inline-flex", alignItems: "center", padding: "3px 10px", borderRadius: "12px", fontSize: "11px", fontWeight: 600, color: cfg.color, backgroundColor: cfg.bg }}>
        {cfg.label}
      </span>
    );
  };

  return (
    <div style={{ border: "1px solid var(--bg-card-border)", borderRadius: "8px", overflow: "hidden", backgroundColor: "var(--bg-card)" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--bg-card-border)", backgroundColor: "var(--bg-secondary)" }}>
            <th style={{ padding: "10px 16px", textAlign: "left", fontWeight: 600, color: "var(--text-secondary)" }}>Module</th>
            <th style={{ padding: "10px 12px", textAlign: "left", fontWeight: 600, color: "var(--text-secondary)" }}>Version</th>
            <th style={{ padding: "10px 12px", textAlign: "left", fontWeight: 600, color: "var(--text-secondary)" }}>Submitted By</th>
            <th style={{ padding: "10px 12px", textAlign: "left", fontWeight: 600, color: "var(--text-secondary)" }}>Date</th>
            <th style={{ padding: "10px 12px", textAlign: "center", fontWeight: 600, color: "var(--text-secondary)" }}>Status</th>
            <th style={{ padding: "10px 12px", textAlign: "right", fontWeight: 600, color: "var(--text-secondary)" }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const canReview = (item.status === "SUBMITTED" || item.status === "IN_REVIEW") && item.reviewer === currentUser;
            return (
              <tr key={item.id} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                <td style={{ padding: "10px 16px", fontWeight: 500, color: "var(--text-primary)" }}>{item.module}</td>
                <td style={{ padding: "10px 12px", color: "var(--text-secondary)" }}>{item.versionName}</td>
                <td style={{ padding: "10px 12px", color: "var(--text-secondary)" }}>{item.submittedBy}</td>
                <td style={{ padding: "10px 12px", color: "var(--text-muted)", fontSize: "12px" }}>{item.submittedAt}</td>
                <td style={{ padding: "10px 12px", textAlign: "center" }}><StatusBadge status={item.status} /></td>
                <td style={{ padding: "10px 12px", textAlign: "right" }}>
                  {canReview && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
                      <input
                        value={getComment(item.id)}
                        onChange={e => setComment(item.id, e.target.value)}
                        placeholder="Add comment..."
                        style={{ width: 140, fontSize: 10, padding: "3px 6px", border: "1px solid var(--bg-card-border)", borderRadius: 4, color: "var(--text-secondary)", background: "var(--bg-secondary)" }}
                      />
                      <div style={{ display: "flex", gap: "4px" }}>
                        <button onClick={() => { onApprove?.(item.id, getComment(item.id)); setComment(item.id, ""); }} style={{ background: "none", border: "1px solid var(--accent)", borderRadius: "4px", color: "var(--accent)", fontSize: "11px", padding: "3px 8px", cursor: "pointer" }}>✓</button>
                        <button onClick={() => { onChallenge?.(item.id, getComment(item.id)); setComment(item.id, ""); }} style={{ background: "none", border: "1px solid var(--warning)", borderRadius: "4px", color: "var(--warning)", fontSize: "11px", padding: "3px 8px", cursor: "pointer" }}>?</button>
                        <button onClick={() => { onReject?.(item.id, getComment(item.id)); setComment(item.id, ""); }} style={{ background: "none", border: "1px solid var(--error)", borderRadius: "4px", color: "var(--error)", fontSize: "11px", padding: "3px 8px", cursor: "pointer" }}>✗</button>
                      </div>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
