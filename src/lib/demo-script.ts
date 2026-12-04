// Demo Script Configuration — sourced from IndustryConfig

import { CONFIG } from "./industry-config-data";

export interface DemoStep {
  say: string;
  click?: string;
}

export interface DemoPageScript {
  pageTitle: string;
  duration: string;
  steps: DemoStep[];
  value: string;
}

const _n = CONFIG.narrative.demoScript;
const _c = CONFIG.company;
const _bus = CONFIG.dimensions.secondary.values;
const _ents = CONFIG.dimensions.primary.values;

export const DEMO_SCRIPTS: Record<string, DemoPageScript> = {
  "/": {
    pageTitle: "Executive Dashboard",
    duration: "3 min",
    steps: [
      { say: _n.commandCenter },
      { say: "Everything you see is live from the planning model — no overnight batch, no Excel consolidation." },
      { say: `Let me drill into ${_bus[0]}.`, click: `Select BU = ${_bus[0]}` },
      { say: `All numbers rescale instantly — sales drop to that format's share.`, click: `Select Entity = ${_ents[0]}` },
      { say: `Now cross-cutting: ${_ents[0]} ${_bus[0]} only. Two clicks.`, click: "Reset both to ALL" },
    ],
    value: CONFIG.narrative.competitivePositioning[0] || "",
  },
  "/targets": {
    pageTitle: "Top-Down Targets",
    duration: "2 min",
    steps: [
      { say: `This is where the ${_c.cfoTitle} sets the ${CONFIG.fiscalYear.aopLabel} targets.` },
      { say: "The cascade logic ensures allocations always sum to 100%. Drag the splits and numbers rebalance." },
      { say: "We also set COGS and OpEx targets here — the full P&L is target-managed." },
    ],
    value: CONFIG.narrative.competitivePositioning[1] || "",
  },
  "/revenue": {
    pageTitle: "Revenue Planning",
    duration: "4 min",
    steps: [
      { say: _n.revenue },
      { say: `Each BU has its own ${CONFIG.pxq.volumeLabel} x ${CONFIG.pxq.priceLabel} grid.` },
      { say: "Look at the blue AI dots — those are anomaly markers from Cortex." },
      { say: "When you accept, the forecast updates immediately. The audit trail captures everything." },
    ],
    value: CONFIG.narrative.competitivePositioning[2] || "",
  },
  "/cogs": {
    pageTitle: "COGS & Margin",
    duration: "3 min",
    steps: [
      { say: _n.cogs },
      { say: `Each cost line has its own forecast method: YoY, MoM, SMA, or ML Forecast.` },
    ],
    value: CONFIG.narrative.competitivePositioning[3] || "",
  },
  "/opex": {
    pageTitle: "Operating Cost Plan",
    duration: "2 min",
    steps: [
      { say: _n.opex },
    ],
    value: "Driver-based OpEx with automatic recalculation and industry-specific cost centers.",
  },
  "/headcount": {
    pageTitle: "Headcount & Compensation",
    duration: "2 min",
    steps: [
      { say: _n.headcount },
    ],
    value: "Automated attrition modelling with AI attrition-risk detection.",
  },
  "/capex": {
    pageTitle: "Estate & Digital Investment",
    duration: "2 min",
    steps: [
      { say: _n.capex },
    ],
    value: "Integrated asset model with depreciation auto-calculation.",
  },
  "/financial-statements": {
    pageTitle: "Financial Statements",
    duration: "3 min",
    steps: [
      { say: _n.financialStatements },
    ],
    value: "Three-statement model with automatic inter-statement linkages.",
  },
  "/scenarios": {
    pageTitle: "Scenario Analysis",
    duration: "3 min",
    steps: [
      { say: _n.scenarios },
    ],
    value: "Real-time what-if with visual waterfall bridge.",
  },
  "/consolidation": {
    pageTitle: "Group Consolidation",
    duration: "3 min",
    steps: [
      { say: _n.consolidation },
    ],
    value: "Real-time group consolidation with IC elimination.",
  },
};

// Fallback for pages without a dedicated script
export const DEFAULT_DEMO_SCRIPT: DemoPageScript = {
  pageTitle: "Page",
  duration: "1 min",
  steps: [
    { say: `This page is part of the ${CONFIG.company.full} planning model — every figure ties back to the same governed data in Snowflake.` },
  ],
  value: CONFIG.narrative.competitivePositioning[0] || "",
};

