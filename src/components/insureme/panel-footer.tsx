"use client";
// "evaluated as OUTREACH_ANALYST · 486 ms" — under each InsureMe data block: the query ran as the
// app's role, under its masking and consent policies. Caption size, like the original's footers.
import type { Meta } from "@/lib/insureme/client";

export function PanelFooter({ meta, note, error }: { meta?: Meta; note?: string; error?: string }) {
  if (error) {
    return <div style={{ marginTop: "var(--space-3)", font: "var(--font-caption)", color: "var(--error)" }}>Couldn&apos;t load: {error}</div>;
  }
  if (!meta) return null;
  return (
    <div
      title={`Evaluated ${new Date(meta.evaluatedAt).toLocaleTimeString("en-SG")}`}
      style={{ marginTop: "var(--space-3)", display: "flex", alignItems: "center", gap: 6, font: "var(--font-caption)", color: "var(--text-muted)", fontFeatureSettings: '"tnum"' }}
    >
      <span style={{ width: 6, height: 6, borderRadius: 3, background: "var(--success)", flexShrink: 0 }} />
      <span>
        evaluated as <span style={{ fontWeight: 600 }}>{meta.role}</span> · {meta.ms.toLocaleString("en-SG")} ms{note ? ` · ${note}` : ""}
      </span>
    </div>
  );
}
