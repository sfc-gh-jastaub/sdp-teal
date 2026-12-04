// Consumption Simulator — Type Definitions

export type CloudProvider = "aws" | "azure" | "gcp";
export type SnowflakeEdition = "standard" | "enterprise" | "business_critical";
export type AIRouting = "global" | "regional";
export type WarehouseSize = "XS" | "S" | "M" | "L" | "XL" | "2XL";
export type SPCSInstanceFamily = "CPU_X64_XS" | "CPU_X64_S" | "CPU_X64_M" | "CPU_X64_L";
export type AIModel = "claude-sonnet-4-6" | "claude-haiku-4-5" | "gemini-2-5-flash" | "openai-gpt-5-mini" | "openai-gpt-5.1";
export type RetrainFrequency = "hourly" | "daily" | "weekly" | "monthly";
export type TimeGranularity = "monthly" | "weekly";

export interface CompanyProfile {
  numEntities: number;
  numCostCenters: number;
  numGLAccounts: number;
  timeGranularity: TimeGranularity;
  numPnlLines: number;
  numScenarios: number;
  actualDataSizeGB: number;
  numMarketplaceSubscriptions: number;
  marketplaceMonthlyFee: number;
  writeUsers: number;
  readOnlyUsers: number;
  adminUsers: number;
}

export interface ProcessConfig {
  id: string;
  name: string;
  enabled: boolean;
  frequencyPerYear: number;
  activeWeeksPerCycle: number;
  writeUsers: number;
  readUsers: number;
  sessionsPerDayWrite: number;
  sessionsPerDayRead: number;
  queriesPerSessionWrite: number;
  queriesPerSessionRead: number;
  agentInteractionsPerSessionWrite: number;
  agentInteractionsPerSessionRead: number;
  warehouseSize: WarehouseSize;
  warehouseMinutesPerSessionWrite: number;
  warehouseMinutesPerSessionRead: number;
  agents: string[];
  activeMonths: number[]; // 0-indexed (0=Jan, 11=Dec)
}

export interface AgentConfig {
  id: string;
  name: string;
  enabled: boolean;
  model: AIModel;
  inputTokens: number;
  outputTokens: number;
  // Agent-specific parameters
  numForecastSeries?: number;
  retrainFrequency?: RetrainFrequency;
  exogenousVariableCount?: number;
  numAnomalySeries?: number;
  sensitivityLevel?: number;
  documentVolumePagesPerMonth?: number;
  indexSizeGB?: number;
  sectionsPerReport?: number;
  reportsPerMonth?: number;
}

export interface InfraConfig {
  cloudProvider: CloudProvider;
  edition: SnowflakeEdition;
  region: string;
  aiRouting: AIRouting;
  numAppNodes: number;
  appInstanceFamily: SPCSInstanceFamily;
  hoursPerDayActive: number;
  numWorkerNodes: number;
  workerInstanceFamily: SPCSInstanceFamily;
  interactiveWhSize: WarehouseSize;
  etlWhSize: WarehouseSize;
  mlWhSize: WarehouseSize;
}

export interface SimulatorConfig {
  name: string;
  company: CompanyProfile;
  processes: ProcessConfig[];
  agents: AgentConfig[];
  infra: InfraConfig;
}

export interface LayerBreakdown {
  category: string;
  subCategory: string;
  monthlyCredits: number;
  creditType: "platform" | "ai" | "storage" | "marketplace";
  monthlyCost: number;
  annualCost: number;
  percentOfTotal: number;
}

export interface MonthlyBreakdown {
  month: string; // "Jan", "Feb", etc.
  platformCredits: number;
  aiCredits: number;
  storageCredits: number;
  totalCost: number;
}

export interface CalculationResult {
  totalMonthlyPlatformCredits: number;
  totalMonthlyAICredits: number;
  totalMonthlyStorageCredits: number;
  marketplaceMonthlyCost: number;
  totalMonthlyCost: number;
  totalAnnualCost: number;
  breakdown: LayerBreakdown[];
  monthlyBreakdown: MonthlyBreakdown[];
  layerSummary: { layer: string; credits: number; cost: number; creditType: string }[];
}
