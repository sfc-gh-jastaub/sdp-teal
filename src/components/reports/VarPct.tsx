export function VarPct({ value, isExpense = false, neutralThreshold = 2, warnThreshold = 5 }: { value: number; isExpense?: boolean; neutralThreshold?: number; warnThreshold?: number }) {
  const v = value ?? 0;
  const isGood = isExpense ? v <= 0 : v >= 0;
  const abs = Math.abs(v);
  const color = abs < neutralThreshold ? "var(--text-muted)"
    : abs < warnThreshold ? (isGood ? "var(--success)" : "var(--warning)")
    : (isGood ? "var(--success)" : "var(--error)");
  const arrow = v > 0.05 ? "\u25b2" : v < -0.05 ? "\u25bc" : "\u25cf";
  return (
    <span style={{ color, fontSize: 12, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 2 }}>
      <span style={{ fontSize: 10 }}>{arrow}</span>
      {abs.toFixed(1)}%
    </span>
  );
}
