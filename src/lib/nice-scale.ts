/**
 * Round axis bounds and ticks for live data (e.g. 34.7B..43.2B -> 34B..44B step 2B).
 * Bars always include zero; lines get a small headroom so the curve never touches the frame.
 */
export function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

export function niceScale(values: number[], includeZero = false, targetTicks = 5): { min: number; max: number; ticks: number[] } | null {
  const v = values.filter(Number.isFinite);
  if (!v.length) return null;
  let lo = Math.min(...v), hi = Math.max(...v);
  if (includeZero) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  else { const pad = (hi - lo || Math.abs(hi) || 1) * 0.08; const pos = lo >= 0; lo -= pad; hi += pad; if (pos) lo = Math.max(0, lo); }
  if (lo === hi) { lo -= 1; hi += 1; }
  const step = niceStep((hi - lo) / Math.max(2, targetTicks - 1));
  const min = Math.max(Math.floor(lo / step) * step, Math.min(...v) >= 0 ? 0 : -Infinity), max = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let t = min; t <= max + step / 2; t += step) ticks.push(+t.toPrecision(12));
  return { min, max, ticks };
}
