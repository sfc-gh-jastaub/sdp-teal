"use client";

interface Bar100Props {
  /** Value as a percentage (0–100). Values outside the range are clamped. */
  value: number;
  color?: string;
  /** Optional target marker (0–100). */
  target?: number;
  width?: number;
  showValue?: boolean;
  decimals?: number;
}

/** Inline percentage bar for table cells (utilisation, attainment, coverage). */
export function Bar100({ value, color = "var(--chart-1)", target, width = 72, showValue = true, decimals = 0 }: Bar100Props) {
  const v = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  const t = target !== undefined ? Math.min(100, Math.max(0, target)) : undefined;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, verticalAlign: "middle" }}>
      <span style={{ position: "relative", width, height: 6, borderRadius: 3, background: "var(--bg-hover)", overflow: "hidden" }}>
        <span style={{ position: "absolute", inset: 0, width: `${v}%`, background: color, borderRadius: 3, transition: "width var(--transition-normal, 200ms) var(--ease-out, ease-out)" }} />
        {t !== undefined && <span style={{ position: "absolute", top: -1, bottom: -1, left: `calc(${t}% - 1px)`, width: 2, background: "var(--text-primary)", opacity: 0.6 }} />}
      </span>
      {showValue && <span style={{ fontSize: 11, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums", minWidth: 32, textAlign: "right" }}>{value.toFixed(decimals)}%</span>}
    </span>
  );
}
