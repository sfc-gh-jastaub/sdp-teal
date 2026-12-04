"use client";
import { useState, useEffect } from "react";
import { Sparkles, ExternalLink, ChevronDown, ChevronUp } from "lucide-react";

interface MarketSignal {
  title: string;
  source: string;
  excerpt?: string;
}

interface PlanNarrativeProps {
  phase: string;
  narrative: string;
  signals: MarketSignal[];
}

// Inline metric pills: detect patterns like USD 2.06B, +3.2%, USD 1.4B, -5.8%
// and render them as styled pills within narrative text
function renderWithMetricPills(text: string) {
  const metricRegex = /([GBP$£][\d,.]+[BMK]?|[+-]?\d+\.?\d*%|EUR\s*[\d,.]+[BMK]?|USD\s*[\d,.]+[BMK]?)/g;
  const parts = text.split(metricRegex);
  return parts.map((part, i) => {
    if (metricRegex.test(part)) {
      metricRegex.lastIndex = 0; // reset regex state
      const isPositive = part.startsWith("+") || (!part.startsWith("-") && !part.includes("-"));
      return (
        <span key={i} style={{
          display: "inline-flex", alignItems: "center", gap: 3,
          background: "var(--bg-hover)", borderRadius: 10,
          padding: "1px 7px", fontSize: 11, fontWeight: 600,
          color: "var(--accent)", fontFeatureSettings: '"tnum"',
          margin: "0 2px",
        }}>
          {part}
          <span style={{ fontSize: 9 }}>{isPositive ? "↗" : "↘"}</span>
        </span>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export function PlanNarrative({ phase, narrative, signals }: PlanNarrativeProps) {
  const [visible, setVisible] = useState(false);
  const [displayedText, setDisplayedText] = useState("");
  const [expandedSignal, setExpandedSignal] = useState<number | null>(null);

  useEffect(() => {
    setVisible(true);
    let idx = 0;
    const interval = setInterval(() => {
      idx += 3;
      if (idx >= narrative.length) {
        setDisplayedText(narrative);
        clearInterval(interval);
      } else {
        setDisplayedText(narrative.slice(0, idx));
      }
    }, 8);
    return () => clearInterval(interval);
  }, [narrative]);

  return (
    <div
      className="card"
      style={{
        marginBottom: 16,
        position: "relative",
        overflow: "hidden",
        opacity: visible ? 1 : 0,
        transition: "opacity 0.5s ease",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 3,
          background: "linear-gradient(90deg, var(--accent), #a855f7, var(--accent))",
          backgroundSize: "200% 100%",
          animation: "shimmer 2s linear infinite",
        }}
      />
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <Sparkles size={16} style={{ color: "var(--accent)" }} />
        <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>AI Planning Brief</span>
        <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 10, background: "var(--bg-hover)", color: "var(--text-muted)" }}>Cortex AI Complete</span>
      </div>
      <p style={{ fontSize: 12, lineHeight: 1.7, color: "var(--text-secondary)", whiteSpace: "pre-line" }}>
        {renderWithMetricPills(displayedText)}
        {displayedText.length < narrative.length && <span style={{ opacity: 0.5 }}>▌</span>}
      </p>
      {signals.length > 0 && displayedText.length >= narrative.length && (
        <div style={{ marginTop: 12 }}>
          <span style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block", marginBottom: 6 }}>Market Intelligence:</span>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {signals.map((s, i) => (
              <div key={i}>
                <button
                  onClick={() => setExpandedSignal(expandedSignal === i ? null : i)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                    fontSize: 10,
                    padding: "4px 10px",
                    borderRadius: 6,
                    background: expandedSignal === i ? "rgba(41,181,232,0.1)" : "var(--bg-primary)",
                    border: expandedSignal === i ? "1px solid var(--accent)" : "1px solid var(--bg-card-border)",
                    color: expandedSignal === i ? "var(--accent)" : "var(--text-secondary)",
                    cursor: "pointer",
                    transition: "all 0.15s",
                  }}
                >
                  <ExternalLink size={9} />
                  {s.title}
                  <span style={{ color: "var(--text-muted)" }}>({s.source})</span>
                  {expandedSignal === i ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
                </button>
                {expandedSignal === i && s.excerpt && (
                  <div style={{
                    marginTop: 4,
                    marginLeft: 12,
                    padding: "8px 12px",
                    background: "var(--bg-primary)",
                    border: "1px solid var(--bg-card-border)",
                    borderLeft: "3px solid var(--accent)",
                    borderRadius: "0 6px 6px 0",
                    fontSize: 11,
                    lineHeight: 1.6,
                    color: "var(--text-secondary)",
                  }}>
                    {s.excerpt}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {displayedText.length >= narrative.length && (
        <div style={{ marginTop: 12, display: "flex", justifyContent: "flex-end" }}>
          <button
            className="btn-ghost"
            onClick={() => {}}
            style={{ fontSize: 11, display: "flex", alignItems: "center", gap: 4 }}
          >
            Push to Scenario →
          </button>
        </div>
      )}
    </div>
  );
}
