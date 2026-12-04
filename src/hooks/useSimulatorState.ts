"use client";
import { useState, useCallback, useEffect } from "react";
import type { SimulatorConfig, CompanyProfile, ProcessConfig, AgentConfig, InfraConfig, AIModel } from "@/lib/simulator/types";
import { DEFAULT_PROCESSES } from "@/lib/simulator/process-defaults";
import { PRESETS } from "@/lib/simulator/presets";

const DEFAULT_AGENTS: AgentConfig[] = [
  { id: "planning-copilot", name: "Planning Copilot", enabled: true, model: "claude-sonnet-4-6", inputTokens: 4000, outputTokens: 500 },
  { id: "anomaly-detection", name: "Anomaly Detection", enabled: true, model: "claude-sonnet-4-6", inputTokens: 2000, outputTokens: 500, numAnomalySeries: 200, sensitivityLevel: 50 },
  { id: "ml-forecast", name: "ML Forecast", enabled: true, model: "claude-sonnet-4-6", inputTokens: 3000, outputTokens: 800, numForecastSeries: 100, retrainFrequency: "daily", exogenousVariableCount: 5 },
  { id: "market-intelligence", name: "Market Intelligence", enabled: true, model: "claude-sonnet-4-6", inputTokens: 5000, outputTokens: 1000, documentVolumePagesPerMonth: 500, indexSizeGB: 2 },
  { id: "commentary", name: "Commentary / Narrative", enabled: true, model: "claude-sonnet-4-6", inputTokens: 8000, outputTokens: 2000, sectionsPerReport: 8, reportsPerMonth: 4 },
];

const DEFAULT_INFRA: InfraConfig = {
  cloudProvider: "aws",
  edition: "enterprise",
  region: "eu-aws",
  aiRouting: "global",
  numAppNodes: 2,
  appInstanceFamily: "CPU_X64_S",
  hoursPerDayActive: 24,
  numWorkerNodes: 1,
  workerInstanceFamily: "CPU_X64_M",
  interactiveWhSize: "S",
  etlWhSize: "M",
  mlWhSize: "S",
};

const STORAGE_KEY = "fdf-consumption-simulator";
const SAVED_CONFIGS_KEY = "fdf-consumption-simulator-saved";

function getDefaultConfig(): SimulatorConfig {
  const preset = PRESETS[1]; // Mid-Market
  return {
    name: "Current Configuration",
    company: { ...preset.company },
    processes: DEFAULT_PROCESSES.map(p => ({ ...p, agents: [...p.agents], activeMonths: [...p.activeMonths] })),
    agents: DEFAULT_AGENTS.map(a => ({ ...a })),
    infra: { ...DEFAULT_INFRA, ...preset.infra },
  };
}

export interface SavedConfig {
  id: string;
  name: string;
  savedAt: string;
  config: SimulatorConfig;
}

export function useSimulatorState() {
  const [config, setConfig] = useState<SimulatorConfig>(getDefaultConfig);
  const [savedConfigs, setSavedConfigs] = useState<SavedConfig[]>([]);

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) setConfig(JSON.parse(stored));
      const saved = localStorage.getItem(SAVED_CONFIGS_KEY);
      if (saved) setSavedConfigs(JSON.parse(saved));
    } catch { /* ignore parse errors */ }
  }, []);

  // Persist on change
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(config)); } catch { /* ignore */ }
  }, [config]);

  useEffect(() => {
    try { localStorage.setItem(SAVED_CONFIGS_KEY, JSON.stringify(savedConfigs)); } catch { /* ignore */ }
  }, [savedConfigs]);

  const updateCompany = useCallback((partial: Partial<CompanyProfile>) => {
    setConfig(c => ({ ...c, company: { ...c.company, ...partial } }));
  }, []);

  const updateProcess = useCallback((id: string, partial: Partial<ProcessConfig>) => {
    setConfig(c => ({
      ...c,
      processes: c.processes.map(p => p.id === id ? { ...p, ...partial } : p),
    }));
  }, []);

  const updateAgent = useCallback((id: string, partial: Partial<AgentConfig>) => {
    setConfig(c => ({
      ...c,
      agents: c.agents.map(a => a.id === id ? { ...a, ...partial } : a),
    }));
  }, []);

  const updateAllAgentModels = useCallback((model: AIModel) => {
    setConfig(c => ({
      ...c,
      agents: c.agents.map(a => ({ ...a, model })),
    }));
  }, []);

  const updateInfra = useCallback((partial: Partial<InfraConfig>) => {
    setConfig(c => ({ ...c, infra: { ...c.infra, ...partial } }));
  }, []);

  const applyPreset = useCallback((presetId: string) => {
    const preset = PRESETS.find(p => p.id === presetId);
    if (!preset) return;
    setConfig(c => {
      const newConfig = {
        ...c,
        company: { ...preset.company },
        infra: { ...c.infra, ...preset.infra },
        agents: c.agents.map(a => {
          const override = preset.agentOverrides?.[a.id];
          return override ? { ...a, ...override } : { ...a, enabled: true };
        }),
      };
      return newConfig;
    });
  }, []);

  const saveConfig = useCallback((name: string) => {
    const saved: SavedConfig = {
      id: Date.now().toString(36),
      name,
      savedAt: new Date().toISOString(),
      config: JSON.parse(JSON.stringify(config)),
    };
    setSavedConfigs(prev => [...prev, saved]);
  }, [config]);

  const deleteSavedConfig = useCallback((id: string) => {
    setSavedConfigs(prev => prev.filter(s => s.id !== id));
  }, []);

  const loadSavedConfig = useCallback((id: string) => {
    const saved = savedConfigs.find(s => s.id === id);
    if (saved) setConfig(JSON.parse(JSON.stringify(saved.config)));
  }, [savedConfigs]);

  const resetToDefault = useCallback(() => {
    setConfig(getDefaultConfig());
  }, []);

  return {
    config,
    savedConfigs,
    updateCompany,
    updateProcess,
    updateAgent,
    updateAllAgentModels,
    updateInfra,
    applyPreset,
    saveConfig,
    deleteSavedConfig,
    loadSavedConfig,
    resetToDefault,
  };
}
