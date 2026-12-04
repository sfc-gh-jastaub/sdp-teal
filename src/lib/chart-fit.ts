/**
 * Data-aware chart fit: given the requested chart type and the actual (live) dataset shape,
 * return the type that will render meaningfully plus a short reason when it had to change.
 * Pure so it can be unit-tested and reused by the picker (to flag unsuitable types).
 */
export interface FitInput {
  rows: Record<string, any>[];
  seriesNames: string[];
}
export interface Fit { type: string; reason?: string }

// Part-of-whole charts: slices must be non-negative and few enough to read.
const PART_OF_WHOLE = new Set(["pie", "donut", "rose", "half-donut", "funnel", "treemap", "radial-bar", "sankey", "stacked-column-100", "stacked-area-100"]);
const NEEDS_TWO_SERIES = new Set(["scatter", "bubble", "frontier", "dumbbell", "slope", "combo-dual-axis"]);
const TREND = new Set(["line", "smooth-line", "step-line", "area", "stacked-area", "fan", "bump", "annotated-line", "theme-river", "cumulative-ytd"]);
const MAX_SLICES = 12;
/** Series that are versions of one measure (actual/forecast/plan…): never stack or slice them. */
export const VERSION = /actual|forecast|baseline|budget|plan|aop|target|prior|py\b|ly\b|\ble\b|estimate|outlook|scenario|p10|p50|p90/i;
const STACKING = new Set(["stacked-bar", "stacked-area", "stacked-area-100", "stacked-column-100", "theme-river", "pie", "donut", "rose", "half-donut", "treemap", "funnel", "sankey", "radial-bar", "polar-bar"]);
const PERIOD = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|q[1-4]|h[12]|fy|w\d|\d{4}[-/ ]?\d{0,2})/i;
// Flow / stage / categorical-shape charts that ignore period order: misleading on a time series.
const NOT_FOR_TIME = new Set(["sankey", "funnel", "treemap", "pie", "donut", "rose", "half-donut", "radial-bar", "bubble", "scatter", "frontier", "pictorial-bar", "lollipop", "dot-plot", "dumbbell", "slope", "overlap-columns"]);

const nums = (rows: Record<string, any>[], names: string[]) =>
  rows.flatMap(r => names.map(n => Number(r[n]))).filter(Number.isFinite);

export function dataShape({ rows, seriesNames }: FitInput) {
  const v = nums(rows, seriesNames);
  // Pie-like charts slice by row when there is one series, by series otherwise.
  const slices = seriesNames.length === 1 ? rows.length : seriesNames.length;
  const first = rows[0] || {};
  const timeSeries = rows.length >= 6 && Object.values(first).some(x => typeof x === "string" && PERIOD.test(x));
  const versions = seriesNames.filter(n => VERSION.test(n)).length >= 2;
  return { rows: rows.length, series: seriesNames.length, slices, timeSeries, versions, hasNegative: v.some(x => x < 0), allZero: v.every(x => x === 0) };
}

export function fitChartType(requested: string, input: FitInput): Fit {
  const s = dataShape(input);
  if (!s.rows || !s.series || s.allZero) return { type: requested };
  if (PART_OF_WHOLE.has(requested)) {
    if (s.hasNegative) return { type: "horizontal-bar", reason: "Shown as bars: the data has negative values, which a part-of-whole chart can't show" };
    if (s.slices > MAX_SLICES) return { type: "horizontal-bar", reason: `Shown as bars: ${s.slices} categories is too many slices to read` };
  }
  if (requested === "radar" && s.rows < 3) return { type: "bar", reason: "Shown as bars: a radar needs at least 3 axes" };
  if (requested === "radar" && s.rows > MAX_SLICES) return { type: "bar", reason: `Shown as bars: ${s.rows} radar axes is too many to read` };
  if (s.versions && s.series >= 2 && STACKING.has(requested)) return { type: s.timeSeries ? "line" : "bar", reason: `Shown as ${s.timeSeries ? "a line" : "bars"}: these series are versions of the same figure, so adding them up is meaningless` };
  if (s.timeSeries && NOT_FOR_TIME.has(requested)) return { type: "line", reason: "Shown as a line: this chart ignores period order, which a monthly trend needs" };
  if (NEEDS_TWO_SERIES.has(requested) && s.series < 2) return { type: "bar", reason: "Shown as bars: this chart compares two measures and only one is visible" };
  if (TREND.has(requested) && s.rows < 3) return { type: "bar", reason: "Shown as bars: too few periods for a trend line" };
  return { type: requested };
}

/** True when a picker option would be swapped out for this dataset (used to dim it). */
export const isUnsuitable = (type: string, input: FitInput) => fitChartType(type, input).type !== type;

/** Picker tooltip: why a type is hidden/greyed for this dataset (undefined = suitable). */
export function unsuitableReason(type: string, input: FitInput): string | undefined {
  const r = fitChartType(type, input).reason;
  return r ? r.replace(/^Shown as (bars|a line):\s*/, "").replace(/^./, c => c.toUpperCase()) : undefined;
}

/** Top picks for the dataset shape, flagged "Best fit" in the picker. */
export function recommendTypes(input: FitInput): string[] {
  const s = dataShape(input);
  if (!s.rows || !s.series) return [];
  const picks: string[] = [];
  if (s.timeSeries) {
    picks.push("line");
    if (s.series === 2) picks.push("combo-dual-axis");
    else if (s.series >= 3 && !s.hasNegative && !s.versions) picks.push("stacked-area");
    else if (s.versions) picks.push("smooth-line");
    else picks.push("area");
  } else {
    picks.push(s.series >= 2 ? "clustered-column" : "column");
    picks.push("bar");
  }
  if (!s.timeSeries && !s.hasNegative && s.slices >= 2 && s.slices <= 6) picks.push("donut");
  return picks.filter(t => !isUnsuitable(t, input)).slice(0, 3);
}
