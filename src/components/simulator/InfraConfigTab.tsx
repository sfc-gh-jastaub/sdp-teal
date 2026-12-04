"use client";
import { Info } from "lucide-react";
import type { InfraConfig, CloudProvider, SnowflakeEdition, AIRouting, WarehouseSize, SPCSInstanceFamily } from "@/lib/simulator/types";

interface Props {
  infra: InfraConfig;
  onUpdate: (partial: Partial<InfraConfig>) => void;
}

const WH_SIZES: WarehouseSize[] = ["XS", "S", "M", "L", "XL", "2XL"];
const SPCS_FAMILIES: SPCSInstanceFamily[] = ["CPU_X64_XS", "CPU_X64_S", "CPU_X64_M", "CPU_X64_L"];

function Tooltip({ text }: { text: string }) {
  return (
    <span style={{ position: "relative", display: "inline-flex", alignItems: "center", marginLeft: 4, cursor: "help" }} title={text}>
      <Info size={12} style={{ color: "var(--text-muted)" }} />
    </span>
  );
}

function SelectField({ label, tooltip, value, options, onChange }: {
  label: string; tooltip: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <label style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", display: "flex", alignItems: "center" }}>
        {label}<Tooltip text={tooltip} />
      </label>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        style={{
          background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 6,
          padding: "6px 10px", fontSize: 13, fontWeight: 600, color: "var(--text-primary)", outline: "none",
        }}
      >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

function NumberField({ label, tooltip, value, onChange, min = 0, max = 100 }: {
  label: string; tooltip: string; value: number; onChange: (v: number) => void; min?: number; max?: number;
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
        onChange={e => onChange(Number(e.target.value))}
        style={{
          background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 6,
          padding: "6px 10px", fontSize: 13, fontWeight: 600, color: "var(--text-primary)", width: "100%", outline: "none",
        }}
      />
    </div>
  );
}

export function InfraConfigTab({ infra, onUpdate }: Props) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Platform */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 12px" }}>Platform</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
          <SelectField label="Cloud Provider" tooltip="Affects warehouse and SPCS credit rates" value={infra.cloudProvider}
            options={[{ value: "aws", label: "AWS" }, { value: "azure", label: "Azure" }, { value: "gcp", label: "GCP" }]}
            onChange={v => onUpdate({ cloudProvider: v as CloudProvider })} />
          <SelectField label="Edition" tooltip="Affects Platform Credit price ($2-$5 per credit)" value={infra.edition}
            options={[{ value: "standard", label: "Standard" }, { value: "enterprise", label: "Enterprise" }, { value: "business_critical", label: "Business Critical" }]}
            onChange={v => onUpdate({ edition: v as SnowflakeEdition })} />
          <SelectField label="Region" tooltip="Pricing varies by region" value={infra.region}
            options={[{ value: "us-east-aws", label: "US East (AWS)" }, { value: "eu-aws", label: "EU (AWS)" }, { value: "default", label: "Other" }]}
            onChange={v => onUpdate({ region: v })} />
          <SelectField label="AI Routing" tooltip="Global ($2.00/credit) vs Regional ($2.20/credit)" value={infra.aiRouting}
            options={[{ value: "global", label: "Global ($2.00/credit)" }, { value: "regional", label: "Regional ($2.20/credit)" }]}
            onChange={v => onUpdate({ aiRouting: v as AIRouting })} />
        </div>
      </div>

      {/* SPCS */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 12px" }}>SPCS Application Runtime</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
          <NumberField label="App Nodes" tooltip="Number of front-end/API container nodes (2+ for HA)" value={infra.numAppNodes} onChange={v => onUpdate({ numAppNodes: v })} max={10} />
          <SelectField label="App Instance" tooltip="SPCS instance family for app containers" value={infra.appInstanceFamily}
            options={SPCS_FAMILIES.map(f => ({ value: f, label: f }))}
            onChange={v => onUpdate({ appInstanceFamily: v as SPCSInstanceFamily })} />
          <NumberField label="Hours/Day Active" tooltip="24 for always-on, lower for non-prod" value={infra.hoursPerDayActive} onChange={v => onUpdate({ hoursPerDayActive: v })} max={24} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginTop: 12 }}>
          <NumberField label="Worker Nodes" tooltip="Nodes for async ML/batch processing (0 to disable)" value={infra.numWorkerNodes} onChange={v => onUpdate({ numWorkerNodes: v })} max={10} />
          <SelectField label="Worker Instance" tooltip="SPCS instance family for worker containers" value={infra.workerInstanceFamily}
            options={SPCS_FAMILIES.map(f => ({ value: f, label: f }))}
            onChange={v => onUpdate({ workerInstanceFamily: v as SPCSInstanceFamily })} />
        </div>
      </div>

      {/* Warehouses */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 12px" }}>Virtual Warehouses</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
          <SelectField label="Interactive (Dashboards)" tooltip="For user-driven queries, reports, ad-hoc analysis" value={infra.interactiveWhSize}
            options={WH_SIZES.map(s => ({ value: s, label: s }))}
            onChange={v => onUpdate({ interactiveWhSize: v as WarehouseSize })} />
          <SelectField label="ETL / Transform" tooltip="For data loading, aggregation, consolidation, closing" value={infra.etlWhSize}
            options={WH_SIZES.map(s => ({ value: s, label: s }))}
            onChange={v => onUpdate({ etlWhSize: v as WarehouseSize })} />
          <SelectField label="ML (Forecast/Anomaly)" tooltip="For ML training and inference workloads" value={infra.mlWhSize}
            options={WH_SIZES.map(s => ({ value: s, label: s }))}
            onChange={v => onUpdate({ mlWhSize: v as WarehouseSize })} />
        </div>
      </div>
    </div>
  );
}
