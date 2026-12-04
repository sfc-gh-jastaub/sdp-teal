"use client";
import { useState, useCallback, useEffect } from "react";

export type LabelFormat = "auto" | "raw" | "integer" | "decimal1" | "decimal2" | "kilo" | "million" | "meur" | "keur" | "percent1" | "percent2" | "bps" | "delta_abs" | "delta_pct";

export interface LabelConfig {
  visible: boolean;
  format: LabelFormat;
  fontSize: number;
  fontWeight: "normal" | "bold";
  color: "auto" | string;
}

export interface ChartPrefs {
  chartType: string;
  colors: Record<string, string>;
  seriesTypes: Record<string, string>;
  seriesDashes: Record<string, string>; // "" = solid, "6 3" = dashed, "2 4" = dotted
  seriesLabels: Record<string, boolean>;
  labelConfig: LabelConfig;
  hidden: string[];
  customHeight?: number;
}

const DEFAULT_PREFS: ChartPrefs = {
  chartType: "",
  colors: {},
  seriesTypes: {},
  seriesDashes: {},
  seriesLabels: {},
  labelConfig: { visible: false, format: "auto" as LabelFormat, fontSize: 11, fontWeight: "normal" as const, color: "auto" as const },
  hidden: [],
};

function getKey(chartId: string) { return `chart-prefs:${chartId}`; }

function readPrefs(chartId: string): ChartPrefs {
  try {
    if (typeof window === "undefined") return DEFAULT_PREFS;
    const raw = localStorage.getItem(getKey(chartId));
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return {
      chartType: typeof parsed.chartType === "string" ? parsed.chartType : "",
      colors: (parsed.colors && typeof parsed.colors === "object") ? parsed.colors : {},
      seriesTypes: (parsed.seriesTypes && typeof parsed.seriesTypes === "object") ? parsed.seriesTypes : {},
      seriesDashes: (parsed.seriesDashes && typeof parsed.seriesDashes === "object") ? parsed.seriesDashes : {},
      seriesLabels: (parsed.seriesLabels && typeof parsed.seriesLabels === "object") ? parsed.seriesLabels : {},
      labelConfig: (parsed.labelConfig && typeof parsed.labelConfig === "object") ? { ...DEFAULT_PREFS.labelConfig, ...parsed.labelConfig } : DEFAULT_PREFS.labelConfig,
      hidden: Array.isArray(parsed.hidden) ? parsed.hidden : [],
      customHeight: typeof parsed.customHeight === "number" ? parsed.customHeight : undefined,
    };
  } catch { return DEFAULT_PREFS; }
}

function writePrefs(chartId: string, prefs: ChartPrefs) {
  try { localStorage.setItem(getKey(chartId), JSON.stringify(prefs)); } catch {}
}

export function useChartPreferences(chartId: string, defaultType = "line") {
  const [prefs, setPrefsState] = useState<ChartPrefs>(DEFAULT_PREFS);

  useEffect(() => {
    setPrefsState(readPrefs(chartId));
  }, [chartId]);

  const chartType = prefs.chartType || defaultType;

  const setChartType = useCallback((t: string) => {
    setPrefsState(prev => { const next = { ...prev, chartType: t }; writePrefs(chartId, next); return next; });
  }, [chartId]);

  const setColor = useCallback((series: string, color: string) => {
    setPrefsState(prev => { const next = { ...prev, colors: { ...prev.colors, [series]: color } }; writePrefs(chartId, next); return next; });
  }, [chartId]);

  const setSeriesType = useCallback((series: string, type: string) => {
    setPrefsState(prev => { const next = { ...prev, seriesTypes: { ...prev.seriesTypes, [series]: type } }; writePrefs(chartId, next); return next; });
  }, [chartId]);

  const setSeriesDash = useCallback((series: string, dash: string) => {
    setPrefsState(prev => { const next = { ...prev, seriesDashes: { ...prev.seriesDashes, [series]: dash } }; writePrefs(chartId, next); return next; });
  }, [chartId]);

  const setSeriesLabel = useCallback((series: string, visible: boolean) => {
    setPrefsState(prev => { const next = { ...prev, seriesLabels: { ...prev.seriesLabels, [series]: visible } }; writePrefs(chartId, next); return next; });
  }, [chartId]);

  const setLabelConfig = useCallback((cfg: LabelConfig) => {
    setPrefsState(prev => { const next = { ...prev, labelConfig: cfg }; writePrefs(chartId, next); return next; });
  }, [chartId]);

  const toggleHidden = useCallback((series: string) => {
    setPrefsState(prev => {
      const hidden = prev.hidden.includes(series) ? prev.hidden.filter(s => s !== series) : [...prev.hidden, series];
      const next = { ...prev, hidden };
      writePrefs(chartId, next);
      return next;
    });
  }, [chartId]);

  const resetPrefs = useCallback(() => {
    const next = { ...DEFAULT_PREFS };
    writePrefs(chartId, next);
    setPrefsState(next);
  }, [chartId]);

  return {
    chartType, colors: prefs.colors, seriesTypes: prefs.seriesTypes, seriesDashes: prefs.seriesDashes || {}, seriesLabels: prefs.seriesLabels,
    labelConfig: prefs.labelConfig, hidden: prefs.hidden, customHeight: prefs.customHeight,
    setChartType, setColor, setSeriesType, setSeriesDash, setSeriesLabel, setLabelConfig, toggleHidden, resetPrefs,
    setCustomHeight: useCallback((h: number | undefined) => {
      setPrefsState(prev => { const next = { ...prev, customHeight: h }; writePrefs(chartId, next); return next; });
    }, [chartId]),
  };
}
