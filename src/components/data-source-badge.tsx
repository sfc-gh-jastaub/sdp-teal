"use client";

type DataSource = "SEED" | "MANUAL" | "CALCULATED" | "AI_ACCEPTED";

const COLORS: Record<DataSource, string> = {
  SEED: "rgba(100,116,139,0.7)",
  MANUAL: "rgba(59,130,246,0.7)",
  CALCULATED: "rgba(16,185,129,0.7)",
  AI_ACCEPTED: "rgba(139,92,246,0.7)",
};

const LABELS: Record<DataSource, string> = {
  SEED: "Seed",
  MANUAL: "Manual",
  CALCULATED: "Calc",
  AI_ACCEPTED: "AI",
};

// Only MANUAL and AI_ACCEPTED show by default.
// SEED and CALCULATED appear on hover.
const ALWAYS_VISIBLE: Set<DataSource> = new Set(["MANUAL", "AI_ACCEPTED"]);

export default function DataSourceBadge({ source }: { source?: DataSource }) {
  if (!source) return null;
  const bg = COLORS[source] || COLORS.CALCULATED;
  const label = LABELS[source] || source;
  const alwaysVisible = ALWAYS_VISIBLE.has(source);
  return (
    <span
      style={{
        position: "absolute",
        bottom: 1,
        right: 2,
        fontSize: 8,
        lineHeight: "12px",
        padding: "0 3px",
        borderRadius: 3,
        background: bg,
        color: "#fff",
        fontWeight: 600,
        letterSpacing: "0.02em",
        pointerEvents: "none",
        opacity: alwaysVisible ? 1 : 0,
        transition: "opacity 0.15s",
      }}
    >
      {label}
      {!alwaysVisible && (
        <style>{`td:hover > span[style*="bottom: 1"] { opacity: 1 !important; }`}</style>
      )}
    </span>
  );
}
