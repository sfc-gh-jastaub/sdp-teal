"use client";
import { useState, useEffect } from "react";
import { X } from "lucide-react";
import { apiFetch } from "@/lib/api-fetch";

interface ChangeSummary {
  editCount: number;
  editors: number;
  aiSuggestionsAccepted: number;
  netValueChange: number;
  latestChange: string;
}

export function WhatChangedBanner() {
  const [summary, setSummary] = useState<ChangeSummary | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const lastVisit = localStorage.getItem("fdf-last-visit");
    const now = new Date();
    const hoursSince = lastVisit ? (now.getTime() - new Date(lastVisit).getTime()) / 3600000 : 999;
    localStorage.setItem("fdf-last-visit", now.toISOString());

    if (hoursSince < 4) return;

    apiFetch<any>(`/api/audit/changes-since?hours=${Math.min(Math.round(hoursSince), 48)}`)
      .then(res => {
        if (res?.editCount > 0) {
          setSummary(res);
        }
      });
  }, []);

  if (!summary || dismissed) return null;

  const lastVisit = localStorage.getItem("fdf-last-visit");
  const lastVisitLabel = lastVisit
    ? new Date(lastVisit).toLocaleString("en-GB", { weekday: "long", hour: "2-digit", minute: "2-digit" })
    : "your last visit";

  const fmtValue = (v: number) => {
    const abs = Math.abs(v);
    if (abs >= 1e9) return `${(v / 1e9).toFixed(1)}B`;
    if (abs >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
    if (abs >= 1e3) return `${(v / 1e3).toFixed(0)}K`;
    return v.toFixed(0);
  };

  return (
    <div style={{
      background: "var(--ai-tint)",
      borderLeft: "3px solid",
      borderImage: "var(--ai-gradient) 1",
      borderRadius: "var(--radius-sm)",
      padding: "10px 16px",
      marginBottom: 12,
      display: "flex",
      alignItems: "center",
      gap: 12,
      fontSize: 12,
      color: "var(--text-primary)",
      position: "relative",
    }}>
      <div style={{ flex: 1 }}>
        <strong>Since {lastVisitLabel}:</strong>{" "}
        {summary.editCount} cells edited by {summary.editors} user{summary.editors !== 1 ? "s" : ""}
        {summary.aiSuggestionsAccepted > 0 && ` · ${summary.aiSuggestionsAccepted} AI suggestions accepted`}
        {summary.netValueChange !== 0 && ` · Net change ${summary.netValueChange >= 0 ? "+" : ""}USD ${fmtValue(summary.netValueChange)}`}
        {" · "}
        <a href="/audit" style={{ color: "var(--accent)", fontWeight: 600, textDecoration: "none" }}>View details →</a>
      </div>
      <button onClick={() => setDismissed(true)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 2 }}>
        <X size={14} />
      </button>
    </div>
  );
}
