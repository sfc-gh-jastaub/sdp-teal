"use client";
import { useMemo } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip, ResponsiveContainer, Legend } from "recharts";
import type { SimulatorConfig, CalculationResult, AIModel } from "@/lib/simulator/types";
import { calculate } from "@/lib/simulator/calculation-engine";
import { AI_MODEL_LABELS } from "@/lib/simulator/consumption-rates";
import { LineageCorner } from "@/components/lineage/lineage-panel";

interface Props {
  config: SimulatorConfig;
  result: CalculationResult;
}

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toLocaleString()}`;
}

function UserCountSensitivity({ config }: { config: SimulatorConfig }) {
  const data = useMemo(() => {
    const points: { users: number; write: number; read: number; total: number }[] = [];
    const multipliers = [0.25, 0.5, 0.75, 1, 1.5, 2, 3];
    for (const mult of multipliers) {
      const modConfig = JSON.parse(JSON.stringify(config)) as SimulatorConfig;
      modConfig.company.writeUsers = Math.round(config.company.writeUsers * mult);
      modConfig.company.readOnlyUsers = Math.round(config.company.readOnlyUsers * mult);
      const res = calculate(modConfig);
      const writeOnlyConfig = JSON.parse(JSON.stringify(config)) as SimulatorConfig;
      writeOnlyConfig.company.writeUsers = Math.round(config.company.writeUsers * mult);
      writeOnlyConfig.company.readOnlyUsers = 0;
      const writeRes = calculate(writeOnlyConfig);
      points.push({
        users: Math.round((config.company.writeUsers + config.company.readOnlyUsers) * mult),
        write: writeRes.totalMonthlyCost,
        read: res.totalMonthlyCost - writeRes.totalMonthlyCost,
        total: res.totalMonthlyCost,
      });
    }
    return points;
  }, [config]);

  return (
    <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16 }}>
      <h4 style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 8px" }}>Cost vs User Count</h4>
      <LineageCorner title="Cost vs User Count" data={data} staticNote="Computed in the browser by the cost simulator from your inputs — no Snowflake query." />
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-card-border)" />
          <XAxis dataKey="users" tick={{ fontSize: 10, fill: "var(--text-muted)" }} label={{ value: "Total Users", position: "insideBottom", offset: -2, fontSize: 10, fill: "var(--text-muted)" }} />
          <YAxis tick={{ fontSize: 10, fill: "var(--text-muted)" }} tickFormatter={v => fmt(v)} />
          <RTooltip formatter={(v: number) => fmt(v)} contentStyle={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 6, fontSize: 11 }} />
          <Legend iconSize={8} wrapperStyle={{ fontSize: 10 }} />
          <Line type="monotone" dataKey="total" stroke="#29B5E8" name="Total" strokeWidth={2} dot={{ r: 3 }} />
          <Line type="monotone" dataKey="write" stroke="#11567F" name="Write Only" strokeWidth={1.5} dot={{ r: 2 }} strokeDasharray="4 2" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function ModelSwitchSensitivity({ config }: { config: SimulatorConfig }) {
  const data = useMemo(() => {
    const models: AIModel[] = ["claude-sonnet-4-6", "openai-gpt-5.1", "claude-haiku-4-5", "gemini-2-5-flash", "openai-gpt-5-mini"];
    return models.map(model => {
      const modConfig = JSON.parse(JSON.stringify(config)) as SimulatorConfig;
      modConfig.agents = modConfig.agents.map(a => ({ ...a, model }));
      const res = calculate(modConfig);
      return { model: AI_MODEL_LABELS[model], cost: res.totalMonthlyCost, aiCredits: res.totalMonthlyAICredits };
    });
  }, [config]);

  return (
    <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16 }}>
      <h4 style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 8px" }}>Cost by AI Model Choice</h4>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {data.map(d => {
          const maxCost = Math.max(...data.map(x => x.cost));
          const ratio = maxCost > 0 ? d.cost / maxCost : 0;
          return (
            <div key={d.model} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 11, color: "var(--text-secondary)", width: 120, textAlign: "right" }}>{d.model}</span>
              <div style={{ flex: 1, height: 20, background: "var(--bg-primary)", borderRadius: 4, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${ratio * 100}%`, background: "#29B5E8", borderRadius: 4, transition: "width 0.3s" }} />
              </div>
              <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)", minWidth: 70, textAlign: "right" }}>{fmt(d.cost)}/mo</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function RetrainFreqSensitivity({ config }: { config: SimulatorConfig }) {
  const data = useMemo(() => {
    const frequencies = ["hourly", "daily", "weekly", "monthly"] as const;
    return frequencies.map(freq => {
      const modConfig = JSON.parse(JSON.stringify(config)) as SimulatorConfig;
      const forecast = modConfig.agents.find(a => a.id === "ml-forecast");
      if (forecast) forecast.retrainFrequency = freq;
      const res = calculate(modConfig);
      return { frequency: freq, cost: res.totalMonthlyCost };
    });
  }, [config]);

  const baseline = data.find(d => d.frequency === "daily")?.cost ?? 0;

  return (
    <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16 }}>
      <h4 style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 8px" }}>Cost by ML Retrain Frequency</h4>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {data.map(d => {
          const savings = baseline - d.cost;
          return (
            <div key={d.frequency} style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 11, color: "var(--text-secondary)", width: 60, textAlign: "right", textTransform: "capitalize" }}>{d.frequency}</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", minWidth: 80 }}>{fmt(d.cost)}/mo</span>
              {savings !== 0 && (
                <span style={{ fontSize: 10, color: savings > 0 ? "var(--color-favorable, #22C55E)" : "var(--color-unfavorable, #EF4444)" }}>
                  {savings > 0 ? `Save ${fmt(savings)}/mo` : `+${fmt(Math.abs(savings))}/mo`}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SensitivityAnalysis({ config, result }: Props) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <h3 style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", margin: 0 }}>Sensitivity Analysis</h3>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
        <UserCountSensitivity config={config} />
        <ModelSwitchSensitivity config={config} />
        <RetrainFreqSensitivity config={config} />
      </div>
    </div>
  );
}
