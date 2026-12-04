"use client";
import { Info } from "lucide-react";
import type { CompanyProfile } from "@/lib/simulator/types";
import { PRESETS } from "@/lib/simulator/presets";

interface Props {
  company: CompanyProfile;
  onUpdate: (partial: Partial<CompanyProfile>) => void;
  onApplyPreset: (id: string) => void;
}

function Tooltip({ text }: { text: string }) {
  return (
    <span style={{ position: "relative", display: "inline-flex", alignItems: "center", marginLeft: 4, cursor: "help" }} title={text}>
      <Info size={12} style={{ color: "var(--text-muted)" }} />
    </span>
  );
}

function NumberInput({ label, tooltip, value, onChange, min = 0, max = 100000, step = 1 }: {
  label: string; tooltip: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <label style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", display: "flex", alignItems: "center" }}>
        {label}<Tooltip text={tooltip} />
      </label>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={e => onChange(Number(e.target.value))}
        style={{
          background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 6,
          padding: "6px 10px", fontSize: 13, fontWeight: 600, color: "var(--text-primary)",
          width: "100%", outline: "none",
        }}
      />
    </div>
  );
}

function SliderInput({ label, tooltip, value, onChange, min = 0, max = 1000, step = 1, suffix = "" }: {
  label: string; tooltip: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; suffix?: string;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <label style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", display: "flex", alignItems: "center" }}>
        {label}<Tooltip text={tooltip} />
      </label>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input
          type="range"
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={e => onChange(Number(e.target.value))}
          style={{ flex: 1, accentColor: "var(--accent)" }}
        />
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", minWidth: 50, textAlign: "right" }}>
          {value.toLocaleString()}{suffix}
        </span>
      </div>
    </div>
  );
}

export function CompanyProfileTab({ company, onUpdate, onApplyPreset }: Props) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Presets */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {PRESETS.map(p => (
          <button
            key={p.id}
            onClick={() => onApplyPreset(p.id)}
            style={{
              background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 6,
              padding: "6px 14px", fontSize: 12, fontWeight: 600, color: "var(--text-primary)",
              cursor: "pointer", transition: "border-color 0.15s",
            }}
            onMouseEnter={e => (e.currentTarget.style.borderColor = "var(--accent)")}
            onMouseLeave={e => (e.currentTarget.style.borderColor = "var(--bg-card-border)")}
          >
            {p.name}
            <span style={{ fontSize: 10, color: "var(--text-muted)", marginLeft: 6 }}>{p.description}</span>
          </button>
        ))}
      </div>

      {/* Company Size */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 12px" }}>Company Size</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
          <NumberInput label="Entities" tooltip="Number of legal entities / business units in the planning model" value={company.numEntities} onChange={v => onUpdate({ numEntities: v })} />
          <NumberInput label="Cost Centers" tooltip="Number of cost centers across all entities" value={company.numCostCenters} onChange={v => onUpdate({ numCostCenters: v })} />
          <NumberInput label="GL Accounts" tooltip="Number of General Ledger accounts in the Chart of Accounts" value={company.numGLAccounts} onChange={v => onUpdate({ numGLAccounts: v })} />
          <NumberInput label="P&L Lines" tooltip="Number of distinct P&L line items modelled" value={company.numPnlLines} onChange={v => onUpdate({ numPnlLines: v })} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginTop: 12 }}>
          <NumberInput label="Scenarios" tooltip="Number of plan scenarios maintained (e.g., Base, Best, Worst)" value={company.numScenarios} onChange={v => onUpdate({ numScenarios: v })} min={1} max={20} />
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <label style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", display: "flex", alignItems: "center" }}>
              Time Granularity<Tooltip text="Monthly or weekly planning cadence" />
            </label>
            <select
              value={company.timeGranularity}
              onChange={e => onUpdate({ timeGranularity: e.target.value as "monthly" | "weekly" })}
              style={{
                background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 6,
                padding: "6px 10px", fontSize: 13, fontWeight: 600, color: "var(--text-primary)", outline: "none",
              }}
            >
              <option value="monthly">Monthly</option>
              <option value="weekly">Weekly</option>
            </select>
          </div>
          <NumberInput label="Actuals Data (GB)" tooltip="Estimated size of historical actuals data (3-5 years)" value={company.actualDataSizeGB} onChange={v => onUpdate({ actualDataSizeGB: v })} />
          <NumberInput label="Marketplace Subs" tooltip="Number of Marketplace data subscriptions (FX, economic, industry)" value={company.numMarketplaceSubscriptions} onChange={v => onUpdate({ numMarketplaceSubscriptions: v })} max={20} />
        </div>
      </div>

      {/* User Counts */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 12px" }}>User Counts</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
          <SliderInput label="Write Contributors" tooltip="FP&A analysts, business partners — heavy agent and query users" value={company.writeUsers} onChange={v => onUpdate({ writeUsers: v })} max={200} />
          <SliderInput label="Read-Only Users" tooltip="Management, executives, department heads — dashboard consumers" value={company.readOnlyUsers} onChange={v => onUpdate({ readOnlyUsers: v })} max={2000} step={10} />
          <SliderInput label="Admin / Developers" tooltip="CoCo-based app maintenance — ~2M tokens/day per active admin" value={company.adminUsers} onChange={v => onUpdate({ adminUsers: v })} max={20} />
        </div>
      </div>

      {/* Marketplace Costs */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 12px" }}>Marketplace Data</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12 }}>
          <NumberInput label="Monthly Subscription Fee ($)" tooltip="Total monthly cost for all Marketplace data subscriptions" value={company.marketplaceMonthlyFee} onChange={v => onUpdate({ marketplaceMonthlyFee: v })} step={100} max={50000} />
        </div>
      </div>
    </div>
  );
}
