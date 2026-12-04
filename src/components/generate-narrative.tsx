"use client";
import { useState } from "react";
import { Sparkles, Copy, Check } from "lucide-react";
import { AgentProposal } from "@/components/agent-panel";
import { apiFetch } from "@/lib/api-fetch";

interface GenerateNarrativeProps {
  phase: string;
  phaseName: string;
  proposals: AgentProposal[];
}

function renderFormattedNarrative(text: string) {
  const lines = text.split("\n");
  const elements: React.ReactNode[] = [];

  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) {
      elements.push(<div key={i} style={{ height: 8 }} />);
    } else if (trimmed.startsWith("## ")) {
      elements.push(
        <div key={i} style={{
          fontSize: 12,
          fontWeight: 700,
          color: "var(--text-primary)",
          marginTop: i > 0 ? 14 : 0,
          marginBottom: 6,
          paddingBottom: 4,
          borderBottom: "1px solid var(--bg-card-border)",
          display: "flex",
          alignItems: "center",
          gap: 6,
        }}>
          <span style={{ width: 3, height: 14, background: "var(--accent)", borderRadius: 2, display: "inline-block" }} />
          {trimmed.replace("## ", "")}
        </div>
      );
    } else if (trimmed.startsWith("• ") || trimmed.startsWith("- ")) {
      const content = trimmed.replace(/^[•\-]\s*/, "");
      const hasHighlight = content.includes("(net impact:") || content.includes("+USD");
      elements.push(
        <div key={i} style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 8,
          paddingLeft: 8,
          marginBottom: 3,
        }}>
          <span style={{
            width: 5,
            height: 5,
            minWidth: 5,
            borderRadius: "50%",
            background: hasHighlight ? "#10b981" : "var(--accent)",
            marginTop: 5,
          }} />
          <span style={{
            fontSize: 11,
            lineHeight: 1.6,
            color: hasHighlight ? "#10b981" : "var(--text-secondary)",
            fontWeight: hasHighlight ? 600 : 400,
          }}>
            {content}
          </span>
        </div>
      );
    } else {
      elements.push(
        <p key={i} style={{ fontSize: 11, lineHeight: 1.7, color: "var(--text-secondary)", margin: "2px 0" }}>
          {trimmed}
        </p>
      );
    }
  });

  return elements;
}

export function GenerateNarrative({ phase, phaseName, proposals }: GenerateNarrativeProps) {
  const [generated, setGenerated] = useState(false);
  const [text, setText] = useState("");
  const [displayedText, setDisplayedText] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const data = await apiFetch<any>(`/api/narrative?phase=${phase}&type=closing`);

      const accepted = proposals.filter(p => p.status === "accepted");
      const rejected = proposals.filter(p => p.status === "rejected");

      let narrative = data?.narrative || "";
      narrative += `\n\n## Session Activity\n`;
      narrative += `• ${accepted.length} agent proposal(s) accepted`;
      if (accepted.length > 0) {
        const totalImpact = accepted.reduce((s, p) => s + (p.proposed_value - p.current_value), 0);
        narrative += ` (net impact: +USD ${totalImpact.toFixed(0)}M)`;
      }
      narrative += `\n• ${rejected.length} proposal(s) rejected`;
      narrative += `\n• ${proposals.filter(p => p.status === "pending").length} pending review`;

      if (data.signals && data.signals.length > 0) {
        narrative += `\n\n## Market Signals Consumed\n`;
        data.signals.forEach((s: { title: string }) => {
          narrative += `• ${s.title}\n`;
        });
      }

      setText(narrative);
      setGenerated(true);
      setLoading(false);

      let idx = 0;
      const interval = setInterval(() => {
        idx += 4;
        if (idx >= narrative.length) {
          setDisplayedText(narrative);
          clearInterval(interval);
        } else {
          setDisplayedText(narrative.slice(0, idx));
        }
      }, 6);
    } catch {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!generated) {
    return (
      <div
        className="card"
        style={{
          marginTop: 20,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          cursor: "pointer",
          border: "1px dashed var(--bg-card-border)",
        }}
        onClick={!loading ? handleGenerate : undefined}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Sparkles size={14} style={{ color: "var(--accent)" }} />
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>Generate Handover Narrative</span>
          </div>
          <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
            Summarize changes, agent decisions & market signals for the next phase owner
          </p>
        </div>
        <button
          className="btn-primary"
          onClick={(e) => { e.stopPropagation(); handleGenerate(); }}
          disabled={loading}
          style={{ padding: "8px 16px", fontSize: 12, opacity: loading ? 0.5 : 1 }}
        >
          {loading ? "Generating..." : "Generate"}
        </button>
      </div>
    );
  }

  const isComplete = displayedText.length >= text.length;

  return (
    <div className="card" style={{ marginTop: 20, position: "relative", overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 3,
          background: "linear-gradient(90deg, #a855f7, var(--accent), #a855f7)",
          backgroundSize: "200% 100%",
          animation: "shimmer 2s linear infinite",
        }}
      />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Sparkles size={14} style={{ color: "#a855f7" }} />
          <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>Handover Narrative — {phaseName}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            onClick={handleCopy}
            style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 10, padding: "4px 8px", borderRadius: 6, background: "var(--bg-hover)", border: "1px solid var(--bg-card-border)", color: "var(--text-secondary)", cursor: "pointer" }}
          >
            {copied ? <Check size={10} /> : <Copy size={10} />}
            {copied ? "Copied" : "Copy"}
          </button>
          <span style={{ fontSize: 9, padding: "3px 6px", borderRadius: 8, background: "var(--bg-primary)", color: "var(--text-muted)" }}>Cortex AI Complete</span>
        </div>
      </div>
      {isComplete ? (
        <div>{renderFormattedNarrative(text)}</div>
      ) : (
        <pre style={{ fontSize: 11, lineHeight: 1.7, color: "var(--text-secondary)", whiteSpace: "pre-wrap", fontFamily: "inherit", margin: 0 }}>
          {displayedText}
          <span style={{ opacity: 0.5 }}>▌</span>
        </pre>
      )}
      {isComplete && (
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
