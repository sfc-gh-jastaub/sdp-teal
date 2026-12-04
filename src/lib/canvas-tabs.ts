"use client";
// Open SnowCanvas decks shown as closable tabs under "SnowCanvas Decks" in the sidebar.
// Persisted in localStorage so tabs survive navigation and reloads.
import { useEffect, useState } from "react";

export interface CanvasTab { id: string; title: string }
const KEY = "sc-open-canvases";
const EVT = "sc-canvas-tabs";

export const canvasHref = (id: string) => `/reports/snowcanvas?deck=${encodeURIComponent(id)}`;

function read(): CanvasTab[] {
  if (typeof window === "undefined") return [];
  try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
function write(tabs: CanvasTab[]) {
  localStorage.setItem(KEY, JSON.stringify(tabs));
  window.dispatchEvent(new Event(EVT));
}

export function openCanvasTab(tab: CanvasTab) {
  const tabs = read().filter(t => t.id !== tab.id);
  write([...tabs, tab]);
}
export function closeCanvasTab(id: string) { write(read().filter(t => t.id !== id)); }

export function useCanvasTabs(): CanvasTab[] {
  const [tabs, setTabs] = useState<CanvasTab[]>([]);
  useEffect(() => {
    const sync = () => setTabs(read());
    sync();
    window.addEventListener(EVT, sync); window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVT, sync); window.removeEventListener("storage", sync); };
  }, []);
  return tabs;
}
