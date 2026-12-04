"use client";
import { Info } from "lucide-react";
import type { AgentConfig, AIModel, RetrainFrequency } from "@/lib/simulator/types";
import { AI_MODEL_LABELS } from "@/lib/simulator/consumption-rates";

interface Props {
  agents: AgentConfig[];
  onUpdate: (id: string, partial: Partial<AgentConfig>) => void;
  onUpdateAllModels: (model: AIModel) => void;
}

const ALL_MODELS: AIModel[] = ["claude-sonnet-4-6", "claude-haiku-4-5", "gemini-2-5-flash", "openai-gpt-5-mini", "openai-gpt-5.1"];
const RETRAIN_OPTIONS: RetrainFrequency[] = ["hourly", "daily", "weekly", "monthly"];

function Tooltip({ text }: { text: string }) {
  return (
    <span style={{ position: "relative", display: "inline-flex", alignItems: "center", marginLeft: 4, cursor: "help" }} title={text}>
      <Info size={12} style={{ color: "var(--text-muted)" }} />
    </span>
  );
}

function AgentCard({ agent, onUpdate }: { agent: AgentConfig; onUpdate: (partial: Partial<AgentConfig>) => void }) {
  const cardStyle: React.CSSProperties = {
    background: agent.enabled ? "var(--bg-card)" : "var(--bg-primary)",
    border: "1px solid var(--bg-card-border)",
    borderRadius: 8,
    padding: 16,
    opacity: agent.enabled ? 1 : 0.6,
  };

  return (
    <div style={cardStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
          <input type="checkbox" checked={agent.enabled} onChange={e => onUpdate({ enabled: e.target.checked })} style={{ accentColor: "var(--accent)" }} />
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{agent.name}</span>
        </label>
      </div>

      {agent.enabled && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {/* Model selection */}
          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>
              Model<Tooltip text="Affects credit rate per interaction. Cheaper models = lower cost, potentially lower quality." />
            </span>
            <select
              value={agent.model}
              onChange={e => onUpdate({ model: e.target.value as AIModel })}
              style={{
                background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4,
                padding: "4px 8px", fontSize: 12, color: "var(--text-primary)", outline: "none",
              }}
            >
              {ALL_MODELS.map(m => <option key={m} value={m}>{AI_MODEL_LABELS[m]}</option>)}
            </select>
          </div>

          {/* Token profile */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>Input tokens</span>
              <input type="number" value={agent.inputTokens} onChange={e => onUpdate({ inputTokens: Number(e.target.value) })}
                style={{ background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "3px 6px", fontSize: 12, color: "var(--text-primary)", outline: "none" }} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>Output tokens</span>
              <input type="number" value={agent.outputTokens} onChange={e => onUpdate({ outputTokens: Number(e.target.value) })}
                style={{ background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "3px 6px", fontSize: 12, color: "var(--text-primary)", outline: "none" }} />
            </div>
          </div>

          {/* Agent-specific params */}
          {agent.id === "ml-forecast" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>
                  Forecast Series<Tooltip text="Number of distinct time series to forecast (entities x cost centers x key lines)" />
                </span>
                <input type="number" value={agent.numForecastSeries ?? 100} onChange={e => onUpdate({ numForecastSeries: Number(e.target.value) })}
                  style={{ background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "3px 6px", fontSize: 12, color: "var(--text-primary)", outline: "none" }} />
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>Retrain Frequency</span>
                <select value={agent.retrainFrequency ?? "daily"} onChange={e => onUpdate({ retrainFrequency: e.target.value as RetrainFrequency })}
                  style={{ background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "4px 6px", fontSize: 12, color: "var(--text-primary)", outline: "none" }}>
                  {RETRAIN_OPTIONS.map(f => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
            </div>
          )}

          {agent.id === "anomaly-detection" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>
                Monitored Series<Tooltip text="Number of time series monitored for anomalies (entities x cost centers x key GL lines)" />
              </span>
              <input type="number" value={agent.numAnomalySeries ?? 200} onChange={e => onUpdate({ numAnomalySeries: Number(e.target.value) })}
                style={{ background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "3px 6px", fontSize: 12, color: "var(--text-primary)", outline: "none" }} />
            </div>
          )}

          {agent.id === "market-intelligence" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>
                  Pages/month<Tooltip text="Volume of documents ingested per month (analyst reports, earnings calls)" />
                </span>
                <input type="number" value={agent.documentVolumePagesPerMonth ?? 500} onChange={e => onUpdate({ documentVolumePagesPerMonth: Number(e.target.value) })}
                  style={{ background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "3px 6px", fontSize: 12, color: "var(--text-primary)", outline: "none" }} />
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>Index Size (GB)</span>
                <input type="number" value={agent.indexSizeGB ?? 2} onChange={e => onUpdate({ indexSizeGB: Number(e.target.value) })}
                  style={{ background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "3px 6px", fontSize: 12, color: "var(--text-primary)", outline: "none" }} />
              </div>
            </div>
          )}

          {agent.id === "commentary" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>Sections/report</span>
                <input type="number" value={agent.sectionsPerReport ?? 8} onChange={e => onUpdate({ sectionsPerReport: Number(e.target.value) })}
                  style={{ background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "3px 6px", fontSize: 12, color: "var(--text-primary)", outline: "none" }} />
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>Reports/month</span>
                <input type="number" value={agent.reportsPerMonth ?? 4} onChange={e => onUpdate({ reportsPerMonth: Number(e.target.value) })}
                  style={{ background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "3px 6px", fontSize: 12, color: "var(--text-primary)", outline: "none" }} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AgentConfigTab({ agents, onUpdate, onUpdateAllModels }: Props) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Bulk model switch */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16, display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>Switch all agents to:</span>
        {ALL_MODELS.map(m => (
          <button
            key={m}
            onClick={() => onUpdateAllModels(m)}
            style={{
              background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 4,
              padding: "4px 10px", fontSize: 11, fontWeight: 500, color: "var(--text-primary)", cursor: "pointer",
            }}
          >
            {AI_MODEL_LABELS[m]}
          </button>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
        {agents.map(a => (
          <AgentCard key={a.id} agent={a} onUpdate={partial => onUpdate(a.id, partial)} />
        ))}
      </div>
    </div>
  );
}
