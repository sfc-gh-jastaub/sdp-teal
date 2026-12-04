export function VarianceBar({ value, maxAbs, width = 80 }: { value: number; maxAbs: number; width?: number }) {
  if (maxAbs === 0) return <svg width={width} height={12} />;
  const pct = Math.min(Math.abs(value) / maxAbs, 1);
  const barW = Math.max(pct * (width / 2 - 2), 1);
  const cx = width / 2;
  return (
    <svg width={width} height={12} style={{ verticalAlign: "middle", display: "inline-block" }}>
      <line x1={cx} y1={0} x2={cx} y2={12} stroke="var(--bg-card-border)" strokeWidth="1" />
      {value >= 0
        ? <rect x={cx + 1} y={2} width={barW} height={8} fill="var(--success)" opacity={0.8} rx={1} />
        : <rect x={cx - barW - 1} y={2} width={barW} height={8} fill="var(--error)" opacity={0.8} rx={1} />}
    </svg>
  );
}
