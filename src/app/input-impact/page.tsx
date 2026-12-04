"use client";
import { fmtMoney } from "@/lib/utils";
import { useState, useMemo } from "react";
import { DimensionSelectors } from "@/components/dimension-selectors";
import { usePlanning, AOP_REVENUE, AOP_COGS_PCT, AOP_OPEX_PCT } from "@/lib/planning-context";
import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { Save, RotateCcw, TrendingUp, TrendingDown } from "lucide-react";
import { CURRENCY_CODE } from "@/lib/planning-constants";

// InsureMe underwriting drivers for SG and MY health and motor portfolios.
// Indices use 100 as plan baseline; percentage and count drivers use absolute baselines.
// weight = share of insurance service expense pressure. passthrough = recovered via repricing.
const INPUTS = [
  { id: "health_claims_inflation", label: "Health Claims Inflation", unit: "%", baseline: 6, weight: 0.2, passthrough: 0.45 },
  { id: "haze_days", label: "Haze Days Above PSI 100", unit: "days", baseline: 12, weight: 0.1, passthrough: 0.08 },
  { id: "respiratory_frequency", label: "Respiratory Claim Frequency", unit: "index", baseline: 100, weight: 0.14, passthrough: 0.18 },
  { id: "motor_accident_frequency", label: "Motor Accident Frequency", unit: "index", baseline: 100, weight: 0.17, passthrough: 0.22 },
  { id: "motor_repair_cost", label: "Average Motor Repair Cost", unit: "S$", baseline: 3000, weight: 0.13, passthrough: 0.35 },
  { id: "kl_flood_events", label: "KL Flood Events", unit: "events", baseline: 3, weight: 0.08, passthrough: 0.1 },
  { id: "premium_rate_change", label: "Premium Rate Change", unit: "%", baseline: 4, weight: -0.12, passthrough: 1 },
  { id: "lapse_rate", label: "Lapse Rate", unit: "%", baseline: 9, weight: 0.07, passthrough: 0 },
];

const BASE_COGS = AOP_REVENUE * (AOP_COGS_PCT / 100);
const BASE_GROSS_MARGIN = AOP_REVENUE - BASE_COGS;
const BASE_EBITDA = AOP_REVENUE * (1 - AOP_COGS_PCT / 100 - AOP_OPEX_PCT / 100);

const fmtM = (v: number) => `${CURRENCY_CODE} ${Math.abs(Math.round(v))}M`;
const fmtSign = (v: number) => v >= 0 ? `+${CURRENCY_CODE} ${Math.round(v)}M` : `−${CURRENCY_CODE} ${Math.abs(Math.round(v))}M`;

const SCENARIO_PRESETS: Record<string, { label: string; color: string; shocks: Record<string, number> }> = {
  hazeSeason: {
    label: "Haze season",
    color: "var(--error)",
    shocks: { health_claims_inflation: 8, haze_days: 45, respiratory_frequency: 18, motor_accident_frequency: 4, motor_repair_cost: 3, kl_flood_events: 0, premium_rate_change: 0, lapse_rate: 2 },
  },
  basePlan: {
    label: "Base plan",
    color: "var(--accent)",
    shocks: { health_claims_inflation: 0, haze_days: 0, respiratory_frequency: 0, motor_accident_frequency: 0, motor_repair_cost: 0, kl_flood_events: 0, premium_rate_change: 0, lapse_rate: 0 },
  },
  monsoonFloods: {
    label: "Monsoon floods",
    color: "#F97316",
    shocks: { health_claims_inflation: 2, haze_days: -10, respiratory_frequency: -4, motor_accident_frequency: 16, motor_repair_cost: 12, kl_flood_events: 60, premium_rate_change: 3, lapse_rate: 1 },
  },
  benignYear: {
    label: "Benign year",
    color: "var(--success)",
    shocks: { health_claims_inflation: -12, haze_days: -35, respiratory_frequency: -10, motor_accident_frequency: -8, motor_repair_cost: -6, kl_flood_events: -35, premium_rate_change: 2, lapse_rate: -8 },
  },
};

function computeImpacts(shocks: Record<string, number>) {
  return INPUTS.map(inp => {
    const shock = shocks[inp.id] || 0;
    const grossImpact = BASE_COGS * inp.weight * (shock / 100);
    const recovery = grossImpact * inp.passthrough;
    const netEbitda = -(grossImpact - recovery);
    const shockedPrice = Math.round(inp.baseline * (1 + shock / 100) * 10) / 10;
    return { ...inp, shock, grossImpact, recovery, netEbitda, shockedPrice };
  });
}

function computeTotals(impacts: ReturnType<typeof computeImpacts>) {
  const totalCogsImpact = impacts.reduce((s, i) => s + i.grossImpact, 0);
  const totalRecovery = impacts.reduce((s, i) => s + i.recovery, 0);
  const totalNetEbitda = impacts.reduce((s, i) => s + i.netEbitda, 0);
  return { totalCogsImpact, totalRecovery, totalNetEbitda, adjustedEbitda: BASE_EBITDA + totalNetEbitda };
}

// Tornado chart — reacts to current slider values
function TornadoChart({ shocks }: { shocks: Record<string, number> }) {
  const bars = useMemo(() => {
    return INPUTS.map(inp => {
      const computeEbitdaImpact = (shockPct: number) => {
        const grossImpact = BASE_COGS * inp.weight * (shockPct / 100);
        return -(grossImpact - grossImpact * inp.passthrough);
      };
      const low = computeEbitdaImpact(30);   // worst case: +30% price increase
      const high = computeEbitdaImpact(-30);  // best case: -30% price decrease
      const current = computeEbitdaImpact(shocks[inp.id] || 0);
      return { label: inp.label, low: low / 1e6, high: high / 1e6, current: current / 1e6, range: (high - low) / 1e6 };
    }).sort((a, b) => b.range - a.range);
  }, [shocks]);

  const allVals = bars.flatMap(b => [b.low, b.high]);
  const globalMin = Math.min(...allVals);
  const globalMax = Math.max(...allVals);
  const span = globalMax - globalMin || 1;
  // HTML (not a scaled SVG) so label/value fonts match the driver grid exactly (12px / 11px)
  const pos = (v: number) => ((v - globalMin) / span) * 100;
  const basePct = pos(0); // zero line = no impact
  const fmtT = (m: number) => {
    const a = Math.abs(m), s = m < 0 ? "−" : "+";
    return a >= 1000 ? `${s}${(a / 1000).toFixed(1)}B` : `${s}${a.toFixed(0)}M`;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {bars.map(b => {
        const l = pos(b.low), h = pos(b.high), c = pos(b.current);
        return (
          <div key={b.label} style={{ display: "grid", gridTemplateColumns: "minmax(0, 190px) 52px 1fr 52px", alignItems: "center", gap: 6, minHeight: 32 }}>
            <div title={b.label} style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", textAlign: "right", lineHeight: 1.25 }}>{b.label}</div>
            <div style={{ fontSize: 11, fontWeight: 600, color: "#DC2626", textAlign: "right", fontFeatureSettings: '"tnum"' }}>{fmtT(b.low)}</div>
            <div style={{ position: "relative", height: 20 }}>
              <div style={{ position: "absolute", left: `${Math.min(l, basePct)}%`, width: `${Math.abs(basePct - l)}%`, top: 0, bottom: 0, background: "#DC2626", opacity: 0.15, borderRadius: 3 }} />
              <div style={{ position: "absolute", left: `${basePct}%`, width: `${Math.abs(h - basePct)}%`, top: 0, bottom: 0, background: "#16A34A", opacity: 0.15, borderRadius: 3 }} />
              <div style={{ position: "absolute", left: `${basePct}%`, top: -4, bottom: -4, borderLeft: "1px dashed var(--text-muted)", opacity: 0.6 }} />
              {Math.abs(b.current) > 0.5 && (
                <div style={{ position: "absolute", left: `calc(${c}% - 1px)`, top: -2, bottom: -2, width: 3, borderRadius: 2, background: b.current > 0 ? "#16A34A" : "#DC2626" }} />
              )}
            </div>
            <div style={{ fontSize: 11, fontWeight: 600, color: "#16A34A", textAlign: "left", fontFeatureSettings: '"tnum"' }}>{fmtT(b.high)}</div>
          </div>
        );
      })}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 190px) 52px 1fr 52px", gap: 6 }}>
        <div /><div />
        <div style={{ position: "relative", height: 14 }}>
          <span style={{ position: "absolute", left: `${basePct}%`, transform: "translateX(-50%)", fontSize: 10, color: "var(--text-muted)" }}>Base</span>
        </div>
      </div>
    </div>
  );
}

// Scenario comparison mini-cards
function ScenarioComparison({ savedScenarios }: { savedScenarios: { name: string; shocks: Record<string, number>; ts: string }[] }) {
  if (savedScenarios.length === 0) return null;
  return (
    <div style={{ marginTop: 20, background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: "var(--radius-md)", padding: 16 }}>
      <h4 style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)", marginBottom: 12 }}>Saved Scenarios</h4>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(savedScenarios.length, 4)}, 1fr)`, gap: 12 }}>
        {savedScenarios.map((sc, i) => {
          const imp = computeImpacts(sc.shocks);
          const tot = computeTotals(imp);
          return (
            <div key={i} style={{ padding: "12px 14px", background: "var(--bg-secondary)", borderRadius: "var(--radius-sm)", border: "1px solid var(--bg-card-border)" }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)", marginBottom: 6 }}>{sc.name}</div>
              <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 4 }}>{sc.ts}</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: tot.totalNetEbitda >= 0 ? "var(--success)" : "var(--error)", fontFeatureSettings: '"tnum"' }}>
                {fmtSign(tot.totalNetEbitda / 1e6)}
              </div>
              <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                EBITDA: {fmtMoney(tot.adjustedEbitda)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function InputImpactPage() {
  const [shocks, setShocks] = useState<Record<string, number>>(Object.fromEntries(INPUTS.map(i => [i.id, 0])));
  const [activePreset, setActivePreset] = useState<string | null>("basePlan");
  const [savedScenarios, setSavedScenarios] = useState<{ name: string; shocks: Record<string, number>; ts: string }[]>([
    { name: "Haze season", shocks: SCENARIO_PRESETS.hazeSeason.shocks, ts: "Pre-calculated" },
    { name: "Base plan", shocks: SCENARIO_PRESETS.basePlan.shocks, ts: "Pre-calculated" },
    { name: "Monsoon floods", shocks: SCENARIO_PRESETS.monsoonFloods.shocks, ts: "Pre-calculated" },
    { name: "Benign year", shocks: SCENARIO_PRESETS.benignYear.shocks, ts: "Pre-calculated" },
  ]);
  const [saveName, setSaveName] = useState("");

  const setShock = (id: string, pct: number) => {
    setShocks(prev => ({ ...prev, [id]: pct }));
    setActivePreset(null);
  };

  const applyPreset = (key: string) => {
    const preset = SCENARIO_PRESETS[key];
    if (!preset) return;
    setShocks(preset.shocks);
    setActivePreset(key);
  };

  const impacts = useMemo(() => computeImpacts(shocks), [shocks]);
  const { totalCogsImpact, totalRecovery, totalNetEbitda } = computeTotals(impacts);
  const combinedGmPct = ((BASE_GROSS_MARGIN + totalNetEbitda) / AOP_REVENUE * 100);

  // Pre-compute scenario EBITDA values for the comparison strip
  const scenarioEbitdas = useMemo(() => {
    return Object.entries(SCENARIO_PRESETS).map(([key, preset]) => {
      const imp = computeImpacts(preset.shocks);
      const tot = computeTotals(imp);
      return { key, label: preset.label, ebitda: tot.adjustedEbitda, net: tot.totalNetEbitda, color: preset.color };
    });
  }, []);

  const handleSave = () => {
    const name = saveName.trim() || `Scenario ${savedScenarios.length + 1}`;
    const now = new Date();
    setSavedScenarios(prev => [...prev, { name, shocks: { ...shocks }, ts: now.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) }]);
    setSaveName("");
  };

  return (
    <>
      <PageHeader title="InsureMe Underwriting Impact Analyser" subtitle="Health and motor portfolio sensitivity for Singapore and Malaysia with live claims pressure, pricing recovery and underwriting impact" />
      <DimensionSelectors showChannel />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginTop: 20 }}>
        <KpiCard label="Claims Cost Impact" value={fmtM(totalCogsImpact / 1e6)} delta={Number(((totalCogsImpact / BASE_COGS) * 100).toFixed(1))} deltaLabel="of claims and servicing cost" period="FY26" sparkData={[0]} status={totalCogsImpact > 0 ? "negative" : "positive"} />
        <KpiCard label="Premium Recovery" value={fmtM(totalRecovery / 1e6)} delta={Number(((totalRecovery / (totalCogsImpact || 1)) * 100).toFixed(0))} deltaLabel="repriced in-year" period="FY26" sparkData={[0]} status="neutral" />
        <KpiCard label="Underwriting Result Impact" value={fmtSign(totalNetEbitda / 1e6)} delta={Number(((totalNetEbitda / BASE_EBITDA) * 100).toFixed(1))} deltaLabel="of base underwriting result" period="FY26" sparkData={[0]} status={totalNetEbitda >= 0 ? "positive" : "negative"} />
        <KpiCard label="Adjusted Margin" value={`${combinedGmPct.toFixed(1)}%`} delta={Number((combinedGmPct - (BASE_GROSS_MARGIN / AOP_REVENUE * 100)).toFixed(1))} deltaLabel="vs base margin" period="FY26" sparkData={[0]} status={combinedGmPct >= (BASE_GROSS_MARGIN / AOP_REVENUE * 100) ? "positive" : "negative"} />
      </div>

      {/* Scenario preset strip */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 20, padding: "10px 16px", background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: "var(--radius-md)" }}>
        <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", marginRight: 4 }}>Presets:</span>
        {Object.entries(SCENARIO_PRESETS).map(([key, preset]) => {
          const tot = computeTotals(computeImpacts(preset.shocks));
          return (
            <button key={key} onClick={() => applyPreset(key)} style={{
              padding: "6px 14px", borderRadius: "var(--radius-sm)", fontSize: 11, fontWeight: 600, cursor: "pointer", transition: "all 0.15s",
              background: activePreset === key ? preset.color : "var(--bg-secondary)",
              color: activePreset === key ? "#fff" : "var(--text-secondary)",
              border: `1px solid ${activePreset === key ? preset.color : "var(--bg-card-border)"}`,
            }}>
              {preset.label} ({fmtSign(tot.totalNetEbitda / 1e6)})
            </button>
          );
        })}
        <div style={{ flex: 1 }} />
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <input value={saveName} onChange={e => setSaveName(e.target.value)} placeholder="Save scenario..." style={{ fontSize: 11, padding: "5px 10px", border: "1px solid var(--bg-card-border)", borderRadius: "var(--radius-sm)", background: "var(--bg-primary)", color: "var(--text-primary)", width: 140 }} />
          <button onClick={handleSave} style={{ display: "flex", alignItems: "center", gap: 4, padding: "5px 10px", borderRadius: "var(--radius-sm)", fontSize: 10, fontWeight: 600, background: "var(--accent)", color: "#fff", border: "none", cursor: "pointer" }}>
            <Save size={11} /> Save
          </button>
        </div>
      </div>

      {/* Per-input sliders with inline impact */}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 20, marginTop: 20, alignItems: "start" }}>
        {/* Left: slider grid */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: "var(--radius-md)", overflow: "hidden" }}>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.5fr) 78px minmax(104px, 1fr) 84px 92px", gap: 0, padding: "10px 16px", borderBottom: "2px solid var(--bg-card-border)", fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.4px" }}>
            <span>Underwriting Driver</span>
            <span style={{ textAlign: "right" }}>Baseline</span>
            <span style={{ textAlign: "center" }}>Stress</span>
            <span style={{ textAlign: "right" }}>Claims Cost</span>
            <span style={{ textAlign: "right" }}>Underwriting</span>
          </div>
          {impacts.map((inp, idx) => {
            const isActive = inp.shock !== 0;
            return (
              <div key={inp.id} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.5fr) 78px minmax(104px, 1fr) 84px 92px", gap: 0, padding: "10px 16px", borderBottom: idx < impacts.length - 1 ? "1px solid var(--bg-card-border)" : "none", alignItems: "center", background: isActive ? "rgba(30,95,160,0.03)" : "transparent" }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>{inp.label}</div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)" }}>{Math.round(Math.abs(inp.weight) * 100)}% cost mix · {Math.round(inp.passthrough * 100)}% premium recovery</div>
                </div>
                <div style={{ textAlign: "right", fontSize: 11, color: "var(--text-secondary)", fontFeatureSettings: '"tnum"' }}>
                  {inp.baseline} {inp.unit}
                </div>
                <div style={{ padding: "0 12px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <input
                      type="range" className="sim-slider"
                      min={-30} max={30} step={1}
                      value={inp.shock}
                      onChange={e => setShock(inp.id, Number(e.target.value))}
                      style={{ flex: 1, accentColor: inp.shock > 0 ? "#DC2626" : inp.shock < 0 ? "#16A34A" : "var(--accent)" }}
                    />
                    <span style={{ fontSize: 11, fontWeight: 700, minWidth: 40, textAlign: "right", color: inp.shock > 0 ? "var(--error)" : inp.shock < 0 ? "var(--success)" : "var(--text-muted)", fontFeatureSettings: '"tnum"' }}>
                      {inp.shock > 0 ? "+" : ""}{inp.shock}%
                    </span>
                  </div>
                </div>
                <div style={{ textAlign: "right", fontSize: 11, fontWeight: 600, color: inp.grossImpact > 0 ? "var(--error)" : inp.grossImpact < 0 ? "var(--success)" : "var(--text-muted)", fontFeatureSettings: '"tnum"' }}>
                  {inp.grossImpact !== 0 ? fmtSign(inp.grossImpact / 1e6) : "—"}
                </div>
                <div style={{ textAlign: "right", fontSize: 12, fontWeight: 700, color: inp.netEbitda > 0 ? "var(--success)" : inp.netEbitda < 0 ? "var(--error)" : "var(--text-muted)", fontFeatureSettings: '"tnum"' }}>
                  {inp.netEbitda !== 0 ? fmtSign(inp.netEbitda / 1e6) : "—"}
                </div>
              </div>
            );
          })}
          {/* Combined total row */}
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.5fr) 78px minmax(104px, 1fr) 84px 92px", gap: 0, padding: "10px 16px", borderTop: "2px solid var(--bg-card-border)", background: "var(--bg-secondary)", alignItems: "center" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>Portfolio Impact</div>
            <div />
            <div style={{ padding: "0 12px", textAlign: "center" }}>
              <button onClick={() => { setShocks(Object.fromEntries(INPUTS.map(i => [i.id, 0]))); setActivePreset("basePlan"); }} style={{ fontSize: 10, fontWeight: 600, color: "var(--accent)", background: "transparent", border: "1px solid var(--accent)", borderRadius: 4, padding: "3px 10px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
                <RotateCcw size={10} /> Reset All
              </button>
            </div>
            <div style={{ textAlign: "right", fontSize: 11, fontWeight: 700, color: totalCogsImpact > 0 ? "var(--error)" : totalCogsImpact < 0 ? "var(--success)" : "var(--text-muted)", fontFeatureSettings: '"tnum"' }}>
              {totalCogsImpact !== 0 ? fmtSign(totalCogsImpact / 1e6) : "—"}
            </div>
            <div style={{ textAlign: "right", fontSize: 13, fontWeight: 800, color: totalNetEbitda > 0 ? "var(--success)" : totalNetEbitda < 0 ? "var(--error)" : "var(--text-muted)", fontFeatureSettings: '"tnum"' }}>
              {totalNetEbitda !== 0 ? fmtSign(totalNetEbitda / 1e6) : "—"}
            </div>
          </div>
        </div>

        {/* Right: Tornado sensitivity chart — reacts to sliders */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: "var(--radius-md)", padding: "16px 20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <div>
              <h3 style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", margin: 0 }}>Underwriting Sensitivity — Tornado</h3>
              <p style={{ fontSize: 10, color: "var(--text-muted)", margin: "2px 0 0" }}>Per-driver +/-30% stress range for InsureMe's health and motor book</p>
            </div>
          </div>
          <TornadoChart shocks={shocks} />
          {/* Scenario comparison strip */}
          <div style={{ display: "flex", gap: 10, marginTop: 16, paddingTop: 12, borderTop: "1px solid var(--bg-card-border)" }}>
            {scenarioEbitdas.map(sc => (
              <div key={sc.key} style={{ flex: 1, textAlign: "center", padding: "8px 0" }}>
                <div style={{ fontSize: 9, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>{sc.label}</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: sc.color, fontFeatureSettings: '"tnum"', marginTop: 2 }}>
                  {fmtMoney(sc.ebitda)}
                </div>
                <div style={{ fontSize: 10, color: sc.net >= 0 ? "var(--success)" : "var(--error)", fontFeatureSettings: '"tnum"' }}>
                  {fmtSign(sc.net / 1e6)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Saved scenarios */}
      <ScenarioComparison savedScenarios={savedScenarios} />
    </>
  );
}
