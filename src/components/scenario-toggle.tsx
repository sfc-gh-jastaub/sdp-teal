"use client";
import { usePlanning } from "@/lib/planning-context";

const SCENARIO_OPTIONS = [
  { id: 3, label: "Q3 Reforecast" },
  { id: 4, label: "AOP" },
  { id: 5, label: "Prior Year" },
  { id: 6, label: "Q2 Reforecast" },
];

export function ScenarioToggle() {
  const { selectedVersion, setSelectedVersion } = usePlanning();

  return (
    <div style={{ display: "flex", gap: 0, background: "var(--bg-secondary)", borderRadius: 8, padding: 3, width: "fit-content" }}>
      {SCENARIO_OPTIONS.map((opt) => {
        const active = selectedVersion === opt.id;
        return (
          <button
            key={opt.id}
            onClick={() => setSelectedVersion(opt.id)}
            style={{
              padding: "6px 16px",
              fontSize: 12,
              fontWeight: active ? 600 : 400,
              color: active ? "#fff" : "var(--text-secondary)",
              background: active ? "var(--accent)" : "transparent",
              border: "none",
              borderRadius: 6,
              cursor: "pointer",
              transition: "all 0.2s ease",
              whiteSpace: "nowrap",
              letterSpacing: "0.01em",
            }}
          >
            {active ? "◉ " : "○ "}{opt.label}
          </button>
        );
      })}
    </div>
  );
}
