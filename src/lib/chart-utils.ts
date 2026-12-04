// Shared chart helpers (library-agnostic). Adapted from Workforce Planning Studio.

/** Abbreviate a numeric tick with K/M/B. */
export function formatTick(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

/**
 * Pixel width a Y-axis needs so tick labels never clip.
 * Measures the widest formatted label with Canvas 2D; estimates on SSR.
 */
export function getYAxisWidth(
  data: Record<string, unknown>[],
  keys: string | string[],
  format: (v: number) => string = formatTick,
  fontSize = 11,
): number {
  const ks = Array.isArray(keys) ? keys : [keys];
  let widest = "0";
  for (const row of data) {
    for (const k of ks) {
      const raw = row[k];
      const vals = Array.isArray(raw) ? raw : [raw];
      for (const v of vals) {
        const n = Number(v);
        if (!Number.isFinite(n)) continue;
        const label = format(n);
        if (label.length > widest.length) widest = label;
      }
    }
  }
  if (typeof document !== "undefined") {
    try {
      const ctx = document.createElement("canvas").getContext("2d");
      if (ctx) {
        ctx.font = `${fontSize}px Inter, sans-serif`;
        return Math.max(40, Math.ceil(ctx.measureText(widest).width) + 28);
      }
    } catch {
      // canvas unavailable — fall through to estimate
    }
  }
  return Math.max(40, widest.length * 7 + 28);
}

/**
 * Efficient frontier: points not dominated by any other point.
 * Default: lower x (cost/risk) and higher y (value) are better.
 */
export function paretoFrontier<T extends { x: number; y: number }>(
  points: T[],
  opts: { minimizeX?: boolean; maximizeY?: boolean } = {},
): T[] {
  const { minimizeX = true, maximizeY = true } = opts;
  const sx = minimizeX ? 1 : -1;
  const sy = maximizeY ? 1 : -1;
  const sorted = [...points].sort((a, b) => sx * (a.x - b.x) || sy * (b.y - a.y));
  const out: T[] = [];
  let best = -Infinity;
  for (const p of sorted) {
    if (sy * p.y > best) { out.push(p); best = sy * p.y; }
  }
  return out;
}
