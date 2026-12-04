export function IbcsBar({ compareValue, currentValue, maxAbs, barMaxWidth = 120 }: { compareValue: number; currentValue: number; maxAbs: number; barMaxWidth?: number }) {
  const scale = maxAbs > 0 ? barMaxWidth / maxAbs : 1;
  const cx = barMaxWidth;
  const bar = (value: number, fill: string, y: number, h: number) => {
    const w = Math.min(Math.abs(value) * scale, barMaxWidth);
    return value >= 0
      ? <rect x={cx} y={y} width={w} height={h} fill={fill} rx={1} />
      : <rect x={cx - w} y={y} width={w} height={h} fill={fill} rx={1} />;
  };
  return (
    <svg width={barMaxWidth * 2 + 40} height={18} style={{ verticalAlign: "middle", display: "block" }}>
      <line x1={cx} y1={0} x2={cx} y2={18} stroke="var(--bg-card-border)" strokeWidth={1} />
      {bar(compareValue, "#9CA3AF" /* IBCS standard grey — intentional hardcode per IBCS notation */, 3, 12)}
      {bar(currentValue, "var(--text-primary)", 5, 8)}
    </svg>
  );
}
