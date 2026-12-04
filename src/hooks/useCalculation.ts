"use client";
import { useMemo } from "react";
import type { SimulatorConfig, CalculationResult } from "@/lib/simulator/types";
import { calculate } from "@/lib/simulator/calculation-engine";

export function useCalculation(config: SimulatorConfig): CalculationResult {
  return useMemo(() => calculate(config), [config]);
}
