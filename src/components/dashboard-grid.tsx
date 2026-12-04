"use client";
import { useState, useCallback, useRef, DragEvent } from "react";
import { GripVertical, X, Maximize2, Plus } from "lucide-react";
import { LayoutItem, CardSpan, FilterContext, getCardById } from "@/lib/card-registry";
import { usePlanning } from "@/lib/planning-context";
import { AddCardModal } from "@/components/add-card-modal";

interface DashboardGridProps {
  pageSlug: string;
  defaultLayout: LayoutItem[];
  customizing: boolean;
}

const SPAN_CYCLE: CardSpan[] = [3, 4, 6, 12];

function getStorageKey(slug: string) { return `snowplan-layout-${slug}`; }

function loadLayout(slug: string, defaultLayout: LayoutItem[]): LayoutItem[] {
  if (typeof window === "undefined") return defaultLayout;
  const raw = localStorage.getItem(getStorageKey(slug));
  if (!raw) return defaultLayout;
  try { return JSON.parse(raw); } catch { return defaultLayout; }
}

function saveLayout(slug: string, layout: LayoutItem[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(getStorageKey(slug), JSON.stringify(layout));
}

export function clearAllLayouts() {
  if (typeof window === "undefined") return;
  Object.keys(localStorage).filter(k => k.startsWith("snowplan-layout-")).forEach(k => localStorage.removeItem(k));
}

export function DashboardGrid({ pageSlug, defaultLayout, customizing }: DashboardGridProps) {
  const [layout, setLayout] = useState<LayoutItem[]>(() => loadLayout(pageSlug, defaultLayout));
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dropIdx, setDropIdx] = useState<number | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const dragRef = useRef<number | null>(null);
  const { selectedEntities, selectedBusinessUnits, selectedProducts } = usePlanning();
  const filterCtx: FilterContext = {
    segment: selectedEntities.includes("ALL") ? "ALL" : selectedEntities[0] || "ALL",
    initiative: selectedBusinessUnits.includes("ALL") ? "ALL" : selectedBusinessUnits[0] || "ALL",
    region: selectedProducts.includes("ALL") ? "ALL" : selectedProducts[0] || "ALL",
  };

  const updateLayout = useCallback((next: LayoutItem[]) => { setLayout(next); saveLayout(pageSlug, next); }, [pageSlug]);
  const handleRemove = (idx: number) => updateLayout(layout.filter((_, i) => i !== idx));
  const handleResize = (idx: number) => { const next = [...layout]; const ci = SPAN_CYCLE.indexOf(next[idx].span); next[idx] = { ...next[idx], span: SPAN_CYCLE[(ci + 1) % SPAN_CYCLE.length] }; updateLayout(next); };
  const handleDragStart = (e: DragEvent, idx: number) => { dragRef.current = idx; setDragIdx(idx); e.dataTransfer.effectAllowed = "move"; };
  const handleDragOver = (e: DragEvent, idx: number) => { e.preventDefault(); setDropIdx(idx); };
  const handleDrop = (e: DragEvent, targetIdx: number) => { e.preventDefault(); const src = dragRef.current; if (src === null || src === targetIdx) { setDragIdx(null); setDropIdx(null); return; } const next = [...layout]; const [moved] = next.splice(src, 1); next.splice(targetIdx, 0, moved); updateLayout(next); setDragIdx(null); setDropIdx(null); dragRef.current = null; };
  const handleDragEnd = () => { setDragIdx(null); setDropIdx(null); dragRef.current = null; };
  const handleAddCard = (cardId: string) => { const t = getCardById(cardId); if (!t) return; updateLayout([...layout, { cardId, span: t.defaultSpan }]); setShowAddModal(false); };

  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 12 }}>
        {layout.map((item, idx) => {
          const template = getCardById(item.cardId);
          if (!template) return null;
          return (
            <div key={`${item.cardId}-${idx}`} draggable={customizing} onDragStart={customizing ? (e) => handleDragStart(e, idx) : undefined} onDragOver={customizing ? (e) => handleDragOver(e, idx) : undefined} onDragLeave={customizing ? () => setDropIdx(null) : undefined} onDrop={customizing ? (e) => handleDrop(e, idx) : undefined} onDragEnd={customizing ? handleDragEnd : undefined} style={{ gridColumn: `span ${item.span}`, opacity: dragIdx === idx ? 0.4 : 1, outline: dropIdx === idx ? "2px dashed var(--accent)" : "none", outlineOffset: 2, borderRadius: 12, position: "relative" }}>
              {customizing && (
                <div style={{ position: "absolute", top: -6, right: -4, display: "flex", alignItems: "center", gap: 2, zIndex: 10 }}>
                  <button onClick={() => handleResize(idx)} style={{ display: "flex", alignItems: "center", gap: 2, background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "2px 6px", fontSize: 9, color: "var(--text-muted)", cursor: "pointer" }}><Maximize2 size={9} />{item.span}/12</button>
                  <button style={{ display: "flex", alignItems: "center", background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "2px 4px", cursor: "grab", color: "var(--text-muted)" }}><GripVertical size={11} /></button>
                  <button onClick={() => handleRemove(idx)} style={{ display: "flex", alignItems: "center", background: "var(--error)", border: "none", borderRadius: 4, padding: "2px 4px", cursor: "pointer", color: "#fff" }}><X size={11} /></button>
                </div>
              )}
              {template.render(filterCtx)}
            </div>
          );
        })}
        {customizing && (
          <div onClick={() => setShowAddModal(true)} style={{ gridColumn: "span 4", minHeight: 100, display: "flex", alignItems: "center", justifyContent: "center", border: "2px dashed var(--bg-card-border)", borderRadius: 12, cursor: "pointer", color: "var(--accent)", fontSize: 13, fontWeight: 500, gap: 6 }}>
            <Plus size={16} /> + Add card
          </div>
        )}
      </div>
      {showAddModal && <AddCardModal onAdd={handleAddCard} onClose={() => setShowAddModal(false)} existingIds={layout.map(l => l.cardId)} />}
    </>
  );
}
