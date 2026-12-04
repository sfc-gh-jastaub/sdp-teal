"use client";
import React from "react";
import { PageHeader } from "@/components/page-header";

interface ReportShellProps {
  title: string;
  subtitle?: string;
  filterBar: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function ReportShell({ title, subtitle, filterBar, actions, children }: ReportShellProps) {
  return (
    <div style={{ padding: "var(--space-6) var(--space-6) var(--space-8)" }}>
      <PageHeader title={title} subtitle={subtitle} badge="Report" right={
        <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
          {actions}
          <button onClick={() => window.print()} style={{ fontSize: 13, color: "rgba(255,255,255,0.7)", background: "rgba(255,255,255,0.15)", border: "none", cursor: "pointer", padding: "4px 8px", borderRadius: 4 }} title="Print">
            &#128424;
          </button>
        </div>
      } />
      <div className="filter-bar">
        {filterBar}
      </div>
      {children}
      <style>{`@media print { nav, aside, .filter-bar, .print-btn, .page-header { display:none!important; } }`}</style>
    </div>
  );
}
