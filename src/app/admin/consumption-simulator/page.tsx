"use client";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { useSimulatorState } from "@/hooks/useSimulatorState";
import { useCalculation } from "@/hooks/useCalculation";
import { CompanyProfileTab } from "@/components/simulator/CompanyProfileTab";
import { ProcessConfigTab } from "@/components/simulator/ProcessConfigTab";
import { AgentConfigTab } from "@/components/simulator/AgentConfigTab";
import { InfraConfigTab } from "@/components/simulator/InfraConfigTab";
import { ResultsDashboard } from "@/components/simulator/ResultsDashboard";
import { SensitivityAnalysis } from "@/components/simulator/SensitivityAnalysis";
import { ComparisonView } from "@/components/simulator/ComparisonView";
import { ExportButton } from "@/components/simulator/ExportButton";
import { RotateCcw } from "lucide-react";

const TABS = [
  { id: "profile", label: "Company Profile" },
  { id: "processes", label: "Process Configuration" },
  { id: "agents", label: "Agent Configuration" },
  { id: "infra", label: "Infrastructure" },
  { id: "results", label: "Results" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function ConsumptionSimulatorPage() {
  const [activeTab, setActiveTab] = useState<TabId>("profile");
  const {
    config, savedConfigs,
    updateCompany, updateProcess, updateAgent, updateAllAgentModels,
    updateInfra, applyPreset, saveConfig, deleteSavedConfig, loadSavedConfig, resetToDefault,
  } = useSimulatorState();
  const result = useCalculation(config);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <PageHeader
        title="Consumption Simulator"
        subtitle="Estimate your Snowflake consumption for the full Snowflake Decision Platform deployment"
        hideLogo
        right={
          <div style={{ display: "flex", gap: 8 }}>
            <ExportButton result={result} />
            <button
              onClick={resetToDefault}
              style={{
                display: "flex", alignItems: "center", gap: 6,
                background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 6,
                padding: "6px 14px", fontSize: 12, fontWeight: 600, color: "var(--text-primary)", cursor: "pointer",
              }}
            >
              <RotateCcw size={13} />
              Reset
            </button>
          </div>
        }
      />

      {/* Tab bar */}
      <div style={{ display: "flex", gap: 2, borderBottom: "1px solid var(--bg-card-border)", paddingBottom: 0 }}>
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              background: activeTab === tab.id ? "var(--bg-card)" : "transparent",
              border: "1px solid",
              borderColor: activeTab === tab.id ? "var(--bg-card-border)" : "transparent",
              borderBottom: activeTab === tab.id ? "1px solid var(--bg-card)" : "1px solid transparent",
              borderRadius: "6px 6px 0 0",
              padding: "8px 16px",
              fontSize: 12,
              fontWeight: activeTab === tab.id ? 600 : 400,
              color: activeTab === tab.id ? "var(--text-primary)" : "var(--text-muted)",
              cursor: "pointer",
              marginBottom: -1,
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === "profile" && (
        <CompanyProfileTab company={config.company} onUpdate={updateCompany} onApplyPreset={applyPreset} />
      )}
      {activeTab === "processes" && (
        <ProcessConfigTab processes={config.processes} onUpdate={updateProcess} />
      )}
      {activeTab === "agents" && (
        <AgentConfigTab agents={config.agents} onUpdate={updateAgent} onUpdateAllModels={updateAllAgentModels} />
      )}
      {activeTab === "infra" && (
        <InfraConfigTab infra={config.infra} onUpdate={updateInfra} />
      )}
      {activeTab === "results" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <ResultsDashboard result={result} processes={config.processes} monthlyBreakdown={result.monthlyBreakdown} />
          <SensitivityAnalysis config={config} result={result} />
          <ComparisonView savedConfigs={savedConfigs} onSave={saveConfig} onDelete={deleteSavedConfig} onLoad={loadSavedConfig} />
        </div>
      )}

      {/* Always show mini summary at bottom when not on Results tab */}
      {activeTab !== "results" && (
        <div style={{
          background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8,
          padding: "12px 20px", display: "flex", alignItems: "center", justifyContent: "space-between",
        }}>
          <div style={{ display: "flex", gap: 24 }}>
            <MiniKpi label="Monthly Cost" value={fmtMoney(result.totalMonthlyCost)} />
            <MiniKpi label="Annual Cost" value={fmtMoney(result.totalAnnualCost)} />
            <MiniKpi label="Platform Credits" value={result.totalMonthlyPlatformCredits.toLocaleString()} />
            <MiniKpi label="AI Credits" value={result.totalMonthlyAICredits.toLocaleString()} />
          </div>
          <button
            onClick={() => setActiveTab("results")}
            style={{
              background: "var(--accent)", color: "#fff", border: "none", borderRadius: 6,
              padding: "6px 16px", fontSize: 12, fontWeight: 600, cursor: "pointer",
            }}
          >
            View Full Results
          </button>
        </div>
      )}
    </div>
  );
}

function MiniKpi({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)" }}>{value}</div>
    </div>
  );
}

function fmtMoney(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}K`;
  return `$${n.toLocaleString()}`;
}
