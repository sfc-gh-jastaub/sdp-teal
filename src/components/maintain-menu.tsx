"use client";
// Compact "maintain this page" icon: one 28px button in the page header with a small menu
// (KPI cards, rearrange charts, reset layout) instead of full-width dashboard buttons.
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { SlidersHorizontal, Check, Plus, Move, RotateCcw, Pencil, Grid3x3, Undo2 } from "lucide-react";
import { resetOrder, hasCustomOrder, snapOn, setSnap, hiddenCount, restoreAll } from "@/lib/chart-order";

export const KPI_EVENT = "sdp-kpi-cards"; // detail: "add" | "edit"
export const KPI_FLAG = "kpiDash"; // body[data-kpi-dash] = "empty" | "cards" while a PageDashboard is mounted

export function MaintainMenu() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [arrange, setArrange] = useState(false);
  const [custom, setCustom] = useState(false);
  const [kpi, setKpi] = useState<string | undefined>();
  const [snap, setSnapState] = useState(true);
  const [hidden, setHidden] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { setArrange(false); delete document.body.dataset.arrange; }, [path]);
  useEffect(() => {
    if (!open) return;
    setCustom(hasCustomOrder()); setKpi(document.body.dataset[KPI_FLAG]); setSnapState(snapOn()); setHidden(hiddenCount());
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h);
  }, [open]);
  useEffect(() => { setCustom(hasCustomOrder()); }, [path, arrange]);

  const toggleArrange = (on: boolean) => { setArrange(on); if (on) document.body.dataset.arrange = "1"; else delete document.body.dataset.arrange; setOpen(false); };
  const kpiAction = (a: "add" | "edit") => { window.dispatchEvent(new CustomEvent(KPI_EVENT, { detail: a })); setOpen(false); };
  const item = { display: "flex", alignItems: "center", gap: 8, width: "100%", padding: "7px 10px", fontSize: 12, background: "transparent", border: "none", borderRadius: 6, cursor: "pointer", color: "var(--text-primary)", textAlign: "left" } as const;

  if (arrange) return (
    <button onClick={() => toggleArrange(false)} title="Done rearranging" style={{ height: 28, padding: "0 10px", display: "flex", alignItems: "center", gap: 5, background: "var(--accent)", color: "#fff", border: "none", borderRadius: 7, cursor: "pointer", fontSize: 11, fontWeight: 600 }}>
      <Check size={14} /> Done
    </button>
  );
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button onClick={() => setOpen(!open)} title="Customize this page: KPI cards, chart layout, snap to grid, deleted charts" aria-label="Customize page" style={{ height: 32, padding: "0 12px", display: "flex", alignItems: "center", gap: 6, background: open ? "var(--accent)" : "rgba(255,255,255,0.14)", color: "#fff", border: "1px solid rgba(255,255,255,0.35)", borderRadius: 8, cursor: "pointer", fontSize: 12, fontWeight: 600, position: "relative" }}>
        <SlidersHorizontal size={15} /> Customize
        {custom && <span title="This page has a custom layout" style={{ position: "absolute", top: -3, right: -3, width: 9, height: 9, borderRadius: 5, background: "#29B5E8", border: "2px solid #fff" }} />}
      </button>
      {open && (
        <div style={{ position: "absolute", top: "100%", right: 0, marginTop: 6, zIndex: 70, width: 210, padding: 4, background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, boxShadow: "0 6px 20px rgba(0,0,0,0.22)" }}>
          <div style={{ fontSize: 9.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)", padding: "6px 10px 4px" }}>Customize page</div>
          {kpi === "empty" && <button style={item} onClick={() => kpiAction("add")}><Plus size={14} color="var(--accent)" /> Add KPI cards</button>}
          {kpi === "cards" && <button style={item} onClick={() => kpiAction("edit")}><Pencil size={14} color="var(--accent)" /> Edit KPI cards</button>}
          <button style={item} onClick={() => toggleArrange(true)}><Move size={14} color="var(--accent)" /> Rearrange charts</button>
          <button style={item} onClick={() => { setSnap(!snap); setSnapState(!snap); }}><Grid3x3 size={14} color="var(--accent)" /> Snap to grid <span style={{ marginLeft: "auto", fontSize: 10, fontWeight: 700, color: snap ? "var(--accent)" : "var(--text-muted)" }}>{snap ? "ON" : "OFF"}</span></button>
          {hidden > 0 && <button style={item} onClick={() => { restoreAll(); setHidden(0); setOpen(false); }}><Undo2 size={14} color="var(--accent)" /> Restore deleted charts ({hidden})</button>}
          <button style={{ ...item, color: custom ? "var(--text-primary)" : "var(--text-muted)", cursor: custom ? "pointer" : "default" }} disabled={!custom} onClick={() => { resetOrder(); setCustom(false); setOpen(false); }}><RotateCcw size={14} /> Reset layout</button>
        </div>
      )}
    </div>
  );
}
