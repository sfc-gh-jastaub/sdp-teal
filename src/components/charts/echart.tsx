"use client";
// SSR-safe Apache ECharts wrapper. Theme is read from the app's CSS variables and re-applied
// when dark mode toggles (html.dark), so every chart follows the brand palette automatically.
import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from "react";
import type { EChartsOption, ECharts } from "echarts";

export interface ChartTheme {
  palette: string[]; text: string; muted: string; grid: string; card: string; border: string;
  pos: string; neg: string; dark: boolean;
}

const css = (name: string, fb: string) => {
  if (typeof window === "undefined") return fb;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fb;
};

/** Canvas can't read CSS variables: resolve "var(--x, fb)" to its computed value */
export function resolveColor(c?: string): string | undefined {
  const m = c && /^var\((--[\w-]+)(?:,\s*([^)]+))?\)$/.exec(c.trim());
  return m ? css(m[1], m[2] || "") || undefined : c;
}

export function readTheme(): ChartTheme {
  const dark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  const base = ["--chart-1", "--chart-2", "--chart-3", "--chart-4", "--chart-5", "--chart-6"]
    .map((n, i) => css(n, ["#1E5FA0", "#4A87CF", "#7BAFD4", "#A5C8E4", "#2D9A6B", "#6B7280"][i]));
  return {
    // Brand blues first, then distinct accents so multi-category charts stay legible
    palette: [...base.slice(0, 2), "#29B5E8", base[4], "#F59E0B", "#8B5CF6", "#EF4444", "#14B8A6", base[2], "#EC4899", base[5], "#84CC16"],
    text: css("--text-primary", dark ? "#E5E7EB" : "#111827"),
    muted: css("--text-muted", dark ? "#9CA3AF" : "#6B7280"),
    grid: dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)",
    card: css("--bg-card", dark ? "#0F172A" : "#FFFFFF"),
    border: css("--bg-card-border", dark ? "#1F2937" : "#E5E7EB"),
    pos: css("--success", "#16A34A"), neg: css("--error", "#DC2626"), dark,
  };
}

/** Re-read the theme whenever the html class (dark mode) changes */
export function useChartTheme(): ChartTheme | null {
  const [t, setT] = useState<ChartTheme | null>(null);
  useEffect(() => {
    setT(readTheme());
    const mo = new MutationObserver(() => setT(readTheme()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
    return () => mo.disconnect();
  }, []);
  return t;
}

export function baseOption(t: ChartTheme): EChartsOption {
  return {
    color: t.palette, backgroundColor: "transparent",
    textStyle: { color: t.text, fontFamily: "inherit", fontSize: 11 },
    tooltip: { backgroundColor: t.card, borderColor: t.border, textStyle: { color: t.text, fontSize: 11 }, confine: true },
    legend: { textStyle: { color: t.muted, fontSize: 10 }, itemWidth: 10, itemHeight: 8, top: 0, type: "scroll" },
    animationDuration: 500,
  };
}

export interface EChartHandle { png: () => string | null }

interface Props { option: EChartsOption; height: number | string; onReady?: (c: ECharts) => void; merge?: boolean }

/** Lazy-loads echarts on the client only; merges the theme base under the chart option.
 *  merge: update in place (ECharts animates the change) instead of replacing the option, for
 *  charts redrawn every frame (time-lapse). Remount with a new key to switch chart type. */
export const EChart = forwardRef<EChartHandle, Props>(function EChart({ option, height, merge }, ref) {
  const el = useRef<HTMLDivElement>(null);
  const inst = useRef<ECharts | null>(null);
  const t = useChartTheme();
  const latest = useRef({ option, t, merge });
  latest.current = { option, t, merge };
  const apply = () => { const { option: o, t: th, merge: m } = latest.current; if (inst.current && th) inst.current.setOption({ ...baseOption(th), ...o } as EChartsOption, m ? { notMerge: false } : { notMerge: true }); };
  useImperativeHandle(ref, () => ({ png: () => inst.current?.getDataURL({ pixelRatio: 2, backgroundColor: t?.card }) ?? null }), [t]);

  useEffect(() => {
    let disposed = false, ro: ResizeObserver | null = null;
    import("echarts").then(ec => {
      if (disposed || !el.current) return;
      inst.current = ec.init(el.current, undefined, { renderer: "canvas" });
      ro = new ResizeObserver(() => inst.current?.resize());
      ro.observe(el.current);
      apply();
    });
    return () => { disposed = true; ro?.disconnect(); inst.current?.dispose(); inst.current = null; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    apply();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [option, t]);

  return <div ref={el} style={{ width: "100%", height }} />;
});
