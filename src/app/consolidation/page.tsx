"use client";
import { fmtMoneyM } from "@/lib/utils";
import { useState, useMemo } from "react";
import { DimensionSelectors } from "@/components/dimension-selectors";
import { usePlanning, BUSINESS_UNITS, LEGAL_ENTITIES, BU_ENTITY_SHARES } from "@/lib/planning-context";
import { KpiCard } from "@/components/kpi-card";
import { ChartCard } from "@/components/chart-picker";
import { MultiChart } from "@/components/multi-chart";
import { AgentChatPanel } from "@/components/agent-chat-panel";
import { PageHeader } from "@/components/page-header";
import { ICConfig, calculateICEliminations } from "@/lib/interco-engine";
import { ConsolidationConfig, consolidate, BridgeStep } from "@/lib/consolidation-engine";
import { PnLData } from "@/lib/interco-engine";
import { CURRENCY_CODE } from "@/lib/planning-constants";
import { CONFIG } from "@/lib/industry-config-data";

// ─── INDUSTRY CONFIG (from the active IndustryConfig) ──
const BUS = BUSINESS_UNITS.filter(b => b !== "ALL");
const ENTITIES = LEGAL_ENTITIES.filter(e => e !== "ALL");

const IC_CONFIG: ICConfig = {
  entityPairs: CONFIG.intercompany?.flows.map(f => [f.fromEntity, f.toEntity] as [string, string]) || [],
  icRevenueAccounts: ["1400"],
  icCostAccounts: ["2700"],
  marginTreatment: "eliminate_full",
  matchingTolerance: 0.01,
};

const CONSOLIDATION_CONFIG: ConsolidationConfig = {
  businessUnits: BUS,
  buEntityMap: Object.fromEntries(BUS.map(bu => [bu, ENTITIES])),
  adjustmentTypes: ["interco", "fx", "corporate_alloc"],
  reportingCurrency: CURRENCY_CODE,
  bridgeChartLines: ["Revenue", "Gross Profit", "EBITDA", "Net Income"],
};

// BU P&Ls derived from CONFIG financial calibration
const BU_PNLS: Record<string, PnLData> = Object.fromEntries(
  Object.entries(CONFIG.financials.buRevenues).filter(([_, rev]) => rev > 0).map(([bu, rev]) => {
    const revM = rev / 1_000_000;
    const cogsPct = CONFIG.financials.buCogsPct[bu] || CONFIG.financials.aopCogsPct;
    const opexPct = CONFIG.financials.buOpexPct[bu] || CONFIG.financials.aopOpexPct;
    const daPct = CONFIG.financials.buDaPct[bu] || 0.06;
    const cogs = -Math.round(revM * cogsPct);
    const gp = revM + cogs;
    const opex = -Math.round(revM * opexPct);
    const da = -Math.round(revM * daPct);
    const ebitda = gp + opex;
    const fin = -Math.round(revM * 0.008);
    const ebt = ebitda + da + fin;
    const tax = -Math.round(Math.max(0, ebt) * CONFIG.financials.effectiveTaxRate);
    return [bu, { Revenue: Math.round(revM), COGS: cogs, "Gross Profit": gp, OpEx: opex, EBITDA: ebitda, "D&A": da, "Financial Items": fin, Tax: tax, "Net Income": ebt + tax }];
  })
);

// IC transactions from CONFIG
const IC_REVENUES: Record<string, number> = Object.fromEntries(
  (CONFIG.intercompany?.flows || []).map(f => [`${f.fromEntity}→${f.toEntity}`, Math.round(f.amount / 1_000_000)])
);
const IC_COSTS: Record<string, number> = Object.fromEntries(
  (CONFIG.intercompany?.flows || []).map(f => [`${f.fromEntity}→${f.toEntity}`, Math.round(f.amount / 1_000_000 * 0.98)])
);

const IC_TRADE_FLOWS: Record<string, string> = Object.fromEntries(
  (CONFIG.intercompany?.flows || []).map(f => [`${f.fromEntity}→${f.toEntity}`, f.description])
);

const fmtEurM = (v: number) => { const a = Math.abs(v); return a >= 1000 ? `${CONFIG.currency.code} ${(a / 1000).toFixed(1)}B` : `${CONFIG.currency.code} ${a.toLocaleString()}M`; };
const fmtEurB = (v: number) => fmtMoneyM(v);

export default function ConsolidationPage() {
  const [bridgeLine, setBridgeLine] = useState("EBITDA");

  const icResult = useMemo(() => calculateICEliminations(IC_CONFIG, IC_REVENUES, IC_COSTS), []);
  const consolidated = useMemo(() => consolidate(CONSOLIDATION_CONFIG, BU_PNLS, icResult.eliminations), [icResult]);

  const bridgeSteps = consolidated.bridgeData[bridgeLine] ?? [];
  const bridgeChartData = bridgeSteps.map(s => ({
    name: s.label,
    value: s.value,
    Bridge: s.value,
    fill: s.type === "total" ? "var(--accent)" : s.type === "positive" ? "var(--success)" : "var(--error)",
  }));

  const pnlLines = ["Revenue", "COGS", "Gross Profit", "EBITDA", "Net Income"];

  return (
    <div style={{ padding: "24px 32px", maxWidth: 1400, margin: "0 auto" }}>
      <PageHeader title="Group Consolidation" subtitle="BU P&L Aggregation & IC Elimination" />
      <DimensionSelectors showChannel />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginTop: 20 }}>
        <KpiCard label="Group Revenue" value={fmtEurB(consolidated.groupPnL["Revenue"] ?? 0)} delta={3.2} deltaLabel="vs PY" period="FY26" sparkData={[8200, 8500, 8700, 8900, consolidated.groupPnL["Revenue"] ?? 0]} status="positive" />
        <KpiCard label="Group EBITDA" value={fmtEurB(consolidated.groupPnL["EBITDA"] ?? 0)} delta={2.1} deltaLabel="vs AOP" period="FY26" sparkData={[1300, 1350, 1380, 1400, consolidated.groupPnL["EBITDA"] ?? 0]} status="positive" />
        <KpiCard label="IC Eliminations" value={fmtEurM(icResult.totalICRevenue)} delta={0} deltaLabel={`${icResult.matchedCount} matched, ${icResult.unmatchedCount} flagged`} period="FY26" sparkData={[0]} status={icResult.unmatchedCount > 0 ? "negative" : "positive"} />
        <KpiCard label="Group Net Income" value={fmtEurB(consolidated.groupPnL["Net Income"] ?? 0)} delta={1.8} deltaLabel="vs PY" period="FY26" sparkData={[1100, 1150, 1200, 1250, consolidated.groupPnL["Net Income"] ?? 0]} status="positive" />
      </div>

      {/* BU P&L Comparison Grid */}
      <div style={{ background: "var(--bg-card)", borderRadius: "var(--radius-md)", border: "1px solid var(--bg-card-border)", padding: 20, marginTop: 24, overflowX: "auto" }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", marginBottom: 12 }}>Format P&L Comparison</div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr style={{ borderBottom: "2px solid var(--bg-card-border)" }}>
              <th style={{ textAlign: "left", padding: "8px 12px", fontWeight: 600, color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase", letterSpacing: 0.5 }}>P&L Line</th>
              {BUS.map(bu => (
                <th key={bu} style={{ textAlign: "right", padding: "8px 12px", fontWeight: 600, color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase", letterSpacing: 0.5 }}>{bu}</th>
              ))}
              <th style={{ textAlign: "right", padding: "8px 12px", fontWeight: 600, color: "var(--warning)", fontSize: 10, textTransform: "uppercase", borderLeft: "2px solid var(--bg-card-border)" }}>IC Elim</th>
              <th style={{ textAlign: "right", padding: "8px 12px", fontWeight: 700, color: "var(--accent)", fontSize: 10, textTransform: "uppercase", borderLeft: "2px solid var(--bg-card-border)" }}>GROUP</th>
            </tr>
          </thead>
          <tbody>
            {pnlLines.map((line, idx) => {
              const isSubtotal = ["Gross Profit", "EBITDA", "Net Income"].includes(line);
              return (
                <tr key={line} style={{ borderTop: "1px solid var(--bg-card-border)", background: isSubtotal ? "var(--bg-secondary)" : "transparent" }}>
                  <td style={{ padding: "6px 12px", fontWeight: isSubtotal ? 600 : 400, color: "var(--text-primary)" }}>{line}</td>
                  {BUS.map(bu => (
                    <td key={bu} style={{ textAlign: "right", padding: "6px 12px", fontFeatureSettings: '"tnum"', color: (BU_PNLS[bu]?.[line] ?? 0) < 0 ? "var(--error)" : "var(--text-secondary)", fontWeight: isSubtotal ? 600 : 400 }}>
                      {fmtEurM(BU_PNLS[bu]?.[line] ?? 0)}
                    </td>
                  ))}
                  <td style={{ textAlign: "right", padding: "6px 12px", fontFeatureSettings: '"tnum"', color: "var(--warning)", borderLeft: "2px solid var(--bg-card-border)" }}>
                    {(consolidated.adjustments.intercoElimination[line] ?? 0) !== 0 ? fmtEurM(consolidated.adjustments.intercoElimination[line] ?? 0) : "—"}
                  </td>
                  <td style={{ textAlign: "right", padding: "6px 12px", fontFeatureSettings: '"tnum"', fontWeight: 700, color: "var(--accent)", borderLeft: "2px solid var(--bg-card-border)" }}>
                    {fmtEurM(consolidated.groupPnL[line] ?? 0)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Bridge Chart */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginTop: 20 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>Consolidation Bridge</span>
            <select value={bridgeLine} onChange={e => setBridgeLine(e.target.value)} style={{ fontSize: 11, padding: "3px 8px", borderRadius: 6, border: "1px solid var(--bg-card-border)", background: "var(--bg-card)", color: "var(--accent)", fontWeight: 600, cursor: "pointer" }}>
              {CONSOLIDATION_CONFIG.bridgeChartLines.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <ChartCard title={`${bridgeLine} Bridge: BU → Group`} chartId="consol-bridge" defaultType="waterfall" height={300} seriesNames={["Bridge"]}>
            {(series, showLabels, h, globalType, labelCfg) => (
              <MultiChart data={bridgeChartData} series={series} globalType={globalType} height={h} xKey="name" labelConfig={labelCfg} waterfallMode="composition" tooltipFormatter={fmtEurM} yTickFormatter={fmtEurM} />
            )}
          </ChartCard>
        </div>

        {/* IC Reconciliation Panel */}
        <div style={{ background: "var(--bg-card)", borderRadius: "var(--radius-md)", border: "1px solid var(--bg-card-border)", padding: 20 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", marginBottom: 12 }}>Intercompany Reconciliation</div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ borderBottom: "2px solid var(--bg-card-border)" }}>
                <th style={{ textAlign: "left", padding: "6px 8px", fontWeight: 600, color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Seller → Buyer</th>
                <th style={{ textAlign: "left", padding: "6px 8px", fontWeight: 600, color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Trade Flow</th>
                <th style={{ textAlign: "right", padding: "6px 8px", fontWeight: 600, color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>IC Revenue</th>
                <th style={{ textAlign: "right", padding: "6px 8px", fontWeight: 600, color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>IC Cost</th>
                <th style={{ textAlign: "center", padding: "6px 8px", fontWeight: 600, color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Status</th>
                <th style={{ textAlign: "right", padding: "6px 8px", fontWeight: 600, color: "var(--text-muted)", fontSize: 10, textTransform: "uppercase" }}>Variance</th>
              </tr>
            </thead>
            <tbody>
              {icResult.eliminations.map((e, i) => (
                <tr key={i} style={{ borderTop: "1px solid var(--bg-card-border)" }}>
                  <td style={{ padding: "8px", color: "var(--text-secondary)" }}>{e.sellerEntity} → {e.buyerEntity}</td>
                  <td style={{ padding: "8px", color: "var(--text-muted)", fontSize: 11, fontStyle: "italic" }}>{IC_TRADE_FLOWS[`${e.sellerEntity}→${e.buyerEntity}`] || ""}</td>
                  <td style={{ textAlign: "right", padding: "8px", fontFeatureSettings: '"tnum"' }}>{fmtEurM(e.icRevenue)}</td>
                  <td style={{ textAlign: "right", padding: "8px", fontFeatureSettings: '"tnum"' }}>{fmtEurM(e.icCost)}</td>
                  <td style={{ textAlign: "center", padding: "8px" }}>
                    <span style={{ fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 10, background: e.matchStatus === "MATCHED" ? "rgba(31,157,99,0.1)" : "rgba(217,119,6,0.1)", color: e.matchStatus === "MATCHED" ? "var(--success)" : "var(--warning)" }}>
                      {e.matchStatus === "MATCHED" ? "✓ Match" : "⚠ Flag"}
                    </span>
                  </td>
                  <td style={{ textAlign: "right", padding: "8px", fontFeatureSettings: '"tnum"', color: e.matchStatus === "UNMATCHED" ? "var(--warning)" : "var(--text-muted)" }}>{e.variancePct.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 10, padding: "6px 8px", background: "var(--bg-secondary)", borderRadius: 6 }}>
            Total IC Revenue: {fmtEurM(icResult.totalICRevenue)} · Total IC Cost: {fmtEurM(icResult.totalICCost)} · Tolerance: {IC_CONFIG.matchingTolerance * 100}%
          </div>
        </div>
      </div>

      <AgentChatPanel />
    </div>
  );
}
