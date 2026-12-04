"use client";
import { CONFIG } from "@/lib/industry-config-data";
import React, { useState, useMemo, useEffect, useCallback } from "react";
import { validateFormula, buildDependencyGraph, topoSort, parseExpression } from "@/lib/calc-engine";
import type { FormulaRow } from "@/lib/calc-engine";
import { apiFetch, IS_PAGES } from "@/lib/api-fetch";

// ─── PLANNING COA DATA ─────────────────────────────────────
const PLANNING_ACCOUNTS = [
  { code: "1000", name: "Net Revenue", type: "IS", section: "Revenue", parent: null, isLeaf: false, glCount: 4 },
  { code: "1100", name: "Gross Revenue", type: "IS", section: "Revenue", parent: "1000", isLeaf: true, glCount: 3 },
  { code: "1200", name: "Revenue Deductions", type: "IS", section: "Revenue", parent: "1000", isLeaf: true, glCount: 1 },
  { code: "2000", name: "Cost of Goods Sold", type: "IS", section: "COGS", parent: null, isLeaf: false, glCount: 6 },
  { code: "2100", name: "Direct Materials", type: "IS", section: "COGS", parent: "2000", isLeaf: true, glCount: 3 },
  { code: "2200", name: "Direct Labor", type: "IS", section: "COGS", parent: "2000", isLeaf: true, glCount: 2 },
  { code: "2300", name: "Manufacturing Overhead", type: "IS", section: "COGS", parent: "2000", isLeaf: true, glCount: 1 },
  { code: "3000", name: "Operating Expenses", type: "IS", section: "OpEx", parent: null, isLeaf: false, glCount: 14 },
  { code: "3100", name: "Sales & Marketing", type: "IS", section: "OpEx", parent: "3000", isLeaf: true, glCount: 3 },
  { code: "3200", name: "Product Development", type: "IS", section: "OpEx", parent: "3000", isLeaf: true, glCount: 2 },
  { code: "3300", name: "General & Administrative", type: "IS", section: "OpEx", parent: "3000", isLeaf: true, glCount: 2 },
  { code: "3400", name: "Depreciation & Amortization", type: "IS", section: "OpEx", parent: "3000", isLeaf: true, glCount: 1 },
  { code: "4100", name: "Operations & Network", type: "IS", section: "OpEx Cost Centers", parent: "3000", isLeaf: true, glCount: 3 },
  { code: "4400", name: "Supply Chain & Logistics", type: "IS", section: "OpEx Cost Centers", parent: "3000", isLeaf: true, glCount: 3 },
  { code: "4500", name: "Sales & Marketing", type: "IS", section: "OpEx Cost Centers", parent: "3000", isLeaf: true, glCount: 4 },
  { code: "4800", name: "G&A — Head Office", type: "IS", section: "OpEx Cost Centers", parent: "3000", isLeaf: true, glCount: 2 },
  { code: "4900", name: "IT & Digital", type: "IS", section: "OpEx Cost Centers", parent: "3000", isLeaf: true, glCount: 3 },
  { code: "4000", name: "Current Assets", type: "BS", section: "Assets", parent: null, isLeaf: false, glCount: 4 },
  { code: "4010", name: "Cash & Short-Term Investments", type: "BS", section: "Assets", parent: "4000", isLeaf: true, glCount: 1 },
  { code: "4020", name: "Trade & Card Receivables", type: "BS", section: "Assets", parent: "4000", isLeaf: true, glCount: 1 },
  { code: "4030", name: "Inventories", type: "BS", section: "Assets", parent: "4000", isLeaf: true, glCount: 1 },
  { code: "4040", name: "Prepayments & Other", type: "BS", section: "Assets", parent: "4000", isLeaf: true, glCount: 1 },
  { code: "5000", name: "Property, Shop Estate & Equipment (Net)", type: "BS", section: "Assets", parent: null, isLeaf: true, glCount: 2 },
  { code: "6000", name: "Cash from Operations", type: "CF", section: "Operating", parent: null, isLeaf: false, glCount: 3 },
  { code: "6100", name: "D&A Add-back", type: "CF", section: "Operating", parent: "6000", isLeaf: true, glCount: 1 },
  { code: "6200", name: "Working Capital Changes", type: "CF", section: "Operating", parent: "6000", isLeaf: true, glCount: 2 },
];

// ─── GL ACCOUNTS WITH MAPPING METADATA ───────────────────────
type MappingSource = "AI_AUTO" | "AI_CONFIRMED" | "MANUAL" | null;

interface GlAccount {
  code: string;
  name: string;
  group: string;
  type: string;
  source: string;
  mappedTo: string | null;
  mappingSource: MappingSource;
  aiSuggestion?: { target: string; confidence: number; reason: string };
  unmappedReason?: string;
}

const INITIAL_GL_ACCOUNTS: GlAccount[] = [
  { code: "400000", name: "Revenue - Domestic", group: "Revenue", type: "P&L", source: "ERP", mappedTo: "1100", mappingSource: "AI_AUTO" },
  { code: "400100", name: "Revenue - Export", group: "Revenue", type: "P&L", source: "ERP", mappedTo: "1100", mappingSource: "AI_AUTO" },
  { code: "400200", name: "Revenue - Extensions & Innovation", group: "Revenue", type: "P&L", source: "ERP", mappedTo: "1100", mappingSource: "AI_AUTO" },
  { code: "410000", name: "Sales Returns & Allowances", group: "Revenue", type: "P&L", source: "ERP", mappedTo: "1200", mappingSource: "AI_AUTO" },
  { code: "500000", name: "Direct Costs - Primary Inputs", group: "COGS", type: "P&L", source: "ERP", mappedTo: "2100", mappingSource: "AI_AUTO" },
  { code: "500100", name: "Direct Costs - Secondary Inputs", group: "COGS", type: "P&L", source: "ERP", mappedTo: "2100", mappingSource: "AI_AUTO" },
  { code: "500200", name: "Packaging Materials", group: "COGS", type: "P&L", source: "ERP", mappedTo: "2100", mappingSource: "AI_AUTO" },
  { code: "510000", name: "Production Labor - Manufacturing", group: "COGS", type: "P&L", source: "ERP", mappedTo: "2200", mappingSource: "AI_AUTO" },
  { code: "510100", name: "Production Labor - Finishing", group: "COGS", type: "P&L", source: "ERP", mappedTo: "2200", mappingSource: "AI_AUTO" },
  { code: "520000", name: "Warehouse & Storage", group: "COGS", type: "P&L", source: "ERP", mappedTo: "2300", mappingSource: "AI_AUTO" },
  { code: "600000", name: "Advertising & Media", group: "SG&A", type: "P&L", source: "ERP", mappedTo: "3100", mappingSource: "AI_AUTO" },
  { code: "600100", name: "Marketing & Customer Programmes", group: "SG&A", type: "P&L", source: "ERP", mappedTo: "3100", mappingSource: "AI_AUTO" },
  { code: "600200", name: "Sponsorship & Events", group: "SG&A", type: "P&L", source: "ERP", mappedTo: "3100", mappingSource: "AI_AUTO" },
  { code: "610000", name: "Innovation & NPD", group: "R&D", type: "P&L", source: "ERP", mappedTo: "3200", mappingSource: "AI_AUTO" },
  { code: "610100", name: "Quality & Lab Testing", group: "R&D", type: "P&L", source: "ERP", mappedTo: "3200", mappingSource: "AI_AUTO" },
  { code: "620000", name: "Head Office - Finance", group: "G&A", type: "P&L", source: "ERP", mappedTo: "3300", mappingSource: "AI_AUTO" },
  { code: "620100", name: "Head Office - HR & Legal", group: "G&A", type: "P&L", source: "ERP", mappedTo: "3300", mappingSource: "AI_AUTO" },
  { code: "700000", name: "Depreciation - Production", group: "D&A", type: "P&L", source: "ERP", mappedTo: "3400", mappingSource: "AI_AUTO" },
  // 4 unmapped accounts with AI explanations
  {
    code: "650000", name: "Online Order Delivery Charges Received", group: "Online", type: "P&L", source: "Oracle Finance",
    mappedTo: null, mappingSource: null,
    unmappedReason: "Cross-functional cost: could classify as COGS (2300 Manufacturing Overhead — distribution is part of delivered cost) or OpEx (3100 Sales & Marketing — freight tied to customer delivery). Depends on company cost allocation policy.",
    aiSuggestion: { target: "2300", confidence: 0.62, reason: "IAS 2 standard includes delivery to customer location in cost of inventory. 62% of peer group companies classify outbound freight under COGS." },
  },
  {
    code: "650100", name: "Import Duty on General Merchandise", group: "Supply Chain", type: "P&L", source: "Oracle Finance",
    mappedTo: null, mappingSource: null,
    unmappedReason: "Import duties can sit in merchandise cost (cost to bring goods to sellable condition) or supply chain. No clear semantic match in the current plan structure.",
    aiSuggestion: { target: "2100", confidence: 0.61, reason: "IAS 2.11 includes import duties in cost of purchase, so merchandise cost is the closest match." },
  },
  {
    code: "660000", name: "Data Platform Consumption", group: "Technology", type: "P&L", source: "Oracle Finance",
    mappedTo: null, mappingSource: null,
    unmappedReason: "New GL code: first appearance in the latest chart extract. No historical mapping pattern. Could map to Technology & Data (3200) or Head Office (3300).",
    aiSuggestion: { target: "3200", confidence: 0.78, reason: "Platform consumption is a technology run cost; 78% confidence based on GL naming and the existing Technology & Data mappings." },
  },
  {
    code: "670000", name: "Executive Compensation", group: "People", type: "P&L", source: "ERP",
    mappedTo: null, mappingSource: null,
    unmappedReason: "Split allocation required: executive compensation typically splits across G&A (base salary), Sales & Marketing (CMO allocation), and Product Development (CTO allocation). Single-target mapping is insufficient for proper cost attribution.",
    aiSuggestion: { target: "3300", confidence: 0.71, reason: "Primary classification is G&A for consolidated reporting. Note: for management reporting, consider multi-target split (60% G&A, 25% S&M, 15% R&D based on exec team composition)." },
  },
];

type CoaTab = "planning" | "gl_mappings" | "calculations";

export default function ChartOfAccountsPage() {
  const [activeTab, setActiveTab] = useState<CoaTab>("gl_mappings");
  const [glAccounts, setGlAccounts] = useState<GlAccount[]>(INITIAL_GL_ACCOUNTS);
  const [searchTerm, setSearchTerm] = useState("");
  const [showUnmappedOnly, setShowUnmappedOnly] = useState(false);

  const unmappedCount = glAccounts.filter(a => !a.mappedTo).length;
  const mappedCount = glAccounts.filter(a => a.mappedTo).length;

  const tabs: { id: CoaTab; label: string; badge?: string; color?: string }[] = [
    { id: "planning", label: "Planning COA" },
    { id: "gl_mappings", label: "GL Accounts & Mappings", badge: unmappedCount > 0 ? `${unmappedCount} unmapped` : undefined },
    { id: "calculations", label: "Calculations", color: "var(--warning)" },
  ];

  const handleAcceptAiMapping = (glCode: string) => {
    setGlAccounts(prev => prev.map(a => {
      if (a.code !== glCode || !a.aiSuggestion) return a;
      return { ...a, mappedTo: a.aiSuggestion.target, mappingSource: "AI_CONFIRMED" as MappingSource };
    }));
  };

  const handleManualMapping = (glCode: string, planCode: string) => {
    setGlAccounts(prev => prev.map(a => {
      if (a.code !== glCode) return a;
      return { ...a, mappedTo: planCode || null, mappingSource: planCode ? "MANUAL" as MappingSource : null };
    }));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <h1 style={{ font: "var(--font-heading)", color: "var(--text-primary)" }}>Chart of Accounts</h1>
            <span style={{ fontSize: 11, padding: "3px 10px", borderRadius: 12, background: "rgba(30,95,160,0.08)", color: "var(--accent)", fontWeight: 500 }}>AI-Augmented</span>
          </div>
          <p style={{ font: "var(--font-body)", color: "var(--text-muted)", marginTop: 4 }}>Manage planning COA structure and GL-to-Plan account mappings</p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {unmappedCount > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 6, background: "rgba(217,119,6,0.08)", border: "1px solid rgba(217,119,6,0.2)" }}>
              <span style={{ fontSize: 11, color: "var(--warning)", fontWeight: 500 }}>⚠ {unmappedCount} unmapped</span>
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 6, background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.2)" }}>
            <span style={{ fontSize: 11, color: "var(--success)", fontWeight: 500 }}>✓ {mappedCount} mapped</span>
          </div>
        </div>
      </div>

      {/* Tab Strip */}
      <div style={{ display: "flex", gap: 0, borderBottom: "1px solid var(--bg-card-border)" }}>
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: "10px 20px", fontSize: 13,
              fontWeight: activeTab === tab.id ? 600 : 400,
              /* color set by border rule above */
              background: "none", border: "none",
              borderBottom: activeTab === tab.id ? `2px solid ${tab.color ?? 'var(--accent)'}` : "2px solid transparent",
              color: activeTab === tab.id ? (tab.color ?? 'var(--accent)') : 'var(--text-muted)',
              cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
            }}
          >
            {tab.label}
            {tab.badge && <span style={{ fontSize: 9, padding: "2px 6px", borderRadius: 8, background: "rgba(217,119,6,0.12)", color: "var(--warning)", fontWeight: 600 }}>{tab.badge}</span>}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: "20px 24px" }}>
        {activeTab === "planning" && <PlanningCoaTab accounts={PLANNING_ACCOUNTS} />}
        {activeTab === "calculations" && <CalculationsTab />}
        {activeTab === "gl_mappings" && (
          <GlMappingsTab
            glAccounts={glAccounts}
            planAccounts={PLANNING_ACCOUNTS}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            showUnmappedOnly={showUnmappedOnly}
            onToggleUnmapped={() => setShowUnmappedOnly(!showUnmappedOnly)}
            onAcceptAi={handleAcceptAiMapping}
            onManualMap={handleManualMapping}
          />
        )}
      </div>

      {/* Footer */}
      <div style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", gap: 12 }}>
        <span>Source: DIM_ACCOUNT · DIM_GL_ACCOUNT · MAP_GL_TO_PLAN</span>
        <span>·</span>
        <span>SAP S/4HANA</span>
        <span>·</span>
        <span>Cortex AI Mapping Engine v2.1</span>
      </div>
    </div>
  );
}

// ─── PLANNING COA TAB ───────────────────────────────────────
function PlanningCoaTab({ accounts }: { accounts: typeof PLANNING_ACCOUNTS }) {
  const sections = ["IS", "BS", "CF"] as const;
  const sectionLabels: Record<string, string> = { IS: "Income Statement", BS: "Balance Sheet", CF: "Cash Flow" };
  const sectionColors: Record<string, string> = { IS: "var(--accent)", BS: "var(--success)", CF: "var(--warning)" };
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ IS: true, BS: true, CF: true });
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    if (!search) return accounts;
    const q = search.toLowerCase();
    return accounts.filter(a => a.name.toLowerCase().includes(q) || a.code.includes(q) || a.section.toLowerCase().includes(q));
  }, [accounts, search]);

  const toggleSection = (s: string) => setExpanded(prev => ({ ...prev, [s]: !prev[s] }));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Search */}
      <input
        value={search}
        onChange={e => setSearch(e.target.value)}
        placeholder="Search accounts... (e.g. ebitda, revenue, cash)"
        style={{ width: "100%", padding: "8px 12px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 6, background: "var(--bg-primary)", color: "var(--text-primary)", outline: "none" }}
      />

      {sections.map(section => {
        const sectionAccounts = filtered.filter(a => a.type === section);
        if (sectionAccounts.length === 0 && search) return null;
        const isExpanded = expanded[section];
        return (
          <div key={section} style={{ border: "1px solid var(--bg-card-border)", borderRadius: 8, overflow: "hidden" }}>
            {/* Collapsible header */}
            <div
              onClick={() => toggleSection(section)}
              style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", cursor: "pointer", background: "var(--bg-secondary)", userSelect: "none" }}
            >
              <span style={{ fontSize: 10, color: "var(--text-muted)", transform: isExpanded ? "rotate(90deg)" : "none", transition: "transform 0.15s" }}>▶</span>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: sectionColors[section] }} />
              <span style={{ fontSize: 12, fontWeight: 600, color: sectionColors[section] }}>{sectionLabels[section]}</span>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>({sectionAccounts.length} accounts)</span>
            </div>

            {/* Accounts table */}
            {isExpanded && (
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: "left", padding: "4px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>Code</th>
                    <th style={{ textAlign: "left", padding: "4px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>Account Name</th>
                    <th style={{ textAlign: "left", padding: "4px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>Section</th>
                    <th style={{ textAlign: "right", padding: "4px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>GL Mapped</th>
                  </tr>
                </thead>
                <tbody>
                  {sectionAccounts.map(acc => (
                    <tr key={acc.code} style={{ borderBottom: "1px solid var(--bg-card-border)", background: search && acc.name.toLowerCase().includes(search.toLowerCase()) ? "rgba(30,95,160,0.04)" : undefined }}>
                      <td style={{ padding: "5px 8px", fontFeatureSettings: '"tnum"', color: "var(--text-muted)", fontSize: 11 }}>{acc.code}</td>
                      <td style={{ padding: "5px 8px", paddingLeft: (acc.parent ? 24 : 8), fontWeight: acc.isLeaf ? 400 : 600 }}>{acc.name}</td>
                      <td style={{ padding: "5px 8px", color: "var(--text-muted)" }}>{acc.section}</td>
                      <td style={{ padding: "5px 8px", textAlign: "right", fontFeatureSettings: '"tnum"' }}>{acc.isLeaf ? acc.glCount : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── GL ACCOUNTS & MAPPINGS TAB (MERGED) ─────────────────────
function GlMappingsTab({ glAccounts, planAccounts, searchTerm, onSearchChange, showUnmappedOnly, onToggleUnmapped, onAcceptAi, onManualMap }: {
  glAccounts: GlAccount[];
  planAccounts: typeof PLANNING_ACCOUNTS;
  searchTerm: string;
  onSearchChange: (v: string) => void;
  showUnmappedOnly: boolean;
  onToggleUnmapped: () => void;
  onAcceptAi: (glCode: string) => void;
  onManualMap: (glCode: string, planCode: string) => void;
}) {
  const filtered = useMemo(() => {
    let accts = glAccounts;
    if (showUnmappedOnly) accts = accts.filter(a => !a.mappedTo);
    if (searchTerm) accts = accts.filter(a => a.name.toLowerCase().includes(searchTerm.toLowerCase()) || a.code.includes(searchTerm));
    return accts;
  }, [glAccounts, searchTerm, showUnmappedOnly]);

  const unmapped = filtered.filter(a => !a.mappedTo);
  const mapped = filtered.filter(a => a.mappedTo);
  const leafAccounts = planAccounts.filter(a => a.isLeaf);

  const sourceBadge = (src: MappingSource) => {
    if (!src) return null;
    const colors: Record<string, { bg: string; text: string; label: string }> = {
      AI_AUTO: { bg: "rgba(30,95,160,0.08)", text: "var(--accent)", label: "AI Auto" },
      AI_CONFIRMED: { bg: "rgba(16,185,129,0.08)", text: "var(--success)", label: "AI Confirmed" },
      MANUAL: { bg: "rgba(139,92,246,0.08)", text: "#8B5CF6", label: "Manual" },
    };
    const c = colors[src];
    return <span style={{ fontSize: 9, padding: "2px 6px", borderRadius: 8, background: c.bg, color: c.text, fontWeight: 600 }}>{c.label}</span>;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Toolbar */}
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <input
          value={searchTerm}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search GL accounts..."
          style={{ flex: 1, padding: "6px 12px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 6, background: "var(--bg-primary)", outline: "none" }}
        />
        <button
          onClick={onToggleUnmapped}
          style={{ padding: "6px 12px", fontSize: 11, fontWeight: 500, border: "1px solid var(--bg-card-border)", borderRadius: 6, background: showUnmappedOnly ? "var(--warning)" : "var(--bg-primary)", color: showUnmappedOnly ? "#fff" : "var(--text-secondary)", cursor: "pointer" }}
        >
          {showUnmappedOnly ? "Show All" : `Unmapped Only (${glAccounts.filter(a => !a.mappedTo).length})`}
        </button>
      </div>

      {/* Unmapped section (shown first, expanded) */}
      {unmapped.length > 0 && (
        <div style={{ border: "1px solid rgba(217,119,6,0.25)", borderRadius: 8, overflow: "hidden" }}>
          <div style={{ padding: "8px 14px", background: "rgba(217,119,6,0.06)", borderBottom: "1px solid rgba(217,119,6,0.15)", display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--warning)" }}>⚠ {unmapped.length} Accounts Require Manual Review</span>
            <span style={{ fontSize: 10, color: "var(--text-muted)" }}>— Cortex AI could not auto-map with sufficient confidence</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {unmapped.map(acc => (
              <UnmappedAccountRow key={acc.code} account={acc} planAccounts={leafAccounts} onAcceptAi={onAcceptAi} onManualMap={onManualMap} />
            ))}
          </div>
        </div>
      )}

      {/* Mapped accounts table */}
      <div>
        <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>
          Mapped Accounts ({mapped.length})
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, fontFeatureSettings: '"tnum"' }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", padding: "4px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>GL Code</th>
              <th style={{ textAlign: "left", padding: "4px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>GL Account</th>
              <th style={{ textAlign: "left", padding: "4px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>Group</th>
              <th style={{ textAlign: "center", padding: "4px 8px", fontSize: 11, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>→</th>
              <th style={{ textAlign: "left", padding: "4px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>Plan Account</th>
              <th style={{ textAlign: "right", padding: "4px 8px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", borderBottom: "1px solid var(--bg-card-border)" }}>Source</th>
            </tr>
          </thead>
          <tbody>
            {mapped.map(acc => {
              const planAcc = planAccounts.find(p => p.code === acc.mappedTo);
              return (
                <tr key={acc.code} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                  <td style={{ padding: "5px 8px", fontSize: 11, color: "var(--text-muted)" }}>{acc.code}</td>
                  <td style={{ padding: "5px 8px" }}>{acc.name}</td>
                  <td style={{ padding: "5px 8px", color: "var(--text-muted)", fontSize: 11 }}>{acc.group}</td>
                  <td style={{ textAlign: "center", color: "var(--success)", fontSize: 11 }}>→</td>
                  <td style={{ padding: "5px 8px", fontWeight: 500 }}><span style={{ color: "var(--text-muted)", fontSize: 10 }}>{acc.mappedTo}</span> {planAcc?.name}</td>
                  <td style={{ padding: "5px 8px", textAlign: "right" }}>{sourceBadge(acc.mappingSource)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── UNMAPPED ACCOUNT ROW (EXPANDABLE) ───────────────────────
function UnmappedAccountRow({ account, planAccounts, onAcceptAi, onManualMap }: {
  account: GlAccount;
  planAccounts: typeof PLANNING_ACCOUNTS;
  onAcceptAi: (glCode: string) => void;
  onManualMap: (glCode: string, planCode: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const suggestedPlan = planAccounts.find(p => p.code === account.aiSuggestion?.target);

  return (
    <div style={{ borderBottom: "1px solid rgba(217,119,6,0.12)" }}>
      {/* Summary row */}
      <div
        onClick={() => setExpanded(!expanded)}
        style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", cursor: "pointer", background: expanded ? "rgba(217,119,6,0.03)" : "transparent" }}
      >
        <span style={{ fontSize: 10, color: "var(--text-muted)", transform: expanded ? "rotate(90deg)" : "none", transition: "transform 0.15s" }}>▶</span>
        <span style={{ fontSize: 11, color: "var(--text-muted)", fontFeatureSettings: '"tnum"', minWidth: 50 }}>{account.code}</span>
        <span style={{ fontSize: 12, fontWeight: 500, flex: 1 }}>{account.name}</span>
        <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 8, background: "rgba(217,119,6,0.1)", color: "var(--warning)", fontWeight: 500 }}>{account.group}</span>
        <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{account.source}</span>
      </div>

      {/* Expanded detail */}
      {expanded && (
        <div style={{ padding: "0 14px 14px 34px", display: "flex", flexDirection: "column", gap: 10 }}>
          {/* Why not auto-mapped */}
          <div style={{ padding: "8px 12px", borderRadius: 6, background: "rgba(107,114,128,0.04)", border: "1px solid var(--bg-card-border)" }}>
            <div style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>Why Not Auto-Mapped</div>
            <div style={{ fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.5 }}>{account.unmappedReason}</div>
          </div>

          {/* AI suggestion */}
          {account.aiSuggestion && (
            <div style={{ padding: "8px 12px", borderRadius: 6, background: "rgba(30,95,160,0.04)", border: "1px solid rgba(30,95,160,0.15)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--accent)" }} />
                <span style={{ fontSize: 10, fontWeight: 600, color: "var(--accent)" }}>CORTEX AI SUGGESTION</span>
                <span style={{ fontSize: 10, color: "var(--text-muted)", marginLeft: "auto" }}>Confidence: {Math.round(account.aiSuggestion.confidence * 100)}%</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>Map to: {account.aiSuggestion.target} {suggestedPlan?.name}</span>
              </div>
              <div style={{ fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.4, marginBottom: 8 }}>{account.aiSuggestion.reason}</div>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={(e) => { e.stopPropagation(); onAcceptAi(account.code); }} style={{ padding: "4px 12px", fontSize: 11, fontWeight: 500, background: "var(--accent)", color: "#fff", border: "none", borderRadius: 4, cursor: "pointer" }}>Accept AI Mapping</button>
                <span style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", alignItems: "center" }}>or map manually →</span>
                <select
                  defaultValue=""
                  onChange={(e) => { e.stopPropagation(); onManualMap(account.code, e.target.value); }}
                  style={{ fontSize: 11, padding: "3px 8px", border: "1px solid var(--bg-card-border)", borderRadius: 4, background: "var(--bg-primary)", color: "var(--text-primary)", cursor: "pointer" }}
                >
                  <option value="" disabled>Select plan account...</option>
                  {planAccounts.map(p => <option key={p.code} value={p.code}>{p.code} — {p.name}</option>)}
                </select>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── CALCULATIONS TAB ─────────────────────────────────────────────────

const CALC_TYPE_COLORS: Record<string, string> = {
  INPUT:      "var(--text-muted)",
  AGG:        "var(--accent)",
  FORMULA:    "var(--chart-1)",
  TIME:       "var(--success)",
  ALLOCATION: "var(--chart-5)",
};

const CALC_TYPE_LABELS: Record<string, string> = {
  INPUT: "Input", AGG: "Aggregate", FORMULA: "Formula", TIME: "Time/LAG", ALLOCATION: "Allocation",
};

const SOURCE_COLORS: Record<string, string> = {
  MANUAL: "var(--accent)",
  AI_SUGGESTED: "var(--warning)",
  AI_CONFIRMED: "var(--success)",
};

function CalculationsTab() {
  const [formulas, setFormulas] = useState<FormulaRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editExpr, setEditExpr] = useState("");
  const [validation, setValidation] = useState<{ valid: boolean; errors: string[]; tier: number | null } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<any | null>(null);
  const [filterSource, setFilterSource] = useState<string>("ALL");
  const [filterType, setFilterType] = useState<string>("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({ IS: true, BS: false, CF: false, STAT: false });

  const fetchFormulas = useCallback(async () => {
    setLoading(true);
    try {
      const json = await apiFetch<any>("/api/coa/formulas");
      if (json?.items) setFormulas(json.items);
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => { fetchFormulas(); }, [fetchFormulas]);

  const { tiers } = useMemo(() => {
    if (formulas.length === 0) return { tiers: [] };
    const graph = buildDependencyGraph(formulas);
    return topoSort(graph);
  }, [formulas]);

  const tierOf = useMemo(() => {
    const map = new Map<string, number>();
    tiers.forEach((tier, i) => tier.forEach(code => map.set(code, i)));
    return map;
  }, [tiers]);

  const validateExpr = async (expr: string, accountCode: string) => {
    if (!expr) { setValidation(null); return; }
    try {
      const json = await apiFetch<any>("/api/coa/formulas/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountCode, expression: expr, calcType: "FORMULA" }),
      });
      if (json && !json.error) setValidation(json);
    } catch {}
  };

  const saveFormula = async (f: FormulaRow) => {
    if (IS_PAGES) return;
    await apiFetch("/api/coa/formulas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accountCode: f.accountCode, calcType: f.calcType, expression: editExpr }),
    });
    setEditingId(null);
    setValidation(null);
    fetchFormulas();
  };

  const runAiSuggest = async () => {
    setAiLoading(true); setAiMessage(null);
    try {
      if (IS_PAGES) return;
      const json = await apiFetch<any>("/api/coa/ai-suggest-formulas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (json?.count !== undefined) {
        setAiMessage(`AI suggested ${json.count} formula(s). Refreshing...`);
        fetchFormulas();
      } else setAiMessage(`Error: ${json?.message || "Unknown error"}`);
    } catch (e: any) { setAiMessage(`Error: ${e.message}`); }
    setAiLoading(false);
  };

  const runRecalcPreview = async (f: FormulaRow) => {
    const json = await apiFetch<any>("/api/coa/formulas/recalc-preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ proposedFormula: { ...f, expression: editExpr } }),
    });
    if (json && !json.error) setPreviewData(json);
  };

  const confirmAiFormula = async (f: FormulaRow) => {
    if (IS_PAGES) return;
    await apiFetch("/api/coa/formulas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...f, formulaSource: "AI_CONFIRMED" }),
    });
    fetchFormulas();
  };

  const filtered = formulas.filter(f =>
    (filterSource === "ALL" || f.formulaSource === filterSource) &&
    (filterType === "ALL" || f.calcType === filterType) &&
    (searchTerm === "" ||
      f.accountCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ((f as any).accountName ?? "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (f.expression ?? "").toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const SECTION_LABELS: Record<string, string> = { IS: "Income Statement", BS: "Balance Sheet", CF: "Cash Flow", STAT: "Drivers (STAT)" };
  const SECTION_COLORS: Record<string, string> = { IS: "var(--accent)", BS: "var(--success)", CF: "var(--warning)", STAT: "var(--chart-5)" };

  const grouped = useMemo(() => {
    const groups: Record<string, typeof filtered> = { IS: [], BS: [], CF: [], STAT: [] };
    for (const f of filtered) {
      const type = (f as any).accountType ?? "IS";
      if (groups[type]) groups[type].push(f);
      else groups["IS"].push(f);
    }
    return groups;
  }, [filtered]);

  const toggleSection = (section: string) => {
    setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  return (
    <div>
      {/* Header bar */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
        <button
          onClick={runAiSuggest}
          disabled={aiLoading}
          style={{ background: "var(--accent)", color: "#fff", border: "none", borderRadius: 4, padding: "6px 14px", fontSize: 13, fontWeight: 600, cursor: aiLoading ? "wait" : "pointer" }}
        >
          {aiLoading ? "Generating..." : "AI Suggest Formulas"}
        </button>
        {aiMessage && <span style={{ fontSize: 12, color: "var(--success)" }}>{aiMessage}</span>}
        <div style={{ flex: 1 }} />
        <input
          type="text"
          placeholder="Search accounts... (e.g. ebitda, rev, tax)"
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          style={{ width: 220, fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 3, padding: "5px 10px", background: "var(--bg-card)", color: "var(--text-primary)", outline: "none" }}
        />
        <select
          value={filterType}
          onChange={e => setFilterType(e.target.value)}
          style={{ fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 3, padding: "4px 8px", background: "var(--bg-card)", color: "var(--text-secondary)" }}
        >
          <option value="ALL">All Types</option>
          {["INPUT", "AGG", "FORMULA", "TIME", "ALLOCATION"].map(t => (
            <option key={t} value={t}>{CALC_TYPE_LABELS[t]}</option>
          ))}
        </select>
        <select
          value={filterSource}
          onChange={e => setFilterSource(e.target.value)}
          style={{ fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 3, padding: "4px 8px", background: "var(--bg-card)", color: "var(--text-secondary)" }}
        >
          <option value="ALL">All Sources</option>
          <option value="MANUAL">Manual</option>
          <option value="AI_SUGGESTED">AI Suggested</option>
          <option value="AI_CONFIRMED">AI Confirmed</option>
        </select>
        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{filtered.length} formulas</span>
      </div>

      {/* Formula grid */}
      {loading ? (
        <div style={{ padding: 32, textAlign: "center", color: "var(--text-muted)", fontSize: 13 }}>Loading formulas...</div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
            <thead>
              <tr style={{ background: "var(--bg-secondary)" }}>
                {["Account", "Calc Type", "Expression", "Time Op", "Tier", "Source", "Status"].map(h => (
                  <th key={h} style={{ padding: "6px 10px", textAlign: "left", fontWeight: 600, fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", borderBottom: "1px solid var(--bg-card-border)", whiteSpace: "nowrap" }}>{h}</th>
                ))}
                <th style={{ width: 60 }} />
              </tr>
            </thead>
            <tbody>
              {(["IS", "BS", "CF", "STAT"] as const).map(section => {
                const sectionFormulas = grouped[section] ?? [];
                if (sectionFormulas.length === 0) return null;
                const isExpanded = expandedSections[section] ?? false;
                return (
                  <React.Fragment key={section}>
                    {/* Section header row */}
                    <tr
                      onClick={() => toggleSection(section)}
                      style={{ cursor: "pointer", background: "var(--bg-secondary)", userSelect: "none" }}
                    >
                      <td colSpan={8} style={{ padding: "8px 10px", fontWeight: 600, fontSize: 12, color: SECTION_COLORS[section] }}>
                        <span style={{ marginRight: 8, fontSize: 10 }}>{isExpanded ? "\u25BE" : "\u25B8"}</span>
                        <span style={{ background: `${SECTION_COLORS[section]}18`, padding: "2px 8px", borderRadius: 3, marginRight: 8, fontSize: 11, fontWeight: 700 }}>{section}</span>
                        {SECTION_LABELS[section]}
                        <span style={{ marginLeft: 8, fontSize: 11, color: "var(--text-muted)", fontWeight: 400 }}>({sectionFormulas.length})</span>
                      </td>
                    </tr>
                    {/* Formula rows (only if expanded) */}
                    {isExpanded && sectionFormulas.map(f => {
                const isEditing = editingId === f.formulaId;
                const tier = tierOf.get(f.accountCode) ?? f.sortPriority;
                const hasError = isEditing && validation && !validation.valid;

                return (
                  <tr
                    key={f.formulaId}
                    style={{ borderBottom: "1px solid var(--bg-card-border)", background: isEditing ? "var(--bg-hover)" : "var(--bg-card)" }}
                  >
                    {/* Account */}
                    <td style={{ padding: "6px 10px", color: "var(--text-primary)", whiteSpace: "nowrap" }}>
                      <span style={{ fontWeight: 600, color: "var(--accent)", marginRight: 6, fontSize: 11 }}>{f.accountCode}</span>
                      <span style={{ color: "var(--text-secondary)" }}>{(f as any).accountName ?? ""}</span>
                    </td>

                    {/* Calc Type */}
                    <td style={{ padding: "6px 10px" }}>
                      <span style={{ fontSize: 11, fontWeight: 600, color: CALC_TYPE_COLORS[f.calcType] ?? "var(--text-muted)", background: `${CALC_TYPE_COLORS[f.calcType]}18`, borderRadius: 3, padding: "2px 6px" }}>
                        {CALC_TYPE_LABELS[f.calcType]}
                      </span>
                    </td>

                    {/* Expression */}
                    <td style={{ padding: "6px 10px", maxWidth: 360 }}>
                      {isEditing ? (
                        <div>
                          <input
                            value={editExpr}
                            onChange={e => { setEditExpr(e.target.value); }}
                            onBlur={() => validateExpr(editExpr, f.accountCode)}
                            style={{
                              width: "100%", fontFamily: "monospace", fontSize: 12,
                              border: `1px solid ${hasError ? "var(--error)" : "var(--accent)"}`,
                              borderRadius: 3, padding: "4px 6px",
                              background: hasError ? "rgba(216,69,60,0.04)" : "var(--bg-card)",
                              color: "var(--text-primary)", outline: "none",
                            }}
                          />
                          {validation && !validation.valid && (
                            <div style={{ fontSize: 10, color: "var(--error)", marginTop: 3 }}>
                              {validation.errors.slice(0, 2).map((e, i) => <div key={i}>{e}</div>)}
                            </div>
                          )}
                          {validation && validation.valid && (
                            <div style={{ fontSize: 10, color: "var(--success)", marginTop: 3 }}>
                              ✓ Valid — Tier {validation.tier}
                            </div>
                          )}
                        </div>
                      ) : (
                        <code style={{ fontSize: 11, color: f.expression ? "var(--text-primary)" : "var(--text-muted)", fontFamily: "monospace" }}>
                          {f.expression ?? (f.calcType === "INPUT" ? "— manual entry —" : "SUM(children)")}
                        </code>
                      )}
                    </td>

                    {/* Time Op */}
                    <td style={{ padding: "6px 10px", color: "var(--text-muted)", fontSize: 11 }}>
                      {f.timeOperator ?? "—"}
                    </td>

                    {/* Tier */}
                    <td style={{ padding: "6px 10px", textAlign: "center" }}>
                      <span style={{ fontSize: 11, background: "var(--bg-secondary)", borderRadius: 10, padding: "2px 7px", color: "var(--text-muted)", fontWeight: 600 }}>
                        {tier}
                      </span>
                    </td>

                    {/* Source */}
                    <td style={{ padding: "6px 10px" }}>
                      <span style={{ fontSize: 11, color: SOURCE_COLORS[f.formulaSource] ?? "var(--text-muted)", fontWeight: 600 }}>
                        {f.formulaSource.replace("_", " ")}
                        {f.aiConfidence !== null && f.aiConfidence !== undefined && (
                          <span style={{ fontSize: 10, color: "var(--text-muted)", marginLeft: 4 }}>
                            ({Math.round(f.aiConfidence * 100)}%)
                          </span>
                        )}
                      </span>
                    </td>

                    {/* Status */}
                    <td style={{ padding: "6px 10px", fontSize: 11, color: "var(--text-muted)" }}>
                      {f.formulaSource === "AI_SUGGESTED" ? (
                        <button
                          onClick={() => confirmAiFormula(f)}
                          style={{ fontSize: 10, background: "var(--success)", color: "#fff", border: "none", borderRadius: 3, padding: "2px 7px", cursor: "pointer", fontWeight: 600 }}
                        >
                          Confirm
                        </button>
                      ) : (
                        <span style={{ color: "var(--success)" }}>✓</span>
                      )}
                    </td>

                    {/* Edit button */}
                    <td style={{ padding: "6px 8px", textAlign: "right" }}>
                      {isEditing ? (
                        <div style={{ display: "flex", gap: 4 }}>
                          <button
                            onClick={() => runRecalcPreview(f)}
                            style={{ fontSize: 10, background: "var(--bg-secondary)", color: "var(--text-secondary)", border: "none", borderRadius: 3, padding: "3px 7px", cursor: "pointer" }}
                          >
                            Preview
                          </button>
                          <button
                            onClick={() => saveFormula(f)}
                            disabled={!!(validation && !validation.valid)}
                            style={{ fontSize: 10, background: "var(--accent)", color: "#fff", border: "none", borderRadius: 3, padding: "3px 7px", cursor: "pointer" }}
                          >
                            Save
                          </button>
                          <button
                            onClick={() => { setEditingId(null); setValidation(null); }}
                            style={{ fontSize: 10, background: "none", color: "var(--text-muted)", border: "none", borderRadius: 3, padding: "3px 7px", cursor: "pointer" }}
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => { setEditingId(f.formulaId); setEditExpr(f.expression ?? ""); setValidation(null); }}
                          style={{ fontSize: 10, background: "none", color: "var(--text-muted)", border: "1px solid var(--bg-card-border)", borderRadius: 3, padding: "3px 7px", cursor: "pointer" }}
                        >
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Recalc Preview overlay */}
      {previewData && (
        <div style={{ marginTop: 16, background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 6, padding: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>Recalc Preview — {previewData.period} · {previewData.entity}</span>
            <button onClick={() => setPreviewData(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", fontSize: 13 }}>✕</button>
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr>
                {["Account", "Before (USDM)", "After (USDM)", "Delta", "Δ%"].map(h => (
                  <th key={h} style={{ textAlign: h === "Account" ? "left" : "right", padding: "4px 8px", color: "var(--text-muted)", fontSize: 11, fontWeight: 600, borderBottom: "1px solid var(--bg-card-border)" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(previewData.deltas ?? []).map((d: any, i: number) => (
                <tr key={i} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                  <td style={{ padding: "4px 8px", color: "var(--text-primary)", fontFamily: "monospace", fontSize: 11 }}>{d.accountCode}</td>
                  <td style={{ padding: "4px 8px", textAlign: "right", color: "var(--text-secondary)" }}>{(d.before / 1e6).toFixed(1)}</td>
                  <td style={{ padding: "4px 8px", textAlign: "right", color: "var(--text-primary)", fontWeight: 600 }}>{(d.after / 1e6).toFixed(1)}</td>
                  <td style={{ padding: "4px 8px", textAlign: "right", color: d.delta >= 0 ? "var(--success)" : "var(--error)" }}>{d.delta >= 0 ? "+" : ""}{(d.delta / 1e6).toFixed(1)}</td>
                  <td style={{ padding: "4px 8px", textAlign: "right", color: d.pct >= 0 ? "var(--success)" : "var(--error)" }}>{d.pct >= 0 ? "+" : ""}{d.pct.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div style={{ marginTop: 12, fontSize: 11, color: "var(--text-muted)" }}>
        Source: DIM_ACCOUNT_FORMULA · V_CALCULATED_STATEMENT · lib/calc-engine.ts
      </div>
    </div>
  );
}
