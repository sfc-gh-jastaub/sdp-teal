"use client";
import { createContext, useContext, useState, ReactNode } from "react";

// FPA Module definitions (replaces SnowPlan phases)
export type ModuleId = "cockpit" | "snowcanvas" | "executive" | "risk" | "campaigns" | "revenue" | "cogs" | "opex" | "headcount" | "capex" | "targets" | "scenarios" | "input-impact" | "consolidation" | "pnl" | "financial-statements" | "workflow" | "analyst" | "ifrs17-csm" | "reserve-adequacy" | "pnl-summary" | "revenue-analysis" | "gm-bridge" | "expense-report" | "headcount-report" | "kpi-scorecard" | "board-pack" | "scenario-comparison" | "period-trend" | "top-n" | "forecast-bridge" | "admin-dimensions" | "admin-coa" | "admin-home" | "admin-calc" | "admin-simulator" | "admin-entity-security" | "admin-period-locks" | "admin-fx-rates" | "admin-integrations" | "admin-planning-calendar" | "admin-users" | "admin-module-builder" | "admin-plugins" | "admin-config-versions" | "admin-dimension-security" | "admin-chart-gallery" | "admin-formulas" | "admin-formula-editor" | "autopilot" | "autopilot-control-tower" | "autopilot-ledger" | "autopilot-inbox" | "autopilot-roi" | "collaborate";

export interface FpaModule {
  id: ModuleId;
  label: string;
  slug: string;
  icon: string;
  step: number;
  aiAugmented: boolean;
  section?: "planning" | "industry" | "autopilot" | "reports" | "admin";
  /** Hidden from the sidebar for a focused, story-led demo; the route still works. */
  hidden?: boolean;
}

export const MODULES: FpaModule[] = [
  { id: "executive", label: "Executive Dashboard", slug: "/", icon: "gauge", step: 1, aiAugmented: true, section: "planning" },
  { id: "risk", label: "Risk Monitor", slug: "/risk", icon: "umbrella", step: 2, aiAugmented: true, section: "planning" },
  { id: "campaigns", label: "Campaigns", slug: "/campaigns", icon: "message-square", step: 3, aiAugmented: true, section: "planning" },
  { id: "targets", label: "Top-Down Targets", slug: "/targets", icon: "target", step: 2, aiAugmented: true, section: "planning", hidden: true },
  { id: "revenue", label: "Premium & New Business Planning", slug: "/revenue", icon: "trending-up", step: 3, aiAugmented: true, section: "planning", hidden: true },
  { id: "opex", label: "OpEx Planning", slug: "/opex", icon: "bar-chart-3", step: 4, aiAugmented: true, section: "planning", hidden: true },
  { id: "cogs", label: "Claims & Service Result", slug: "/cogs", icon: "layers", step: 5, aiAugmented: false, section: "planning", hidden: true },
  { id: "headcount", label: "Workforce & Actuarial Capacity", slug: "/headcount", icon: "users", step: 6, aiAugmented: true, section: "planning", hidden: true },
  { id: "capex", label: "CapEx & Depreciation", slug: "/capex", icon: "building", step: 7, aiAugmented: false, section: "planning", hidden: true },
  { id: "ifrs17-csm", label: "Insurance Service Margin", slug: "/ifrs17-csm", icon: "file-key", step: 13, aiAugmented: true, section: "industry", hidden: true },
  { id: "reserve-adequacy", label: "Reserve Adequacy", slug: "/reserve-adequacy", icon: "shield-check", step: 14, aiAugmented: true, section: "industry", hidden: true },
  { id: "consolidation", label: "Group Consolidation", slug: "/consolidation", icon: "layers", step: 11, aiAugmented: false, section: "planning", hidden: true },
  { id: "financial-statements", label: "Financial Statements", slug: "/financial-statements", icon: "file-text", step: 8, aiAugmented: false, section: "planning", hidden: true },
  { id: "scenarios", label: "Underwriting & Market Scenarios", slug: "/scenarios", icon: "git-branch", step: 9, aiAugmented: true, section: "planning", hidden: true },
  { id: "input-impact", label: "Impact Analyser", slug: "/input-impact", icon: "activity", step: 10, aiAugmented: true, section: "planning" },
  { id: "workflow", label: "Workflow & Approvals", slug: "/workflow", icon: "check-square", step: 12, aiAugmented: true, section: "planning", hidden: true },
  { id: "analyst", label: "Ask Cortex Analyst", slug: "/analyst", icon: "brain", step: 11, aiAugmented: true, section: "planning" },
  { id: "autopilot", label: "Snowbot Factory", slug: "/autopilot", icon: "bot", step: 40, aiAugmented: true, section: "autopilot", hidden: true },
  { id: "autopilot-control-tower", label: "Control Tower", slug: "/autopilot/control-tower", icon: "radar", step: 41, aiAugmented: true, section: "autopilot", hidden: true },
  { id: "autopilot-ledger", label: "Run Ledger", slug: "/autopilot/ledger", icon: "scroll-text", step: 42, aiAugmented: true, section: "autopilot", hidden: true },
  { id: "autopilot-inbox", label: "Approvals Inbox", slug: "/autopilot/inbox", icon: "inbox", step: 43, aiAugmented: true, section: "autopilot", hidden: true },
  { id: "autopilot-roi", label: "Autopilot ROI", slug: "/autopilot/roi", icon: "coins", step: 44, aiAugmented: true, section: "autopilot", hidden: true },
  { id: "collaborate", label: "Slack & Teams", slug: "/collaborate", icon: "message-square", step: 45, aiAugmented: true, section: "autopilot", hidden: true },
  { id: "cockpit", label: "CFO Cockpit", slug: "/reports/cockpit", icon: "award", step: 10, aiAugmented: true, section: "reports", hidden: true },
  { id: "snowcanvas", label: "SnowCanvas Decks", slug: "/reports/snowcanvas", icon: "presentation", step: 11, aiAugmented: true, section: "reports", hidden: true },
  { id: "board-pack", label: "Monthly Board Pack", slug: "/reports/board-pack", icon: "presentation", step: 11, aiAugmented: true, section: "reports", hidden: true },
  { id: "pnl-summary", label: "P&L Summary", slug: "/reports/pnl-summary", icon: "table", step: 12, aiAugmented: true, section: "reports", hidden: true },
  { id: "revenue-analysis", label: "New Business Analysis", slug: "/reports/revenue-analysis", icon: "pie-chart", step: 13, aiAugmented: true, section: "reports", hidden: true },
  { id: "gm-bridge", label: "Service Result Bridge", slug: "/reports/gm-bridge", icon: "bar-chart", step: 14, aiAugmented: true, section: "reports", hidden: true },
  { id: "expense-report", label: "Expense Report", slug: "/reports/expense-report", icon: "receipt", step: 15, aiAugmented: true, section: "reports", hidden: true },
  { id: "headcount-report", label: "Headcount Summary", slug: "/reports/headcount", icon: "users", step: 16, aiAugmented: true, section: "reports", hidden: true },
  { id: "kpi-scorecard", label: "KPI Scorecard", slug: "/scorecard", icon: "award", step: 17, aiAugmented: false, section: "reports" },
  { id: "scenario-comparison", label: "Scenario Comparison", slug: "/reports/scenario-comparison", icon: "git-branch", step: 18, aiAugmented: true, section: "reports", hidden: true },
  { id: "period-trend", label: "Period Trend", slug: "/reports/period-trend", icon: "line-chart", step: 19, aiAugmented: true, section: "reports", hidden: true },
  { id: "top-n", label: "Top N Analysis", slug: "/reports/top-n", icon: "list-ordered", step: 20, aiAugmented: true, section: "reports", hidden: true },
  { id: "forecast-bridge", label: "Forecast Bridge", slug: "/reports/forecast-bridge", icon: "bar-chart-2", step: 21, aiAugmented: true, section: "reports", hidden: true },
  { id: "admin-dimensions", label: "Dimensions & Versions", slug: "/admin/dimensions", icon: "settings", step: 22, aiAugmented: false, section: "admin", hidden: true },
  { id: "admin-coa", label: "Chart of Accounts", slug: "/admin/chart-of-accounts", icon: "book-open", step: 23, aiAugmented: false, section: "admin", hidden: true },
  { id: "admin-calc", label: "Calculation Maintenance", slug: "/admin-calc", icon: "calculator", step: 24, aiAugmented: true, section: "admin", hidden: true },
  { id: "admin-entity-security", label: "Entity Security", slug: "/admin/entity-security", icon: "shield", step: 25, aiAugmented: false, section: "admin", hidden: true },
  { id: "admin-simulator", label: "Consumption Simulator", slug: "/admin/consumption-simulator", icon: "cpu", step: 26, aiAugmented: true, section: "admin", hidden: true },
  { id: "admin-period-locks", label: "Period Locks", slug: "/admin/period-locks", icon: "lock", step: 27, aiAugmented: false, section: "admin", hidden: true },
  { id: "admin-fx-rates", label: "FX Rates", slug: "/admin/fx-rates", icon: "dollar-sign", step: 28, aiAugmented: false, section: "admin", hidden: true },
  { id: "admin-integrations", label: "Integrations", slug: "/admin/integrations", icon: "plug", step: 29, aiAugmented: false, section: "admin", hidden: true },
  { id: "admin-planning-calendar", label: "Planning Calendar", slug: "/admin/planning-calendar", icon: "calendar", step: 30, aiAugmented: false, section: "admin", hidden: true },
  { id: "admin-users", label: "Users & Roles", slug: "/admin/users", icon: "user-cog", step: 31, aiAugmented: false, section: "admin", hidden: true },
  { id: "admin-module-builder", label: "Module Builder", slug: "/admin/module-builder", icon: "puzzle", step: 32, aiAugmented: true, section: "admin", hidden: true },
  { id: "admin-plugins", label: "Plugins", slug: "/admin/plugins", icon: "package", step: 33, aiAugmented: false, section: "admin", hidden: true },
  { id: "admin-config-versions", label: "Config Versions", slug: "/admin/config-versions", icon: "git-branch", step: 34, aiAugmented: false, section: "admin", hidden: true },
  { id: "admin-dimension-security", label: "Dimension Security", slug: "/admin/dimension-security", icon: "shield-check", step: 35, aiAugmented: false, section: "admin", hidden: true },
  { id: "admin-chart-gallery", label: "Chart Gallery", slug: "/chart-gallery", icon: "bar-chart-3", step: 36, aiAugmented: false, section: "admin", hidden: true },
  { id: "admin-home", label: "Demo Reset", slug: "/admin", icon: "rotate-ccw", step: 38, aiAugmented: false, section: "admin", hidden: true },
];

// Also export as PHASES for backward compatibility with SnowPlan components
export const PHASES = MODULES;

export type RoleId = "cfo" | "fpa_director" | "revenue_lead" | "cost_lead" | "hr_director" | "admin";

export interface Role {
  id: RoleId;
  label: string;
  department: string;
}

export const ROLES: Role[] = [
  { id: "cfo", label: "Mei Lin Wong, Chief Operating Officer", department: "Operations" },
  { id: "fpa_director", label: "Arjun Nair, Planning Director", department: "Strategy & Planning" },
  { id: "revenue_lead", label: "Nur Aisyah Rahman, Growth Lead", department: "Growth" },
  { id: "cost_lead", label: "Daniel Koh, Service & Claims Lead", department: "Claims & Service" },
  { id: "hr_director", label: "Siti Hana Yusuf, People Director", department: "People" },
  { id: "admin", label: "Wei Jian Lim, Platform Administrator", department: "Technology" },
];

// Module write permissions: which role owns each module
export const PHASE_WRITE_ROLE: Record<ModuleId, RoleId> = {
  executive: "cfo",
  risk: "cost_lead",
  campaigns: "revenue_lead",
  revenue: "revenue_lead",
  cogs: "cost_lead",
  opex: "fpa_director",
  headcount: "hr_director",
  capex: "cfo",
  targets: "cfo",
  scenarios: "fpa_director",
  "input-impact": "cost_lead",
  consolidation: "cfo",
  pnl: "cfo",
  "financial-statements": "cfo",
  workflow: "fpa_director",
  analyst: "admin",
  "ifrs17-csm": "fpa_director",
  "reserve-adequacy": "cost_lead",
  "cockpit": "cfo",
  "snowcanvas": "cfo",
  "pnl-summary": "cfo",
  "revenue-analysis": "revenue_lead",
  "gm-bridge": "cfo",
  "expense-report": "fpa_director",
  "headcount-report": "hr_director",
  "kpi-scorecard": "cfo",
  "board-pack": "cfo",
  "scenario-comparison": "fpa_director",
  "period-trend": "fpa_director",
  "top-n": "cfo",
  "forecast-bridge": "fpa_director",
  "admin-dimensions": "admin",
  "admin-coa": "admin",
  "admin-calc": "admin",
  "admin-entity-security": "admin",
  "admin-simulator": "admin",
  "admin-period-locks": "admin",
  "admin-fx-rates": "admin",
  "admin-integrations": "admin",
  "admin-planning-calendar": "admin",
  "admin-users": "admin",
  "admin-module-builder": "admin",
  "admin-plugins": "admin",
  "admin-config-versions": "admin",
  "admin-dimension-security": "admin",
  "admin-chart-gallery": "admin",
  "admin-formulas": "admin",
  "admin-formula-editor": "admin",
  "admin-home": "admin",
  autopilot: "fpa_director", "autopilot-control-tower": "fpa_director", "autopilot-ledger": "fpa_director", "autopilot-inbox": "cfo", "autopilot-roi": "cfo", collaborate: "cfo",
};

// Access control
export function canEditTab(role: RoleId, currentModule: ModuleId, targetModule: string): boolean {
  if (role === "admin") return true;
  if (role === "cfo") return true;
  return PHASE_WRITE_ROLE[targetModule as ModuleId] === role;
}

// App context
interface AppContextType {
  currentRole: RoleId;
  setCurrentRole: (role: RoleId) => void;
  currentPhase: ModuleId;
  setCurrentPhase: (phase: ModuleId) => void;
  triggerReset: () => void;
}

const AppContext = createContext<AppContextType>({
  currentRole: "cfo",
  setCurrentRole: () => {},
  currentPhase: "executive",
  setCurrentPhase: () => {},
  triggerReset: () => {},
});

export function AppProvider({ children }: { children: ReactNode }) {
  const [currentRole, setCurrentRole] = useState<RoleId>("cfo");
  const [currentPhase, setCurrentPhase] = useState<ModuleId>("executive");
  const triggerReset = () => { setCurrentPhase("executive"); setCurrentRole("cfo"); };
  return (
    <AppContext.Provider value={{ currentRole, setCurrentRole, currentPhase, setCurrentPhase, triggerReset }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}

// Backward-compat exports for inherited SnowPlan components
export const TAB_ACCESS: Record<RoleId, string[]> = Object.fromEntries(
  ROLES.map(r => [r.id, MODULES.map(m => m.slug.replace("/", "") || "/")])
) as any;
export const ROLE_EDITABLE_TABS: Record<RoleId, string[]> = Object.fromEntries(
  ROLES.map(r => [r.id, r.id === "admin" || r.id === "cfo"
    ? MODULES.map(m => m.slug.replace("/", "") || "/")
    : Object.entries(PHASE_WRITE_ROLE).filter(([, role]) => role === r.id).map(([mod]) => mod)
  ])
) as any;
