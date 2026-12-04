"use client";
import { useState, useMemo, useEffect } from "react";
import { useApp } from "@/lib/context";
import { usePlanning, useEffectiveEntityFilter } from "@/lib/planning-context";
import { DimensionSelectors } from "@/components/dimension-selectors";
import { KpiCard } from "@/components/kpi-card";
import { PnlStatement, PnlRow } from "@/components/pnl-statement";
import {
  IS_ACCOUNTS,
  BS_ACCOUNTS,
  CF_ACCOUNTS,
  StatementAccount,
} from "@/lib/statement-cube";
import { queryStatements } from "@/lib/statement-cube";
import { computeDerivedAccounts } from "@/lib/account-hierarchy";
import { apiFetch } from "@/lib/api-fetch";
import { CONFIG } from "@/lib/industry-config-data";
import { PageDashboard } from "@/components/page-dashboard";
import { PageHeader } from "@/components/page-header";
import { CURRENCY_CODE, REVENUE_LABEL } from "@/lib/planning-constants";
import { CURRENT_FY, vtSpec, vtLabel, fyLabel, parseVersionYear } from "@/lib/version-time";

// ─── TYPES ────────────────────────────────────────────────────────

type TabId = "is" | "bs" | "cf";

// Columns are VERSION × TIME pairs ("<versionId>@<year>"), never year-in-version names.
// Each pair maps onto a statement-cube series (scaled where the cube has no own series).
const FY = CURRENT_FY;
const COLUMN_SOURCES: Record<string, { cube: string; scale: number }> = {
  [vtSpec(1, FY - 2)]: { cube: "prior-year", scale: 1 },
  [vtSpec(1, FY - 1)]: { cube: "actuals", scale: 1 },
  [vtSpec(1, FY)]:     { cube: "actuals-fy26", scale: 1 },     // YTD (closed months)
  [vtSpec(2, FY - 1)]: { cube: "actuals", scale: 1.015 },
  [vtSpec(2, FY)]:     { cube: "aop-fy26", scale: 1 },
  [vtSpec(3, FY)]:     { cube: "reforecast-q3", scale: 1 },
  [vtSpec(3, FY + 1)]: { cube: "reforecast-q3", scale: 1.03 },
};
const COLUMN_KEYS = Object.keys(COLUMN_SOURCES);
const CUBE_KEYS = [...new Set(Object.values(COLUMN_SOURCES).map(c => c.cube))];
const PCT_KEYS = /-pct$/;

// Income statement columns are read from the Snowflake report cube (/api/reports/cube) — the same
// source as P&L Summary and every report — so the statements reconcile line by line.
// Forecast = latest estimate (actuals for closed months, forecast after). BS / CF stay on the generator.
type RawCube = { meta: { year: number; lastActualMonth: number; entities: string[]; categories: string[]; accounts: { code: string }[] }; facts: number[][] };
const SLOT = { AC: 4, BU: 5, FC: 6, PY: 7 } as const;
type Series = keyof typeof SLOT | "LE" | "YTD";

function cubeLeaves(raw: RawCube | undefined, series: Series, entities: string[], brands: string[]): Record<string, number> | null {
  if (!raw?.facts?.length) return null;
  const last = raw.meta.lastActualMonth;
  if ((series === "YTD" || series === "AC") && !last) return null;
  const entOk = isAll(entities) ? null : new Set(entities.map(e => raw.meta.entities.indexOf(e)));
  const catOk = isAll(brands) ? null : new Set(brands.map(b => raw.meta.categories.indexOf(b)));
  const out: Record<string, number> = {};
  for (const f of raw.facts) {
    if (entOk && !entOk.has(f[1])) continue;
    if (catOk && !catOk.has(f[2])) continue;
    const m = f[3];
    const slot = series === "LE" ? (m <= last ? SLOT.AC : SLOT.FC) : series === "YTD" ? SLOT.AC : SLOT[series];
    if (series === "YTD" && m > last) continue;
    const code = raw.meta.accounts[f[0]]?.code;
    if (code) out[code] = (out[code] || 0) + (f[slot] || 0);
  }
  return Object.keys(out).length ? out : null;
}
const isAll = (a: string[]) => !a.length || (a.length === 1 && a[0] === "ALL");
const IS_IDS = new Set(IS_ACCOUNTS.map(a => a.id));

/** Which cube (fiscal year) and series feed each Version × Year column */
const CUBE_COLUMNS: Record<string, { year: number; series: Series; scale?: number }> = {
  [vtSpec(1, FY - 2)]: { year: FY - 1, series: "PY" },
  [vtSpec(1, FY - 1)]: { year: FY, series: "PY" },
  [vtSpec(1, FY)]:     { year: FY, series: "YTD" },
  [vtSpec(2, FY - 1)]: { year: FY - 1, series: "BU" },
  [vtSpec(2, FY)]:     { year: FY, series: "BU" },
  [vtSpec(3, FY)]:     { year: FY, series: "LE" },
  [vtSpec(3, FY + 1)]: { year: FY, series: "LE", scale: 1.03 },
};

// ─── HELPERS ──────────────────────────────────────────────────────

function accountsToRows(
  accounts: StatementAccount[],
  allVersionData: Record<string, Record<string, number>>,
  activeVersions: string[],
  labelOf: (spec: string) => string,
): PnlRow[] {
  return accounts
    .filter((a) => !a.isPct)
    .map((a) => {
      const values: Record<string, number> = {};
      for (const v of activeVersions) {
        values[labelOf(v)] = Math.round((allVersionData[v]?.[a.id] || 0) / 1_000_000);
      }
      return {
        id: a.id,
        label: a.label,
        level: a.level,
        isTotal: a.isGroup,
        isSeparator: a.id === "gp" || a.id === "ebitda" || a.id === "ebit" || a.id === "ni" || a.id === "bs-assets" || a.id === "cfo" || a.id === "cf-net",
        children: a.children,
        values,
      };
    });
}

// ─── BALANCE SHEET: two-column layout helper ─────────────────────

function BsBalanceIndicator({ totalAssets, totalLiabEquity }: { totalAssets: number; totalLiabEquity: number }) {
  const diff = Math.abs(totalAssets - totalLiabEquity);
  const balanced = diff < 1;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 12px", background: balanced ? "var(--success)" : "var(--error)", borderRadius: 4, color: "#fff", fontSize: 12, fontWeight: 600 }}>
      <span>{balanced ? "✓" : "⚠"}</span>
      <span>{balanced ? "Balance Sheet balanced" : `Out of balance by ${CURRENCY_CODE} ${diff.toFixed(1)}M`}</span>
    </div>
  );
}

// ─── SPARKLINE COMPONENT ─────────────────────────────────────────

function Sparkline({ data }: { data: number[] }) {
  if (!data || data.length < 2) return <svg width={60} height={16} />;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const pts = data.map((v, i) => {
    const x = (i / Math.max(1, data.length - 1)) * 58 + 1;
    const y = 15 - ((v - min) / range) * 13;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return (
    <svg width={60} height={16} style={{ verticalAlign: "middle" }}>
      <polyline points={pts} fill="none" stroke="var(--text-muted)" strokeWidth="1.2" />
    </svg>
  );
}

// ─── MAIN PAGE ────────────────────────────────────────────────────

export default function FinancialStatementsPage() {
  const { currentRole } = useApp();
  const { selectedEntities, selectedBusinessUnits, versions, selectedYear } = usePlanning();
  const effectiveEntities = useEffectiveEntityFilter();
  const [activeTab, setActiveTab] = useState<TabId>("is");
  const defaultCols = (y: number) => [vtSpec(1, y), vtSpec(2, y), vtSpec(3, y)].filter(k => COLUMN_SOURCES[k]);
  const [activeVersions, setActiveVersions] = useState<string[]>(defaultCols(selectedYear));
  const [showVariance, setShowVariance] = useState(false);
  // Variance base = prior-year Actuals
  const baseVersion = vtSpec(1, selectedYear - 1);
  // Page-level Fiscal Year drives the default column set
  useEffect(() => { const d = defaultCols(selectedYear); if (d.length) setActiveVersions(d); }, [selectedYear]);

  const versionName = (id: number) => versions.find(v => v.id === id)?.label ?? `Version ${id}`;
  const labelOf = (spec: string) => {
    const vt = parseVersionYear(spec);
    if (!vt) return spec;
    return vtLabel(versionName(vt.versionId), vt.year, { ytd: vt.versionId === 1 && vt.year === FY });
  };

  const entities = effectiveEntities;
  const brands = selectedBusinessUnits.includes("ALL") ? ["ALL"] : selectedBusinessUnits;

  // Snowflake report cubes for the current and prior fiscal year (IS source of truth)
  const [cubes, setCubes] = useState<Record<number, RawCube>>({});
  useEffect(() => {
    let live = true;
    Promise.all([FY, FY - 1].map(y => apiFetch<any>(`/api/reports/cube?year=${y}`).then(r => [y, r] as const).catch(() => [y, null] as const)))
      .then(res => { if (live) setCubes(Object.fromEntries(res.filter(([, r]) => r?.facts).map(([y, r]) => [y, r]))); });
    return () => { live = false; };
  }, []);

  // Statement-cube generator per version (BS / CF, and IS fallback when Snowflake has no series)
  const allVersionData = useMemo(
    () => {
      const cube = Object.fromEntries(CUBE_KEYS.map(k => [k, queryStatements({ entities, brands, version: k })])) as Record<string, Record<string, number>>;
      return Object.fromEntries(COLUMN_KEYS.map(spec => {
        const { cube: key, scale } = COLUMN_SOURCES[spec];
        const src = cube[key] || {};
        const gen = Object.fromEntries(Object.entries(src).map(([acct, v]) => [acct, PCT_KEYS.test(acct) ? v : v * scale]));
        const cc = CUBE_COLUMNS[spec];
        const leaves = cc ? cubeLeaves(cubes[cc.year], cc.series, entities, brands) : null;
        if (!leaves) return [spec, gen];
        // Replace every IS line with Snowflake values; keep BS / CF leaves from the generator
        const merged: Record<string, number> = {};
        for (const [acct, v] of Object.entries(gen)) if (!IS_IDS.has(acct) && !PCT_KEYS.test(acct)) merged[acct] = v;
        for (const a of IS_ACCOUNTS) if (a.isGroup || a.isPct) delete merged[a.id];
        for (const [acct, v] of Object.entries(leaves)) merged[acct] = v * (cc.scale ?? 1);
        const isLeafIds = IS_ACCOUNTS.filter(a => !a.isGroup && !a.isPct).map(a => a.id);
        for (const id of isLeafIds) if (merged[id] === undefined) merged[id] = 0;
        return [spec, computeDerivedAccounts(merged)];
      })) as Record<string, Record<string, number>>;
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
    [entities.join(","), brands.join(","), cubes]
  );

  // ── KPIs from actuals + working versions ──────────────────────
  // KPI anchors follow the page Fiscal Year: Actuals PY, Budget CY, Q3 Forecast CY, Actuals PY-1
  const actD = allVersionData[vtSpec(1, selectedYear - 1)] || allVersionData[vtSpec(1, FY - 1)] || {};
  const wrkD = allVersionData[vtSpec(2, selectedYear)] || allVersionData[vtSpec(2, FY)] || {};

  const revActuals = Math.round((actD["rev"] || 0) / 1e9 * 10) / 10;
  const revForecast = Math.round((wrkD["rev"] || 0) / 1e9 * 10) / 10;
  const ebitPct = actD["ebit-pct"] || 0;
  const gmPct = actD["gp-pct"] || 0;
  const niActuals = Math.round((actD["ni"] || 0) / 1e9 * 10) / 10;
  const totalAssets = Math.round((actD["bs-assets"] || 0) / 1e9 * 10) / 10;
  const totalLiabEquity = Math.round((actD["bs-liab-eq"] || 0) / 1e9 * 10) / 10;
  const cfoCash = Math.round((actD["cfo"] || 0) / 1e9 * 10) / 10;
  const fcf = Math.round((actD["fcf"] || 0) / 1e9 * 10) / 10;
  const rfD = allVersionData[vtSpec(3, selectedYear)] || allVersionData[vtSpec(3, FY)] || {};
  const pyD = allVersionData[vtSpec(1, selectedYear - 2)] || allVersionData[vtSpec(1, FY - 2)] || {};
  const fmtAmt = (v?: number) => { const x = v || 0; return Math.abs(x) >= 1e9 ? `${CURRENCY_CODE} ${(x / 1e9).toFixed(2)}B` : `${CURRENCY_CODE} ${Math.round(x / 1e6).toLocaleString()}M`; };
  const chg = (a?: number, b?: number) => (b ? Math.round(((a || 0) / b - 1) * 1000) / 10 : 0);
  const pp = (a?: number, b?: number) => Math.round(((a || 0) - (b || 0)) * 10) / 10;
  const roe = (actD["bs-equity"] || 0) !== 0 ? (actD["ni"] || 0) / (actD["bs-equity"] || 1) * 100 : 0;
  const cashConv = (actD["ebitda"] || 0) > 0 ? Math.round((actD["cfo"] || 0) / (actD["ebitda"] || 1) * 100) : 0;

  const sparkRevenue = COLUMN_KEYS.map(v => Math.round((allVersionData[v]?.["rev"] || 0) / 1e9 * 10) / 10);
  const sparkEbit = COLUMN_KEYS.map(v => allVersionData[v]?.["ebit-pct"] || 0);
  const sparkAssets = COLUMN_KEYS.map(v => Math.round((allVersionData[v]?.["bs-assets"] || 0) / 1e9 * 10) / 10);
  const sparkCfo = COLUMN_KEYS.map(v => Math.round((allVersionData[v]?.["cfo"] || 0) / 1e9 * 10) / 10);

  // ── Version column labels ─────────────────────────────────────
  const versionCols = activeVersions.map(labelOf);

  // ── Rows for each tab ─────────────────────────────────────────
  const isRows = useMemo(() => accountsToRows(IS_ACCOUNTS, allVersionData, activeVersions, labelOf), [allVersionData, activeVersions, versions]);
  const bsRows = useMemo(() => accountsToRows(BS_ACCOUNTS, allVersionData, activeVersions, labelOf), [allVersionData, activeVersions, versions]);
  const cfRows = useMemo(() => accountsToRows(CF_ACCOUNTS, allVersionData, activeVersions, labelOf), [allVersionData, activeVersions, versions]);

  const tabs: { id: TabId; label: string; badge: string }[] = [
    { id: "is", label: "Income Statement", badge: "IS" },
    { id: "bs", label: "Balance Sheet", badge: "BS" },
    { id: "cf", label: "Cash Flow", badge: "CF" },
  ];

  const tabColors: Record<TabId, string> = { is: "var(--accent)", bs: "var(--success)", cf: "var(--warning)" };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 60px)", overflow: "hidden" }}>
      {/* ── PAGE HEADER ── */}
      <div style={{ flexShrink: 0 }}>
        <div style={{ marginBottom: "var(--space-4)" }}>
          <PageHeader title="Financial Statements" subtitle="IS / BS / CF — Version × Year View" />
          <div className="filter-bar" style={{ marginTop: "var(--space-3)" }}><DimensionSelectors showChannel /></div>
        </div>

        {/* ── KPI STRIP (context-sensitive per tab) ── */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-5)", marginBottom: "var(--space-5)" }}>
          {activeTab === "is" && <>
            {/* IS KPIs = latest estimate (same series as the forecast column and P&L Summary) vs budget */}
            <KpiCard label={`${REVENUE_LABEL} (${labelOf(vtSpec(3, selectedYear))})`} value={fmtAmt(rfD["rev"])} delta={chg(rfD["rev"], wrkD["rev"])} deltaLabel="vs budget" sparkData={sparkRevenue} status="positive" progress={Math.round((rfD["rev"] || 0) / (wrkD["rev"] || 1) * 100)} />
            <KpiCard label="Gross Margin %" value={`${(rfD["gp-pct"] || 0).toFixed(1)}%`} delta={pp(rfD["gp-pct"], wrkD["gp-pct"])} deltaLabel="pp vs budget" sparkData={sparkEbit} status="neutral" progress={Math.round(rfD["gp-pct"] || 0)} />
            <KpiCard label="Mgmt Operating Margin" value={`${(rfD["ebit-pct"] || 0).toFixed(1)}%`} delta={pp(rfD["ebit-pct"], wrkD["ebit-pct"])} deltaLabel="pp vs budget" sparkData={sparkEbit} status="neutral" progress={Math.round((rfD["ebit-pct"] || 0) * 10)} />
            <KpiCard label="Profit After Tax" value={fmtAmt(rfD["ni"])} delta={chg(rfD["ni"], wrkD["ni"])} deltaLabel="vs budget" sparkData={sparkRevenue} status="neutral" progress={Math.round((rfD["ni"] || 0) / (wrkD["ni"] || 1) * 100)} />
          </>}
          {activeTab === "bs" && <>
            <KpiCard label="Total Assets" value={fmtAmt(actD["bs-assets"])} delta={chg(actD["bs-assets"], pyD["bs-assets"])} deltaLabel="vs prior year" sparkData={sparkAssets} status="neutral" progress={100} />
            <KpiCard label="Total Liab & Equity" value={fmtAmt(actD["bs-liab-eq"])} delta={chg(actD["bs-liab-eq"], pyD["bs-liab-eq"])} deltaLabel="vs prior year" sparkData={sparkAssets} status="neutral" progress={100} />
            <KpiCard label="Long-Term Borrowings" value={fmtAmt(actD["bs-lt-debt"])} delta={chg(actD["bs-lt-debt"], pyD["bs-lt-debt"])} deltaLabel="vs prior year" sparkData={sparkAssets} status="neutral" progress={95} />
            <KpiCard label="Return on Equity" value={`${roe.toFixed(1)}%`} delta={0} deltaLabel="actuals" sparkData={sparkRevenue} status="neutral" progress={Math.round(Math.max(0, roe))} />
          </>}
          {activeTab === "cf" && <>
            <KpiCard label="Cash from Operations" value={fmtAmt(actD["cfo"])} delta={chg(actD["cfo"], pyD["cfo"])} deltaLabel="vs prior year" sparkData={sparkCfo} status="neutral" progress={100} />
            <KpiCard label="Free Cash Flow" value={fmtAmt(actD["fcf"])} delta={chg(wrkD["fcf"], actD["fcf"])} deltaLabel="budget vs actuals" sparkData={sparkCfo} status="neutral" progress={100} />
            <KpiCard label="Cash Conversion (CFO / EBITDA)" value={`${cashConv}%`} delta={0} deltaLabel="actuals" sparkData={sparkCfo} status="neutral" progress={cashConv} />
            <KpiCard label="Closing Cash" value={fmtAmt(actD["cf-end-cash"])} delta={chg(actD["cf-end-cash"], pyD["cf-end-cash"])} deltaLabel="vs prior year" sparkData={sparkCfo} status="neutral" progress={100} />
          </>}
        </div>

        {/* ── TAB STRIP ── */}
        <div style={{ display: "flex", alignItems: "center", gap: 0, borderBottom: "1px solid var(--bg-card-border)", marginBottom: 12 }}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: "8px 20px", fontSize: 13, fontWeight: 600,
                color: activeTab === tab.id ? tabColors[tab.id] : "var(--text-muted)",
                background: "transparent", border: "none", borderBottom: `2px solid ${activeTab === tab.id ? tabColors[tab.id] : "transparent"}`,
                cursor: "pointer", marginBottom: -1, display: "flex", alignItems: "center", gap: 6,
              }}
            >
              <span style={{ background: activeTab === tab.id ? tabColors[tab.id] : "var(--bg-secondary)", color: activeTab === tab.id ? "#fff" : "var(--text-muted)", borderRadius: 3, padding: "1px 5px", fontSize: 10, fontWeight: 700 }}>{tab.badge}</span>
              {tab.label}
            </button>
          ))}
          <div style={{ flex: 1 }} />
          {/* ── Version column picker ── */}
          <div style={{ display: "flex", alignItems: "center", gap: 6, paddingRight: 4 }}>
            <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em" }}>Versions:</span>
            {versions.map(ver => {
              const cols = COLUMN_KEYS.filter(k => parseVersionYear(k)?.versionId === ver.id);
              if (!cols.length) return null;
              return (
                <div key={ver.id} style={{ display: "flex", alignItems: "center", gap: 2, padding: "2px 4px", borderRadius: 4, background: "var(--bg-secondary)" }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-secondary)", padding: "0 4px" }}>{ver.label}</span>
                  {cols.map(k => {
                    const vt = parseVersionYear(k)!;
                    const on = activeVersions.includes(k);
                    return (
                      <button
                        key={k}
                        title={labelOf(k)}
                        aria-pressed={on}
                        onClick={() => setActiveVersions(prev => prev.includes(k) ? prev.filter(x => x !== k) : [...prev, k])}
                        style={{
                          padding: "2px 6px", fontSize: 11, fontWeight: 600, borderRadius: 3, cursor: "pointer",
                          background: on ? "var(--accent)" : "transparent",
                          color: on ? "#fff" : "var(--text-muted)",
                          border: "none",
                        }}
                      >{fyLabel(vt.year)}{vt.versionId === 1 && vt.year === FY ? " YTD" : ""}</button>
                    );
                  })}
                </div>
              );
            })}
            <button
              onClick={() => setShowVariance(v => !v)}
              style={{
                padding: "2px 10px", fontSize: 11, fontWeight: 600, borderRadius: 3, cursor: "pointer", marginLeft: 4,
                background: showVariance ? "var(--warning)" : "var(--bg-secondary)",
                color: showVariance ? "#fff" : "var(--text-muted)", border: "none",
              }}
            >Δ Variance</button>
          </div>
        </div>

        {/* ── BS balance check indicator ── */}
        {activeTab === "bs" && (
          <div style={{ marginBottom: 10, display: "flex", gap: 10, alignItems: "center" }}>
            <BsBalanceIndicator
              totalAssets={Math.round((actD["bs-assets"] || 0) / 1e6)}
              totalLiabEquity={Math.round((actD["bs-liab-eq"] || 0) / 1e6)}
            />
            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
              Amounts in {CURRENCY_CODE}M · {labelOf(vtSpec(1, selectedYear - 1))} balance check
            </span>
          </div>
        )}
      </div>

      {/* ── STATEMENT TABLE ── */}
      <div style={{ flex: 1, overflowY: "auto", paddingBottom: 40 }}>
        <PageDashboard pageSlug="financial_statements" />
        {activeTab === "is" && (
          <PnlStatement
            defaultExpanded
            rows={isRows}
            versionColumns={versionCols}
            showDelta={showVariance}
            baseVersion={labelOf(baseVersion)}
            currency={CURRENCY_CODE}
            title="Income Statement — Prudential (USDM)"
            showPctOfRevenue
          />
        )}

        {activeTab === "bs" && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <PnlStatement
            defaultExpanded
              rows={bsRows.filter(r => ["bs-assets", "bs-ca", "bs-cash", "bs-ar", "bs-inv", "bs-prepaid", "bs-nca", "bs-ppe-gross", "bs-accum-dep", "bs-ppe-net", "bs-intangibles", "bs-other-nca"].includes(r.id))}
              versionColumns={versionCols}
              showDelta={showVariance}
              baseVersion={labelOf(baseVersion)}
              currency={CURRENCY_CODE}
              title="Assets (USDM)"
            />
            <PnlStatement
            defaultExpanded
              rows={bsRows.filter(r => ["bs-liab-eq", "bs-cl", "bs-ap", "bs-accrued", "bs-st-debt", "bs-def-rev", "bs-ncl", "bs-lt-debt", "bs-def-tax", "bs-other-ncl", "bs-equity", "bs-share-cap", "bs-retained", "bs-oci"].includes(r.id))}
              versionColumns={versionCols}
              showDelta={showVariance}
              baseVersion={labelOf(baseVersion)}
              currency={CURRENCY_CODE}
              title="Liabilities & Equity (USDM)"
            />
          </div>
        )}

        {activeTab === "cf" && (
          <PnlStatement
            defaultExpanded
            rows={cfRows}
            versionColumns={versionCols}
            showDelta={showVariance}
            baseVersion={labelOf(baseVersion)}
            currency={CURRENCY_CODE}
            title="Cash Flow Statement — Indirect Method (USDM)"
          />
        )}
      </div>
    </div>
  );
}
