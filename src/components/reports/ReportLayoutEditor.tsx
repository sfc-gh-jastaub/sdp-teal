"use client";
import { useState } from "react";
import { X, ArrowLeftRight, Save, Columns, Rows3, BookmarkPlus } from "lucide-react";
import type { ReportLayout, ReportDimension, ReportMeasure } from "@/lib/report-layout";
import { AVAILABLE_DIMENSIONS, swapRowsAndColumns, saveLayout } from "@/lib/report-layout";

interface ReportLayoutEditorProps {
  layout: ReportLayout;
  onLayoutChange: (layout: ReportLayout) => void;
  onClose: () => void;
}

export function ReportLayoutEditor({ layout, onLayoutChange, onClose }: ReportLayoutEditorProps) {
  const [draft, setDraft] = useState<ReportLayout>(layout);
  const [saveName, setSaveName] = useState(layout.name);
  const [viewName, setViewName] = useState("");
  const [showViewInput, setShowViewInput] = useState(false);
  const [viewSaved, setViewSaved] = useState(false);

  const handleSwap = () => {
    const swapped = swapRowsAndColumns(draft);
    setDraft(swapped);
  };

  const handleToggleZeroRows = () => {
    setDraft(prev => ({ ...prev, showZeroRows: !prev.showZeroRows }));
  };

  const handleToggleVariance = () => {
    setDraft(prev => ({ ...prev, showVariance: !prev.showVariance }));
  };

  const handleSave = () => {
    const saved = { ...draft, name: saveName, id: `custom-${Date.now()}` };
    saveLayout(saved);
    onLayoutChange(saved);
    onClose();
  };

  const handleApply = () => {
    onLayoutChange(draft);
    onClose();
  };

  const handleSaveAsView = () => {
    if (!viewName.trim()) return;
    const existing = JSON.parse(localStorage.getItem("snowplan-saved-views") || "[]");
    existing.push({ name: viewName.trim(), layout: draft, savedAt: new Date().toISOString() });
    localStorage.setItem("snowplan-saved-views", JSON.stringify(existing));
    setViewSaved(true);
    setViewName("");
    setShowViewInput(false);
    setTimeout(() => setViewSaved(false), 2000);
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 60, display: "flex", justifyContent: "flex-end" }}>
      <div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.3)", backdropFilter: "blur(2px)" }} />
      <div style={{ position: "relative", width: 380, height: "100%", background: "var(--bg-card)", borderLeft: "1px solid var(--bg-card-border)", boxShadow: "var(--shadow-xl)", display: "flex", flexDirection: "column", overflow: "hidden" }} className="custom-scroll">
        {/* Header */}
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--bg-card-border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>Report Layout</h3>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)" }}><X size={16} /></button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px" }}>
          {/* Rows */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
              <Rows3 size={14} style={{ color: "var(--accent)" }} />
              <h4 style={{ fontSize: 11, textTransform: "uppercase", color: "var(--text-muted)", letterSpacing: "0.8px", fontWeight: 600 }}>Rows</h4>
            </div>
            {draft.rows.map(d => (
              <div key={d.key} style={{ padding: "6px 10px", background: "var(--bg-hover)", borderRadius: "var(--radius-sm)", marginBottom: 4, fontSize: 12, color: "var(--text-primary)", fontWeight: 500 }}>
                {d.label}
              </div>
            ))}
          </div>

          {/* Swap button */}
          <button onClick={handleSwap} className="btn-ghost" style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginBottom: 20, fontSize: 12 }}>
            <ArrowLeftRight size={14} /> Swap Rows & Columns
          </button>

          {/* Columns */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
              <Columns size={14} style={{ color: "var(--accent)" }} />
              <h4 style={{ fontSize: 11, textTransform: "uppercase", color: "var(--text-muted)", letterSpacing: "0.8px", fontWeight: 600 }}>Columns</h4>
            </div>
            {draft.columns.map(d => (
              <div key={d.key} style={{ padding: "6px 10px", background: "var(--bg-hover)", borderRadius: "var(--radius-sm)", marginBottom: 4, fontSize: 12, color: "var(--text-primary)", fontWeight: 500 }}>
                {d.label}
              </div>
            ))}
          </div>

          {/* Measures */}
          <div style={{ marginBottom: 20 }}>
            <h4 style={{ fontSize: 11, textTransform: "uppercase", color: "var(--text-muted)", letterSpacing: "0.8px", fontWeight: 600, marginBottom: 8 }}>Measures</h4>
            {draft.measures.map(m => (
              <div key={m.key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 10px", background: "var(--bg-primary)", borderRadius: "var(--radius-sm)", marginBottom: 4, fontSize: 12 }}>
                <span style={{ color: "var(--text-primary)", fontWeight: 500 }}>{m.label}</span>
                <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>{m.format}</span>
              </div>
            ))}
          </div>

          {/* Toggles */}
          <div style={{ marginBottom: 20, display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--text-secondary)", cursor: "pointer" }}>
              <input type="checkbox" checked={draft.showVariance} onChange={handleToggleVariance} style={{ accentColor: "var(--accent)" }} />
              Show variance columns
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--text-secondary)", cursor: "pointer" }}>
              <input type="checkbox" checked={draft.showZeroRows} onChange={handleToggleZeroRows} style={{ accentColor: "var(--accent)" }} />
              Show zero-value rows
            </label>
          </div>

          {/* Save As */}
          <div style={{ marginBottom: 16 }}>
            <h4 style={{ fontSize: 11, textTransform: "uppercase", color: "var(--text-muted)", letterSpacing: "0.8px", fontWeight: 600, marginBottom: 8 }}>Save As View</h4>
            <input
              value={saveName}
              onChange={e => setSaveName(e.target.value)}
              style={{ width: "100%", padding: "8px 10px", border: "1px solid var(--bg-card-border)", borderRadius: "var(--radius-sm)", fontSize: 12, color: "var(--text-primary)", background: "var(--bg-primary)", outline: "none" }}
            />
          </div>
        </div>

        {/* Save as View */}
        <div style={{ padding: "0 20px 12px" }}>
          {showViewInput ? (
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input
                autoFocus
                value={viewName}
                onChange={e => setViewName(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleSaveAsView()}
                placeholder="View name…"
                style={{ flex: 1, padding: "6px 10px", border: "1px solid var(--bg-card-border)", borderRadius: "var(--radius-sm)", fontSize: 12, color: "var(--text-primary)", background: "var(--bg-primary)", outline: "none" }}
              />
              <button onClick={handleSaveAsView} className="btn-primary" style={{ padding: "6px 12px", fontSize: 12 }}>Save</button>
              <button onClick={() => { setShowViewInput(false); setViewName(""); }} className="btn-ghost" style={{ padding: "6px 8px", fontSize: 12 }}><X size={13} /></button>
            </div>
          ) : (
            <button onClick={() => setShowViewInput(true)} className="btn-ghost" style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 12 }}>
              <BookmarkPlus size={14} /> Save as View
            </button>
          )}
          {viewSaved && (
            <div style={{ marginTop: 6, fontSize: 11, color: "var(--accent)", textAlign: "center", fontWeight: 500 }}>View saved!</div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: "12px 20px", borderTop: "1px solid var(--bg-card-border)", display: "flex", gap: 8 }}>
          <button onClick={handleApply} className="btn-primary" style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 4 }}>
            Apply
          </button>
          <button onClick={handleSave} className="btn-ghost" style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 4 }}>
            <Save size={13} /> Save View
          </button>
        </div>
      </div>
    </div>
  );
}
