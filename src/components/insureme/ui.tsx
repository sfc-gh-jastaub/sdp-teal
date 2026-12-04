"use client";

// Shared building blocks for the InsureMe screens, built on the SDP template's own primitives
// (SDP Configurator 5.0 golden master: app-template/src/app/_industry-template/page.tsx, ChartCard,
// globals.css) so every InsureMe page reads like an original module page:
//   PageHeader -> [StageRail] -> KpiRow of KpiCards -> AiInsight (AI-written text only)
//   -> Section cards (the ChartCard header: 14/600 title, 11px muted subtitle) -> tables -> actions.
// Spacing: Stack / Grid / KpiRow put var(--space-5) between blocks; cards are `.card`.
// Colours are tokens; the agent's colour is the AI presence layer's --ai-spark.
// Buttons: className "btn-primary" / "btn-ghost" with no size overrides.
import type { CSSProperties, ReactNode } from "react";
import { LineageButton } from "@/components/lineage/lineage-panel";

export const GAP = "var(--space-5)";
export const AGENT_COLOR = "var(--ai-spark)";

/** Vertical page body: one var(--space-5) between blocks, as on the template pages. */
export function Stack({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ display: "flex", flexDirection: "column", gap: GAP, ...style }}>{children}</div>;
}

/** Side-by-side cards with the template gap. */
export function Grid({ cols, children, align = "start", style }: { cols: string; children: ReactNode; align?: "start" | "stretch"; style?: CSSProperties }) {
  return <div style={{ display: "grid", gridTemplateColumns: cols, gap: GAP, alignItems: align, ...style }}>{children}</div>;
}

/** Template KPI row: equal columns of KpiCards. */
export function KpiRow({ cols = 4, children }: { cols?: number; children: ReactNode }) {
  return <Grid cols={`repeat(${cols}, minmax(0, 1fr))`} align="stretch">{children}</Grid>;
}

/**
 * `.card` with the ChartCard header (14/600 title, 11px muted subtitle, controls on the right), so
 * cards and charts on a page share one header style. `lineage` adds the Data · Source · SQL button
 * for figures a ChartCard or KpiCard doesn't already trace. `flush` removes the padding for
 * edge-to-edge tables.
 */
export function Section({ title, subtitle, right, lineage, children, style, flush }: {
  title?: ReactNode; subtitle?: ReactNode; right?: ReactNode; lineage?: string; children?: ReactNode; style?: CSSProperties; flush?: boolean;
}) {
  return (
    <div className="card" style={{ minWidth: 0, ...(flush ? { padding: 0, overflow: "hidden" } : {}), ...style }}>
      {title != null && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "var(--space-3)", marginBottom: "var(--space-3)", ...(flush ? { padding: "var(--space-5) var(--space-4) 0" } : {}) }}>
          <div style={{ minWidth: 0 }}>
            <h3 style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>{title}</h3>
            {subtitle != null && <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>{subtitle}</p>}
          </div>
          {(right != null || lineage) && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
              {right}
              {lineage && <LineageButton size={22} title={typeof title === "string" ? title : "Figures"} lineage={lineage} data={{ label: typeof title === "string" ? title : "Figures" }} />}
            </div>
          )}
        </div>
      )}
      {children}
    </div>
  );
}

/** The template AI insight card ("✦ … — AI Insight"). Only for text an AI model or agent wrote. */
export function AiInsight({ label, right, children, recommended }: { label: string; right?: ReactNode; children: ReactNode; recommended?: ReactNode }) {
  return (
    <div className="insight-card" style={{ background: "var(--bg-card)", borderRadius: "var(--radius-md)", padding: "16px 20px", borderLeft: "3px solid var(--accent)", boxShadow: "var(--shadow-sm)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <span style={{ background: "var(--ai-gradient)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", fontSize: 13, fontWeight: 700 }}>✦ {label}</span>
        {right != null && <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6 }}>{right}</span>}
      </div>
      <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>{children}</div>
      {recommended != null && (
        <div style={{ marginTop: 10, padding: "8px 14px", background: "rgba(30,95,160,0.04)", borderRadius: "var(--radius-sm)", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)", flexShrink: 0 }}>Recommended:</span>
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{recommended}</span>
        </div>
      )}
    </div>
  );
}

/** Inline metric badge inside insight text (template pill). */
export function MetricPill({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "bad" }) {
  const bad = tone === "bad";
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 3, background: bad ? "rgba(216,69,60,0.08)" : "var(--bg-hover)", borderRadius: 12, padding: "1px 8px", fontSize: 11, fontWeight: 600, color: bad ? "var(--error)" : "var(--accent)", fontFeatureSettings: '"tnum"' }}>
      {children}
    </span>
  );
}

// Tables: the template what-if table (caption headers, token padding, .table-row-hover rows).
export const th: CSSProperties = { padding: "var(--space-3) var(--space-4)", textAlign: "left", font: "var(--font-caption)", textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" };
export const thRight: CSSProperties = { ...th, textAlign: "right" };
export const td: CSSProperties = { padding: "var(--space-2) var(--space-4)", fontSize: 12, color: "var(--text-secondary)", verticalAlign: "top" };
export const tdRight: CSSProperties = { ...td, textAlign: "right", fontFeatureSettings: '"tnum"' };
export const theadRow: CSSProperties = { borderBottom: "2px solid var(--bg-card-border)" };
export const tbodyRow: CSSProperties = { borderBottom: "1px solid var(--bg-card-border)" };
export const totalRow: CSSProperties = { borderTop: "2px solid var(--bg-card-border)", fontWeight: 700 };

/** Grey label/value chip for secondary facts (original Workflow page). Headline figures go in KpiCards. */
export function StatChip({ label, value, tone }: { label: string; value: ReactNode; tone?: "good" | "bad" | "warn" }) {
  const color = tone === "good" ? "var(--success)" : tone === "bad" ? "var(--error)" : tone === "warn" ? "var(--warning)" : "var(--text-primary)";
  return (
    <span style={{ padding: "6px 12px", background: "var(--bg-secondary)", borderRadius: "var(--radius-sm)", font: "var(--font-caption)", whiteSpace: "nowrap" }}>
      <span style={{ color: "var(--text-muted)" }}>{label}: </span>
      <span style={{ fontWeight: 700, color, fontFeatureSettings: '"tnum"' }}>{value}</span>
    </span>
  );
}

export function ChipRow({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap", ...style }}>{children}</div>;
}

/** "Powered by" chips naming the Snowflake features behind a figure (the original ML health card chip). */
export function PoweredBy({ items }: { items: string[] }) {
  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {items.map((item) => (
        <span key={item} style={{ padding: "4px 8px", background: "rgba(41,181,232,0.08)", borderRadius: 4, fontSize: 9, fontWeight: 600, color: "var(--accent)", whiteSpace: "nowrap" }}>{item}</span>
      ))}
    </div>
  );
}

const PILL_TONES = {
  info: ["var(--accent)", "rgba(30,95,160,0.08)"],
  good: ["var(--success)", "rgba(31,157,99,0.10)"],
  warn: ["var(--warning)", "rgba(217,119,6,0.10)"],
  bad: ["var(--error)", "rgba(216,69,60,0.08)"],
  muted: ["var(--text-muted)", "var(--bg-secondary)"],
  ai: [AGENT_COLOR, "var(--ai-tint)"],
} as const;

/** Status pill, sized like the page-header badge. */
export function Pill({ label, tone = "info" }: { label: string; tone?: keyof typeof PILL_TONES }) {
  const [color, background] = PILL_TONES[tone];
  return <span style={{ fontSize: 10, fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color, background, borderRadius: 10, padding: "2px 8px", whiteSpace: "nowrap" }}>{label}</span>;
}

/** Five-step progress dots: who did each stage (Agent / You) and whether it is done. */
export function StepDots({ steps }: { steps: { label: string; done: boolean; by: "Agent" | "You" }[] }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
      {steps.map((s, i) => (
        <span key={s.label} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          <span title={`${s.label} · ${s.by}${s.done ? " · done" : ""}`} style={{
            display: "inline-flex", alignItems: "center", gap: 4, font: "var(--font-caption)", padding: "2px 7px", borderRadius: 10,
            color: s.done ? (s.by === "Agent" ? AGENT_COLOR : "var(--accent)") : "var(--text-muted)",
            background: s.done ? (s.by === "Agent" ? "var(--ai-tint)" : "rgba(30,95,160,0.08)") : "var(--bg-secondary)",
            fontWeight: s.done ? 600 : 500,
          }}>
            <span style={{ width: 6, height: 6, borderRadius: 3, background: s.done ? "currentColor" : "var(--bg-card-border)" }} />
            {s.label}
          </span>
          {i < steps.length - 1 && <span style={{ color: "var(--bg-card-border)", fontSize: 10 }}>›</span>}
        </span>
      ))}
    </div>
  );
}
