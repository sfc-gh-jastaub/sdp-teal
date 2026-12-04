"use client";

// EPM-style borderless filter chips
// Reads as sentence fragments: "Entity: All ▾" "Version: Forecast ▾"
// Changing a chip re-renders the page in place (React state, no reload)

export interface FilterChip {
  key: string;
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}

interface FilterChipsProps {
  chips: FilterChip[];
}

export function FilterChips({ chips }: FilterChipsProps) {
  return (
    <div style={{ display: "flex", gap: 16, flexWrap: "wrap", padding: "8px 0" }}>
      {chips.map((chip) => (
        <div key={chip.key} style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
          <span style={{ fontSize: 12, color: "var(--text-muted)", marginRight: 4 }}>{chip.label}:</span>
          <select
            value={chip.value}
            onChange={(e) => chip.onChange(e.target.value)}
            style={{
              appearance: "none",
              background: "none",
              border: "none",
              fontSize: 12,
              fontWeight: 500,
              color: "var(--text-primary)",
              cursor: "pointer",
              paddingRight: 14,
              outline: "none",
            }}
          >
            {chip.options.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
          <span style={{ position: "absolute", right: 0, pointerEvents: "none", fontSize: 10, color: "var(--text-muted)" }}>▾</span>
        </div>
      ))}
    </div>
  );
}
