export function ShareBar({ pct, width = 80 }: { pct: number; width?: number }) {
  const v = pct ?? 0;
  const fillW = Math.min((v / 100) * width, width);
  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <svg width={width} height={8} style={{ verticalAlign: "middle", display: "inline-block" }}>
        <rect x={0} y={0} width={width} height={8} fill="var(--bg-secondary)" rx={2} />
        <rect x={0} y={0} width={fillW} height={8} fill="var(--accent)" rx={2} />
      </svg>
      <span style={{ fontSize: 11, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums", minWidth: 36 }}>
        {v.toFixed(1)}%
      </span>
    </div>
  );
}
