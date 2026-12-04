"use client";
import Link from "next/link";
import { useApp, PHASES } from "@/lib/context";

interface CompactStepperProps {
  moduleMetrics: { metric: string; label: string }[];
}

export function CompactStepper({ moduleMetrics }: CompactStepperProps) {
  const { currentPhase } = useApp();
  const currentPhaseIndex = PHASES.findIndex(p => p.id === currentPhase);
  const stepperModules = PHASES.slice(0, 6);

  return (
    <div style={{
      display: "flex",
      alignItems: "center",
      gap: 2,
      padding: "6px 12px",
      background: "var(--bg-secondary)",
      borderRadius: 8,
      height: 40,
      overflow: "hidden",
    }}>
      {stepperModules.map((phase, idx) => {
        const isDone = idx < currentPhaseIndex;
        const isActive = idx === currentPhaseIndex;
        const m = moduleMetrics[idx] || { metric: "—", label: "—" };
        const pillBg = isDone ? "var(--success)" : isActive ? "var(--accent)" : "var(--bg-hover)";
        const pillColor = isDone || isActive ? "#fff" : "var(--text-muted)";

        return (
          <Link
            key={phase.id}
            href={phase.slug}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "4px 10px",
              borderRadius: 6,
              textDecoration: "none",
              flex: 1,
              minWidth: 0,
              background: isActive ? "rgba(30,95,160,0.08)" : "transparent",
              transition: "background 0.15s ease",
            }}
          >
            <span style={{
              width: 18,
              height: 18,
              borderRadius: "50%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 9,
              fontWeight: 700,
              background: pillBg,
              color: pillColor,
              flexShrink: 0,
            }}>
              {phase.step}
            </span>
            <span style={{
              fontSize: 10,
              fontWeight: isActive ? 600 : 400,
              color: isDone || isActive ? "var(--text-primary)" : "var(--text-muted)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}>
              {phase.label}
            </span>
            <span style={{
              fontSize: 11,
              fontWeight: 700,
              color: "var(--text-primary)",
              fontFeatureSettings: '"tnum"',
              marginLeft: "auto",
              flexShrink: 0,
            }}>
              {m.metric}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
