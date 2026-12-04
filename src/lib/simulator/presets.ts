// Consumption Simulator — Configuration Presets (§8.10)
import type { CompanyProfile, InfraConfig, AgentConfig } from "./types";

export interface Preset {
  id: string;
  name: string;
  description: string;
  company: CompanyProfile;
  infra: Partial<InfraConfig>;
  agentOverrides?: Partial<Record<string, Partial<AgentConfig>>>;
}

export const PRESETS: Preset[] = [
  {
    id: "starter",
    name: "Starter",
    description: "Small company: 5 entities, 50 cost centers, basic planning",
    company: {
      numEntities: 5,
      numCostCenters: 50,
      numGLAccounts: 200,
      timeGranularity: "monthly",
      numPnlLines: 30,
      numScenarios: 2,
      actualDataSizeGB: 5,
      numMarketplaceSubscriptions: 1,
      marketplaceMonthlyFee: 500,
      writeUsers: 10,
      readOnlyUsers: 30,
      adminUsers: 1,
    },
    infra: {
      numAppNodes: 1,
      appInstanceFamily: "CPU_X64_XS",
      numWorkerNodes: 0,
      workerInstanceFamily: "CPU_X64_XS",
      interactiveWhSize: "XS",
      etlWhSize: "S",
      mlWhSize: "XS",
    },
    agentOverrides: {
      "market-intelligence": { enabled: false },
    },
  },
  {
    id: "mid-market",
    name: "Mid-Market",
    description: "Medium company: 20 entities, 200 cost centers, full planning suite",
    company: {
      numEntities: 20,
      numCostCenters: 200,
      numGLAccounts: 500,
      timeGranularity: "monthly",
      numPnlLines: 60,
      numScenarios: 3,
      actualDataSizeGB: 25,
      numMarketplaceSubscriptions: 2,
      marketplaceMonthlyFee: 1500,
      writeUsers: 30,
      readOnlyUsers: 150,
      adminUsers: 3,
    },
    infra: {
      numAppNodes: 2,
      appInstanceFamily: "CPU_X64_S",
      numWorkerNodes: 1,
      workerInstanceFamily: "CPU_X64_M",
      interactiveWhSize: "S",
      etlWhSize: "M",
      mlWhSize: "S",
    },
  },
  {
    id: "enterprise",
    name: "Enterprise",
    description: "Large company: 100+ entities, 1000 cost centers, enterprise planning",
    company: {
      numEntities: 100,
      numCostCenters: 1000,
      numGLAccounts: 2000,
      timeGranularity: "monthly",
      numPnlLines: 120,
      numScenarios: 5,
      actualDataSizeGB: 200,
      numMarketplaceSubscriptions: 4,
      marketplaceMonthlyFee: 5000,
      writeUsers: 80,
      readOnlyUsers: 500,
      adminUsers: 5,
    },
    infra: {
      numAppNodes: 3,
      appInstanceFamily: "CPU_X64_M",
      numWorkerNodes: 2,
      workerInstanceFamily: "CPU_X64_L",
      interactiveWhSize: "M",
      etlWhSize: "L",
      mlWhSize: "S",
    },
  },
];
