"use client";
import { createContext } from "react";
import type { ChartData } from "./chart-suggest";

/** A chart on the page, as seen by the Chart Suggestions pane. */
export interface RegisteredChart { chartId: string; title: string; type: string; data: ChartData; apply: (t: string) => void }
/** A chart swapped in place of a page chart from the Suggestions pane ("Replace existing"). */
export interface ChartReplacement {
  title: string; type: string; seriesNames: string[];
  render: (series: any[], height: number, globalType: string, labelCfg: any) => import("react").ReactNode;
  restore: () => void;
}
export interface ChartSuggestRegistry {
  register: (c: RegisteredChart) => void;
  unregister: (chartId: string) => void;
  open: (chartId?: string) => void;
  replacement?: (chartId: string) => ChartReplacement | undefined;
}
export const ChartSuggestContext = createContext<ChartSuggestRegistry | null>(null);
