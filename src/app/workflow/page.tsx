"use client";
import { useState, useMemo } from "react";
import { useApp } from "@/lib/context";
import { CONFIG } from "@/lib/industry-config-data";
import { usePlanning } from "@/lib/planning-context";
import { DimensionSelectors } from "@/components/dimension-selectors";
import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { Sparkles, ChevronDown, ChevronRight, Lock, Unlock, Bell, AlertTriangle, CheckCircle, Clock, Users, ArrowRight, MessageSquare, Shield } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, ReferenceLine, LineChart, Line, CartesianGrid } from "recharts";
import { LineageCorner } from "@/components/lineage/lineage-panel";

// ═══════════════════════════════════════════════════════════════
// WORKFLOW & APPROVALS — CFO Command Center
// 8 sections across 5 tabs: Cycle, Submissions, Locks, Analytics, Notifications
// ═══════════════════════════════════════════════════════════════

// ─── SHARED MOCK DATA ─────────────────────────────────────────

const TODAY = "2026-08-15";
const TODAY_DAY = 46; // Aug 15 relative to Jul 1 (day 0)

const BRANDS = CONFIG.dimensions.secondary.values.slice(0, 6);
const ENTITIES = CONFIG.dimensions.primary.values.slice(0, 3);
const MODULES = ["Revenue", "OpEx", "COGS", "Headcount", "CapEx"];

type WfStatus = "DRAFT" | "SUBMITTED" | "IN_REVIEW" | "APPROVED" | "CHALLENGED" | "REJECTED" | "ESCALATED";
const STATUS_CFG: Record<WfStatus, { color: string; bg: string; label: string }> = {
  DRAFT: { color: "var(--text-muted)", bg: "var(--bg-secondary)", label: "Draft" },
  SUBMITTED: { color: "#3b82f6", bg: "rgba(59,130,246,0.1)", label: "Submitted" },
  IN_REVIEW: { color: "#f59e0b", bg: "rgba(245,158,11,0.1)", label: "In Review" },
  CHALLENGED: { color: "#f97316", bg: "rgba(249,115,22,0.1)", label: "Challenged" },
  APPROVED: { color: "#10b981", bg: "rgba(16,185,129,0.1)", label: "Approved" },
  REJECTED: { color: "#ef4444", bg: "rgba(239,68,68,0.1)", label: "Rejected" },
  ESCALATED: { color: "#ef4444", bg: "rgba(239,68,68,0.1)", label: "Escalated" },
};
const Badge = ({ status }: { status: WfStatus }) => {
  const c = STATUS_CFG[status];
  return <span style={{ display: "inline-flex", alignItems: "center", padding: "2px 8px", borderRadius: 10, fontSize: 10, fontWeight: 600, color: c.color, background: c.bg }}>{c.label}</span>;
};
const SeverityDot = ({ level }: { level: "pass" | "warn" | "fail" }) => {
  const colors = { pass: "#10b981", warn: "#f59e0b", fail: "#ef4444" };
  return <span style={{ width: 8, height: 8, borderRadius: "50%", background: colors[level], display: "inline-block", flexShrink: 0 }} />;
};

// Section 1: Planning Cycle phases (day 0 = Jul 1)
// Q3 Reforecast track: Jul-Sep | AOP track: Sep-Oct
type CycleStatus = "complete" | "in_progress" | "overdue" | "upcoming";
const CYCLE_PHASES: { phase: string; owner: string; start: number; end: number; pct: number; status: CycleStatus; cycle: string }[] = [
  { phase: "Revenue Plans", owner: "Revenue Lead", start: 0, end: 21, pct: 100, status: "complete", cycle: "Q3 Reforecast" },
  { phase: "Cost Plans", owner: "Cost & Ops Lead", start: 7, end: 28, pct: 100, status: "complete", cycle: "Q3 Reforecast" },
  { phase: "Headcount", owner: "HR Director", start: 14, end: 39, pct: 72, status: "in_progress", cycle: "Q3 Reforecast" },
  { phase: "Consolidation", owner: "FP&A Director", start: 35, end: 49, pct: 0, status: "upcoming", cycle: "Q3 Reforecast" },
  { phase: "Board Review", owner: "CFO", start: 49, end: 64, pct: 0, status: "upcoming", cycle: "Q3 Reforecast" },
  { phase: "Target Setting", owner: "CFO", start: 77, end: 107, pct: 0, status: "upcoming", cycle: "AOP FY2027" },
];

// Section 2: Entity x Module completion
const COMPLETION_GRID: Record<string, Record<string, number>> = {
  "Prudential Hong Kong Ltd":   { Revenue: 3, OpEx: 2, COGS: 3, Headcount: 1, CapEx: 2 },
  "Prudential Singapore Pte Ltd":  { Revenue: 3, OpEx: 1, COGS: 2, Headcount: 0, CapEx: 1 },
  "Prudential Malaysia Bhd":    { Revenue: 2, OpEx: 1, COGS: 1, Headcount: 0, CapEx: 0 },
};
const COMPLETION_LABELS = ["Draft", "Submitted", "In Review", "Approved"];
const COMPLETION_COLORS = ["#64748b", "#3b82f6", "#f59e0b", "#10b981"];

// Section 3: AI Pre-Screen checks
interface PreScreenCheck {
  submission: string; module: string; severity: "pass" | "warn" | "fail";
  rule: string; detail: string; action: string; confidence: number;
}
const AI_CHECKS: PreScreenCheck[] = [
  { submission: "FY26 Q3 Reforecast", module: "Revenue", severity: "pass", rule: "Variance vs Target", detail: "Revenue variance +2.1% — within 5% threshold.", action: "No action required.", confidence: 96 },
  { submission: "FY26 H2 Cost Update", module: "COGS", severity: "pass", rule: "Historical Growth Rate", detail: "COGS growth +3.8% — within 2-sigma of 3yr trend.", action: "No action required.", confidence: 94 },
  { submission: "FY26 APAC Expansion", module: "Headcount", severity: "pass", rule: "FTE vs Revenue Ratio", detail: "FTE/Revenue ratio 0.78 per USD 100M — consistent with group benchmark.", action: "No action required.", confidence: 91 },
  { submission: "FY26 OpEx Reallocation", module: "OpEx", severity: "fail", rule: "Variance vs Target > 15%", detail: "Discretionary spend +18% vs AOP not supported by historical returns. OpEx/Revenue ratio jumps from 3.2% to 3.8%.", action: "Request incremental revenue bridge before approval.", confidence: 88 },
  { submission: "Growth CapEx Programme", module: "CapEx", severity: "warn", rule: "Missing Driver Assumptions", detail: "Project-level payback assumptions missing for 12 of 35 projects. Aggregated IRR looks healthy at 22% but granular data incomplete.", action: "Request project-level business cases before approval.", confidence: 82 },
  { submission: "Capacity CapEx", module: "CapEx", severity: "warn", rule: "FX Rate Stale > 7 days", detail: "Planning FX rate is 9 days old; current spot is 1.6% higher. Impact: USD 12M additional CapEx if rate updated.", action: "Refresh FX assumptions before approval.", confidence: 85 },
  { submission: "FY26 Q3 Reforecast", module: "COGS", severity: "pass", rule: "Intercompany Match", detail: "IC eliminations balance within USD 0.2M tolerance.", action: "No action required.", confidence: 97 },
  { submission: "FY26 Target Cascade", module: "Targets", severity: "pass", rule: "Cascade Sum Check", detail: "Brand allocations sum to 100.0%. Entity sub-allocations reconcile.", action: "No action required.", confidence: 99 },
];

// Section 4: Enhanced submissions
interface Submission {
  id: number; module: string; version: string; submittedBy: string; submittedAt: string; dueDate: string;
  status: WfStatus; reviewer: string; approvalLevel: "L1" | "L2" | "L3"; currentLevel: number;
  variancePct: number; aiRisk: "pass" | "warn" | "fail"; entity: string; comment?: string; reviewedAt?: string;
}
const SUBMISSIONS: Submission[] = [
  { id: 1, module: "Revenue", version: "FY26 Q3 Reforecast", submittedBy: "Revenue Lead", submittedAt: "2026-07-28", dueDate: "2026-08-05", status: "SUBMITTED", reviewer: "Regional FD", approvalLevel: "L2", currentLevel: 1, variancePct: 2.1, aiRisk: "pass", entity: "Prudential Hong Kong Ltd" },
  { id: 2, module: "COGS", version: "FY26 H2 Cost Update", submittedBy: "Cost & Ops Lead", submittedAt: "2026-07-25", dueDate: "2026-08-02", status: "IN_REVIEW", reviewer: "Ben Bulmer, Chief Financial Officer", approvalLevel: "L3", currentLevel: 2, variancePct: 3.8, aiRisk: "pass", entity: "Prudential Hong Kong Ltd", comment: "Reviewing sourcing index assumptions" },
  { id: 3, module: "Headcount", version: "FY26 Growth Hiring Plan", submittedBy: "HR Director", submittedAt: "2026-07-22", dueDate: "2026-07-30", status: "APPROVED", reviewer: "Ben Bulmer, Chief Financial Officer", approvalLevel: "L3", currentLevel: 3, variancePct: 5.2, aiRisk: "pass", entity: "Prudential Singapore Pte Ltd", reviewedAt: "2026-07-24", comment: "Approved — aligned with growth strategy" },
  { id: 4, module: "OpEx", version: "FY26 OpEx Reallocation", submittedBy: "FP&A Director", submittedAt: "2026-07-20", dueDate: "2026-07-28", status: "CHALLENGED", reviewer: "Ben Bulmer, Chief Financial Officer", approvalLevel: "L3", currentLevel: 2, variancePct: 18.4, aiRisk: "fail", entity: "Prudential Hong Kong Ltd", comment: "Discretionary spend increase not supported by returns data" },
  { id: 5, module: "CapEx", version: "Growth CapEx Programme", submittedBy: "Cost & Ops Lead", submittedAt: "2026-08-01", dueDate: "2026-08-10", status: "SUBMITTED", reviewer: "VP Finance", approvalLevel: "L2", currentLevel: 1, variancePct: 8.5, aiRisk: "warn", entity: "Prudential Singapore Pte Ltd" },
  { id: 6, module: "CapEx", version: "Capacity CapEx", submittedBy: "FP&A Director", submittedAt: "2026-08-03", dueDate: "2026-08-12", status: "SUBMITTED", reviewer: "Regional FD", approvalLevel: "L2", currentLevel: 1, variancePct: 6.2, aiRisk: "warn", entity: "Prudential Malaysia Bhd" },
  { id: 7, module: "Targets", version: "FY26 Target Cascade Final", submittedBy: "Ben Bulmer, Chief Financial Officer", submittedAt: "2026-07-15", dueDate: "2026-07-15", status: "APPROVED", reviewer: "Ben Bulmer, Chief Financial Officer", approvalLevel: "L3", currentLevel: 3, variancePct: 0, aiRisk: "pass", entity: "Prudential Hong Kong Ltd", reviewedAt: "2026-07-15", comment: "Self-approved — CFO authority" },
  { id: 8, module: "Revenue", version: "Online Channel Uplift", submittedBy: "Revenue Lead", submittedAt: "2026-08-10", dueDate: "2026-08-18", status: "DRAFT", reviewer: "", approvalLevel: "L1", currentLevel: 0, variancePct: 4.5, aiRisk: "pass", entity: "Prudential Hong Kong Ltd" },
];

// Section 5: Audit trail for approval flow
const AUDIT_TRAIL: Record<number, { ts: string; actor: string; action: string }[]> = {
  1: [
    { ts: "2026-07-28 09:14", actor: "Revenue Lead", action: "Submitted FY26 Q3 Reforecast for approval" },
    { ts: "2026-07-28 11:30", actor: "AI Pre-Screen", action: "2 checks passed, 0 flags. Variance +2.1% within threshold." },
    { ts: "2026-07-29 08:45", actor: "Regional FD", action: "L1 review started" },
  ],
  2: [
    { ts: "2026-07-25 14:20", actor: "Cost & Ops Lead", action: "Submitted FY26 H2 Cost Update" },
    { ts: "2026-07-25 16:00", actor: "AI Pre-Screen", action: "All checks passed. COGS growth +3.8% within normal range." },
    { ts: "2026-07-26 09:00", actor: "Regional FD", action: "L1 approved — escalated to L2" },
    { ts: "2026-07-28 10:15", actor: "Ben Bulmer, Chief Financial Officer", action: "L2 review in progress. Comment: Reviewing sourcing index assumptions." },
  ],
  4: [
    { ts: "2026-07-20 11:30", actor: "FP&A Director", action: "Submitted FY26 OpEx Reallocation" },
    { ts: "2026-07-20 14:00", actor: "AI Pre-Screen", action: "1 FAIL: Discretionary spend +18% vs AOP. OpEx/Revenue ratio jumps to 3.8%." },
    { ts: "2026-07-21 09:00", actor: "Regional FD", action: "L1 approved with note: 'Flagging AI concern to CFO'" },
    { ts: "2026-07-22 08:00", actor: "Ben Bulmer, Chief Financial Officer", action: "CHALLENGED: Discretionary spend increase not supported by returns data. Provide incremental revenue bridge." },
  ],
};

// Section 6: Period locks
type LockStatus = "locked" | "locked_actuals" | "open" | "pending";
const PERIOD_LOCKS: Record<string, Record<string, { status: LockStatus; lockedBy?: string; lockedAt?: string; reason?: string }>> = {
  "Prudential Hong Kong Ltd": {
    "Jul-26": { status: "locked_actuals", lockedBy: "Ben Bulmer", lockedAt: "2026-08-05", reason: "Jul month-end close complete" },
    "Aug-26": { status: "open" }, "Sep-26": { status: "open" }, "Q3-26": { status: "pending" },
  },
  "Prudential Singapore Pte Ltd": {
    "Jul-26": { status: "locked_actuals", lockedBy: "Regional FD", lockedAt: "2026-08-06", reason: "Jul close signed off" },
    "Aug-26": { status: "open" }, "Sep-26": { status: "open" }, "Q3-26": { status: "pending" },
  },
  "Prudential Malaysia Bhd": {
    "Jul-26": { status: "locked", lockedBy: "FP&A Director", lockedAt: "2026-08-07", reason: "Jul actuals loaded" },
    "Aug-26": { status: "open" }, "Sep-26": { status: "open" }, "Q3-26": { status: "pending" },
  },
};
const LOCK_ICON: Record<LockStatus, { icon: string; color: string; label: string }> = {
  locked: { icon: "🔒", color: "#10b981", label: "Locked" },
  locked_actuals: { icon: "🔐", color: "#3b82f6", label: "Actuals Locked" },
  open: { icon: "🔓", color: "#64748b", label: "Open" },
  pending: { icon: "⏳", color: "#f59e0b", label: "Pending Lock" },
};

// Section 7: Analytics data
const APPROVAL_TIME_BY_MODULE = [
  { module: "Revenue", days: 3.2 }, { module: "COGS", days: 4.1 }, { module: "OpEx", days: 6.2 },
  { module: "Headcount", days: 3.8 }, { module: "CapEx", days: 5.5 },
];
const WEEKLY_VOLUME = [
  { week: "W28", count: 3 }, { week: "W29", count: 5 }, { week: "W30", count: 4 }, { week: "W31", count: 6 },
  { week: "W32", count: 8 }, { week: "W33", count: 5 }, { week: "W34", count: 3 }, { week: "W35", count: 4 },
];
const BOTTLENECK_GRID: Record<string, Record<string, number>> = {
  "Regional FD": { Revenue: 1.5, OpEx: 2.1, COGS: 1.8, Headcount: 1.2, CapEx: 2.5 },
  "VP Finance": { Revenue: 2.0, OpEx: 3.5, COGS: 2.2, Headcount: 1.8, CapEx: 3.0 },
  "CFO": { Revenue: 1.0, OpEx: 2.8, COGS: 1.5, Headcount: 1.0, CapEx: 2.0 },
};

// Section 8: Notifications
const NOTIFICATIONS = [
  { ts: "2026-08-15 08:30", type: "new" as const, text: "New submission: Online Channel Uplift (Revenue)" },
  { ts: "2026-08-15 07:00", type: "overdue" as const, text: "OVERDUE: FY26 H2 Cost Update — 13 days past SLA" },
  { ts: "2026-08-14 16:20", type: "overdue" as const, text: "OVERDUE: FY26 OpEx Reallocation — 18 days past due (CHALLENGED)" },
  { ts: "2026-08-14 09:00", type: "action" as const, text: "AI Pre-Screen flagged Capacity CapEx — stale FX rate" },
  { ts: "2026-08-12 14:30", type: "new" as const, text: "New submission: Capacity CapEx (CapEx)" },
  { ts: "2026-08-10 11:00", type: "delegation" as const, text: "CFO delegated Africa CapEx review to VP Finance" },
  { ts: "2026-08-05 09:15", type: "action" as const, text: "Period locked: Jul-26 Prudential Hong Kong Ltd — month-end close complete" },
];
const ESCALATION_RULES = [
  { rule: "SLA Breach Auto-Escalate", trigger: "Approval pending > 5 business days", action: "Escalate to next level + notify CFO", status: "active" },
  { rule: "High Variance CFO Gate", trigger: "Variance vs target > 15%", action: "Require L3 (CFO) approval regardless of module", status: "active" },
  { rule: "FX Staleness Alert", trigger: "FX rate > 7 days old in submission", action: "Flag submission + notify submitter to refresh", status: "active" },
  { rule: "Board Deadline Reminder", trigger: "14 days before Board Review phase", action: "Notify all pending submitters + escalation chain", status: "active" },
];

// ─── COMPONENT ────────────────────────────────────────────────

const TABS = ["Cycle & Progress", "Submissions & Approvals", "Period Locks", "Analytics", "Notifications"];

export default function WorkflowPage() {
  const { currentRole } = useApp();
  const [activeTab, setActiveTab] = useState(0);
  const [items, setItems] = useState(SUBMISSIONS);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [ganttOpen, setGanttOpen] = useState(true);
  const [actionComment, setActionComment] = useState<Record<number, string>>({});

  const pending = items.filter(i => i.status === "SUBMITTED" || i.status === "IN_REVIEW").length;
  const challenged = items.filter(i => i.status === "CHALLENGED").length;
  const overdue = items.filter(i => {
    if (i.status === "APPROVED" || i.status === "REJECTED") return false;
    return i.dueDate < TODAY;
  }).length;
  const delegations = 1;

  const handleAction = (id: number, newStatus: WfStatus) => {
    const comment = actionComment[id] || "";
    setItems(prev => prev.map(i => i.id === id ? {
      ...i, status: newStatus, comment: comment || (newStatus === "APPROVED" ? "Approved" : newStatus === "CHALLENGED" ? "Challenged — detail required" : "Rejected"),
      reviewedAt: TODAY, currentLevel: newStatus === "APPROVED" ? 3 : i.currentLevel,
    } : i));
    setActionComment(prev => ({ ...prev, [id]: "" }));
  };

  const passCount = AI_CHECKS.filter(c => c.severity === "pass").length;
  const warnCount = AI_CHECKS.filter(c => c.severity === "warn").length;
  const failCount = AI_CHECKS.filter(c => c.severity === "fail").length;

  // Shared styles
  const card = { background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: "14px 16px", marginBottom: 12 };
  const sectionTitle = { fontSize: 13, fontWeight: 700 as const, color: "var(--text-primary)", marginBottom: 10, display: "flex" as const, alignItems: "center" as const, gap: 8 };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 60px)", overflow: "hidden" }}>
      <div style={{ flexShrink: 0 }}>
        <PageHeader title="Workflow & Approvals" subtitle="Planning cycle management, submission tracking, AI pre-screening, and approval intelligence" badge="AI-Powered" sticky />
        <div style={{ display: "flex", gap: 0, borderBottom: "2px solid var(--bg-card-border)", marginBottom: 16 }}>
          {TABS.map((t, i) => (
            <button key={t} onClick={() => setActiveTab(i)} style={{
              padding: "8px 16px", fontSize: 12, fontWeight: activeTab === i ? 700 : 400, color: activeTab === i ? "var(--accent)" : "var(--text-muted)",
              background: "none", border: "none", borderBottom: activeTab === i ? "2px solid var(--accent)" : "2px solid transparent", cursor: "pointer", marginBottom: -2,
            }}>{t}</button>
          ))}
        </div>
      </div>

      <div style={{ flex: 1, overflowY: "auto", paddingBottom: 40 }}>

        {/* ═══ TAB 1: CYCLE & PROGRESS ═══ */}
        {activeTab === 0 && (
          <>
            {/* Section 1: Gantt Timeline */}
            <div style={card}>
              <div onClick={() => setGanttOpen(!ganttOpen)} style={{ ...sectionTitle, cursor: "pointer" }}>
                {ganttOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <Clock size={14} style={{ color: "var(--accent)" }} />
                Planning Cycle Timeline — FY{CONFIG.fiscalYear.currentYear}
              </div>
              {ganttOpen && (
                <>
                  <div style={{ height: 220 }}>
                    <LineageCorner title={`Planning Cycle Timeline — FY${CONFIG.fiscalYear.currentYear}`} data={CYCLE_PHASES} staticNote="Illustrative workflow figures embedded in the app (not from Snowflake)." />
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={CYCLE_PHASES} layout="vertical" margin={{ left: 110, right: 20, top: 10, bottom: 10 }}>
                        <XAxis type="number" domain={[0, 120]} ticks={[0, 31, 62, 92]} tick={{ fontSize: 10, fill: "var(--text-muted)" }} tickFormatter={v => {
                          const m: Record<number, string> = { 0: "Jul", 31: "Aug", 62: "Sep", 92: "Oct" };
                          return m[v] || "";
                        }} />
                        <YAxis type="category" dataKey="phase" tick={{ fontSize: 11, fill: "var(--text-primary)" }} width={105} />
                        <Tooltip content={({ payload }) => {
                          if (!payload?.[0]) return null;
                          const d = payload[0].payload;
                          return (
                            <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 6, padding: "8px 12px", fontSize: 11 }}>
                              <div style={{ fontWeight: 700, marginBottom: 4 }}>{d.phase}</div>
                              <div>Owner: {d.owner}</div>
                              <div>Progress: {d.pct}%</div>
                            </div>
                          );
                        }} />
                        <ReferenceLine x={TODAY_DAY} stroke="#ef4444" strokeWidth={2} strokeDasharray="4 4" label={{ value: "Today", position: "top", fontSize: 9, fill: "#ef4444" }} />
                        <Bar dataKey="start" stackId="a" fill="transparent" />
                        <Bar dataKey={(d: any) => d.end - d.start} stackId="a" radius={[4, 4, 4, 4]}>
                          {CYCLE_PHASES.map((d, i) => (
                            <Cell key={i} fill={d.status === "complete" ? "#10b981" : d.status === "in_progress" ? "#29B5E8" : d.status === "overdue" ? "#ef4444" : "#64748b"} fillOpacity={0.7} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div style={{ display: "flex", gap: 16, marginTop: 8 }}>
                    {[
                      { label: "Days until Board Review", value: "18" },
                      { label: "Phases Complete", value: "2 / 6" },
                      { label: "Active Cycle", value: "Q3 Reforecast" },
                      { label: "Current Phase", value: "Headcount (72%)" },
                    ].map(p => (
                      <div key={p.label} style={{ padding: "6px 12px", background: "var(--bg-secondary)", borderRadius: 6, fontSize: 10 }}>
                        <span style={{ color: "var(--text-muted)" }}>{p.label}: </span>
                        <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>{p.value}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Section 2: KPI Cards + Heatmap */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 12, marginBottom: 16 }}>
              <KpiCard label="Pending Approvals" value={`${pending}`} delta={1} deltaLabel="new this week" sparkData={[5, 4, 3, 4, 3, pending]} status={pending > 3 ? "neutral" : "positive"} />
              <KpiCard label="Avg Cycle Time" value="4.2 days" delta={-0.8} deltaLabel="improvement" sparkData={[5.5, 5.2, 5.0, 4.8, 4.5, 4.2]} status="positive" />
              <KpiCard label="On-Time %" value="91%" delta={3} deltaLabel="vs prior quarter" sparkData={[85, 86, 88, 89, 90, 91]} status="positive" />
              <KpiCard label="Challenged" value={`${challenged}`} delta={0} deltaLabel="outstanding" sparkData={[2, 2, 1, 1, 1, challenged]} status={challenged > 2 ? "negative" : "neutral"} />
              <KpiCard label="Overdue" value={`${overdue}`} delta={overdue} deltaLabel="past SLA" sparkData={[0, 1, 0, 1, 2, overdue]} status={overdue > 0 ? "negative" : "positive"} />
              <KpiCard label="Delegations" value={`${delegations}`} delta={0} deltaLabel="active" sparkData={[0, 0, 1, 0, 1, delegations]} status="neutral" />
            </div>

            {/* Entity x Module Heatmap */}
            <div style={card}>
              <div style={sectionTitle}><Shield size={14} style={{ color: "var(--accent)" }} /> Entity x Module Completion</div>
              <div style={{ display: "grid", gridTemplateColumns: `120px repeat(${MODULES.length}, 1fr)`, gap: 2, fontSize: 11 }}>
                <div />
                {MODULES.map(m => <div key={m} style={{ textAlign: "center", fontWeight: 600, color: "var(--text-muted)", padding: "6px 0" }}>{m}</div>)}
                {ENTITIES.map(entity => (
                  <>
                    <div key={entity} style={{ fontWeight: 500, color: "var(--text-primary)", padding: "8px 4px", display: "flex", alignItems: "center" }}>{entity}</div>
                    {MODULES.map(mod => {
                      const val = COMPLETION_GRID[entity]?.[mod] ?? 0;
                      return (
                        <div key={`${entity}-${mod}`} title={`${entity} / ${mod}: ${COMPLETION_LABELS[val]}`} style={{
                          background: COMPLETION_COLORS[val], opacity: 0.85, borderRadius: 4, padding: "8px 4px", textAlign: "center",
                          color: "#fff", fontWeight: 600, fontSize: 10, cursor: "default",
                        }}>{COMPLETION_LABELS[val]}</div>
                      );
                    })}
                  </>
                ))}
              </div>
              <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
                {COMPLETION_LABELS.map((l, i) => (
                  <div key={l} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 10, color: "var(--text-muted)" }}>
                    <span style={{ width: 10, height: 10, borderRadius: 2, background: COMPLETION_COLORS[i] }} />{l}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ═══ TAB 2: SUBMISSIONS & APPROVALS ═══ */}
        {activeTab === 1 && (
          <>
            {/* Section 3: AI Pre-Screen */}
            <div style={card}>
              <div style={sectionTitle}>
                <Sparkles size={14} style={{ color: "var(--accent)" }} />
                AI Pre-Screen Intelligence
                <span style={{ marginLeft: "auto", fontSize: 10, padding: "2px 8px", borderRadius: 10, background: "rgba(41,181,232,0.1)", color: "var(--accent)", fontWeight: 600 }}>AI</span>
              </div>
              <div style={{ display: "flex", gap: 12, marginBottom: 12, fontSize: 11 }}>
                <span style={{ color: "#10b981", fontWeight: 600 }}>{passCount} pass</span>
                <span style={{ color: "#f59e0b", fontWeight: 600 }}>{warnCount} warnings</span>
                <span style={{ color: "#ef4444", fontWeight: 600 }}>{failCount} failures</span>
                <span style={{ color: "var(--text-muted)" }}>of {AI_CHECKS.length} checks across all submissions</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
                {AI_CHECKS.filter(c => c.severity !== "pass").map((c, i) => (
                  <div key={i} style={{ padding: "10px 12px", borderRadius: 6, border: `1px solid ${c.severity === "fail" ? "rgba(239,68,68,0.3)" : "rgba(245,158,11,0.3)"}`, background: c.severity === "fail" ? "rgba(239,68,68,0.04)" : "rgba(245,158,11,0.04)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                      <SeverityDot level={c.severity} />
                      <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)" }}>{c.submission}</span>
                      <span style={{ fontSize: 9, color: "var(--text-muted)" }}>({c.module})</span>
                      <span style={{ marginLeft: "auto", fontSize: 9, color: "var(--text-muted)" }}>Confidence: {c.confidence}%</span>
                    </div>
                    <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 4 }}>Rule: {c.rule}</div>
                    <div style={{ fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.5, marginBottom: 6 }}>{c.detail}</div>
                    <div style={{ fontSize: 10, color: c.severity === "fail" ? "#ef4444" : "#f59e0b", fontWeight: 600 }}>Action: {c.action}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 4: Enriched Submissions Table */}
            <div style={{ ...card, padding: 0, overflow: "hidden" }}>
              <div style={{ ...sectionTitle, padding: "14px 16px 0" }}><Users size={14} style={{ color: "var(--accent)" }} /> Submissions</div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid var(--bg-card-border)", background: "var(--bg-secondary)" }}>
                    {["Module", "Version", "Entity", "Submitted", "Due", "Days", "Approval", "Variance", "Risk", "Status", "Actions"].map(h => (
                      <th key={h} style={{ padding: "8px 10px", textAlign: "left", fontWeight: 600, color: "var(--text-muted)", fontSize: 10 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map(item => {
                    const daysSince = Math.round((new Date(TODAY).getTime() - new Date(item.submittedAt).getTime()) / 86400000);
                    const isOverdue = item.dueDate < TODAY && item.status !== "APPROVED" && item.status !== "REJECTED";
                    const canAct = (item.status === "SUBMITTED" || item.status === "IN_REVIEW") && currentRole === "cfo";
                    const isSelected = selectedId === item.id;
                    return (
                      <>
                        <tr key={item.id} onClick={() => setSelectedId(isSelected ? null : item.id)} style={{
                          borderBottom: "1px solid var(--bg-card-border)", cursor: "pointer",
                          background: isOverdue ? "rgba(239,68,68,0.04)" : isSelected ? "rgba(41,181,232,0.04)" : "transparent",
                        }}>
                          <td style={{ padding: "8px 10px", fontWeight: 500, color: "var(--text-primary)" }}>{item.module}</td>
                          <td style={{ padding: "8px 10px", color: "var(--text-secondary)" }}>{item.version}</td>
                          <td style={{ padding: "8px 10px", color: "var(--text-muted)", fontSize: 10 }}>{item.entity}</td>
                          <td style={{ padding: "8px 10px", color: "var(--text-muted)", fontSize: 10 }}>{item.submittedAt}</td>
                          <td style={{ padding: "8px 10px", color: isOverdue ? "#ef4444" : "var(--text-muted)", fontSize: 10, fontWeight: isOverdue ? 600 : 400 }}>{item.dueDate}</td>
                          <td style={{ padding: "8px 10px", color: "var(--text-muted)", fontSize: 10 }}>{daysSince}d</td>
                          <td style={{ padding: "8px 10px" }}>
                            <div style={{ display: "flex", gap: 2, alignItems: "center", fontSize: 10 }}>
                              {[1, 2, 3].map(l => (
                                <span key={l} style={{ color: l <= item.currentLevel ? "#10b981" : l === item.currentLevel + 1 && item.status !== "APPROVED" ? "#f59e0b" : "var(--text-muted)" }}>
                                  {l <= item.currentLevel ? "✓" : l === item.currentLevel + 1 && item.status !== "APPROVED" && item.status !== "DRAFT" ? "●" : "○"}
                                </span>
                              ))}
                              <span style={{ marginLeft: 4, color: "var(--text-muted)" }}>L{item.approvalLevel.slice(1)}</span>
                            </div>
                          </td>
                          <td style={{ padding: "8px 10px", fontSize: 10, fontWeight: 600, color: Math.abs(item.variancePct) > 15 ? "#ef4444" : Math.abs(item.variancePct) > 8 ? "#f59e0b" : "var(--text-secondary)" }}>
                            {item.variancePct > 0 ? "+" : ""}{item.variancePct}%
                          </td>
                          <td style={{ padding: "8px 10px" }}><SeverityDot level={item.aiRisk} /></td>
                          <td style={{ padding: "8px 10px" }}><Badge status={item.status} /></td>
                          <td style={{ padding: "8px 10px" }}>
                            {canAct && (
                              <div style={{ display: "flex", gap: 3 }}>
                                <button onClick={e => { e.stopPropagation(); handleAction(item.id, "APPROVED"); }} style={{ background: "none", border: "1px solid #10b981", borderRadius: 3, color: "#10b981", fontSize: 9, padding: "2px 6px", cursor: "pointer" }} title="Approve">✓</button>
                                <button onClick={e => { e.stopPropagation(); handleAction(item.id, "CHALLENGED"); }} style={{ background: "none", border: "1px solid #f59e0b", borderRadius: 3, color: "#f59e0b", fontSize: 9, padding: "2px 6px", cursor: "pointer" }} title="Challenge">?</button>
                                <button onClick={e => { e.stopPropagation(); handleAction(item.id, "REJECTED"); }} style={{ background: "none", border: "1px solid #ef4444", borderRadius: 3, color: "#ef4444", fontSize: 9, padding: "2px 6px", cursor: "pointer" }} title="Reject">✗</button>
                              </div>
                            )}
                          </td>
                        </tr>
                        {/* Section 5: Approval Flow Visualizer */}
                        {isSelected && (
                          <tr key={`detail-${item.id}`}>
                            <td colSpan={11} style={{ padding: "12px 16px", background: "var(--bg-secondary)", borderBottom: "2px solid var(--bg-card-border)" }}>
                              {/* Step Diagram */}
                              <div style={{ display: "flex", alignItems: "center", gap: 0, marginBottom: 12 }}>
                                {[
                                  { label: "Submitter", name: item.submittedBy, done: true },
                                  { label: "L1 Reviewer", name: "Regional FD", done: item.currentLevel >= 1 },
                                  { label: "L2 Finance Controller", name: "VP Finance", done: item.currentLevel >= 2 },
                                  { label: "L3 CFO", name: "Ben Bulmer", done: item.currentLevel >= 3 },
                                ].map((step, si, arr) => (
                                  <div key={si} style={{ display: "flex", alignItems: "center" }}>
                                    <div style={{
                                      width: 80, textAlign: "center", padding: "8px 4px", borderRadius: 6,
                                      border: `2px solid ${step.done ? "#10b981" : si === item.currentLevel + (item.status === "DRAFT" ? 0 : 1) ? "#29B5E8" : "var(--bg-card-border)"}`,
                                      background: step.done ? "rgba(16,185,129,0.06)" : "transparent",
                                    }}>
                                      <div style={{ fontSize: 14, marginBottom: 2 }}>{step.done ? "✅" : si === item.currentLevel + (item.status === "DRAFT" ? 0 : 1) ? "🔄" : "⏳"}</div>
                                      <div style={{ fontSize: 9, fontWeight: 600, color: "var(--text-primary)" }}>{step.label}</div>
                                      <div style={{ fontSize: 8, color: "var(--text-muted)" }}>{step.name}</div>
                                    </div>
                                    {si < arr.length - 1 && <ArrowRight size={14} style={{ color: "var(--text-muted)", margin: "0 4px" }} />}
                                  </div>
                                ))}
                              </div>
                              {/* Audit Trail */}
                              <div style={{ fontSize: 10 }}>
                                <div style={{ fontWeight: 600, color: "var(--text-primary)", marginBottom: 6 }}>Audit Trail</div>
                                {(AUDIT_TRAIL[item.id] || [{ ts: item.submittedAt + " 09:00", actor: item.submittedBy, action: `Submitted ${item.version}` }]).map((a, ai) => (
                                  <div key={ai} style={{ display: "flex", gap: 8, padding: "4px 0", borderBottom: "1px solid var(--bg-card-border)" }}>
                                    <span style={{ color: "var(--text-muted)", minWidth: 110, fontFamily: "monospace", fontSize: 9 }}>{a.ts}</span>
                                    <span style={{ fontWeight: 600, color: "var(--text-primary)", minWidth: 100 }}>{a.actor}</span>
                                    <span style={{ color: "var(--text-secondary)" }}>{a.action}</span>
                                  </div>
                                ))}
                              </div>
                              {item.comment && (
                                <div style={{ marginTop: 8, padding: "8px 10px", background: "var(--bg-card)", borderRadius: 6, border: "1px solid var(--bg-card-border)" }}>
                                  <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 4 }}>
                                    <MessageSquare size={10} style={{ color: "var(--accent)" }} />
                                    <span style={{ fontSize: 9, fontWeight: 600, color: "var(--text-primary)" }}>Comment</span>
                                  </div>
                                  <p style={{ fontSize: 11, color: "var(--text-secondary)", margin: 0, lineHeight: 1.5 }}>{item.comment}</p>
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* ═══ TAB 3: PERIOD LOCKS ═══ */}
        {activeTab === 2 && (
          <div style={card}>
            <div style={sectionTitle}><Lock size={14} style={{ color: "var(--accent)" }} /> Period Lock Management</div>
            <p style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 12 }}>CFO controls period locking across all entities. Locked periods prevent further edits to actuals or forecasts.</p>

            <div style={{ display: "grid", gridTemplateColumns: "140px repeat(4, 1fr)", gap: 2, marginBottom: 16 }}>
              <div style={{ fontWeight: 600, fontSize: 10, color: "var(--text-muted)", padding: 8 }}>Entity</div>
              {["Jul-26", "Aug-26", "Sep-26", "Q3-26"].map(p => (
                <div key={p} style={{ fontWeight: 600, fontSize: 10, color: "var(--text-muted)", padding: 8, textAlign: "center" }}>{p}</div>
              ))}
              {Object.entries(PERIOD_LOCKS).map(([entity, periods]) => (
                <>
                  <div key={entity} style={{ fontWeight: 500, fontSize: 11, color: "var(--text-primary)", padding: 8, display: "flex", alignItems: "center" }}>{entity}</div>
                  {Object.entries(periods).map(([period, lock]) => {
                    const cfg = LOCK_ICON[lock.status];
                    return (
                      <div key={`${entity}-${period}`} title={lock.reason || cfg.label} style={{
                        padding: 8, textAlign: "center", borderRadius: 4, background: "var(--bg-secondary)", cursor: "default",
                      }}>
                        <div style={{ fontSize: 16 }}>{cfg.icon}</div>
                        <div style={{ fontSize: 9, color: cfg.color, fontWeight: 600 }}>{cfg.label}</div>
                        {lock.lockedBy && <div style={{ fontSize: 8, color: "var(--text-muted)", marginTop: 2 }}>{lock.lockedBy}</div>}
                        {lock.lockedAt && <div style={{ fontSize: 8, color: "var(--text-muted)" }}>{lock.lockedAt}</div>}
                      </div>
                    );
                  })}
                </>
              ))}
            </div>

            {currentRole === "cfo" && (
              <div style={{ display: "flex", gap: 8 }}>
                <button style={{ padding: "6px 14px", fontSize: 11, fontWeight: 600, background: "#10b981", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
                  <Lock size={11} style={{ marginRight: 4 }} /> Lock Aug-26 (All Entities)
                </button>
                <button style={{ padding: "6px 14px", fontSize: 11, fontWeight: 600, background: "var(--bg-secondary)", color: "var(--text-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 6, cursor: "pointer" }}>
                  <Unlock size={11} style={{ marginRight: 4 }} /> Unlock Selected
                </button>
              </div>
            )}

            <div style={{ display: "flex", gap: 12, marginTop: 12 }}>
              {Object.entries(LOCK_ICON).map(([k, v]) => (
                <div key={k} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 10, color: "var(--text-muted)" }}>
                  <span>{v.icon}</span> {v.label}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ═══ TAB 4: ANALYTICS ═══ */}
        {activeTab === 3 && (
          <>
            {/* AI Insight */}
            <div style={{ ...card, borderLeft: "3px solid var(--accent)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                <Sparkles size={12} style={{ color: "var(--accent)" }} />
                <span style={{ fontSize: 12, fontWeight: 700, color: "var(--accent)" }}>AI Bottleneck Insight</span>
                <span style={{ fontSize: 9, padding: "1px 6px", borderRadius: 8, background: "rgba(41,181,232,0.1)", color: "var(--accent)", fontWeight: 600 }}>AI</span>
              </div>
              <p style={{ fontSize: 12, color: "var(--text-primary)", lineHeight: 1.6, margin: 0 }}>
                OpEx approvals average <strong>6.2 days</strong> — 2.0 days slower than other modules. The L2 step (VP Finance) accounts for 71% of total cycle time.
                Consider adding a parallel reviewer or auto-approve threshold for variances &lt; 5%. CapEx is the second-slowest at 5.5 days, driven by missing project-level payback data.
              </p>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
              {/* Chart 1: Avg Approval Time */}
              <div style={card}>
                <div style={sectionTitle}>Avg Approval Time by Module (days)</div>
                <div style={{ height: 200 }}>
                  <LineageCorner title="Avg Approval Time by Module (days)" data={APPROVAL_TIME_BY_MODULE} staticNote="Illustrative workflow figures embedded in the app (not from Snowflake)." />
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={APPROVAL_TIME_BY_MODULE} layout="vertical" margin={{ left: 60, right: 20 }}>
                      <XAxis type="number" tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                      <YAxis type="category" dataKey="module" tick={{ fontSize: 11, fill: "var(--text-primary)" }} width={55} />
                      <Tooltip contentStyle={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 6, fontSize: 11 }} />
                      <Bar dataKey="days" radius={[0, 4, 4, 0]}>
                        {APPROVAL_TIME_BY_MODULE.map((d, i) => (
                          <Cell key={i} fill={d.days > 5.5 ? "#ef4444" : d.days > 4 ? "#f59e0b" : "#10b981"} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Chart 2: Weekly Submission Volume */}
              <div style={card}>
                <div style={sectionTitle}>Submission Volume by Week</div>
                <div style={{ height: 200 }}>
                  <LineageCorner title="Submission Volume by Week" data={WEEKLY_VOLUME} staticNote="Illustrative workflow figures embedded in the app (not from Snowflake)." />
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={WEEKLY_VOLUME} margin={{ left: 10, right: 20, top: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-card-border)" />
                      <XAxis dataKey="week" tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                      <YAxis tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                      <Tooltip contentStyle={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 6, fontSize: 11 }} />
                      <Line type="monotone" dataKey="count" stroke="#29B5E8" strokeWidth={2} dot={{ fill: "#29B5E8", r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Chart 3: Bottleneck Heatmap */}
            <div style={card}>
              <div style={sectionTitle}>Bottleneck Heatmap — Avg Days to Action (Reviewer x Module)</div>
              <div style={{ display: "grid", gridTemplateColumns: `120px repeat(${MODULES.length}, 1fr)`, gap: 2, fontSize: 11 }}>
                <div />
                {MODULES.map(m => <div key={m} style={{ textAlign: "center", fontWeight: 600, color: "var(--text-muted)", padding: 6 }}>{m}</div>)}
                {Object.entries(BOTTLENECK_GRID).map(([reviewer, mods]) => (
                  <>
                    <div key={reviewer} style={{ fontWeight: 500, color: "var(--text-primary)", padding: "8px 4px" }}>{reviewer}</div>
                    {MODULES.map(mod => {
                      const val = mods[mod] || 0;
                      const bg = val > 3 ? "rgba(239,68,68,0.6)" : val > 2 ? "rgba(245,158,11,0.5)" : val > 1.5 ? "rgba(245,158,11,0.25)" : "rgba(16,185,129,0.3)";
                      return (
                        <div key={`${reviewer}-${mod}`} style={{ background: bg, borderRadius: 4, padding: "8px 4px", textAlign: "center", fontWeight: 700, color: "var(--text-primary)", fontSize: 12 }}>
                          {val.toFixed(1)}d
                        </div>
                      );
                    })}
                  </>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ═══ TAB 5: NOTIFICATIONS ═══ */}
        {activeTab === 4 && (
          <>
            {/* Recent Events */}
            <div style={card}>
              <div style={sectionTitle}><Bell size={14} style={{ color: "var(--accent)" }} /> Recent Activity</div>
              {NOTIFICATIONS.map((n, i) => {
                const typeIcon = { new: "📥", overdue: "🚨", action: "⚡", delegation: "👤" }[n.type];
                const typeColor = { new: "var(--accent)", overdue: "#ef4444", action: "#f59e0b", delegation: "#8b5cf6" }[n.type];
                return (
                  <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 8, padding: "8px 0", borderBottom: i < NOTIFICATIONS.length - 1 ? "1px solid var(--bg-card-border)" : "none" }}>
                    <span style={{ fontSize: 14, flexShrink: 0, marginTop: 2 }}>{typeIcon}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 11, color: "var(--text-primary)", lineHeight: 1.5 }}>{n.text}</div>
                      <div style={{ fontSize: 9, color: "var(--text-muted)", marginTop: 2 }}>{n.ts}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Escalation Rules */}
            <div style={card}>
              <div style={sectionTitle}><AlertTriangle size={14} style={{ color: "#f59e0b" }} /> Escalation Rules</div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid var(--bg-card-border)" }}>
                    {["Rule", "Trigger", "Action", "Status"].map(h => (
                      <th key={h} style={{ padding: "8px 10px", textAlign: "left", fontWeight: 600, color: "var(--text-muted)", fontSize: 10 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ESCALATION_RULES.map((r, i) => (
                    <tr key={i} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                      <td style={{ padding: "8px 10px", fontWeight: 500, color: "var(--text-primary)" }}>{r.rule}</td>
                      <td style={{ padding: "8px 10px", color: "var(--text-secondary)" }}>{r.trigger}</td>
                      <td style={{ padding: "8px 10px", color: "var(--text-secondary)" }}>{r.action}</td>
                      <td style={{ padding: "8px 10px" }}>
                        <span style={{ padding: "2px 8px", borderRadius: 10, fontSize: 10, fontWeight: 600, color: "#10b981", background: "rgba(16,185,129,0.1)" }}>Active</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Active Escalations */}
            <div style={card}>
              <div style={sectionTitle}><Clock size={14} style={{ color: "#ef4444" }} /> Active Escalations</div>
              <div style={{ display: "flex", gap: 8 }}>
                <div style={{ flex: 1, padding: "10px 12px", borderRadius: 6, border: "1px solid rgba(239,68,68,0.3)", background: "rgba(239,68,68,0.04)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 4 }}>
                    <span style={{ fontSize: 12 }}>🚨</span>
                    <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)" }}>FY26 H2 Cost Update</span>
                  </div>
                  <div style={{ fontSize: 10, color: "#ef4444", fontWeight: 600 }}>13 days overdue — SLA breach escalation triggered</div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 4 }}>Auto-escalated to CFO on 2026-08-12. Awaiting action.</div>
                </div>
                <div style={{ flex: 1, padding: "10px 12px", borderRadius: 6, border: "1px solid rgba(245,158,11,0.3)", background: "rgba(245,158,11,0.04)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 4 }}>
                    <span style={{ fontSize: 12 }}>⚠️</span>
                    <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)" }}>FY26 OpEx Reallocation</span>
                  </div>
                  <div style={{ fontSize: 10, color: "#f59e0b", fontWeight: 600 }}>Challenged 24 days ago — no revision submitted</div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 4 }}>Reminder sent to FP&A Director on 2026-08-14. Next: auto-reject in 7 days.</div>
                </div>
              </div>
            </div>
          </>
        )}

      </div>
    </div>
  );
}
