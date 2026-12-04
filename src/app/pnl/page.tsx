"use client";
import { fmtMoney } from "@/lib/utils";
import { useApp, canEditTab } from "@/lib/context";
import { usePlanning, AOP_REVENUE } from "@/lib/planning-context";
import { CURRENCY_CODE, REVENUE_LABEL } from "@/lib/planning-constants";
import { DimensionSelectors } from "@/components/dimension-selectors";
import { KpiCard } from "@/components/kpi-card";
import { PnlStatement, PnlRow } from "@/components/pnl-statement";
import { queryAllVersions } from "@/lib/statement-cube";
import { CONFIG } from "@/lib/industry-config-data";
const FCL = CONFIG.versions.find(v => v.type === "FORECAST")?.label ?? "Forecast";
const CY = CONFIG.fiscalYear.currentYear;

// Consolidated management P&L from the statement cube (same source as reports)
const COL_ACT = `Actuals FY${CY - 1}`, COL_FC = `${FCL} FY${CY}`, COL_BUD = `Budget FY${CY}`;
const _v = queryAllVersions(["ALL"], ["ALL"]);
const _col = (acct: string, sign = 1) => ({ [COL_ACT]: sign * (_v["actuals"]?.[acct] || 0), [COL_FC]: sign * (_v["reforecast-q3"]?.[acct] || 0), [COL_BUD]: sign * (_v["aop-fy26"]?.[acct] || 0) });
const _lbl = (id: string) => CONFIG.coa.is.find(a => a.id === id)?.label || id;
const PNL_DATA: PnlRow[] = [
  { id: "pnl-rev", label: _lbl("rev"), level: 0, isTotal: false, values: _col("rev") },
  { id: "pnl-cogs", label: _lbl("cogs"), level: 1, isTotal: false, values: _col("cogs") },
  { id: "pnl-gp", label: _lbl("gp"), level: 0, isTotal: true, isSeparator: true, values: _col("gp") },
  { id: "pnl-sm", label: _lbl("opex-sm"), level: 1, isTotal: false, values: _col("opex-sm") },
  { id: "pnl-rd", label: _lbl("opex-rd"), level: 1, isTotal: false, values: _col("opex-rd") },
  { id: "pnl-ga", label: _lbl("opex-ga"), level: 1, isTotal: false, values: _col("opex-ga") },
  { id: "pnl-da", label: _lbl("da"), level: 1, isTotal: false, values: _col("da") },
  { id: "pnl-opex", label: "Total Operating Costs incl. D&A", level: 0, isTotal: true, values: { [COL_ACT]: _col("opex-excl")[COL_ACT] + _col("da")[COL_ACT], [COL_FC]: _col("opex-excl")[COL_FC] + _col("da")[COL_FC], [COL_BUD]: _col("opex-excl")[COL_BUD] + _col("da")[COL_BUD] } },
  { id: "pnl-ebit", label: _lbl("ebit"), level: 0, isTotal: true, isSeparator: true, values: _col("ebit") },
  { id: "pnl-interest", label: _lbl("nonop"), level: 1, isTotal: false, values: _col("nonop") },
  { id: "pnl-ebt", label: _lbl("ebt"), level: 0, isTotal: true, values: _col("ebt") },
  { id: "pnl-tax", label: `${_lbl("tax")} (${Math.round(CONFIG.financials.effectiveTaxRate * 100)}%)`, level: 1, isTotal: false, values: _col("tax") },
  { id: "pnl-ni", label: _lbl("ni"), level: 0, isTotal: true, isSeparator: true, values: _col("ni") },
];
const _pct = (n: number, d: number) => d ? Math.round(n / d * 1000) / 10 : 0;

export default function PnLPage() {
  const { currentRole, currentPhase } = useApp();
  const rev = PNL_DATA[0].values, gp = PNL_DATA[2].values, ebit = PNL_DATA[8].values, ni = PNL_DATA[12].values;
  const netRevenue = rev[COL_FC];
  const grossMargin = _pct(gp[COL_FC], rev[COL_FC]);
  const ebitMargin = _pct(ebit[COL_FC], rev[COL_FC]);
  const netIncome = ni[COL_FC];
  const gmAct = _pct(gp[COL_ACT], rev[COL_ACT]), ebitAct = _pct(ebit[COL_ACT], rev[COL_ACT]);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 60px)", overflow: "hidden" }}>
      <div style={{ flexShrink: 0 }}>
        <div style={{ marginBottom: "var(--space-6)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <span style={{ background: "var(--accent)", color: "#fff", borderRadius: 20, padding: "2px 10px", fontSize: 11, fontWeight: 700 }}>P&L</span>
          </div>
          <h2 style={{ font: "var(--font-heading)", color: "var(--text-primary)" }}>Consolidated P&L</h2>
          <p style={{ font: "var(--font-body)", color: "var(--text-secondary)", marginTop: 4 }}>Read-only consolidation from Revenue, COGS, OpEx, and below-the-line items. Versions: FY25 Actual, FY26 Forecast, FY26 AOP.</p>
          <div className="filter-bar"><DimensionSelectors /></div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-5)", marginBottom: "var(--space-6)" }}>
          <KpiCard label={REVENUE_LABEL} value={fmtMoney(netRevenue)} delta={_pct(netRevenue - rev[COL_ACT], rev[COL_ACT])} deltaLabel={`vs Actuals FY${CY - 1}`} sparkData={[0.95, 0.96, 0.97, 0.98, 0.99, 1.0].map(m => Math.round(netRevenue * m / 1e7) / 100)} status="positive" progress={Math.round(netRevenue / (rev[COL_BUD] || 1) * 100)} />
          <KpiCard label="Gross Margin" value={`${grossMargin}%`} delta={Math.round((grossMargin - gmAct) * 10) / 10} deltaLabel="pp vs Actuals FY2025" sparkData={[gmAct, gmAct, grossMargin, grossMargin, grossMargin, grossMargin]} status="neutral" progress={Math.round(grossMargin)} />
          <KpiCard label="Mgmt Operating Margin" value={`${ebitMargin}%`} delta={Math.round((ebitMargin - ebitAct) * 10) / 10} deltaLabel="pp vs Actuals FY2025" sparkData={[ebitAct, ebitAct, ebitMargin, ebitMargin, ebitMargin, ebitMargin]} status="neutral" progress={Math.round(ebitMargin * 10)} />
          <KpiCard label="Profit After Tax" value={fmtMoney(netIncome)} delta={_pct(netIncome - ni[COL_ACT], Math.abs(ni[COL_ACT]))} deltaLabel={`vs Actuals FY${CY - 1}`} sparkData={[0.9, 0.93, 0.96, 0.98, 1.0, 1.0].map(m => Math.round(netIncome * m / 1e6))} status="neutral" progress={Math.round(netIncome / (ni[COL_BUD] || 1) * 100)} />
        </div>
      </div>

      <div style={{ flex: 1, overflowY: "auto", paddingBottom: 40 }}>
        <PnlStatement
          rows={PNL_DATA}
          versionColumns={[COL_ACT, COL_FC, COL_BUD]}
          showDelta={true}
          baseVersion={COL_ACT}
          currency={CURRENCY_CODE}
          title="Prudential plc — Consolidated P&L"
        />

        <div style={{ marginTop: 16, padding: 14, background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8 }}>
          <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: 8 }}>Key Ratios</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "var(--space-5)" }}>
            {[
              ...((): { label: string; fy25: string; fy26: string; aop: string }[] => {
                const r = (row: number, base = 0, neg = false) => (c: string) => `${(_pct((neg ? -1 : 1) * PNL_DATA[row].values[c], PNL_DATA[base].values[c])).toFixed(1)}%`;
                const tri = (f: (c: string) => string) => ({ fy25: f(COL_ACT), fy26: f(COL_FC), aop: f(COL_BUD) });
                return [
                  { label: "Gross Margin", ...tri(r(2)) },
                  { label: "Operating Costs incl. D&A / Sales", ...tri(r(7, 0, true)) },
                  { label: "Mgmt Operating Margin", ...tri(r(8)) },
                  { label: "Shop Ops, Selling & Distribution / Sales", ...tri(r(3, 0, true)) },
                  { label: "Effective Tax Rate", ...tri((c: string) => `${(_pct(-PNL_DATA[11].values[c], PNL_DATA[10].values[c])).toFixed(1)}%`) },
                  { label: "Net Margin", ...tri(r(12)) },
                ];
              })(),
            ].map(r => (
              <div key={r.label} style={{ padding: "8px 12px", background: "var(--bg-secondary)", borderRadius: 6 }}>
                <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 4 }}>{r.label}</div>
                <div style={{ display: "flex", gap: 12, fontSize: 11, fontFeatureSettings: '"tnum"' }}>
                  <span style={{ color: "var(--text-secondary)" }}>Actuals FY2025: {r.fy25}</span>
                  <span style={{ color: "var(--accent)", fontWeight: 600 }}>{FCL} FY{CY}: {r.fy26}</span>
                  <span style={{ color: "var(--text-muted)" }}>Budget: {r.aop}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
