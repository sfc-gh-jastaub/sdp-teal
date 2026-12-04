"use client";
import { useState, useEffect, useMemo, useCallback } from "react";
import { X, Sliders, Play, Save } from "lucide-react";
import { fetchScenarios, computeBlend, blendLocal, Scenario, BlendWeight, BlendedResult } from "@/lib/scenario-engine";
import { apiFetch } from "@/lib/api-fetch";

// ─── INTERFACES ──────────────────────────────────────────────

interface ScenarioBlenderProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyBlend?: (results: BlendedResult[]) => void;
  currency: string;
}

interface SliderState {
  scenario_id: string;
  label: string;
  weight: number;
  enabled: boolean;
}

// ─── HELPERS ─────────────────────────────────────────────────

const compactFmt = new Intl.NumberFormat("en-GB", {
  notation: "compact", compactDisplay: "short", maximumFractionDigits: 1,
});

function fmtVal(v: number, currency: string): string {
  const sym = currency === "GBP" ? "\u00a3" : currency === "USD" ? "$" : currency === "EUR" ? "\u20ac" : currency;
  return `${sym}${compactFmt.format(v)}`;
}

// ─── COMPONENT ───────────────────────────────────────────────

export default function ScenarioBlender({ isOpen, onClose, onApplyBlend, currency }: ScenarioBlenderProps) {
  const [open, setOpen] = useState(false);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [sliders, setSliders] = useState<SliderState[]>([]);
  const [blendResults, setBlendResults] = useState<BlendedResult[]>([]);
  const [blending, setBlending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [blendName, setBlendName] = useState("Custom Blend");

  // Animate in
  useEffect(() => {
    if (isOpen) requestAnimationFrame(() => setOpen(true));
  }, [isOpen]);

  // Load scenarios
  useEffect(() => {
    if (!isOpen) return;
    fetchScenarios().then(sc => {
      setScenarios(sc);
      if (sc.length > 0 && sliders.length === 0) {
        const even = 1 / sc.length;
        setSliders(sc.map(s => ({
          scenario_id: s.id,
          label: s.id.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()),
          weight: Math.round(even * 100) / 100,
          enabled: true,
        })));
      }
    });
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") handleClose(); }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function handleClose() {
    setOpen(false);
    setTimeout(onClose, 300);
  }

  // Normalize weights to sum to 1.0 when a slider changes
  const updateWeight = useCallback((idx: number, newWeight: number) => {
    setSliders(prev => {
      const next = [...prev];
      next[idx] = { ...next[idx], weight: newWeight };

      // Auto-normalize enabled sliders
      const enabled = next.filter(s => s.enabled);
      const total = enabled.reduce((s, w) => s + w.weight, 0);
      if (total > 0 && Math.abs(total - 1.0) > 0.001) {
        const scale = 1.0 / total;
        for (const s of next) {
          if (s.enabled) s.weight = Math.round(s.weight * scale * 100) / 100;
        }
        // Fix rounding drift
        const remaining = 1.0 - next.filter(s => s.enabled && s !== next[idx]).reduce((s, w) => s + w.weight, 0);
        next[idx].weight = Math.round(remaining * 100) / 100;
      }
      return next;
    });
    setBlendResults([]);
  }, []);

  const toggleScenario = useCallback((idx: number) => {
    setSliders(prev => {
      const next = [...prev];
      next[idx] = { ...next[idx], enabled: !next[idx].enabled };
      // Re-normalize enabled
      const enabled = next.filter(s => s.enabled);
      if (enabled.length > 0) {
        const even = 1 / enabled.length;
        for (const s of next) s.weight = s.enabled ? Math.round(even * 100) / 100 : 0;
      }
      return next;
    });
    setBlendResults([]);
  }, []);

  // Total weight
  const totalWeight = useMemo(
    () => sliders.filter(s => s.enabled).reduce((s, w) => s + w.weight, 0),
    [sliders]
  );

  // Preview blend
  async function previewBlend() {
    const weights: BlendWeight[] = sliders
      .filter(s => s.enabled && s.weight > 0)
      .map(s => ({ scenario_id: s.scenario_id, weight: s.weight }));
    if (weights.length === 0) return;

    setBlending(true);
    try {
      const results = await computeBlend(blendName, weights);
      setBlendResults(results);
    } catch (err: any) {
      console.error("[BLEND]", err);
    } finally {
      setBlending(false);
    }
  }

  // Apply blend
  function applyBlend() {
    if (blendResults.length > 0 && onApplyBlend) {
      onApplyBlend(blendResults);
      handleClose();
    }
  }

  // Save blend definition
  async function saveBlend() {
    const weights = sliders
      .filter(s => s.enabled && s.weight > 0)
      .map(s => ({ scenario_id: s.scenario_id, weight: s.weight }));
    if (weights.length === 0) return;

    setSaving(true);
    const blendId = `blend-${Date.now()}`;
    await apiFetch("/api/scenarios/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        blend: { blend_id: blendId, blend_name: blendName, weights },
      }),
    }).catch(() => {});
    setSaving(false);
  }

  // KPI preview from blend results
  const previewKpis = useMemo(() => {
    if (blendResults.length === 0) return null;
    const byAccount = new Map<string, number>();
    for (const r of blendResults) {
      const v = typeof r.blended_value === "string" ? parseFloat(r.blended_value) : (r.blended_value ?? 0);
      byAccount.set(r.account_code, (byAccount.get(r.account_code) ?? 0) + v);
    }
    return {
      revenue: byAccount.get("revenue") ?? 0,
      cogs: byAccount.get("cogs") ?? 0,
      grossProfit: byAccount.get("grossProfit") ?? 0,
      opex: byAccount.get("opex") ?? 0,
    };
  }, [blendResults]);

  if (!isOpen) return null;

  return (
    <div style={S.wrapper}>
      <div style={{ ...S.backdrop, opacity: open ? 1 : 0 }} onClick={handleClose} />
      <div style={{ ...S.panel, transform: open ? "translateX(0)" : "translateX(100%)" }} role="dialog" aria-label="Scenario Blender">

        {/* Header */}
        <div style={S.header}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Sliders size={16} style={{ color: "var(--accent)" }} />
            <div>
              <div style={S.title}>Scenario Blender</div>
              <div style={S.subtitle}>Weighted scenario combination</div>
            </div>
          </div>
          <button style={S.closeBtn} onClick={handleClose} aria-label="Close"><X size={18} /></button>
        </div>

        {/* Blend name */}
        <div style={{ padding: "10px 20px", borderBottom: "1px solid var(--bg-card-border)" }}>
          <input
            value={blendName}
            onChange={e => setBlendName(e.target.value)}
            style={S.nameInput}
            placeholder="Blend name..."
          />
        </div>

        {/* Sliders */}
        <div style={S.body}>
          <div style={S.sectionLabel}>Scenarios ({sliders.filter(s => s.enabled).length} active)</div>

          {sliders.map((s, idx) => (
            <div key={s.scenario_id} style={{ ...S.sliderCard, opacity: s.enabled ? 1 : 0.5 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <input
                  type="checkbox"
                  checked={s.enabled}
                  onChange={() => toggleScenario(idx)}
                  style={{ accentColor: "var(--accent)" }}
                />
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", flex: 1 }}>
                  {s.label}
                </span>
                <span style={{
                  fontSize: 12, fontWeight: 700, color: "var(--accent)",
                  fontFeatureSettings: '"tnum"', minWidth: 40, textAlign: "right",
                }}>
                  {Math.round(s.weight * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0} max={100} step={1}
                value={Math.round(s.weight * 100)}
                onChange={e => updateWeight(idx, parseInt(e.target.value) / 100)}
                disabled={!s.enabled}
                style={{ width: "100%", accentColor: "var(--accent)" }}
              />
            </div>
          ))}

          {/* Weight total indicator */}
          <div style={{
            display: "flex", justifyContent: "space-between", alignItems: "center",
            padding: "8px 12px", marginTop: 8, borderRadius: "var(--radius-sm)",
            background: Math.abs(totalWeight - 1.0) < 0.02 ? "rgba(31,157,99,0.06)" : "rgba(217,119,6,0.06)",
            border: `1px solid ${Math.abs(totalWeight - 1.0) < 0.02 ? "rgba(31,157,99,0.2)" : "rgba(217,119,6,0.2)"}`,
          }}>
            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Total weight</span>
            <span style={{
              fontSize: 13, fontWeight: 700,
              color: Math.abs(totalWeight - 1.0) < 0.02 ? "var(--success)" : "var(--warning)",
            }}>
              {Math.round(totalWeight * 100)}%
            </span>
          </div>

          {/* Preview button */}
          <button onClick={previewBlend} disabled={blending || Math.abs(totalWeight - 1.0) > 0.02} style={S.previewBtn}>
            <Play size={12} />
            {blending ? "Computing..." : "Preview Blend"}
          </button>

          {/* KPI preview */}
          {previewKpis && (
            <div style={{ marginTop: 16 }}>
              <div style={S.sectionLabel}>Blended KPIs</div>
              <div style={S.kpiGrid}>
                {[
                  { label: "Revenue", value: previewKpis.revenue },
                  { label: "COGS", value: previewKpis.cogs },
                  { label: "Gross Profit", value: previewKpis.grossProfit },
                  { label: "OpEx", value: previewKpis.opex },
                ].map(kpi => (
                  <div key={kpi.label} style={S.kpiTile}>
                    <div style={{ fontSize: 10, color: "var(--text-muted)" }}>{kpi.label}</div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", fontFeatureSettings: '"tnum"' }}>
                      {fmtVal(kpi.value, currency)}
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 10, color: "var(--text-muted)", textAlign: "center", marginTop: 6 }}>
                {blendResults.length} cells blended across {new Set(blendResults.map(r => r.period)).size} periods
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div style={S.footer}>
          <button onClick={saveBlend} disabled={saving} style={S.saveBtn}>
            <Save size={12} />
            {saving ? "Saving..." : "Save Blend"}
          </button>
          <button
            onClick={applyBlend}
            disabled={blendResults.length === 0}
            style={{ ...S.applyBtn, opacity: blendResults.length === 0 ? 0.5 : 1 }}
          >
            Apply Blend
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── STYLES ──────────────────────────────────────────────────

const S: Record<string, React.CSSProperties> = {
  wrapper: {
    position: "fixed", inset: 0, zIndex: 1000, pointerEvents: "auto",
  },
  backdrop: {
    position: "absolute", inset: 0, background: "rgba(0,0,0,0.08)",
    transition: "opacity 300ms var(--ease-out)",
  },
  panel: {
    position: "absolute", top: 0, right: 0, bottom: 0, width: 420,
    background: "var(--bg-card)", borderLeft: "1px solid var(--bg-card-border)",
    boxShadow: "var(--shadow-xl)", display: "flex", flexDirection: "column",
    transition: "transform 300ms var(--ease-out)", overflow: "hidden",
  },
  header: {
    display: "flex", alignItems: "flex-start", justifyContent: "space-between",
    padding: "20px 20px 12px", borderBottom: "1px solid var(--bg-card-border)",
  },
  title: {
    fontSize: 16, fontWeight: 700, color: "var(--text-primary)", letterSpacing: "-0.01em",
  },
  subtitle: {
    fontSize: 12, color: "var(--text-muted)", marginTop: 2,
  },
  closeBtn: {
    background: "none", border: "none", cursor: "pointer", padding: 6,
    borderRadius: "var(--radius-sm)", color: "var(--text-muted)",
    display: "flex", alignItems: "center", justifyContent: "center",
  },
  nameInput: {
    width: "100%", padding: "6px 10px", fontSize: 13, fontWeight: 600,
    border: "1px solid var(--bg-card-border)", borderRadius: "var(--radius-sm)",
    background: "var(--bg-card)", color: "var(--text-primary)", outline: "none",
  },
  body: {
    flex: 1, overflow: "auto", padding: "16px 20px",
  },
  sectionLabel: {
    fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" as const,
    letterSpacing: "0.05em", marginBottom: 10,
  },
  sliderCard: {
    padding: "10px 12px", marginBottom: 8, borderRadius: "var(--radius-sm)",
    border: "1px solid var(--bg-card-border)", background: "var(--bg-card)",
    transition: "opacity var(--transition-fast)",
  },
  previewBtn: {
    width: "100%", padding: "8px 0", marginTop: 12, fontSize: 12, fontWeight: 600,
    border: "1px solid var(--accent)", borderRadius: "var(--radius-sm)",
    background: "transparent", color: "var(--accent)", cursor: "pointer",
    display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
  },
  kpiGrid: {
    display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8,
  },
  kpiTile: {
    padding: "8px 10px", borderRadius: "var(--radius-sm)",
    border: "1px solid var(--bg-card-border)", background: "var(--bg-secondary)",
    textAlign: "center" as const,
  },
  footer: {
    display: "flex", gap: 8, padding: "12px 20px",
    borderTop: "1px solid var(--bg-card-border)",
  },
  saveBtn: {
    flex: 1, padding: "8px 0", fontSize: 12, fontWeight: 600,
    border: "1px solid var(--bg-card-border)", borderRadius: "var(--radius-sm)",
    background: "var(--bg-card)", color: "var(--text-primary)", cursor: "pointer",
    display: "flex", alignItems: "center", justifyContent: "center", gap: 4,
  },
  applyBtn: {
    flex: 1, padding: "8px 0", fontSize: 12, fontWeight: 700,
    border: "none", borderRadius: "var(--radius-sm)",
    background: "var(--accent)", color: "#fff", cursor: "pointer",
  },
};
