// Consumption Simulator — Rate Constants
import type { WarehouseSize, SPCSInstanceFamily, AIModel, SnowflakeEdition, CloudProvider, AIRouting } from "./types";

// §1.1 Virtual Warehouse Credits per hour
export const WAREHOUSE_CREDITS: Record<WarehouseSize, { standard: number; gen2_aws: number; gen2_azure: number }> = {
  XS:  { standard: 1,  gen2_aws: 1.35,  gen2_azure: 1.25 },
  S:   { standard: 2,  gen2_aws: 2.70,  gen2_azure: 2.50 },
  M:   { standard: 4,  gen2_aws: 5.40,  gen2_azure: 5.00 },
  L:   { standard: 8,  gen2_aws: 10.80, gen2_azure: 10.00 },
  XL:  { standard: 16, gen2_aws: 21.60, gen2_azure: 20.00 },
  "2XL": { standard: 32, gen2_aws: 43.20, gen2_azure: 40.00 },
};

export function getWarehouseCreditsPerHour(size: WarehouseSize, cloud: CloudProvider): number {
  const rates = WAREHOUSE_CREDITS[size];
  if (cloud === "azure") return rates.gen2_azure;
  if (cloud === "aws" || cloud === "gcp") return rates.gen2_aws;
  return rates.standard;
}

// §1.2 AI Credits per 1M tokens (Agent rate)
export const AI_MODEL_RATES: Record<AIModel, { input: number; output: number; cacheWrite: number; cacheRead: number }> = {
  "claude-sonnet-4-6":  { input: 1.95, output: 9.76, cacheWrite: 2.44, cacheRead: 0.20 },
  "claude-haiku-4-5":   { input: 0.65, output: 3.25, cacheWrite: 0.81, cacheRead: 0.06 },
  "gemini-2-5-flash":   { input: 0.18, output: 1.48, cacheWrite: 0,    cacheRead: 0.02 },
  "openai-gpt-5-mini":  { input: 0.16, output: 1.30, cacheWrite: 0,    cacheRead: 0.02 },
  "openai-gpt-5.1":     { input: 0.81, output: 6.51, cacheWrite: 0,    cacheRead: 0.08 },
};

// AI Credit price
export function getAICreditPrice(routing: AIRouting): number {
  return routing === "global" ? 2.00 : 2.20;
}

// CoCo rate (lower markup)
export const COCO_CREDIT_RATE_INPUT = 1.65; // credits/1M input tokens for claude-sonnet-4-6
export const COCO_CREDIT_RATE_OUTPUT = 8.25; // credits/1M output tokens

// §1.4 SPCS Compute Pool Credits per node per hour
export const SPCS_INSTANCE_RATES: Record<SPCSInstanceFamily, number> = {
  CPU_X64_XS: 0.07,
  CPU_X64_S:  0.14,
  CPU_X64_M:  0.29,
  CPU_X64_L:  0.57,
};

// §1.5 Storage
export const STORAGE_COST_PER_TB_PER_MONTH = 23; // USD

// §1.7 Platform Credit Prices (On-Demand)
export const PLATFORM_CREDIT_PRICES: Record<SnowflakeEdition, Record<string, number>> = {
  standard:          { "us-east-aws": 2.00, "eu-aws": 2.50, default: 2.25 },
  enterprise:        { "us-east-aws": 3.00, "eu-aws": 3.70, default: 3.35 },
  business_critical: { "us-east-aws": 4.00, "eu-aws": 5.00, default: 4.50 },
};

export function getPlatformCreditPrice(edition: SnowflakeEdition, region: string): number {
  const editionPrices = PLATFORM_CREDIT_PRICES[edition];
  return editionPrices[region] ?? editionPrices.default;
}

// Serverless task rate
export const SERVERLESS_TASK_CREDITS_PER_COMPUTE_HOUR = 0.06;

// ML Functions estimates
export const ML_TRAINING_SECONDS_PER_100K_ROWS = 60;
export const ML_INFERENCE_SECONDS_PER_100_ROWS = 1;

// Admin tokens per day
export const ADMIN_TOKENS_PER_DAY = 2_000_000;
export const WORKING_DAYS_PER_MONTH = 22;

// Model display names
export const AI_MODEL_LABELS: Record<AIModel, string> = {
  "claude-sonnet-4-6": "Claude Sonnet 4.6",
  "claude-haiku-4-5": "Claude Haiku 4.5",
  "gemini-2-5-flash": "Gemini 2.5 Flash",
  "openai-gpt-5-mini": "GPT-5 Mini",
  "openai-gpt-5.1": "GPT-5.1",
};
