"use client";

interface SegmentedToggleProps<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  size?: "sm" | "md";
}

export function SegmentedToggle<T extends string>({ options, value, onChange, size = "md" }: SegmentedToggleProps<T>) {
  const pad = size === "sm" ? "5px 14px" : "6px 18px";
  const fontSize = size === "sm" ? 11 : 12;

  return (
    <div className="segmented-toggle">
      {options.map(opt => (
        <button
          key={opt.value}
          className={`segmented-toggle-item${opt.value === value ? " active" : ""}`}
          onClick={() => onChange(opt.value)}
          style={{ padding: pad, fontSize }}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
