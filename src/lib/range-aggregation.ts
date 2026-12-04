// Extracted to separate module to avoid SWC minifier TDZ bug with nested loop variable shadowing
export interface RangeAggResult {
  count: number;
  sum: number;
  avg: number;
  min: number;
  max: number;
}

export function computeRangeAgg(
  rows: { values: Record<string, number> }[],
  periodKeys: string[],
  startRow: number,
  endRow: number,
  startCol: number,
  endCol: number,
): RangeAggResult | null {
  const vals: number[] = [];
  let r = startRow;
  while (r <= endRow) {
    const row = rows[r];
    if (row) {
      let c = startCol;
      while (c <= endCol) {
        const key = periodKeys[c];
        if (key !== undefined) {
          const v = row.values[key];
          if (v !== undefined && v !== null) vals.push(v);
        }
        c++;
      }
    }
    r++;
  }
  if (vals.length < 2) return null;
  const sum = vals.reduce((a, b) => a + b, 0);
  return { count: vals.length, sum, avg: sum / vals.length, min: Math.min(...vals), max: Math.max(...vals) };
}
