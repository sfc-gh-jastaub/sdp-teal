"use client";
import { ChevronDown, ChevronRight, Info } from "lucide-react";
import { useState } from "react";
import type { ProcessConfig, WarehouseSize } from "@/lib/simulator/types";

interface Props {
  processes: ProcessConfig[];
  onUpdate: (id: string, partial: Partial<ProcessConfig>) => void;
}

const WH_SIZES: WarehouseSize[] = ["XS", "S", "M", "L", "XL", "2XL"];
const AGENT_LABELS: Record<string, string> = {
  "planning-copilot": "Planning Copilot",
  "anomaly-detection": "Anomaly Detection",
  "ml-forecast": "ML Forecast",
  "market-intelligence": "Market Intelligence",
  "commentary": "Commentary",
};

function MiniInput({ value, onChange, width = 60 }: { value: number; onChange: (v: number) => void; width?: number }) {
  return (
    <input
      type="number"
      value={value}
      onChange={e => onChange(Number(e.target.value))}
      style={{
        background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4,
        padding: "3px 6px", fontSize: 12, color: "var(--text-primary)", width, textAlign: "right", outline: "none",
      }}
    />
  );
}

function ProcessRow({ process, onUpdate }: { process: ProcessConfig; onUpdate: (partial: Partial<ProcessConfig>) => void }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
      <div
        style={{
          display: "flex", alignItems: "center", gap: 8, padding: "8px 0", cursor: "pointer",
        }}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", flex: 1 }} onClick={e => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={process.enabled}
            onChange={e => onUpdate({ enabled: e.target.checked })}
            style={{ accentColor: "var(--accent)" }}
          />
          <span style={{ fontSize: 13, fontWeight: 500, color: process.enabled ? "var(--text-primary)" : "var(--text-muted)" }}>
            {process.name}
          </span>
        </label>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          {process.agents.map(a => (
            <span key={a} style={{
              fontSize: 9, padding: "2px 6px", borderRadius: 4,
              background: "var(--accent-subtle, rgba(41,181,232,0.1))", color: "var(--accent)",
              fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.03em",
            }}>
              {AGENT_LABELS[a] ?? a}
            </span>
          ))}
        </div>
        <span style={{ fontSize: 11, color: "var(--text-muted)", minWidth: 80, textAlign: "right" }}>
          {process.frequencyPerYear}x/yr
        </span>
      </div>

      {expanded && process.enabled && (
        <div style={{ padding: "8px 0 16px 24px", display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 }}>
          <Field label="Frequency/year" value={process.frequencyPerYear} onChange={v => onUpdate({ frequencyPerYear: v })} />
          <Field label="Active weeks/cycle" value={process.activeWeeksPerCycle} onChange={v => onUpdate({ activeWeeksPerCycle: v })} />
          <Field label="Write users" value={process.writeUsers} onChange={v => onUpdate({ writeUsers: v })} />
          <Field label="Read users" value={process.readUsers} onChange={v => onUpdate({ readUsers: v })} />
          <Field label="Sessions/day (write)" value={process.sessionsPerDayWrite} onChange={v => onUpdate({ sessionsPerDayWrite: v })} step={0.5} />
          <Field label="Sessions/day (read)" value={process.sessionsPerDayRead} onChange={v => onUpdate({ sessionsPerDayRead: v })} step={0.5} />
          <Field label="Queries/session (write)" value={process.queriesPerSessionWrite} onChange={v => onUpdate({ queriesPerSessionWrite: v })} />
          <Field label="Queries/session (read)" value={process.queriesPerSessionRead} onChange={v => onUpdate({ queriesPerSessionRead: v })} />
          <Field label="Agent interactions (write)" value={process.agentInteractionsPerSessionWrite} onChange={v => onUpdate({ agentInteractionsPerSessionWrite: v })} />
          <Field label="Agent interactions (read)" value={process.agentInteractionsPerSessionRead} onChange={v => onUpdate({ agentInteractionsPerSessionRead: v })} step={0.5} />
          <Field label="WH min/session (write)" value={process.warehouseMinutesPerSessionWrite} onChange={v => onUpdate({ warehouseMinutesPerSessionWrite: v })} />
          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>Warehouse Size</span>
            <select
              value={process.warehouseSize}
              onChange={e => onUpdate({ warehouseSize: e.target.value as WarehouseSize })}
              style={{
                background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4,
                padding: "3px 6px", fontSize: 12, color: "var(--text-primary)", outline: "none",
              }}
            >
              {WH_SIZES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, value, onChange, step = 1 }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>{label}</span>
      <MiniInput value={value} onChange={onChange} width={70} />
    </div>
  );
}

export function ProcessConfigTab({ processes, onUpdate }: Props) {
  return (
    <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 12 }}>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", margin: 0 }}>FP&A Processes</h3>
        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Toggle and configure each process</span>
      </div>
      <div>
        {processes.map(p => (
          <ProcessRow key={p.id} process={p} onUpdate={partial => onUpdate(p.id, partial)} />
        ))}
      </div>
    </div>
  );
}
