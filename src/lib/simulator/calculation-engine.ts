// Consumption Simulator — Calculation Engine (§7)
import type {
  SimulatorConfig, CalculationResult, LayerBreakdown,
  MonthlyBreakdown, WarehouseSize, AIModel,
} from "./types";
import {
  getWarehouseCreditsPerHour, AI_MODEL_RATES, getAICreditPrice,
  SPCS_INSTANCE_RATES, STORAGE_COST_PER_TB_PER_MONTH,
  getPlatformCreditPrice, SERVERLESS_TASK_CREDITS_PER_COMPUTE_HOUR,
  ADMIN_TOKENS_PER_DAY, WORKING_DAYS_PER_MONTH,
  COCO_CREDIT_RATE_INPUT, COCO_CREDIT_RATE_OUTPUT,
} from "./consumption-rates";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const BUSINESS_DAYS_PER_WEEK = 5;

function retrainFrequencyToMonthly(freq: string): number {
  switch (freq) {
    case "hourly": return 720;
    case "daily": return 30;
    case "weekly": return 4.3;
    case "monthly": return 1;
    default: return 30;
  }
}

function agentCreditsPerInteraction(inputTokens: number, outputTokens: number, model: AIModel): number {
  const rates = AI_MODEL_RATES[model];
  return (inputTokens / 1_000_000) * rates.input + (outputTokens / 1_000_000) * rates.output;
}

export function calculate(config: SimulatorConfig): CalculationResult {
  const { company, processes, agents, infra } = config;
  const breakdown: LayerBreakdown[] = [];
  const platformCreditPrice = getPlatformCreditPrice(infra.edition, infra.region);
  const aiCreditPrice = getAICreditPrice(infra.aiRouting);

  // Monthly distribution tracking
  const monthlyPlatform = new Array(12).fill(0);
  const monthlyAI = new Array(12).fill(0);
  const monthlyStorage = new Array(12).fill(0);

  // --- LAYER 1: SPCS Application Runtime ---
  const appNodeRate = SPCS_INSTANCE_RATES[infra.appInstanceFamily];
  const workerNodeRate = SPCS_INSTANCE_RATES[infra.workerInstanceFamily];
  const spcsAppCredits = infra.numAppNodes * appNodeRate * infra.hoursPerDayActive * 30;
  const spcsWorkerCredits = infra.numWorkerNodes * workerNodeRate * infra.hoursPerDayActive * 30;

  if (infra.numAppNodes > 0) {
    breakdown.push({
      category: "SPCS Application Runtime",
      subCategory: "Front-end & API nodes",
      monthlyCredits: spcsAppCredits,
      creditType: "platform",
      monthlyCost: spcsAppCredits * platformCreditPrice,
      annualCost: spcsAppCredits * platformCreditPrice * 12,
      percentOfTotal: 0,
    });
  }
  if (infra.numWorkerNodes > 0) {
    breakdown.push({
      category: "SPCS Application Runtime",
      subCategory: "Worker nodes",
      monthlyCredits: spcsWorkerCredits,
      creditType: "platform",
      monthlyCost: spcsWorkerCredits * platformCreditPrice,
      annualCost: spcsWorkerCredits * platformCreditPrice * 12,
      percentOfTotal: 0,
    });
  }
  // SPCS is always-on, distribute evenly
  for (let m = 0; m < 12; m++) {
    monthlyPlatform[m] += spcsAppCredits + spcsWorkerCredits;
  }

  // --- LAYER 2: Warehouse Compute ---
  let totalWarehouseCredits = 0;
  for (const proc of processes) {
    if (!proc.enabled) continue;

    const whRate = getWarehouseCreditsPerHour(proc.warehouseSize as WarehouseSize, infra.cloudProvider);
    const activeDaysPerCycle = proc.activeWeeksPerCycle * BUSINESS_DAYS_PER_WEEK;
    const cyclesPerMonth = proc.frequencyPerYear / 12;

    const writeWh = proc.writeUsers * proc.sessionsPerDayWrite * activeDaysPerCycle * cyclesPerMonth
      * (proc.warehouseMinutesPerSessionWrite / 60) * whRate;
    const readWh = proc.readUsers * proc.sessionsPerDayRead * activeDaysPerCycle * cyclesPerMonth
      * (proc.warehouseMinutesPerSessionRead / 60) * whRate;
    const procWh = writeWh + readWh;
    totalWarehouseCredits += procWh;

    if (procWh > 0) {
      breakdown.push({
        category: "Warehouse Compute",
        subCategory: proc.name,
        monthlyCredits: procWh,
        creditType: "platform",
        monthlyCost: procWh * platformCreditPrice,
        annualCost: procWh * platformCreditPrice * 12,
        percentOfTotal: 0,
      });
    }

    // Distribute warehouse credits to active months
    const activeCount = proc.activeMonths.length || 12;
    for (const m of proc.activeMonths) {
      monthlyPlatform[m] += (procWh * 12) / activeCount / 12 * (12 / activeCount);
    }
  }

  // Passive read-only users use company.readOnlyUsers
  const passiveProc = processes.find(p => p.id === "passive-read");
  if (passiveProc?.enabled && company.readOnlyUsers > 0) {
    const whRate = getWarehouseCreditsPerHour(passiveProc.warehouseSize as WarehouseSize, infra.cloudProvider);
    const passiveWh = company.readOnlyUsers * passiveProc.sessionsPerDayRead * WORKING_DAYS_PER_MONTH
      * (passiveProc.warehouseMinutesPerSessionRead / 60) * whRate;
    totalWarehouseCredits += passiveWh;

    breakdown.push({
      category: "Warehouse Compute",
      subCategory: "Passive read-only users (daily)",
      monthlyCredits: passiveWh,
      creditType: "platform",
      monthlyCost: passiveWh * platformCreditPrice,
      annualCost: passiveWh * platformCreditPrice * 12,
      percentOfTotal: 0,
    });
    for (let m = 0; m < 12; m++) monthlyPlatform[m] += passiveWh;
  }

  // --- LAYER 3: AI Agent Credits ---
  const agentMap = new Map(agents.map(a => [a.id, a]));
  let totalAgentCredits = 0;

  for (const proc of processes) {
    if (!proc.enabled) continue;

    const activeDaysPerCycle = proc.activeWeeksPerCycle * BUSINESS_DAYS_PER_WEEK;
    const cyclesPerMonth = proc.frequencyPerYear / 12;

    for (const agentId of proc.agents) {
      const agent = agentMap.get(agentId);
      if (!agent || !agent.enabled) continue;

      const creditsPerInteraction = agentCreditsPerInteraction(agent.inputTokens, agent.outputTokens, agent.model);

      const writeAI = proc.writeUsers * proc.sessionsPerDayWrite * proc.agentInteractionsPerSessionWrite
        * activeDaysPerCycle * cyclesPerMonth * creditsPerInteraction;
      const readAI = proc.readUsers * proc.sessionsPerDayRead * proc.agentInteractionsPerSessionRead
        * activeDaysPerCycle * cyclesPerMonth * creditsPerInteraction;
      const procAI = writeAI + readAI;
      totalAgentCredits += procAI;

      if (procAI > 0.001) {
        breakdown.push({
          category: "AI Services",
          subCategory: `${agent.name} — ${proc.name}`,
          monthlyCredits: procAI,
          creditType: "ai",
          monthlyCost: procAI * aiCreditPrice,
          annualCost: procAI * aiCreditPrice * 12,
          percentOfTotal: 0,
        });
      }

      const activeCount = proc.activeMonths.length || 12;
      for (const m of proc.activeMonths) {
        monthlyAI[m] += (procAI * 12) / activeCount / 12 * (12 / activeCount);
      }
    }
  }

  // Passive read AI
  if (passiveProc?.enabled && company.readOnlyUsers > 0) {
    const planningAgent = agentMap.get("planning-copilot");
    if (planningAgent?.enabled) {
      const creditsPerInteraction = agentCreditsPerInteraction(planningAgent.inputTokens, planningAgent.outputTokens, planningAgent.model);
      const passiveAI = company.readOnlyUsers * passiveProc.sessionsPerDayRead * passiveProc.agentInteractionsPerSessionRead
        * WORKING_DAYS_PER_MONTH * creditsPerInteraction;
      totalAgentCredits += passiveAI;
      if (passiveAI > 0.001) {
        breakdown.push({
          category: "AI Services",
          subCategory: "Planning Copilot — Passive read-only users",
          monthlyCredits: passiveAI,
          creditType: "ai",
          monthlyCost: passiveAI * aiCreditPrice,
          annualCost: passiveAI * aiCreditPrice * 12,
          percentOfTotal: 0,
        });
      }
      for (let m = 0; m < 12; m++) monthlyAI[m] += passiveAI;
    }
  }

  // --- LAYER 4: ML Functions (Warehouse-based) ---
  const forecastAgent = agentMap.get("ml-forecast");
  let mlForecastCredits = 0;
  if (forecastAgent?.enabled) {
    const numSeries = forecastAgent.numForecastSeries ?? (company.numEntities * company.numCostCenters * 0.1);
    const retrainsPerMonth = retrainFrequencyToMonthly(forecastAgent.retrainFrequency ?? "daily");
    const mlWhRate = getWarehouseCreditsPerHour(infra.mlWhSize, infra.cloudProvider);
    const trainingCredits = numSeries * (60 / 100_000) / 3600 * mlWhRate * retrainsPerMonth;
    const inferenceCredits = numSeries * (1 / 100) / 3600 * mlWhRate * 30; // daily inference
    mlForecastCredits = trainingCredits + inferenceCredits;

    breakdown.push({
      category: "Warehouse Compute",
      subCategory: "ML Forecast Training & Inference",
      monthlyCredits: mlForecastCredits,
      creditType: "platform",
      monthlyCost: mlForecastCredits * platformCreditPrice,
      annualCost: mlForecastCredits * platformCreditPrice * 12,
      percentOfTotal: 0,
    });
    for (let m = 0; m < 12; m++) monthlyPlatform[m] += mlForecastCredits;
  }

  const anomalyAgent = agentMap.get("anomaly-detection");
  let anomalyCredits = 0;
  if (anomalyAgent?.enabled) {
    const numSeries = anomalyAgent.numAnomalySeries ?? (company.numEntities * company.numCostCenters * 0.2);
    const anomalyWhRate = getWarehouseCreditsPerHour("XS", infra.cloudProvider);
    const trainingCredits = numSeries * (60 / 100_000) / 3600 * anomalyWhRate * 4.3; // weekly retrain
    const inferenceCredits = numSeries * (1 / 100) / 3600 * anomalyWhRate * 30;
    anomalyCredits = trainingCredits + inferenceCredits;

    breakdown.push({
      category: "Warehouse Compute",
      subCategory: "Anomaly Detection Training & Inference",
      monthlyCredits: anomalyCredits,
      creditType: "platform",
      monthlyCost: anomalyCredits * platformCreditPrice,
      annualCost: anomalyCredits * platformCreditPrice * 12,
      percentOfTotal: 0,
    });
    for (let m = 0; m < 12; m++) monthlyPlatform[m] += anomalyCredits;
  }

  // Market Intelligence (Cortex Search + AI Parse Doc)
  const marketAgent = agentMap.get("market-intelligence");
  let marketSearchCredits = 0;
  if (marketAgent?.enabled) {
    const indexGB = marketAgent.indexSizeGB ?? 2;
    const searchServingCredits = indexGB * 1.5; // ~1.5 credits/GB/month serving
    const pagesPerMonth = marketAgent.documentVolumePagesPerMonth ?? 500;
    const parseCredits = pagesPerMonth * 0.001; // ~0.001 credits per page
    marketSearchCredits = searchServingCredits + parseCredits;

    breakdown.push({
      category: "AI Services",
      subCategory: "Cortex Search serving + AI Parse Doc",
      monthlyCredits: marketSearchCredits,
      creditType: "ai",
      monthlyCost: marketSearchCredits * aiCreditPrice,
      annualCost: marketSearchCredits * aiCreditPrice * 12,
      percentOfTotal: 0,
    });
    for (let m = 0; m < 12; m++) monthlyAI[m] += marketSearchCredits;
    totalAgentCredits += marketSearchCredits;
  }

  // --- LAYER 5: Storage ---
  const totalDataTB = company.actualDataSizeGB / 1024;
  const planningDataTB = (company.numEntities * company.numCostCenters * company.numPnlLines * company.numScenarios * 12 * 8) / (1024 ** 4); // rough estimate
  const totalStorageTB = totalDataTB + planningDataTB + 0.01; // + ML artifacts
  const storageCredits = totalStorageTB * STORAGE_COST_PER_TB_PER_MONTH / platformCreditPrice;

  breakdown.push({
    category: "Storage",
    subCategory: "All data (actuals + planning + ML + search)",
    monthlyCredits: storageCredits,
    creditType: "storage",
    monthlyCost: storageCredits * platformCreditPrice,
    annualCost: storageCredits * platformCreditPrice * 12,
    percentOfTotal: 0,
  });
  for (let m = 0; m < 12; m++) monthlyStorage[m] += storageCredits;

  // --- LAYER 6: Serverless Features ---
  const numTasks = 10 + Math.ceil(company.numEntities / 10);
  const tasksCredits = numTasks * (2 / 60) * SERVERLESS_TASK_CREDITS_PER_COMPUTE_HOUR * 30;

  breakdown.push({
    category: "Serverless Features",
    subCategory: "Tasks, Streams, Snowpipe",
    monthlyCredits: tasksCredits,
    creditType: "platform",
    monthlyCost: tasksCredits * platformCreditPrice,
    annualCost: tasksCredits * platformCreditPrice * 12,
    percentOfTotal: 0,
  });
  for (let m = 0; m < 12; m++) monthlyPlatform[m] += tasksCredits;

  // --- LAYER 7: Marketplace ---
  const marketplaceCost = company.marketplaceMonthlyFee;
  if (marketplaceCost > 0) {
    breakdown.push({
      category: "Marketplace Subscriptions",
      subCategory: `${company.numMarketplaceSubscriptions} subscription(s)`,
      monthlyCredits: 0,
      creditType: "marketplace",
      monthlyCost: marketplaceCost,
      annualCost: marketplaceCost * 12,
      percentOfTotal: 0,
    });
  }

  // --- LAYER 8: CoCo Admin ---
  const cocoInputCredits = company.adminUsers * (ADMIN_TOKENS_PER_DAY * 0.7) * WORKING_DAYS_PER_MONTH / 1_000_000 * COCO_CREDIT_RATE_INPUT;
  const cocoOutputCredits = company.adminUsers * (ADMIN_TOKENS_PER_DAY * 0.3) * WORKING_DAYS_PER_MONTH / 1_000_000 * COCO_CREDIT_RATE_OUTPUT;
  const cocoCredits = cocoInputCredits + cocoOutputCredits;

  if (company.adminUsers > 0) {
    breakdown.push({
      category: "CoCo Admin Maintenance",
      subCategory: `${company.adminUsers} developer(s)`,
      monthlyCredits: cocoCredits,
      creditType: "ai",
      monthlyCost: cocoCredits * aiCreditPrice,
      annualCost: cocoCredits * aiCreditPrice * 12,
      percentOfTotal: 0,
    });
    for (let m = 0; m < 12; m++) monthlyAI[m] += cocoCredits;
    totalAgentCredits += cocoCredits;
  }

  // --- TOTALS ---
  const totalPlatformCredits = spcsAppCredits + spcsWorkerCredits + totalWarehouseCredits + mlForecastCredits + anomalyCredits + storageCredits + tasksCredits;
  const totalAICredits = totalAgentCredits;
  const totalStorageCredits2 = storageCredits;

  const totalMonthlyCost =
    (totalPlatformCredits - storageCredits) * platformCreditPrice + // non-storage platform credits
    storageCredits * platformCreditPrice +
    totalAICredits * aiCreditPrice +
    marketplaceCost;

  const totalAnnualCost = totalMonthlyCost * 12;

  // Calculate percentages
  const totalAllCost = totalMonthlyCost || 1;
  for (const row of breakdown) {
    row.percentOfTotal = (row.monthlyCost / totalAllCost) * 100;
  }

  // Monthly distribution
  const monthlyBreakdown: MonthlyBreakdown[] = MONTH_NAMES.map((name, i) => ({
    month: name,
    platformCredits: monthlyPlatform[i],
    aiCredits: monthlyAI[i],
    storageCredits: monthlyStorage[i],
    totalCost: monthlyPlatform[i] * platformCreditPrice + monthlyAI[i] * aiCreditPrice + monthlyStorage[i] * platformCreditPrice + marketplaceCost / 12,
  }));

  // Layer summary for charts
  const layerSummary = [
    { layer: "SPCS Runtime", credits: spcsAppCredits + spcsWorkerCredits, cost: (spcsAppCredits + spcsWorkerCredits) * platformCreditPrice, creditType: "platform" },
    { layer: "Warehouses", credits: totalWarehouseCredits + mlForecastCredits + anomalyCredits, cost: (totalWarehouseCredits + mlForecastCredits + anomalyCredits) * platformCreditPrice, creditType: "platform" },
    { layer: "AI Agents", credits: totalAgentCredits - cocoCredits - marketSearchCredits, cost: (totalAgentCredits - cocoCredits - marketSearchCredits) * aiCreditPrice, creditType: "ai" },
    { layer: "Cortex Search", credits: marketSearchCredits, cost: marketSearchCredits * aiCreditPrice, creditType: "ai" },
    { layer: "Storage", credits: storageCredits, cost: storageCredits * platformCreditPrice, creditType: "storage" },
    { layer: "Serverless", credits: tasksCredits, cost: tasksCredits * platformCreditPrice, creditType: "platform" },
    { layer: "Marketplace", credits: 0, cost: marketplaceCost, creditType: "marketplace" },
    { layer: "CoCo Admin", credits: cocoCredits, cost: cocoCredits * aiCreditPrice, creditType: "ai" },
  ];

  return {
    totalMonthlyPlatformCredits: Math.round(totalPlatformCredits),
    totalMonthlyAICredits: Math.round(totalAICredits),
    totalMonthlyStorageCredits: Math.round(totalStorageCredits2),
    marketplaceMonthlyCost: Math.round(marketplaceCost),
    totalMonthlyCost: Math.round(totalMonthlyCost),
    totalAnnualCost: Math.round(totalAnnualCost),
    breakdown,
    monthlyBreakdown,
    layerSummary,
  };
}
