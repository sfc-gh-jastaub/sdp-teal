"use client";
import { useState } from "react";
import { X, Activity, TrendingUp, Shield, Info, BarChart2, Trash2 } from "lucide-react";
import { CARD_TEMPLATES, CardCategory, getSavedCharts, removeSavedChart, SavedChart } from "@/lib/card-registry";

interface AddCardModalProps {
  onAdd: (cardId: string) => void;
  onClose: () => void;
  existingIds: string[];
}

type TabId = CardCategory | "saved";
const CATEGORY_META: { id: TabId; label: string; icon: any }[] = [
  { id: "kpi", label: "KPIs", icon: Activity },
  { id: "agent", label: "Agents", icon: TrendingUp },
  { id: "status", label: "Phase Status", icon: Shield },
  { id: "info", label: "Info Cards", icon: Info },
  { id: "saved", label: "Saved Charts", icon: BarChart2 },
];

export function AddCardModal({ onAdd, onClose, existingIds }: AddCardModalProps) {
  const [activeCategory, setActiveCategory] = useState<TabId>("kpi");
  const [savedCharts, setSavedCharts] = useState<SavedChart[]>(() => getSavedCharts());
  const filtered = activeCategory === "saved" ? [] : CARD_TEMPLATES.filter(t => t.category === activeCategory);
  const handleDeleteSaved = (id: string) => { removeSavedChart(id); setSavedCharts(getSavedCharts()); };

  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 60 }} />
      <div style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: 560, maxHeight: "70vh", background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 12, zIndex: 65, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1rem 1.25rem", borderBottom: "1px solid var(--bg-card-border)" }}>
          <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>Add Card</h3>
          <button onClick={onClose} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}><X size={18} /></button>
        </div>
        <div style={{ display: "flex", gap: 2, padding: "0.75rem 1.25rem", borderBottom: "1px solid var(--bg-card-border)" }}>
          {CATEGORY_META.map(cat => (
            <button key={cat.id} onClick={() => setActiveCategory(cat.id)} style={{ display: "flex", alignItems: "center", gap: 5, padding: "6px 12px", borderRadius: 6, border: "none", fontSize: 12, fontWeight: 500, cursor: "pointer", background: activeCategory === cat.id ? "var(--accent)" : "var(--bg-hover)", color: activeCategory === cat.id ? "#fff" : "var(--text-secondary)" }}>
              <cat.icon size={12} />{cat.label}
            </button>
          ))}
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "1rem 1.25rem" }}>
          {activeCategory === "saved" ? (
            savedCharts.length === 0 ? (
              <div style={{ textAlign: "center", padding: "2rem", color: "var(--text-muted)" }}>
                <BarChart2 size={28} style={{ margin: "0 auto 8px", opacity: 0.3 }} />
                <p style={{ fontSize: 13 }}>No saved charts yet</p>
                <p style={{ fontSize: 11, marginTop: 4 }}>Save charts from the Agent chat to add them here.</p>
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 }}>
                {savedCharts.map(chart => {
                  const added = existingIds.includes(chart.id);
                  return (
                    <div key={chart.id} style={{ display: "flex", flexDirection: "column", gap: 4, padding: "12px 14px", borderRadius: 8, background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", opacity: added ? 0.4 : 1 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>{chart.label}</span>
                        <button onClick={() => handleDeleteSaved(chart.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 2 }}><Trash2 size={12} /></button>
                      </div>
                      <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{chart.chartType} · {chart.data.length} points</span>
                      <button onClick={() => !added && onAdd(chart.id)} disabled={added} className="btn-ghost" style={{ fontSize: 11, padding: "4px 10px", marginTop: 4 }}>
                        {added ? "Already added" : "Add to page"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 }}>
              {filtered.map(template => {
                const added = existingIds.includes(template.id);
                return (
                  <button key={template.id} onClick={() => !added && onAdd(template.id)} disabled={added} style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4, padding: "12px 14px", borderRadius: 8, cursor: added ? "not-allowed" : "pointer", background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", opacity: added ? 0.4 : 1, textAlign: "left" }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>{template.label}</span>
                    <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{template.category.toUpperCase()} · {template.defaultSpan}/12 cols</span>
                    {added && <span style={{ fontSize: 9, color: "var(--accent)" }}>Already on dashboard</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
