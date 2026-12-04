"use client";
import { ReactNode, useState } from "react";
import type { AutonomyLevel, RunStatus, StepKind, StepRun } from "@/lib/snowbots/types";
import { AUTONOMY_LABELS, STEP_KIND_LABELS } from "@/lib/snowbots/types";
import { SNOWBOT_STORY } from "@/lib/snowbots/catalog";

export const card: React.CSSProperties = { background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: "var(--radius-md)", padding: "16px 18px", boxShadow: "var(--shadow-sm)" };

const STATUS: Record<string, { label: string; color: string; bg: string }> = {
  succeeded: { label: "Succeeded", color: "#0E8A5F", bg: "rgba(14,138,95,0.10)" },
  succeeded_with_retry: { label: "Succeeded · retry", color: "#B26B00", bg: "rgba(178,107,0,0.10)" },
  awaiting_approval: { label: "Awaiting approval", color: "#1E5FA0", bg: "rgba(30,95,160,0.10)" },
  failed: { label: "Rejected / failed", color: "#C0392B", bg: "rgba(192,57,43,0.10)" },
  running: { label: "Running", color: "#29B5E8", bg: "rgba(41,181,232,0.12)" },
  queued: { label: "Queued", color: "var(--text-muted)", bg: "var(--bg-hover)" },
  ok: { label: "OK", color: "#0E8A5F", bg: "rgba(14,138,95,0.10)" },
  retried: { label: "Retried", color: "#B26B00", bg: "rgba(178,107,0,0.10)" },
  waiting: { label: "Waiting for human", color: "#1E5FA0", bg: "rgba(30,95,160,0.10)" },
  pending: { label: "Pending", color: "var(--text-muted)", bg: "var(--bg-hover)" },
  approved: { label: "Approved", color: "#0E8A5F", bg: "rgba(14,138,95,0.10)" },
  rejected: { label: "Rejected", color: "#C0392B", bg: "rgba(192,57,43,0.10)" },
};

export function StatusPill({ status }: { status: RunStatus | StepRun["status"] | "approved" | "rejected" }) {
  const s = STATUS[status] ?? STATUS.queued;
  return <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10.5, fontWeight: 700, color: s.color, background: s.bg, borderRadius: 10, padding: "2px 8px", whiteSpace: "nowrap" }}>
    {status === "running" && <span className="snowbot-pulse" style={{ width: 6, height: 6, borderRadius: 3, background: s.color }} />}{s.label}
  </span>;
}

const KIND_COLOR: Record<StepKind, string> = { trigger: "#6B7A90", sql: "#1E5FA0", procedure: "#11567F", dmf: "#0E8A5F", ml: "#7D44CF", ai: "#C2185B", gate: "#B26B00", publish: "#29B5E8" };
export function KindBadge({ kind }: { kind: StepKind }) {
  return <span style={{ fontSize: 9.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4, color: KIND_COLOR[kind], border: `1px solid ${KIND_COLOR[kind]}55`, borderRadius: 4, padding: "1px 5px", whiteSpace: "nowrap" }}>{STEP_KIND_LABELS[kind]}</span>;
}

export function AutonomyDial({ value, onChange, compact }: { value: AutonomyLevel; onChange?: (v: AutonomyLevel) => void; compact?: boolean }) {
  return <div style={{ display: "flex", gap: 3 }} title={`${AUTONOMY_LABELS[value].label}: ${AUTONOMY_LABELS[value].desc}`}>
    {([0, 1, 2, 3, 4] as AutonomyLevel[]).map(l => {
      const on = l <= value;
      return <button key={l} disabled={!onChange} onClick={() => onChange?.(l)} title={`${AUTONOMY_LABELS[l].short} ${AUTONOMY_LABELS[l].label} — ${AUTONOMY_LABELS[l].desc}`}
        style={{ cursor: onChange ? "pointer" : "default", border: "none", borderRadius: 4, padding: compact ? "2px 5px" : "3px 7px", fontSize: 10, fontWeight: 700, color: on ? "#fff" : "var(--text-muted)", background: on ? `rgba(41,181,232,${0.35 + l * 0.16})` : "var(--bg-hover)" }}>
        {AUTONOMY_LABELS[l].short}
      </button>;
    })}
    {!compact && <span style={{ fontSize: 11, color: "var(--text-secondary)", marginLeft: 6, alignSelf: "center" }}>{AUTONOMY_LABELS[value].label}</span>}
  </div>;
}

export function SqlBlock({ sql, maxHeight = 220 }: { sql: string; maxHeight?: number }) {
  const [copied, setCopied] = useState(false);
  return <div style={{ position: "relative" }}>
    <pre style={{ margin: 0, fontSize: 11, lineHeight: 1.55, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", background: "rgba(17,86,127,0.06)", border: "1px solid var(--bg-card-border)", borderRadius: 6, padding: "10px 12px", maxHeight, overflow: "auto", whiteSpace: "pre-wrap", color: "var(--text-primary)" }}>{sql}</pre>
    <button onClick={() => { navigator.clipboard?.writeText(sql); setCopied(true); setTimeout(() => setCopied(false), 1200); }}
      style={{ position: "absolute", top: 6, right: 6, fontSize: 10, border: "1px solid var(--bg-card-border)", background: "var(--bg-card)", borderRadius: 4, padding: "2px 6px", cursor: "pointer", color: "var(--text-secondary)" }}>{copied ? "Copied" : "Copy"}</button>
  </div>;
}

export function SimBanner({ children }: { children?: ReactNode }) {
  return <div style={{ fontSize: 11, color: "var(--text-muted)", margin: "4px 0 14px", display: "flex", gap: 6, alignItems: "center" }}>
    <span style={{ fontWeight: 700, color: "var(--accent)" }}>Demo mode:</span>
    {children ?? "runs are simulated from seeded history. Each bot shows the deployable spec (Task, Stream, procedure, guardrail) it compiles to in Snowflake."}
  </div>;
}

export function Modal({ title, onClose, children, width = 820 }: { title: string; onClose: () => void; children: ReactNode; width?: number }) {
  return <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(10,20,35,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
    <div onClick={e => e.stopPropagation()} style={{ ...card, width, maxWidth: "100%", maxHeight: "88vh", overflow: "auto", padding: 22 }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 12 }}>
        <div style={{ fontSize: 15, fontWeight: 700, flex: 1, color: "var(--text-primary)" }}>{title}</div>
        <button onClick={onClose} aria-label="Close" style={{ border: "none", background: "transparent", fontSize: 18, cursor: "pointer", color: "var(--text-muted)" }}>×</button>
      </div>
      {children}
    </div>
  </div>;
}

export function StepList({ steps, showSql = false }: { steps: StepRun[]; showSql?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  return <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
    {steps.map((s, i) => {
      const isOpen = showSql || open === s.stepId;
      return <div key={s.stepId} style={{ border: "1px solid var(--bg-card-border)", borderRadius: 6, padding: "8px 10px", background: s.status === "running" ? "rgba(41,181,232,0.06)" : "transparent", opacity: s.status === "pending" ? 0.5 : 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }} onClick={() => setOpen(open === s.stepId ? null : s.stepId)}>
          <span style={{ fontSize: 11, color: "var(--text-muted)", width: 16 }}>{i + 1}</span>
          <KindBadge kind={s.kind} />
          <span style={{ fontSize: 12.5, fontWeight: 600, flex: 1, color: "var(--text-primary)" }}>{s.label}</span>
          {s.status !== "pending" && <span style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{fmtDur(s.durationMs)}</span>}
          <StatusPill status={s.status} />
        </div>
        {s.result && <div style={{ fontSize: 12, color: "var(--text-secondary)", margin: "4px 0 0 24px" }}>{s.result}</div>}
        {isOpen && s.status !== "pending" && <div style={{ margin: "8px 0 0 24px", display: "flex", flexDirection: "column", gap: 6 }}>
          {(s.before || s.after || s.rows != null) && <div style={{ display: "flex", gap: 14, fontSize: 11, color: "var(--text-secondary)" }}>
            {s.rows != null && <span><b>Rows:</b> {s.rows.toLocaleString("en-US")}</span>}
            {s.before && <span><b>Before:</b> {s.before}</span>}
            {s.after && <span><b>After:</b> {s.after}</span>}
          </div>}
          {(s.reads?.length || s.writes?.length) ? <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
            <b>Lineage:</b> {s.reads?.length ? <>reads {s.reads.join(", ")}</> : null}{s.reads?.length && s.writes?.length ? " · " : ""}{s.writes?.length ? <>writes {s.writes.join(", ")}</> : null}
            {" · "}<a href="/lineage" style={{ color: "var(--accent)" }}>open lineage</a>
          </div> : null}
          <SqlBlock sql={s.sql} maxHeight={160} />
        </div>}
      </div>;
    })}
  </div>;
}

export function fmtDur(ms: number) { const s = Math.round(ms / 1000); return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`; }
export function fmtTime(iso: string) { if (!iso) return "—"; const d = new Date(iso); return d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: SNOWBOT_STORY.timeZone }); }

export function Btn({ children, onClick, primary, disabled, small }: { children: ReactNode; onClick?: () => void; primary?: boolean; disabled?: boolean; small?: boolean }) {
  return <button onClick={onClick} disabled={disabled} style={{ cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.55 : 1, border: primary ? "none" : "1px solid var(--bg-card-border)", background: primary ? "linear-gradient(135deg,#29B5E8,#1E5FA0)" : "var(--bg-card)", color: primary ? "#fff" : "var(--text-primary)", borderRadius: 6, padding: small ? "4px 10px" : "7px 14px", fontSize: small ? 11 : 12, fontWeight: 600, whiteSpace: "nowrap" }}>{children}</button>;
}
