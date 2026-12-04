"use client";

// Small building blocks shared by the Teal screens, on top of the InsureMe kit (components/insureme/ui).
import type { CSSProperties, ReactNode } from "react";
import { ArrowRight, Car, Fuel, ShieldCheck, type LucideIcon } from "lucide-react";
import { Pill } from "@/components/insureme/ui";
import type { Business, Level } from "@/lib/teal/types";

export const BIZ_ICON: Record<Business["icon"], LucideIcon> = { shield: ShieldCheck, car: Car, fuel: Fuel };

export function BizIcon({ biz, size = 18 }: { biz: Business; size?: number }) {
  const Icon = BIZ_ICON[biz.icon];
  return <Icon size={size} />;
}

/** Caption over value, as on the original scenario outcome cards. */
export function Figure({ label, value, sub, tone, align = "left" }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "bad" | "good" | "accent"; align?: "left" | "right" }) {
  const color = tone === "bad" ? "var(--color-unfavorable)" : tone === "good" ? "var(--color-favorable)" : tone === "accent" ? "var(--accent)" : "var(--text-primary)";
  return (
    <div style={{ minWidth: 0, textAlign: align }}>
      <div style={{ font: "var(--font-caption)", textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>{label}</div>
      <div style={{ font: "var(--font-subheading)", color, marginTop: 2, fontFeatureSettings: '"tnum"' }}>{value}</div>
      {sub != null && <div style={{ font: "var(--font-caption)", color: "var(--text-muted)", marginTop: 1 }}>{sub}</div>}
    </div>
  );
}

const LEVEL_TONE: Record<Level, "bad" | "warn" | "info"> = { L3: "bad", L2: "warn", L1: "info" };
export function LevelPill({ level }: { level: Level }) {
  return <Pill label={level} tone={LEVEL_TONE[level] as never} />;
}

/** Trigger → effect → cost of doing nothing, as one strip of three boxes. */
export function FlowStrip({ steps }: { steps: { label: string; text: ReactNode; tone?: "bad" }[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: steps.map(() => "minmax(0, 1fr)").join(" 20px "), alignItems: "stretch", gap: 8 }}>
      {steps.map((step, i) => [
        <div key={step.label} style={{ padding: "var(--space-3) var(--space-4)", borderRadius: "var(--radius-sm)", background: step.tone === "bad" ? "rgba(216,69,60,0.06)" : "var(--bg-secondary)", border: "1px solid var(--bg-card-border)" }}>
          <div style={{ font: "var(--font-caption)", textTransform: "uppercase", letterSpacing: "0.06em", color: step.tone === "bad" ? "var(--color-unfavorable)" : "var(--text-muted)" }}>{step.label}</div>
          <div style={{ fontSize: 13, fontWeight: 500, lineHeight: 1.5, color: "var(--text-primary)", marginTop: 4 }}>{step.text}</div>
        </div>,
        i < steps.length - 1 ? <div key={`a${i}`} style={{ display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)" }}><ArrowRight size={16} /></div> : null,
      ])}
    </div>
  );
}

/** Thin horizontal bar for counts in a table. */
export function ThinBar({ value, max, tone = "accent" }: { value: number; max: number; tone?: "accent" | "danger" }) {
  return (
    <div style={{ height: 7, borderRadius: 999, background: tone === "danger" ? "rgba(216,69,60,0.10)" : "var(--bg-secondary)", overflow: "hidden" }}>
      <div style={{ width: `${Math.max(value > 0 ? 6 : 0, (value / Math.max(max, 1)) * 100)}%`, height: "100%", background: tone === "danger" ? "var(--error)" : "var(--accent)" }} />
    </div>
  );
}

export const selectStyle: CSSProperties = { minWidth: 200, padding: "4px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--bg-card-border)", background: "var(--bg-card)", color: "var(--text-primary)", fontSize: 11, fontWeight: 600 };

/** Count up to a target over ~0.9 s (setInterval: rAF never fires in a hidden tab). */
export function countUpTimer(target: number, set: (n: number) => void, ms = 900) {
  const started = Date.now();
  const timer = window.setInterval(() => {
    const progress = Math.min((Date.now() - started) / ms, 1);
    set(Math.round(target * (1 - (1 - progress) * (1 - progress))));
    if (progress >= 1) window.clearInterval(timer);
  }, 30);
  return () => window.clearInterval(timer);
}
