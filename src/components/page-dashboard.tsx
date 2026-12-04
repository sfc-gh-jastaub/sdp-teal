"use client";
import { useEffect, useState } from "react";
import { DashboardGrid } from "@/components/dashboard-grid";
import { MaintainMenu, KPI_EVENT, KPI_FLAG } from "@/components/maintain-menu";
import { LayoutItem } from "@/lib/card-registry";

interface PageDashboardProps {
  pageSlug: string;
  defaultLayout?: LayoutItem[];
}

function getStorageKey(slug: string) { return `snowplan-layout-${slug}`; }

function hasCards(slug: string): boolean {
  if (typeof window === "undefined") return false;
  const raw = localStorage.getItem(getStorageKey(slug));
  if (!raw) return false;
  try { const arr = JSON.parse(raw); return Array.isArray(arr) && arr.length > 0; } catch { return false; }
}

/** KPI card grid, driven from the compact Maintain icon in the page header (components/maintain-menu). */
export function PageDashboard({ pageSlug, defaultLayout = [] }: PageDashboardProps) {
  const [customizing, setCustomizing] = useState(false);
  const [showGrid, setShowGrid] = useState(() => defaultLayout.length > 0 || hasCards(pageSlug));
  // Pages without a PageHeader get the Maintain icon inline, right-aligned.
  const [inlineMenu, setInlineMenu] = useState(false);
  useEffect(() => { setInlineMenu(!document.querySelector(".page-header")); }, []);

  useEffect(() => {
    document.body.dataset[KPI_FLAG] = showGrid ? "cards" : "empty";
    return () => { delete document.body.dataset[KPI_FLAG]; };
  }, [showGrid]);
  useEffect(() => {
    const h = () => { setShowGrid(true); setCustomizing(true); };
    window.addEventListener(KPI_EVENT, h); return () => window.removeEventListener(KPI_EVENT, h);
  }, []);

  return (
    <>
      {inlineMenu && <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}><MaintainMenu /></div>}
      {(showGrid || customizing) && (
        <div style={{ marginBottom: 16 }}>
          {customizing && (
            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
              <button onClick={() => { setCustomizing(false); if (!hasCards(pageSlug) && !defaultLayout.length) setShowGrid(false); }} className="btn-primary" style={{ fontSize: 11, padding: "4px 12px" }}>Done</button>
            </div>
          )}
          <DashboardGrid pageSlug={pageSlug} defaultLayout={defaultLayout} customizing={customizing} />
        </div>
      )}
    </>
  );
}
