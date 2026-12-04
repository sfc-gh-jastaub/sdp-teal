"use client";
import { useState, useMemo, useEffect } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { CONFIG } from "@/lib/industry-config-data";

// ─── TYPES ───────────────────────────────────────────────────
interface DrillDownProps {
  rowLabel: string;
  accountCode: string;
  periodKey: string;
  periodLabel: string;
  value: number;
  isActual: boolean;
  versionId?: string;
  onClose: () => void;
  onNavigate?: (accountCode: string) => void;
}

interface DrillNode {
  label: string;
  code?: string;
  value: number;
  children?: DrillNode[];
  level: "brand" | "entity" | "bu" | "category" | "channel" | "gl_account" | "journal" | "invoice";
}

interface DriverInfo {
  code: string;
  name: string;
  value: number;
  formatted: string;
}

// ─── SIMULATED DATA GENERATORS ───────────────────────────────
// PHASE_4C: CREATIVE_CONTENT — regenerate per customer
const ENTITIES = [
  { code: "REG1", name: "Prudential Hong Kong Ltd", share: 0.40 },
  { code: "REG2", name: "Prudential Singapore Pte Ltd", share: 0.25 },
  { code: "REG3", name: "Prudential Malaysia Bhd", share: 0.15 },
  { code: "REG4", name: "", share: 0.10 },
  { code: "REG5", name: "", share: 0.10 },
];

// PHASE_4C: CREATIVE_CONTENT — regenerate per customer
const BUSINESS_UNITS = [
  { code: "BU1", name: "Health & Protection", share: 0.26 },
  { code: "BU2", name: "Participating Savings", share: 0.22 },
  { code: "BU3", name: "Non-Par & Linked Savings", share: 0.18 },
  { code: "BU4", name: "", share: 0.16 },
  { code: "BU5", name: "", share: 0.10 },
  { code: "BU6", name: "", share: 0.08 },
];

// PHASE_4C: CREATIVE_CONTENT — regenerate per customer
const CATEGORIES = [
  { code: "CAT1", name: "Medical & Health", share: 0.35 },
  { code: "CAT2", name: "Critical Illness", share: 0.25 },
  { code: "CAT3", name: "Term & Protection", share: 0.20 },
  { code: "CAT4", name: "Takaful & Syariah", share: 0.12 },
  { code: "CAT5", name: "Participating Endowment", share: 0.08 },
];

// PHASE_4C: CREATIVE_CONTENT — regenerate per customer
const CHANNELS = [
  { code: "CH1", name: "Agency", share: 0.35 },
  { code: "CH2", name: "Bancassurance", share: 0.30 },
  { code: "CH3", name: "Digital & Direct", share: 0.15 },
  { code: "CH4", name: "Brokers & IFA", share: 0.10 },
  { code: "CH5", name: "", share: 0.10 },
];

const GL_ACCOUNTS_REV = [
  { code: "4000", name: "Revenue - Domestic", share: 0.55 },
  { code: "4010", name: "Revenue - Export", share: 0.30 },
  { code: "4020", name: "Revenue - Digital & Direct / DTC", share: 0.15 },
];

// PHASE_4C: CREATIVE_CONTENT — regenerate CUSTOMERS per customer
const CUSTOMERS: Record<string, { name: string; cases: number }[]> = {
  REG1: [{ name: "Customer A", cases: 8000 }, { name: "Customer B", cases: 5000 }, { name: "Customer C", cases: 3500 }],
  REG2: [{ name: "Customer D", cases: 9000 }, { name: "Customer E", cases: 6000 }, { name: "Customer F", cases: 4000 }],
  REG3: [{ name: "Customer G", cases: 3500 }, { name: "Customer H", cases: 2500 }],
  REG4: [{ name: "Customer I", cases: 2200 }, { name: "Customer J", cases: 1500 }],
  REG5: [{ name: "Customer K", cases: 3000 }, { name: "Customer L", cases: 2000 }],
};

// PHASE_4C: CREATIVE_CONTENT — regenerate driver fallback per industry
const FALLBACK_DRIVERS: Record<string, DriverInfo[]> = {
  "rev-gross": [{ code: "STAT-001", name: "Volume (000s)", value: 14000, formatted: "14.0M units" }, { code: "STAT-002", name: "Price / Unit", value: 104, formatted: "USD 104/unit" }],
  "1100": [{ code: "STAT-001", name: "Volume (000s)", value: 14000, formatted: "14.0M units" }, { code: "STAT-002", name: "Price / Unit", value: 104, formatted: "USD 104/unit" }],
  "cogs-mat": [{ code: "STAT-001", name: "Volume (000s)", value: 14000, formatted: "14.0M units" }],
  "2100": [{ code: "STAT-001", name: "Volume (000s)", value: 14000, formatted: "14.0M units" }],
};

// ─── ACCOUNT HIERARCHY (for drill-up) ────────────────────────
// Simplified IS hierarchy for breadcrumb navigation
const ACCOUNT_TREE: Record<string, { label: string; parent: string | null; children: string[] }> = {
  "rev": { label: "Net Revenue", parent: null, children: ["rev-gross", "rev-ded"] },
  "rev-gross": { label: "Gross Revenue", parent: "rev", children: [] },
  "rev-ded": { label: "Revenue Deductions", parent: "rev", children: [] },
  "cogs": { label: "COGS", parent: null, children: ["cogs-mat", "cogs-lab", "cogs-oh"] },
  "cogs-mat": { label: "Direct Materials", parent: "cogs", children: [] },
  "cogs-lab": { label: "Direct Labor", parent: "cogs", children: [] },
  "cogs-oh": { label: "Manufacturing OH", parent: "cogs", children: [] },
  "gp": { label: "Gross Profit", parent: null, children: [] },
  "opex-excl": { label: "OpEx (excl. D&A)", parent: null, children: ["opex-sm", "opex-rd", "opex-ga"] },
  "opex-sm": { label: "Sales & Marketing", parent: "opex-excl", children: [] },
  "opex-rd": { label: "Product Development", parent: "opex-excl", children: [] },
  "opex-ga": { label: "G&A", parent: "opex-excl", children: [] },
  "ebitda": { label: "EBITDA", parent: null, children: [] },
  "da": { label: "D&A", parent: null, children: [] },
  "ebit": { label: "EBIT", parent: null, children: [] },
  "ni": { label: "Net Income", parent: null, children: [] },
};

function getBreadcrumbs(accountCode: string): { code: string; label: string }[] {
  const crumbs: { code: string; label: string }[] = [];
  let current = accountCode;
  while (current && ACCOUNT_TREE[current]) {
    crumbs.unshift({ code: current, label: ACCOUNT_TREE[current].label });
    current = ACCOUNT_TREE[current].parent || "";
  }
  return crumbs;
}

function generateJournalEntries(entity: string, glCode: string, amount: number, periodKey: string) {
  const [year, month] = periodKey.split("-").map(Number);
  const batchDates = [1, 8, 15, 22];
  const regionNames: Record<string, string[]> = {
    REG1: ["Sub-region A", "Sub-region B", "Sub-region C", "Sub-region D"],
    REG2: ["Sub-region E", "Sub-region F", "Sub-region G", "Sub-region H"],
    REG3: ["Sub-region I", "Sub-region J", "Sub-region K", "Sub-region L"],
    REG4: ["Sub-region M", "Sub-region N", "Sub-region O", "Sub-region P"],
    REG5: ["Sub-region Q", "Sub-region R", "Sub-region S", "Sub-region T"],
  };
  const regions = regionNames[entity] || ["Region 1", "Region 2", "Region 3"];
  const splits = [0.35, 0.28, 0.22, 0.15];
  return splits.map((split, i) => ({
    id: `JE-${year}-${String(month).padStart(2, "0")}-${String(i + 1).padStart(3, "0")}`,
    date: `${year}-${String(month).padStart(2, "0")}-${String(batchDates[i]).padStart(2, "0")}`,
    description: `Sales batch - ${regions[i]} ${glCode === "4010" ? "Export" : "Domestic"}`,
    amount: Math.round(amount * split),
    ref: `SAP-DOC-${year}${String(month).padStart(2, "0")}${String(i * 7 + 1).padStart(4, "0")}`,
  }));
}

function generateInvoices(entity: string, journalAmount: number, periodKey: string, journalIdx: number) {
  const [year, month] = periodKey.split("-").map(Number);
  const customers = CUSTOMERS[entity] || CUSTOMERS.REG1;
  const startIdx = journalIdx * 2;
  const slice = customers.slice(startIdx, startIdx + 3).length > 0 ? customers.slice(startIdx, startIdx + 3) : customers.slice(0, 3);
  const totalCases = slice.reduce((s, c) => s + c.cases, 0);
  return slice.map((cust, i) => {
    const share = cust.cases / totalCases;
    const invAmt = Math.round(journalAmount * share);
    return {
      id: `INV-${year}-${String(month).padStart(2, "0")}${String(startIdx * 100 + journalIdx * 10 + i + 142).padStart(4, "0")}`,
      date: `${year}-${String(month).padStart(2, "0")}-${String(Math.min(journalIdx * 7 + i + 1, 28)).padStart(2, "0")}`,
      customer: cust.name,
      cases: cust.cases,
      amount: invAmt,
      nrp: Math.round(invAmt / cust.cases),
    };
  });
}

// ─── DRILL ROW HELPER ────────────────────────────────────────
function DrillRow({ indent, dotColor, label, amount, share, expanded, onToggle, fontSize = 11, codeLabel }: {
  indent: number; dotColor: string; label: string; amount: string; share?: number;
  expanded?: boolean; onToggle?: () => void; fontSize?: number; codeLabel?: string;
}) {
  return (
    <div onClick={onToggle} style={{ display: "flex", alignItems: "center", gap: 8, padding: `4px 20px 4px ${indent}px`, cursor: onToggle ? "pointer" : "default", transition: "background 80ms" }}
      onMouseOver={e => (e.currentTarget.style.background = "var(--bg-hover)")} onMouseOut={e => (e.currentTarget.style.background = "transparent")}>
      {onToggle && <span style={{ fontSize: 8, color: "var(--text-muted)", transform: expanded ? "rotate(90deg)" : "none", transition: "transform 0.15s", flexShrink: 0 }}>▶</span>}
      <span style={{ width: 5, height: 5, borderRadius: dotColor === "#8B5CF6" ? "50%" : 2, background: dotColor, flexShrink: 0 }} />
      {codeLabel && <span style={{ fontSize: 10, color: "var(--text-muted)", fontFeatureSettings: '"tnum"', flexShrink: 0 }}>{codeLabel}</span>}
      <span style={{ fontSize, flex: 1, fontWeight: expanded ? 500 : 400 }}>{label}</span>
      <span style={{ fontSize: Math.max(fontSize - 1, 10), fontFeatureSettings: '"tnum"', color: "var(--text-secondary)" }}>{amount}</span>
      {share !== undefined && <span style={{ fontSize: 9, color: "var(--text-muted)", flexShrink: 0, minWidth: 28, textAlign: "right" }}>{Math.round(share * 100)}%</span>}
    </div>
  );
}

// ─── FORECAST DRIVER SECTION ─────────────────────────────────
function ForecastDriverSection({ accountCode, periodKey, value, versionId }: { accountCode: string; periodKey: string; value: number; versionId: string }) {
  const [drivers, setDrivers] = useState<DriverInfo[]>([]);
  const [formula, setFormula] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<any>(`/api/calc/drivers?account=${encodeURIComponent(accountCode)}&period=${periodKey}`)
      .then(data => {
        if (data?.drivers?.length > 0) {
          setDrivers(data.drivers);
          setFormula(data.formula || null);
        } else {
          setDrivers(FALLBACK_DRIVERS[accountCode] || []);
          setFormula(null);
        }
      })
      .catch(() => {
        setDrivers(FALLBACK_DRIVERS[accountCode] || []);
      })
      .finally(() => setLoading(false));
  }, [accountCode, periodKey]);

  const formatAmt = (v: number) => {
    if (Math.abs(v) >= 1e6) return `USD ${(v / 1e6).toFixed(1)}M`;
    if (Math.abs(v) >= 1e3) return `USD ${(v / 1e3).toFixed(0)}K`;
    return `USD ${v.toLocaleString()}`;
  };

  return (
    <div style={{ padding: "12px 20px" }}>
      <div style={{ padding: "16px", borderRadius: 8, background: "rgba(245,158,11,0.04)", border: "1px solid rgba(245,158,11,0.15)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <span style={{ fontSize: 14 }}>📊</span>
          <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>Driver Assumptions</span>
          <span style={{ fontSize: 9, padding: "2px 8px", borderRadius: 8, background: "rgba(245,158,11,0.08)", color: "var(--warning)", fontWeight: 500, marginLeft: "auto" }}>Forecast</span>
        </div>

        {loading ? (
          <div style={{ fontSize: 11, color: "var(--text-muted)", padding: "8px 0" }}>Loading drivers...</div>
        ) : drivers.length > 0 ? (
          <>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {drivers.map(d => (
                <div key={d.code} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 8px", borderRadius: 6, background: "var(--bg-secondary)" }}>
                  <span style={{ fontSize: 9, color: "var(--accent)", fontWeight: 600, fontFeatureSettings: '"tnum"', minWidth: 60 }}>{d.code}</span>
                  <span style={{ fontSize: 11, flex: 1, color: "var(--text-primary)" }}>{d.name}</span>
                  <span style={{ fontSize: 12, fontWeight: 600, fontFeatureSettings: '"tnum"', color: "var(--text-primary)" }}>{d.formatted}</span>
                </div>
              ))}
            </div>

            {formula && (
              <div style={{ marginTop: 12, padding: "8px 10px", borderRadius: 6, background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)" }}>
                <div style={{ fontSize: 9, fontWeight: 600, color: "var(--text-muted)", marginBottom: 4 }}>FORMULA</div>
                <div style={{ fontSize: 11, color: "var(--accent)", fontFamily: "monospace" }}>{formula}</div>
              </div>
            )}

            <div style={{ marginTop: 10, padding: "6px 10px", borderRadius: 6, background: "rgba(41,181,232,0.04)", border: "1px solid rgba(41,181,232,0.12)" }}>
              <div style={{ fontSize: 9, fontWeight: 600, color: "var(--text-muted)", marginBottom: 2 }}>COMPUTED RESULT</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "var(--accent)", fontFeatureSettings: '"tnum"' }}>{formatAmt(value)}</div>
            </div>
          </>
        ) : (
          <div style={{ fontSize: 11, color: "var(--text-muted)", padding: "8px 0" }}>
            No driver assumptions configured for this account. Use Admin → Calc Logic to define drivers.
          </div>
        )}
      </div>
    </div>
  );
}

// ─── DRILL DOWN PANEL ────────────────────────────────────────
export default function DrillDownPanel({ rowLabel, accountCode, periodKey, periodLabel, value, isActual, versionId = "2", onClose, onNavigate }: DrillDownProps) {
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set(["REG1"]));
  const [invoiceModal, setInvoiceModal] = useState<{ id: string; date: string; customer: string; cases: number; amount: number; nrp: number } | null>(null);

  const togglePath = (path: string) => {
    setExpandedPaths(prev => { const next = new Set(prev); if (next.has(path)) next.delete(path); else next.add(path); return next; });
  };

  const formatAmt = (v: number) => {
    if (Math.abs(v) >= 1e6) return `USD ${(v / 1e6).toFixed(1)}M`;
    if (Math.abs(v) >= 1e3) return `USD ${(v / 1e3).toFixed(0)}K`;
    return `USD ${v.toLocaleString()}`;
  };

  const breadcrumbs = getBreadcrumbs(accountCode);
  const acctNode = ACCOUNT_TREE[accountCode];
  const childAccounts = acctNode?.children || [];

  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.3)", zIndex: 1100 }} />

      <div style={{ position: "fixed", top: 0, right: 0, bottom: 0, width: 540, background: "var(--bg-card)", borderLeft: "1px solid var(--bg-card-border)", zIndex: 1101, display: "flex", flexDirection: "column", boxShadow: "-4px 0 24px rgba(0,0,0,0.12)" }}>
        {/* Header */}
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--bg-card-border)", flexShrink: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>
                {isActual ? "Drill Down to Source" : "Drill Down to Drivers"}
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>{rowLabel} · {periodLabel}</div>
            </div>
            <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 18, color: "var(--text-muted)", cursor: "pointer", padding: "2px 6px" }}>×</button>
          </div>

          {/* Breadcrumb navigation (drill-up) */}
          {breadcrumbs.length > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 8, flexWrap: "wrap" }}>
              {breadcrumbs.map((crumb, i) => (
                <span key={crumb.code} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  {i > 0 && <span style={{ fontSize: 8, color: "var(--text-muted)" }}>›</span>}
                  <button
                    onClick={() => onNavigate?.(crumb.code)}
                    style={{
                      background: crumb.code === accountCode ? "var(--accent)" : "var(--bg-secondary)",
                      color: crumb.code === accountCode ? "#fff" : "var(--text-secondary)",
                      border: "none", borderRadius: 4, padding: "2px 8px", fontSize: 10, fontWeight: 500, cursor: "pointer",
                    }}
                  >
                    {crumb.label}
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* Child accounts (drill deeper) */}
          {childAccounts.length > 0 && (
            <div style={{ display: "flex", gap: 4, marginTop: 6, flexWrap: "wrap" }}>
              <span style={{ fontSize: 9, color: "var(--text-muted)", alignSelf: "center" }}>Children:</span>
              {childAccounts.map(child => (
                <button key={child} onClick={() => onNavigate?.(child)}
                  style={{ background: "rgba(41,181,232,0.06)", color: "var(--accent)", border: "1px solid rgba(41,181,232,0.15)", borderRadius: 4, padding: "2px 8px", fontSize: 10, cursor: "pointer" }}>
                  {ACCOUNT_TREE[child]?.label || child}
                </button>
              ))}
            </div>
          )}

          <div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "baseline" }}>
            <span style={{ fontSize: 20, fontWeight: 700, color: "var(--accent)", fontFeatureSettings: '"tnum"' }}>{formatAmt(value)}</span>
            <span style={{ fontSize: 10, color: "var(--text-muted)" }}>Account: {accountCode}</span>
          </div>
          <div style={{ marginTop: 8, display: "flex", gap: 6 }}>
            <span style={{ fontSize: 9, padding: "2px 8px", borderRadius: 8, background: isActual ? "rgba(16,185,129,0.08)" : "rgba(245,158,11,0.08)", color: isActual ? "var(--success)" : "var(--warning)", fontWeight: 500 }}>{isActual ? "Actuals" : "Forecast"}</span>
            <span style={{ fontSize: 9, padding: "2px 8px", borderRadius: 8, background: "rgba(30,95,160,0.08)", color: "var(--accent)", fontWeight: 500 }}>Snowflake Native</span>
            {isActual && <span style={{ fontSize: 9, padding: "2px 8px", borderRadius: 8, background: "rgba(16,185,129,0.08)", color: "var(--success)", fontWeight: 500 }}>GL Linked</span>}
            {isActual && <span style={{ fontSize: 9, padding: "2px 8px", borderRadius: 8, background: "rgba(139,92,246,0.08)", color: "#8B5CF6", fontWeight: 500 }}>Unstructured Data</span>}
            {!isActual && <span style={{ fontSize: 9, padding: "2px 8px", borderRadius: 8, background: "rgba(245,158,11,0.08)", color: "var(--warning)", fontWeight: 500 }}>Driver-Based</span>}
          </div>
        </div>

        {/* Content area */}
        <div style={{ flex: 1, overflow: "auto", padding: "12px 0" }}>
          {/* FORECAST: Show driver assumptions */}
          {!isActual && (
            <ForecastDriverSection accountCode={accountCode} periodKey={periodKey} value={value} versionId={versionId} />
          )}

          {/* Dimension hierarchy (both actuals and forecast for context) */}
          <div style={{ padding: "0 0 8px 0" }}>
            {!isActual && <div style={{ padding: "8px 20px 4px", fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Dimension Breakdown</div>}
            {/* Level 1: Entity */}
            {ENTITIES.filter(e => e.name).map(entity => {
              const entityAmt = Math.round(value * entity.share);
              const entityPath = entity.code;
              const entityExpanded = expandedPaths.has(entityPath);
              return (
                <div key={entity.code}>
                  <DrillRow indent={20} dotColor="var(--accent)" label={entity.name} amount={formatAmt(entityAmt)} share={entity.share} expanded={entityExpanded} onToggle={() => togglePath(entityPath)} fontSize={12} />
                  {entityExpanded && BUSINESS_UNITS.filter(b => b.name).map(bu => {
                    const buAmt = Math.round(entityAmt * bu.share);
                    const buPath = `${entityPath}/${bu.code}`;
                    const buExpanded = expandedPaths.has(buPath);
                    return (
                      <div key={buPath}>
                        <DrillRow indent={44} dotColor="#F59E0B" label={bu.name} amount={formatAmt(buAmt)} share={bu.share} expanded={buExpanded} onToggle={() => togglePath(buPath)} />
                        {buExpanded && CATEGORIES.filter(c => c.name).map(cat => {
                          const catAmt = Math.round(buAmt * cat.share);
                          const catPath = `${buPath}/${cat.code}`;
                          const catExpanded = expandedPaths.has(catPath);
                          return (
                            <div key={catPath}>
                              <DrillRow indent={68} dotColor="var(--success)" label={cat.name} amount={formatAmt(catAmt)} share={cat.share} expanded={catExpanded} onToggle={() => togglePath(catPath)} />
                              {catExpanded && CHANNELS.filter(ch => ch.name).map(channel => {
                                const channelAmt = Math.round(catAmt * channel.share);
                                const channelPath = `${catPath}/${channel.code}`;
                                const channelExpanded = expandedPaths.has(channelPath);
                                return (
                                  <div key={channelPath}>
                                    <DrillRow indent={92} dotColor="#8B5CF6" label={channel.name} amount={formatAmt(channelAmt)} share={channel.share} expanded={channelExpanded} onToggle={() => togglePath(channelPath)} />
                                    {channelExpanded && GL_ACCOUNTS_REV.map(gl => {
                                      const glAmt = Math.round(channelAmt * gl.share);
                                      const glPath = `${channelPath}/${gl.code}`;
                                      const glExpanded = expandedPaths.has(glPath);
                                      return (
                                        <div key={glPath}>
                                          <DrillRow indent={116} dotColor="#EC4899" label={gl.name} amount={formatAmt(glAmt)} expanded={glExpanded} onToggle={isActual ? () => togglePath(glPath) : undefined} fontSize={10} codeLabel={gl.code} />
                                          {glExpanded && isActual && (() => {
                                            const journals = generateJournalEntries(entity.code, gl.code, glAmt, periodKey);
                                            return journals.map((je, jIdx) => {
                                              const jePath = `${glPath}/${je.id}`;
                                              const jeExpanded = expandedPaths.has(jePath);
                                              return (
                                                <div key={je.id}>
                                                  <div onClick={() => togglePath(jePath)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "3px 20px 3px 140px", cursor: "pointer" }}
                                                    onMouseOver={e => (e.currentTarget.style.background = "var(--bg-hover)")} onMouseOut={e => (e.currentTarget.style.background = "transparent")}>
                                                    <span style={{ fontSize: 7, color: "var(--text-muted)", transform: jeExpanded ? "rotate(90deg)" : "none", transition: "transform 0.15s" }}>▶</span>
                                                    <span style={{ fontSize: 10, color: "var(--warning)", fontFeatureSettings: '"tnum"' }}>{je.id}</span>
                                                    <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{je.date.slice(5)}</span>
                                                    <span style={{ fontSize: 10, flex: 1, color: "var(--text-secondary)" }}>{je.description}</span>
                                                    <span style={{ fontSize: 10, fontFeatureSettings: '"tnum"', color: "var(--text-secondary)" }}>{formatAmt(je.amount)}</span>
                                                  </div>
                                                  {jeExpanded && (() => {
                                                    const invoices = generateInvoices(entity.code, je.amount, periodKey, jIdx);
                                                    return (
                                                      <div style={{ padding: "4px 20px 8px 156px" }}>
                                                        {invoices.map(inv => (
                                                          <div key={inv.id} onClick={() => setInvoiceModal(inv)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "3px 8px", cursor: "pointer", borderRadius: 4 }}
                                                            onMouseOver={e => (e.currentTarget.style.background = "var(--bg-hover)")} onMouseOut={e => (e.currentTarget.style.background = "transparent")}>
                                                            <span style={{ fontSize: 12 }}>📄</span>
                                                            <span style={{ fontSize: 10, color: "var(--accent)", fontFeatureSettings: '"tnum"', fontWeight: 500 }}>{inv.id}</span>
                                                            <span style={{ fontSize: 10, color: "var(--text-secondary)", flex: 1 }}>{inv.customer} — {inv.cases.toLocaleString()} units</span>
                                                            <span style={{ fontSize: 10, fontFeatureSettings: '"tnum"', color: "var(--text-secondary)" }}>{formatAmt(inv.amount)}</span>
                                                          </div>
                                                        ))}
                                                      </div>
                                                    );
                                                  })()}
                                                </div>
                                              );
                                            });
                                          })()}
                                        </div>
                                      );
                                    })}
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div style={{ padding: "10px 20px", borderTop: "1px solid var(--bg-card-border)", background: "rgba(30,95,160,0.02)", fontSize: 10, color: "var(--text-muted)", display: "flex", gap: 8, alignItems: "center", flexShrink: 0 }}>
          <span style={{ width: 5, height: 5, borderRadius: "50%", background: "var(--accent)" }} />
          <span>{isActual ? "Entity → BU → Category → Channel → GL → Journal → Invoice" : "Drivers → Dimension Breakdown"}</span>
          <span style={{ marginLeft: "auto" }}>Snowflake Data Cloud</span>
        </div>
      </div>

      {invoiceModal && <InvoiceViewer invoice={invoiceModal} periodKey={periodKey} brandName={rowLabel} onClose={() => setInvoiceModal(null)} />}
    </>
  );
}

// ─── INVOICE VIEWER ──────────────────────────────────────────
function InvoiceViewer({ invoice, periodKey, brandName, onClose }: {
  invoice: { id: string; date: string; customer: string; cases: number; amount: number; nrp: number };
  periodKey: string; brandName: string; onClose: () => void;
}) {
  const lineItems = useMemo(() => {
    const skuConfig: Record<string, { skus: { code: string; desc: string; share: number; pricePerUnit: number }[] }> = {
      // Line items per business unit, from CONFIG.buProducts (falls back to generic tiers)
      ...Object.fromEntries(CONFIG.dimensions.secondary.values.map((bu, i) => {
        const prods = (CONFIG.buProducts?.[bu] ?? []).slice(0, 3);
        const names = prods.length ? prods : [`${bu} — Core`, `${bu} — Premium`, `${bu} — Services`];
        const shares = names.length === 1 ? [1] : names.length === 2 ? [0.6, 0.4] : [0.5, 0.3, 0.2];
        return [bu, { skus: names.map((n, j) => ({ code: `SKU-${i + 1}${String.fromCharCode(65 + j)}`, desc: n, share: shares[j], pricePerUnit: Math.round((CONFIG.pxqData?.[bu]?.unitPrice ?? 100) * (1 + 0.2 * (j - 1)) * (1 + 0.1 * (i % 3)) * 100) / 100 })) }];
      })),
    };
    const config = skuConfig[brandName] || skuConfig[CONFIG.dimensions.secondary.values[0]];
    const totalAmount = invoice.amount;
    return config.skus.map((s, i) => {
      const lineAmount = i < config.skus.length - 1 ? Math.round(totalAmount * s.share) : totalAmount - config.skus.slice(0, -1).reduce((sum, sk) => sum + Math.round(totalAmount * sk.share), 0);
      return { sku: s.code, desc: s.desc, cases: Math.round(lineAmount / s.pricePerUnit), pricePerUnit: s.pricePerUnit, lineAmount };
    });
  }, [invoice, brandName]);

  const subtotal = invoice.amount;
  const vat = Math.round(subtotal * 0.20);

  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 1200 }} />
      <div style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%, -50%) rotate(-0.5deg)", zIndex: 1201, width: 520, background: "#fff", borderRadius: 4, boxShadow: "0 12px 48px rgba(0,0,0,0.25), 0 0 0 1px rgba(0,0,0,0.05)", padding: 32, color: "#1a1a1a" }}>
        <div style={{ position: "absolute", top: -12, right: 16, padding: "4px 10px", borderRadius: 4, background: "#29B5E8", color: "#fff", fontSize: 9, fontWeight: 600, boxShadow: "0 2px 8px rgba(41,181,232,0.3)" }}>Snowflake Unstructured Data — Cortex AI Parse Document</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20, paddingBottom: 16, borderBottom: "2px solid #1a1a1a" }}>
          <div><div style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.02em" }}>{CONFIG.company.full}</div><div style={{ fontSize: 10, color: "#666", marginTop: 2 }}>Global Headquarters · {CONFIG.company.hq}</div></div>
          <div style={{ textAlign: "right" }}><div style={{ fontSize: 14, fontWeight: 700 }}>INVOICE</div><div style={{ fontSize: 11, color: "#666", fontFeatureSettings: '"tnum"' }}>{invoice.id}</div></div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 20, fontSize: 11 }}>
          <div><div style={{ fontWeight: 600, color: "#999", textTransform: "uppercase", fontSize: 9 }}>Bill To</div><div style={{ fontWeight: 500, marginTop: 2 }}>{invoice.customer}</div></div>
          <div><div style={{ fontWeight: 600, color: "#999", textTransform: "uppercase", fontSize: 9 }}>Invoice Date</div><div style={{ fontFeatureSettings: '"tnum"', marginTop: 2 }}>{invoice.date}</div></div>
          <div><div style={{ fontWeight: 600, color: "#999", textTransform: "uppercase", fontSize: 9 }}>Payment Terms</div><div style={{ marginTop: 2 }}>Net 30</div></div>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, marginBottom: 16 }}>
          <thead><tr style={{ borderBottom: "1px solid #e5e5e5" }}>
            {["SKU", "Description", "Qty", "Unit Price", "Net Revenue"].map(h => <th key={h} style={{ textAlign: h === "SKU" || h === "Description" ? "left" : "right", padding: "6px 0", fontWeight: 600, color: "#999", fontSize: 9, textTransform: "uppercase" }}>{h}</th>)}
          </tr></thead>
          <tbody>{lineItems.map(item => (
            <tr key={item.sku} style={{ borderBottom: "1px solid #f0f0f0" }}>
              <td style={{ padding: "6px 0", fontFeatureSettings: '"tnum"', color: "#666", fontSize: 10 }}>{item.sku}</td>
              <td style={{ padding: "6px 0" }}>{item.desc}</td>
              <td style={{ padding: "6px 0", textAlign: "right", fontFeatureSettings: '"tnum"' }}>{item.cases.toLocaleString()}</td>
              <td style={{ padding: "6px 0", textAlign: "right", fontFeatureSettings: '"tnum"' }}>{"USD"} {item.pricePerUnit}</td>
              <td style={{ padding: "6px 0", textAlign: "right", fontFeatureSettings: '"tnum"', fontWeight: 500 }}>{"USD"} {item.lineAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
            </tr>
          ))}</tbody>
        </table>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4, paddingTop: 8, borderTop: "1px solid #e5e5e5" }}>
          <div style={{ display: "flex", gap: 24, fontSize: 12, fontWeight: 700 }}><span>Net Revenue (ex-VAT)</span><span style={{ fontFeatureSettings: '"tnum"', minWidth: 110, textAlign: "right" }}>{"USD"} {subtotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span></div>
          <div style={{ display: "flex", gap: 24, fontSize: 10, color: "#29B5E8", fontWeight: 500, marginTop: 2 }}><span>✓ Ties to plan</span><span style={{ fontFeatureSettings: '"tnum"', minWidth: 110, textAlign: "right" }}>= JE amount in SDP</span></div>
        </div>
        <div style={{ marginTop: 20, paddingTop: 12, borderTop: "1px solid #e5e5e5", fontSize: 9, color: "#999", display: "flex", justifyContent: "space-between" }}>
          <span>Source: @{"SDP_INSUREME"}.RAW.INVOICES/{invoice.id}.pdf</span>
          <span>Parsed by Cortex AI_PARSE_DOCUMENT · Confidence: 99.2%</span>
        </div>
        <button onClick={onClose} style={{ position: "absolute", top: 12, right: 12, background: "none", border: "none", fontSize: 18, color: "#999", cursor: "pointer" }}>×</button>
      </div>
    </>
  );
}
