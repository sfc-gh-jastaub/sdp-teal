export function BulletBar({ actual, plan, isExpense = false, width = 100, height = 14 }: { actual: number; plan: number; isExpense?: boolean; width?: number; height?: number }) {
  const max = Math.max(Math.abs(actual), Math.abs(plan)) * 1.15 || 1;
  const planW = Math.min((Math.abs(plan) / max) * (width - 2), width - 2);
  const actualW = Math.min((Math.abs(actual) / max) * (width - 2), width - 2);
  const isGood = isExpense ? actual <= plan : actual >= plan;
  return (
    <svg width={width} height={height} style={{ verticalAlign: "middle", display: "inline-block" }}>
      <rect x={1} y={height * 0.25} width={planW} height={height * 0.5} fill="var(--bg-secondary)" rx={1} />
      <rect x={1} y={height * 0.35} width={actualW} height={height * 0.3} fill={isGood ? "var(--success)" : "var(--error)"} rx={1} />
      <rect x={planW} y={0} width={2} height={height} fill="var(--text-primary)" />
    </svg>
  );
}
