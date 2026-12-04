"use client";
import { useState } from "react";
import { BookOpen, X, RotateCcw } from "lucide-react";
import { useApp, ROLES, PHASES, PHASE_WRITE_ROLE, RoleId } from "@/lib/context";
import { CONFIG } from "@/lib/industry-config-data";
import { DIM_1_LABEL, DIM_2_LABEL, DIM_3_LABEL, DIM_4_LABEL, REVENUE_LABEL, PXQ_VOLUME_LABEL, PXQ_PRICE_LABEL } from "@/lib/planning-constants";

// Config-derived figures used in the generic script (Phase 4C rewrites with the customer storyline)
const _N_BU = CONFIG.dimensions.secondary.values.length;
const _TGT = CONFIG.scenarios.baseRevenue >= 5e9 ? `${(CONFIG.scenarios.baseRevenue / 1e9).toFixed(1)}B` : `${(CONFIG.scenarios.baseRevenue / 1e6).toFixed(1)}M`;
const _FY = CONFIG.fiscalYear.currentYear;
const _CC = CONFIG.opex.costCenters.slice(0, 5).map(c => c.label).join(", ");
const _COGS = CONFIG.cogs.categories.slice(0, 3).map(c => c.label).join(" + ");

export interface DemoStoryStep {
  role: RoleId;
  talkingPoints: string[];
  actions: string[];
  handover?: string;
}

export interface DemoStoryConfig {
  pageTitle: string;
  steps: DemoStoryStep[];
}

// Per-page demo scripts — Snowflake Decision Platform
export const DEMO_SCRIPTS: Record<string, DemoStoryConfig> = {
  "/": {
    pageTitle: "Command Center — Chief Financial Officer Overview",
    steps: [
      {
        role: "cfo",
        talkingPoints: [
          `Welcome to Snowflake Decision Platform — the Chief Financial Officer's single pane of glass for the annual planning cycle across ${_N_BU} ${DIM_2_LABEL.toLowerCase()}s`,
          "AI-powered demand sensing integrates market data, panel data signals, and external indicators to generate forecast adjustments with confidence intervals",
          "The intelligence engine runs exception detection across all business units and entities — flagging deviations before they become problems",
          "Agent memory persists across planning cycles — each agent remembers prior override patterns and adjusts proposal magnitude accordingly",
          `Dimension selectors filter the entire view: by ${DIM_1_LABEL}, ${DIM_2_LABEL}, ${DIM_3_LABEL} or ${DIM_4_LABEL}`,
        ],
        actions: [
          `Click the ${DIM_2_LABEL} dropdown → select 'Health & Protection' to show filtered view`,
          "Point out how KPIs and status cards react to the filter",
          "Show the Agent Activity section — highlight New Business & Premium Agent proposals",
        ],
        handover: "Finance Director on Top-Down Targets page",
      },
    ],
  },
  "/targets": {
    pageTitle: "Top-Down Targets — Sales Cascade",
    steps: [
      {
        role: "cfo",
        talkingPoints: [
          `Board has approved a USD ${_TGT} ${REVENUE_LABEL.toLowerCase()} target for FY${_FY + 1} — we cascade down by ${DIM_2_LABEL} then by ${DIM_1_LABEL}`,
          "The AI agent recommends +6% for Participating Savings (market momentum) and +11% for Prudential Malaysia Bhd (growth acceleration)",
          "Eastspring Asset Management gets a stretch target driven by demand recovery signals",
          "The cascade grid shows target vs current forecast gap with confidence scores for each allocation",
        ],
        actions: [
          "Review the agent proposals — accept the Participating Savings uplift",
          "Manually adjust Prudential Malaysia Bhd target using the cascade grid",
          "Click 'Lock Targets' to proceed to Revenue Planning",
        ],
        handover: "Trading Finance Lead on Sales & Channel Mix Planning",
      },
    ],
  },
  "/revenue": {
    pageTitle: `${REVENUE_LABEL} Planning — ${PXQ_VOLUME_LABEL} × ${PXQ_PRICE_LABEL}`,
    steps: [
      {
        role: "revenue_lead",
        talkingPoints: [
          "Revenue model is Volume × Net Revenue per Unit. Each business unit has distinct seasonality patterns",
          "The New Business & Premium Agent integrates revenue performance, volume trends, and market signals to suggest cell-level adjustments with full rationale",
          "Blue-highlighted cells show AI suggestions — click to accept, or override manually. All changes tracked in the audit trail",
          "The P×Q tab decomposes any business unit into volume drivers and pricing drivers",
          "Deductions tab shows the gross-to-net bridge — rebates, discounts and other deductions",
        ],
        actions: [
          "Accept 2-3 AI suggestions for Health & Protection (Prudential Malaysia Bhd growth) and Participating Savings (market momentum)",
          "Switch to P×Q tab → select 'Participating Savings' → show volume vs price decomposition",
          "Change forecast method on Non-Par & Linked Savings from YoY to MLForecast — show all cells recalculate",
          "Switch to the Deductions tab — show the gross-to-net bridge",
        ],
        handover: "Cost Lead on COGS & Margin page",
      },
    ],
  },
  "/cogs": {
    pageTitle: "COGS & Margin — Driver-Based Cost Model",
    steps: [
      {
        role: "cost_lead",
        talkingPoints: [
          `COGS model is driver-based: ${_COGS}, each linked to volume`,
          "This page is NOT AI-augmented — planners have full manual control over cost assumptions",
          "Gross margin target is 60-65% — we're tracking at 62.4%",
          "Input cost indices feed the driver model — see the Participating Savings margin impact in H2",
          "Packaging costs up 4% on energy inflation — packaging cost index at 108.3",
        ],
        actions: [
          "Show the driver grid — cost categories by driver",
          "Adjust packaging cost assumption +4% to reflect energy inflation",
          "Point out how gross margin % recalculates in real time",
        ],
        handover: "HR Director on Headcount & Comp page",
      },
    ],
  },
  "/headcount": {
    pageTitle: "Headcount & Comp — Movement Model",
    steps: [
      {
        role: "hr_director",
        talkingPoints: [
          "28,500 FTE across 80+ markets — movement model: Beginning → +Hires → -Departures → =Ending",
          "AI attrition risk model flags Production & Supply Chain as highest risk (12.1% predicted vs 9.2% group average)",
          "Prudential Malaysia Bhd hiring plan of +1,200 FTE driven by market expansion and production facility",
          "Avg fully-loaded cost per FTE is USD 78K — ranges from USD 45K (Prudential Malaysia Bhd production) to USD 145K (Prudential Singapore Pte Ltd commercial)",
        ],
        actions: [
          "Show movement grid by function — highlight Production & Supply Chain attrition flag",
          "Accept AI suggestion to increase Prudential Malaysia Bhd hiring buffer by 15%",
          "Filter by Entity → 'Prudential Malaysia Bhd' to show regional headcount plan",
        ],
        handover: "FP&A Director on Operating Cost Plan",
      },
    ],
  },
  "/opex": {
    pageTitle: "Operating Cost Plan — Cost Centre × Account × Entity",
    steps: [
      {
        role: "fpa_director",
        talkingPoints: [
          `Industry-specific cost center model: ${_CC}`,
          "HC / Non-HC split per cost center — HC lines driver-linked to Headcount module (FTE × avg cost/FTE)",
          "Non-HC planned via Trend (YoY/MoM/SMA) or Driver Line-Item (Qty × Unit Cost with vendor master)",
          "Allocation engine distributes G&A and IT to BU targets using weighted drivers (FTE 35%, selling area 30%, transactions 20%, pallets 15%)",
          "Reconciliation checks: account balance, HC cross-check, allocation zero-sum, OpEx/Revenue benchmark 18-26%",
        ],
        actions: [
          "Expand Property & Occupancy — show the business rates revaluation anomaly",
          "Open the driver line items — carrier parcel deliveries × cost per parcel",
          "Accept the head office simplification proposal (−12% professional fees)",
        ],
        handover: "Finance Director on Estate & Digital Investment",
      },
    ],
  },
  "/capex": {
    pageTitle: "Estate & Digital Investment — Asset Roll-Forward",
    steps: [
      {
        role: "cfo",
        talkingPoints: [
          `USD ${(CONFIG.capex.categories.reduce((s, c) => s + c.annualAmount, 0) / 1e6).toFixed(0)}M annual CapEx — ${CONFIG.capex.categories.slice(0, 2).map(c => c.label).join(" and ")}`,
          "Roll-forward model: Opening NBV → +Additions → -Disposals → -Depreciation → =Closing NBV",
          `${[...CONFIG.capex.categories].sort((a, b) => b.annualAmount - a.annualAmount)[0]?.label ?? "Capacity"} is the largest programme`,
          "Digital & IT CapEx increasing — consumer data platforms and AI/ML infrastructure",
        ],
        actions: [
          "Show the roll-forward grid",
          "Accept the refurbishment re-phasing proposal",
          "Point out depreciation flowing to the P&L",
        ],
        handover: "Chief Financial Officer on Consolidated P&L page",
      },
    ],
  },
  "/pnl": {
    pageTitle: "Consolidated P&L — Read-Only Roll-Up",
    steps: [
      {
        role: "cfo",
        talkingPoints: [
          `One management P&L from ${REVENUE_LABEL.toLowerCase()} to profit after tax, consolidated from every planning module`,
          "Read-only: changes flow from the source modules automatically — no Excel consolidation",
          "Versions side by side: FY2025/26 actual, FY2026/27 forecast and budget",
        ],
        actions: [
          "Walk through gross margin → operating costs → management operating profit",
          "Show the forecast vs budget variance column",
        ],
        handover: "FP&A Director on Scenario Analysis page",
      },
    ],
  },
  "/scenarios": {
    pageTitle: "Consumer & Macro Scenarios — What-If Modelling",
    steps: [
      {
        role: "fpa_director",
        talkingPoints: [
          `Active scenarios: ${CONFIG.scenarios.presets.slice(0, 4).map(p => p.name).join(", ") || "Base Case, Upside, Downside"}`,
          "AI can generate scenarios from natural language — 'What if input costs increase 15% and we can only pass through 50%?'",
          "Comparison table shows P&L impact across all scenarios simultaneously",
          "Best case EBIT 31.2% (Premium Acceleration) vs worst case 25.8% (Cost Pressure) — 5.4pp spread",
        ],
        actions: [
          "Show the 4-scenario comparison table",
          "Use the AI scenario generator — type a what-if question",
          `Highlight the EBIT sensitivity to ${CONFIG.scenarios.sliders[0]?.label ?? "the main cost driver"}`,
        ],
        handover: "FP&A Director on Workflow page",
      },
    ],
  },
  "/workflow": {
    pageTitle: "Workflow & Approvals",
    steps: [
      {
        role: "fpa_director",
        talkingPoints: [
          "Each module is submitted, reviewed and approved before lock — with a full audit trail",
          "The AI pre-screener flags submissions that break rules or tolerance bands",
          "Example: the OpEx reallocation was challenged for lack of supporting returns data",
        ],
        actions: [
          "Show the workflow table with status indicators",
          "Open the AI pre-screen on the marketing reallocation",
          "Approve the peak-season temporary staffing submission",
        ],
        handover: "Any role on Ask Cortex Analyst page",
      },
    ],
  },
  "/analyst": {
    pageTitle: "Ask Cortex Analyst — Natural Language Query",
    steps: [
      {
        role: "admin",
        talkingPoints: [
          "Anyone in finance can ask questions in plain English — no SQL required",
          "Backed by a semantic view over the planning data: formats, categories, regions, channels and versions",
          "Every answer shows the generated SQL for transparency and governance",
        ],
        actions: [
          "Type a question: 'What is the revenue forecast for Prudential Malaysia Bhd by business unit?'",
          "Show the response with SQL transparency",
          "Type another: 'Compare EBIT margin across scenarios'",
        ],
      },
    ],
  },
};

interface DemoStoryPanelProps {
  pathname: string;
}

export function DemoStoryPanel({ pathname }: DemoStoryPanelProps) {
  const [open, setOpen] = useState(false);
  const { triggerReset } = useApp();

  const script = DEMO_SCRIPTS[pathname];
  if (!script) return null;

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          style={{ position: "fixed", top: 56, right: 16, display: "flex", alignItems: "center", gap: 6, background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: "6px 14px", fontSize: 12, fontWeight: 500, color: "var(--text-secondary)", cursor: "pointer", zIndex: 40, boxShadow: "0 2px 8px rgba(0,0,0,0.15)" }}
        >
          <BookOpen size={14} />
          Demo Script
        </button>
      )}

      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.3)", zIndex: 45 }} />
          <div style={{ position: "fixed", top: 0, right: 0, bottom: 0, width: 380, background: "var(--bg-secondary)", borderLeft: "1px solid var(--bg-card-border)", zIndex: 50, overflowY: "auto", padding: "1.5rem", display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>Demo Script</h3>
                <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>{script.pageTitle}</p>
              </div>
              <button onClick={() => setOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}><X size={18} /></button>
            </div>

            {script.steps.map((step, idx) => {
              const role = ROLES.find(r => r.id === step.role);
              return (
                <div key={idx} style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: "1rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                    <span style={{ background: "var(--accent)", color: "#fff", borderRadius: 4, padding: "2px 8px", fontSize: 10, fontWeight: 700 }}>{role?.label || step.role}</span>
                    <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{role?.department}</span>
                  </div>

                  <div style={{ marginBottom: 10 }}>
                    <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>Say</span>
                    <ul style={{ margin: "4px 0 0", paddingLeft: 16 }}>
                      {step.talkingPoints.map((point, i) => (
                        <li key={i} style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 4, lineHeight: 1.4 }}>{point}</li>
                      ))}
                    </ul>
                  </div>

                  <div style={{ marginBottom: step.handover ? 10 : 0 }}>
                    <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>Do</span>
                    <ul style={{ margin: "4px 0 0", paddingLeft: 16 }}>
                      {step.actions.map((action, i) => (
                        <li key={i} style={{ fontSize: 12, color: "var(--accent)", marginBottom: 4, lineHeight: 1.4, fontWeight: 500 }}>{action}</li>
                      ))}
                    </ul>
                  </div>

                  {step.handover && (
                    <div style={{ borderTop: "1px solid var(--bg-card-border)", paddingTop: 8, marginTop: 8 }}>
                      <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>Handover</span>
                      <p style={{ fontSize: 12, color: "var(--warning)", marginTop: 4, fontWeight: 500 }}>→ {step.handover}</p>
                    </div>
                  )}
                </div>
              );
            })}

            <button
              onClick={() => { triggerReset(); setOpen(false); }}
              style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: "var(--error)", color: "#fff", border: "none", borderRadius: 8, padding: "10px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer", marginTop: "auto" }}
            >
              <RotateCcw size={14} />
              Reset Demo — Start Over
            </button>
          </div>
        </>
      )}
    </>
  );
}
