"use client";

export interface TornadoDatum {
  label: string;
  low: number;
  high: number;
  current: number;
}

/**
 * Sensitivity tornado in the style of the original scenarios page. Bars run from each assumption's
 * lowest to highest outcome around the current value. `lowerIsBetter` (costs) colours the cheaper
 * side green; otherwise (profit) the higher side is green. `format` labels the end values.
 */
export function Tornado({ data, lowerIsBetter = false, format = (value: number) => Math.round(value).toLocaleString("en-SG") }: {
  data: TornadoDatum[]; lowerIsBetter?: boolean; format?: (value: number) => string;
}) {
  const rows = [...data]
    .map((row) => ({ ...row, low: Math.min(row.low, row.high), high: Math.max(row.low, row.high) }))
    .sort((left, right) => (right.high - right.low) - (left.high - left.low));
  const values = rows.flatMap((row) => [row.low, row.high, row.current]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = (max - min) * 0.12 || 1;
  const displayMin = min - pad;
  const displayMax = max + pad;
  const span = displayMax - displayMin || 1;
  const labelWidth = 170;
  const valueWidth = 64;
  const chartWidth = 260;
  const rowHeight = 34;
  const svgWidth = labelWidth + valueWidth * 2 + chartWidth;
  const svgHeight = rows.length * rowHeight + 14;
  const toX = (value: number) => labelWidth + valueWidth + ((value - displayMin) / span) * chartWidth;
  const lowColor = lowerIsBetter ? "var(--color-favorable)" : "var(--color-unfavorable)";
  const highColor = lowerIsBetter ? "var(--color-unfavorable)" : "var(--color-favorable)";

  return (
    <svg width="100%" viewBox={`0 0 ${svgWidth} ${svgHeight}`} preserveAspectRatio="xMidYMid meet">
      <line x1={toX(rows[0]?.current ?? 0)} x2={toX(rows[0]?.current ?? 0)} y1={0} y2={svgHeight} stroke="var(--bg-card-border)" strokeDasharray="4 4" />
      {rows.map((row, index) => {
        const y = index * rowHeight + 6;
        const xLow = toX(row.low);
        const xHigh = toX(row.high);
        const xCurrent = toX(row.current);
        const left = Math.min(xLow, xCurrent);
        const right = Math.max(xHigh, xCurrent);
        const cy = y + 12;
        return (
          <g key={row.label}>
            <text x={labelWidth - 8} y={cy} textAnchor="end" dominantBaseline="middle" fontSize={12} fontWeight={600} fill="var(--text-secondary)">
              {row.label}
            </text>
            <text x={labelWidth + valueWidth - 6} y={cy} textAnchor="end" dominantBaseline="middle" fontSize={10} fontWeight={700} fill={lowColor}>
              {format(row.low)}
            </text>
            <rect x={left} y={y + 3} width={Math.max(3, xCurrent - left)} height={18} rx={4} fill={lowColor} opacity={0.65} />
            <rect x={xCurrent} y={y + 3} width={Math.max(3, right - xCurrent)} height={18} rx={4} fill={highColor} opacity={0.65} />
            <text x={labelWidth + valueWidth + chartWidth + 6} y={cy} dominantBaseline="middle" fontSize={10} fontWeight={700} fill={highColor}>
              {format(row.high)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
